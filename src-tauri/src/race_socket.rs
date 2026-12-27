//! One WebSocket for the bundled game. No HTTP requests, redirects, cookies
//! or changes to the WebView's network permissions.
use futures_util::{SinkExt, StreamExt};
use sha2::{Digest, Sha256};
use std::{
    fmt::Write,
    net::Ipv4Addr,
    sync::{Arc, Mutex, OnceLock},
    time::Duration,
};
use tauri::{ipc::Channel, State, Url};
use tokio::{net::TcpStream, sync::mpsc, time::timeout};
use tokio_rustls::{
    client::TlsStream,
    rustls::{
        client::{
            danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier},
            WebPkiServerVerifier,
        },
        crypto::{ring, verify_tls12_signature, verify_tls13_signature, CryptoProvider},
        pki_types::{CertificateDer, ServerName, UnixTime},
        CertificateError, ClientConfig, DigitallySignedStruct, Error, RootCertStore,
        SignatureScheme,
    },
    TlsConnector,
};
use tokio_tungstenite::{
    client_async_with_config,
    tungstenite::{protocol::WebSocketConfig, Message},
    WebSocketStream,
};

const FAILED: &str = "failed";
const CERTIFICATE: &str = "certificate";

// Keep the Windows build on the ring backend available without CMake/NASM.
#[allow(deprecated)]
pub(super) fn provider() -> Arc<CryptoProvider> {
    Arc::new(ring::default_provider())
}

pub(super) fn fingerprint(leaf: &CertificateDer<'_>) -> String {
    let mut result = String::with_capacity(64);
    for byte in Sha256::digest(leaf) {
        write!(result, "{byte:02X}").unwrap();
    }
    result
}

struct Endpoint {
    url: Url,
    host: String,
    lan: bool,
    pin: String,
}

impl Endpoint {
    fn parse(raw: &str, pin: String) -> Result<Self, &'static str> {
        let url = Url::parse(raw).map_err(|_| FAILED)?;
        let host = url
            .host_str()
            .ok_or(FAILED)?
            .trim_matches(['[', ']'])
            .to_string();
        let lan = host.parse::<Ipv4Addr>().is_ok_and(|ip| ip.is_private());
        if raw.len() > 512
            || url.as_str() != raw
            || url.scheme() != "wss"
            || url.path() != "/ws"
            || url.port() == Some(0)
            || matches!(host.as_str(), "0.0.0.0" | "::")
            || !url.username().is_empty()
            || url.password().is_some()
            || url.query().is_some()
            || url.fragment().is_some()
            || (!pin.is_empty()
                && (!lan || pin.len() != 64 || !pin.bytes().all(|b| b.is_ascii_hexdigit())))
        {
            return Err(FAILED);
        }
        Ok(Self {
            url,
            host,
            lan,
            pin,
        })
    }
}

// Only literal private addresses use this verifier. Validate the self-signed
// leaf with WebPKI, including the SAN, expiry and serverAuth usage. Even a
// valid certificate cannot complete TLS until its exact fingerprint matches.
#[derive(Debug)]
struct LanCertificate {
    expected: String,
    challenge: OnceLock<String>,
    provider: Arc<CryptoProvider>,
}

impl ServerCertVerifier for LanCertificate {
    fn verify_server_cert(
        &self,
        leaf: &CertificateDer<'_>,
        _: &[CertificateDer<'_>],
        name: &ServerName<'_>,
        ocsp: &[u8],
        now: UnixTime,
    ) -> Result<ServerCertVerified, Error> {
        let mut roots = RootCertStore::empty();
        roots.add(leaf.clone())?;
        let verifier =
            WebPkiServerVerifier::builder_with_provider(Arc::new(roots), self.provider.clone())
                .build()
                .map_err(|_| Error::InvalidCertificate(CertificateError::BadEncoding))?;
        let verified = verifier.verify_server_cert(leaf, &[], name, ocsp, now)?;
        let actual = fingerprint(leaf);
        if actual != self.expected {
            let _ = self.challenge.set(format!("pin:{actual}"));
            return Err(Error::InvalidCertificate(CertificateError::UnknownIssuer));
        }
        Ok(verified)
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        signature: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        verify_tls12_signature(
            message,
            cert,
            signature,
            &self.provider.signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        signature: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        verify_tls13_signature(
            message,
            cert,
            signature,
            &self.provider.signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.provider
            .signature_verification_algorithms
            .supported_schemes()
    }
}

async fn connect(endpoint: Endpoint) -> Result<WebSocketStream<TlsStream<TcpStream>>, String> {
    let port = endpoint.url.port_or_known_default().ok_or(FAILED)?;
    let name = ServerName::try_from(endpoint.host.clone()).map_err(|_| FAILED)?;
    let tcp = TcpStream::connect((endpoint.host.as_str(), port))
        .await
        .map_err(|_| FAILED)?;
    tcp.set_nodelay(true).map_err(|_| FAILED)?;
    let provider = provider();
    let mut config = ClientConfig::builder_with_provider(provider.clone())
        .with_safe_default_protocol_versions()
        .map_err(|_| FAILED)?
        .with_root_certificates(RootCertStore::from_iter(
            webpki_roots::TLS_SERVER_ROOTS.iter().cloned(),
        ))
        .with_no_client_auth();
    let lan = Arc::new(LanCertificate {
        expected: endpoint.pin,
        challenge: OnceLock::new(),
        provider,
    });
    if endpoint.lan {
        config.dangerous().set_certificate_verifier(lan.clone());
    }
    let stream = TlsConnector::from(Arc::new(config))
        .connect(name, tcp)
        .await
        .map_err(|error| {
            if let Some(reason) = lan.challenge.get() {
                return reason.clone();
            }
            if error.kind() == std::io::ErrorKind::InvalidData {
                CERTIFICATE
            } else {
                FAILED
            }
            .to_owned()
        })?;
    let limits = WebSocketConfig::default()
        .max_message_size(Some(65536))
        .max_frame_size(Some(65536));
    // client_async does a single upgrade, unlike redirect-following helpers.
    client_async_with_config(endpoint.url.as_str(), stream, Some(limits))
        .await
        .map(|(socket, _)| socket)
        .map_err(|_| FAILED.to_owned())
}

fn request(data: &str) -> bool {
    if data.len() > 4096 {
        return false;
    }
    let Ok(value) = serde_json::from_str::<serde_json::Value>(data) else {
        return false;
    };
    matches!(
        value["type"].as_str(),
        Some(
            "hello"
                | "ping"
                | "create"
                | "join"
                | "resume"
                | "leave"
                | "setPreference"
                | "setSetup"
                | "selectCar"
                | "ready"
                | "start"
                | "loaded"
                | "input"
                | "reset"
                | "return"
                | "voiceState"
                | "voice"
        )
    )
}

// Both client and LAN host use bounded queues. Discard stale audio before it
// can crowd out input, snapshots or the command to switch the microphone off.
pub(super) fn skip_voice<T>(queue: &mpsc::Sender<T>, data: &str) -> bool {
    queue.capacity() <= queue.max_capacity() * 3 / 4
        && !queue.is_closed()
        && serde_json::from_str::<serde_json::Value>(data).is_ok_and(|m| m["type"] == "voice")
}

#[cfg(test)]
pub(super) async fn connect_loopback(
    url: &str,
    pin: &str,
) -> Result<WebSocketStream<TlsStream<TcpStream>>, String> {
    // Exercise the LAN verifier on a private test fixture without needing a network adapter.
    let mut endpoint = Endpoint::parse(url, String::new())?;
    assert_eq!(endpoint.host, "127.0.0.1");
    endpoint.lan = true;
    endpoint.pin = pin.to_owned();
    connect(endpoint).await
}

async fn run(
    endpoint: Endpoint,
    events: &Channel<String>,
    mut queue: mpsc::Receiver<String>,
) -> Result<(), String> {
    let mut socket = tokio::select! {
        connected = timeout(Duration::from_secs(5), connect(endpoint)) => connected.map_err(|_| "timeout")??,
        _ = queue.recv() => return Ok(()),
    };
    events.send("open".into()).map_err(|_| FAILED)?;
    loop {
        tokio::select! {
            outgoing = queue.recv() => {
                let Some(data) = outgoing else {
                    let _ = socket.close(None).await;
                    return Ok(());
                };
                timeout(Duration::from_secs(5), socket.send(Message::Text(data.into()))).await
                    .map_err(|_| "timeout")?.map_err(|_| FAILED)?;
            }
            incoming = socket.next() => match incoming {
                Some(Ok(Message::Text(text))) => events.send(format!("message:{text}")).map_err(|_| FAILED)?,
                Some(Ok(Message::Ping(_) | Message::Pong(_))) => {},
                _ => return Err(FAILED.to_owned()),
            }
        }
    }
}

#[derive(Default)]
pub struct Connection(Mutex<Option<(String, mpsc::Sender<String>)>>);

#[tauri::command]
pub fn race_open(
    state: State<'_, Connection>,
    id: String,
    url: String,
    pin: String,
    events: Channel<String>,
) -> Result<(), &'static str> {
    let endpoint = Endpoint::parse(&url, pin)?;
    let (sender, queue) = mpsc::channel(64);
    *state.0.lock().map_err(|_| FAILED)? = Some((id, sender));
    tauri::async_runtime::spawn(async move {
        if let Err(reason) = run(endpoint, &events, queue).await {
            let _ = events.send(reason);
        }
    });
    Ok(())
}

#[tauri::command]
pub fn race_send(
    state: State<'_, Connection>,
    id: String,
    data: String,
) -> Result<(), &'static str> {
    let mut current = state.0.lock().map_err(|_| FAILED)?;
    let (_, sender) = current
        .as_ref()
        .filter(|(active, _)| *active == id)
        .ok_or(FAILED)?;
    if !request(&data) || (!skip_voice(sender, &data) && sender.try_send(data).is_err()) {
        *current = None;
        return Err(FAILED);
    }
    Ok(())
}

#[tauri::command]
pub fn race_close(state: State<'_, Connection>, id: String) {
    if let Ok(mut current) = state.0.lock() {
        current.take_if(|(active, _)| *active == id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rcgen::generate_simple_self_signed;

    #[test]
    fn restrict_socket_to_game_endpoint_and_commands() {
        let pin = "A1".repeat(32);
        let endpoint = Endpoint::parse("wss://192.168.1.20:8787/ws", pin.clone()).unwrap();
        assert!(endpoint.lan);
        assert!(
            !Endpoint::parse("wss://race.example.org/ws", String::new())
                .unwrap()
                .lan
        );
        assert!(Endpoint::parse("wss://race.example.org/ws", pin).is_err());
        for url in [
            "ws://192.168.1.20/ws",
            "wss://user@race.example.org/ws",
            "wss://0.0.0.0/ws",
            "wss://race.example.org:0/ws",
            "wss://race.example.org/other",
            "wss://race.example.org/ws?token=x",
            "wss://race.example.org/ws#frag",
        ] {
            assert!(Endpoint::parse(url, String::new()).is_err());
        }
        assert!(request(r#"{"type":"hello"}"#));
        assert!(!request(r#"{"type":"navigate"}"#));
        assert!(!request(&" ".repeat(4097)));
    }

    #[test]
    fn voice_frames_yield_to_controls_but_never_hide_a_closed_socket() {
        let packet = format!(r#"{{"type":"voice","seq":1,"data":"{}"}}"#, "A".repeat(432));
        let mute = r#"{"type":"voiceState","enabled":false}"#;
        assert!(request(&packet));
        assert!(request(mute));
        assert!(!request(&format!(
            r#"{{"type":"voice","data":"{}"}}"#,
            "A".repeat(4096)
        )));
        assert!(!request(r#"{"type":"voiceAdmin"}"#));
        let (tx, mut rx) = mpsc::channel(16);
        assert!(!skip_voice(&tx, &packet));
        for _ in 0..4 {
            tx.try_send(()).unwrap();
        }
        assert!(skip_voice(&tx, &packet));
        assert!(!skip_voice(&tx, mute));
        assert!(!skip_voice(&tx, r#"{"type":"input"}"#));
        assert!(!skip_voice(&tx, r#"{"type":"snapshot"}"#));
        rx.try_recv().unwrap();
        assert!(!skip_voice(&tx, &packet));
        tx.try_send(()).unwrap();
        rx.close();
        assert!(!skip_voice(&tx, &packet));
    }

    #[test]
    fn lan_pin_requires_valid_leaf_matching_ip_and_user_confirmation() {
        let ip = "192.168.1.20";
        let keypair = generate_simple_self_signed(vec![ip.to_string()]).unwrap();
        let leaf = keypair.cert.der();
        let pin = fingerprint(leaf);
        let check = |name: &str, expected: &str, now: UnixTime| {
            let verifier = LanCertificate {
                expected: expected.to_owned(),
                challenge: OnceLock::new(),
                provider: provider(),
            };
            let valid = verifier
                .verify_server_cert(leaf, &[], &ServerName::try_from(name).unwrap(), &[], now)
                .is_ok();
            (valid, verifier.challenge.into_inner())
        };
        let now = UnixTime::now();
        for unconfirmed in ["", &"00".repeat(32)] {
            assert_eq!(
                check(ip, unconfirmed, now),
                (false, Some(format!("pin:{pin}")))
            );
        }
        assert_eq!(check(ip, &pin, now), (true, None));
        assert_eq!(check("192.168.1.21", &pin, now), (false, None));
        let expired = UnixTime::since_unix_epoch(Duration::from_secs(253402300799));
        assert_eq!(check(ip, &pin, expired), (false, None));
    }
}
