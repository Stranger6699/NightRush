//! Temporary LAN transport. The WebView owns the lobby and all race rules.
use crate::{
    discovery::{interfaces, matching_id, proof, valid_id, Adapter, PORT},
    race_socket::{fingerprint, provider, skip_voice},
};
use futures_util::{stream::FuturesUnordered, SinkExt, StreamExt};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io,
    net::{Ipv4Addr, SocketAddr},
    sync::Mutex,
    time::Duration,
};
use tauri::{ipc::Channel, State};
use tokio::{
    net::{TcpListener, TcpStream, UdpSocket},
    sync::mpsc,
    time::{sleep_until, timeout, Instant},
};
use tokio_rustls::{
    rustls::{pki_types::PrivatePkcs8KeyDer, ServerConfig},
    TlsAcceptor,
};
use tokio_tungstenite::{
    accept_hdr_async_with_config,
    tungstenite::{
        handshake::server::{ErrorResponse, Request, Response},
        http::StatusCode,
        protocol::WebSocketConfig,
        Message,
    },
};
use uuid::Uuid;
use windows_sys::Win32::Networking::WinSock::{WSAECONNRESET, WSAEMSGSIZE};

const FAILED: &str = "failed";
type Delivery = (String, Option<String>);
type Binding = (Adapter, TcpListener);

#[derive(Default)]
pub struct Host(Mutex<Option<(String, mpsc::Sender<Delivery>)>>);

impl Host {
    fn stop(&self, id: &str) {
        if let Ok(mut current) = self.0.lock() {
            current.take_if(|(active, _)| active == id);
        }
    }
}

#[tauri::command]
pub fn race_host_stop(state: State<'_, Host>, id: String) {
    state.stop(&id);
}

#[tauri::command]
pub fn race_host_send(
    state: State<'_, Host>,
    id: String,
    peer: String,
    data: Option<String>,
) -> Result<(), &'static str> {
    if !valid_id(&peer) || data.as_ref().is_some_and(|m| m.len() > 65536) {
        return Err(FAILED);
    }
    let current = state.0.lock().map_err(|_| FAILED)?;
    let (_, sender) = current
        .as_ref()
        .filter(|(active, _)| active == &id)
        .ok_or(FAILED)?;
    if data.as_ref().is_some_and(|m| skip_voice(sender, m)) {
        return Ok(());
    }
    sender.try_send((peer, data)).map_err(|_| FAILED)
}

#[tauri::command]
pub async fn race_host(
    state: State<'_, Host>,
    id: String,
    code: String,
    protocol: u32,
    rules: String,
    events: Channel<Value>,
) -> Result<Value, &'static str> {
    if !valid_id(&id)
        || protocol == 0
        || !(1..=64).contains(&rules.len())
        || !rules
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
        || code.len() != 6
        || !code.bytes().all(|b| b.is_ascii_digit())
    {
        return Err(FAILED);
    }
    // Replacing or removing the only sender also cancels a pending launch.
    let (sender, out) = mpsc::channel(256);
    *state.0.lock().map_err(|_| FAILED)? = Some((id.clone(), sender));
    let open = async {
        let adapters = tokio::task::spawn_blocking(interfaces)
            .await
            .map_err(|_| FAILED)??;
        if out.is_closed() {
            return Err(FAILED);
        }
        Server::bind(
            adapters,
            8787,
            (Ipv4Addr::UNSPECIFIED, PORT),
            protocol,
            rules,
        )
        .await
    };
    let server = match open.await {
        Ok(server) if !out.is_closed() => server,
        result => {
            state.stop(&id);
            return Err(result.err().unwrap_or(FAILED));
        }
    };
    let endpoint = server.endpoint();
    tokio::spawn(async move {
        if server.serve(&events, out, &code).await.is_err() {
            let _ = events.send(json!({ "type": "failed" }));
        }
    });
    Ok(endpoint)
}

struct Server {
    bindings: Vec<Binding>,
    tls: TlsAcceptor,
    udp: Option<UdpSocket>,
    pin: String,
    port: u16,
    protocol: u32,
    rules: String,
}

impl Server {
    async fn bind(
        adapters: Vec<Adapter>,
        preferred: u16,
        discovery: (Ipv4Addr, u16),
        protocol: u32,
        rules: String,
    ) -> Result<Self, &'static str> {
        if adapters.is_empty() {
            return Err("noLan");
        }
        // Use one shared port and one ephemeral certificate for all active LANs.
        let mut port = preferred;
        let mut bindings = Vec::new();
        for adapter in adapters {
            let mut bound = TcpListener::bind((adapter.ip, port)).await;
            if bound.is_err() && bindings.is_empty() {
                bound = TcpListener::bind((adapter.ip, 0)).await;
            }
            if let Ok(listener) = bound {
                port = listener.local_addr().map_err(|_| FAILED)?.port();
                bindings.push((adapter, listener));
            }
        }
        if bindings.is_empty() {
            return Err(FAILED);
        }
        let names: Vec<_> = bindings.iter().map(|(a, _)| a.ip.to_string()).collect();
        let pair = rcgen::generate_simple_self_signed(names).map_err(|_| FAILED)?;
        let pin = fingerprint(pair.cert.der());
        let key = PrivatePkcs8KeyDer::from(pair.signing_key.serialize_der());
        let config = ServerConfig::builder_with_provider(provider())
            .with_safe_default_protocol_versions()
            .map_err(|_| FAILED)?
            .with_no_client_auth()
            .with_single_cert(vec![pair.cert.into()], key.into())
            .map_err(|_| FAILED)?;
        let udp = UdpSocket::bind(discovery).await.ok();
        Ok(Self {
            bindings,
            tls: TlsAcceptor::from(std::sync::Arc::new(config)),
            udp,
            pin,
            port,
            protocol,
            rules,
        })
    }

    fn endpoint(&self) -> Value {
        json!({
            "url": format!("wss://{}:{}/ws", self.bindings[0].0.ip, self.port),
            "pin": self.pin,
            "discoverable": self.udp.is_some()
        })
    }

    async fn announce(&self, code: &str) -> io::Result<()> {
        let Some(socket) = &self.udp else {
            return std::future::pending().await;
        };
        let mut buffer = [0; 128];
        let mut budget = Budget::default();
        loop {
            let (n, source) = match socket.recv_from(&mut buffer).await {
                Ok((n, SocketAddr::V4(source))) => (n, source),
                Ok(_) => continue,
                Err(e) if matches!(e.raw_os_error(), Some(WSAECONNRESET | WSAEMSGSIZE)) => continue,
                Err(e) => return Err(e),
            };
            if source.port() < 1024
                || !self.bindings.iter().any(|(a, _)| a.accepts(*source.ip()))
                || !budget.allow(20)
            {
                continue;
            }
            let Some(id) = matching_id(&buffer[..n], code) else {
                continue;
            };
            let info = json!({
                "port": self.port, "protocol": self.protocol, "rules": self.rules, "pin": self.pin,
                "proof": proof(code, id, self.port, &self.pin)
            });
            let reply = format!("NightRush/1 server {id} {info}");
            let _ = socket.send_to(reply.as_bytes(), source).await;
        }
    }

    async fn serve(
        &self,
        events: &Channel<Value>,
        mut out: mpsc::Receiver<Delivery>,
        code: &str,
    ) -> io::Result<()> {
        async fn accept(binding: &Binding) -> (&Binding, io::Result<(TcpStream, SocketAddr)>) {
            (binding, binding.1.accept().await)
        }
        // All network futures belong to this loop. Dropping it closes even
        // in-progress TLS handshakes and guests with a full write queue.
        let mut listeners = FuturesUnordered::from_iter(self.bindings.iter().map(accept));
        let mut guests = FuturesUnordered::new();
        let mut queues = HashMap::<String, mpsc::Sender<String>>::new();
        let mut budget = Budget::default();
        let discovery = self.announce(code);
        tokio::pin!(discovery);
        while !out.is_closed() {
            tokio::select! {
                result = &mut discovery => return result,
                msg = out.recv() => {
                    let Some((id, text)) = msg else { break; };
                    if let (Some(tx), Some(data)) = (queues.get(&id), text) {
                        if skip_voice(tx, &data) || tx.try_send(data).is_ok() {
                            continue;
                        }
                    }
                    queues.remove(&id);
                },
                Some((binding, accepted)) = listeners.next() => {
                    listeners.push(accept(binding));
                    let (tcp, address) = match accepted {
                        Err(e) if matches!(e.kind(), io::ErrorKind::ConnectionAborted | io::ErrorKind::ConnectionReset) => continue,
                        other => other?,
                    };
                    let SocketAddr::V4(from) = address else { continue; };
                    if !binding.0.accepts(*from.ip()) || guests.len() >= 12 || !budget.allow(12) {
                        continue;
                    }
                    let id = Uuid::new_v4().to_string();
                    let (tx, rx) = mpsc::channel(16);
                    queues.insert(id.clone(), tx);
                    guests.push(guest(tcp, *from.ip(), &self.tls, events, id, rx));
                },
                Some(id) = guests.next() => {
                    queues.remove(&id);
                },
            }
        }
        Ok(())
    }
}

#[derive(Default)]
struct Budget {
    until: Option<Instant>,
    count: u32,
}

impl Budget {
    fn allow(&mut self, limit: u32) -> bool {
        let now = Instant::now();
        if self.until.is_none_or(|end| now >= end) {
            self.count = 0;
            self.until = Some(now + Duration::from_secs(1));
        }
        self.count += 1;
        self.count <= limit
    }
}

fn authorize(req: &Request, response: Response) -> Result<Response, ErrorResponse> {
    if req.uri() != "/ws" || req.headers().contains_key("origin") {
        let mut rejected = ErrorResponse::new(None);
        *rejected.status_mut() = StatusCode::FORBIDDEN;
        return Err(rejected);
    }
    Ok(response)
}

async fn guest(
    tcp: TcpStream,
    host: Ipv4Addr,
    tls: &TlsAcceptor,
    events: &Channel<Value>,
    peer: String,
    mut queue: mpsc::Receiver<String>,
) -> String {
    let _ = tcp.set_nodelay(true);
    let upgrade = async {
        let limits = WebSocketConfig::default()
            .max_frame_size(Some(4096))
            .max_message_size(Some(4096));
        let stream = tls.accept(tcp).await.ok()?;
        accept_hdr_async_with_config(stream, authorize, Some(limits))
            .await
            .ok()
    };
    let Ok(Some(mut socket)) = timeout(Duration::from_secs(5), upgrade).await else {
        return peer;
    };
    if events
        .send(json!({ "type": "open", "peer": peer, "host": host }))
        .is_err()
    {
        return peer;
    }
    let mut budget = Budget::default();
    let mut deadline = Instant::now() + Duration::from_secs(5);
    while !queue.is_closed() {
        tokio::select! {
            _ = sleep_until(deadline) => break,
            outgoing = queue.recv() => {
                let Some(text) = outgoing else { break; };
                let write = socket.send(Message::Text(text.into()));
                if !matches!(timeout(Duration::from_secs(3), write).await, Ok(Ok(()))) {
                    break;
                }
            },
            incoming = socket.next() => {
                if !budget.allow(150) {
                    break;
                }
                match incoming {
                    Some(Ok(Message::Text(text))) => {
                        // Keep the transport alive beyond the lobby's longest
                        // preload deadline (90 s for Shattered Space). The
                        // lobby still checks for idle peers every tick.
                        deadline = Instant::now() + Duration::from_secs(105);
                        if events.send(json!({ "type": "message", "peer": peer, "data": text.as_str() })).is_err() {
                            break;
                        }
                    },
                    Some(Ok(Message::Ping(_) | Message::Pong(_))) => {},
                    _ => break,
                }
            }
        }
    }
    let _ = events.send(json!({ "type": "close", "peer": peer }));
    peer
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::race_socket::connect_loopback;

    const IP: Ipv4Addr = Ipv4Addr::LOCALHOST;

    #[test]
    fn upgrade_is_native_only_and_limited_to_ws_path() {
        for uri in ["/", "/ws?code=000123", "/ws/"] {
            let request = Request::builder().uri(uri).body(()).unwrap();
            assert!(authorize(&request, Response::new(())).is_err());
        }
        let request = Request::builder()
            .uri("/ws")
            .header("Origin", "https://example.org")
            .body(())
            .unwrap();
        assert_eq!(
            authorize(&request, Response::new(())).unwrap_err().status(),
            403
        );
        let mut budget = Budget::default();
        assert!(budget.allow(1));
        assert!(!budget.allow(1));
    }

    #[tokio::test(flavor = "current_thread")]
    async fn room_discovery_wss_and_shutdown_stay_on_loopback() {
        timeout(Duration::from_secs(8), async {
            let reserved = TcpListener::bind((IP, 0)).await.unwrap();
            let taken = reserved.local_addr().unwrap().port();
            let server = Server::bind(vec![Adapter::loopback()], taken, (IP, 0), 1, "test".into())
                .await
                .unwrap();
            let port = server.port;
            assert_ne!(port, taken);
            let udp = server.udp.as_ref().unwrap().local_addr().unwrap();
            let occupied = Server::bind(
                vec![Adapter::loopback()],
                0,
                (IP, udp.port()),
                1,
                "test".into(),
            )
            .await
            .unwrap();
            assert_eq!(occupied.endpoint()["discoverable"], false);
            assert_ne!(occupied.pin, server.pin);
            let endpoint = server.endpoint();
            let url = endpoint["url"].as_str().unwrap();
            let pin = endpoint["pin"].as_str().unwrap();
            let (updates, mut next) = mpsc::unbounded_channel::<Value>();
            let events = Channel::new(move |event| {
                updates.send(event.deserialize().unwrap()).unwrap();
                Ok(())
            });
            let (tx, rx) = mpsc::channel(32);
            let running = tokio::spawn(async move { server.serve(&events, rx, "001234").await });

            let query = UdpSocket::bind((IP, 0)).await.unwrap();
            let mut buf = [0u8; 1024];
            let id = "2af066b1-f6b3-4409-bf7d-3ff84f1f8c7b";
            let wrong = format!("NightRush/1 find {id} {}", "0".repeat(64));
            query.send_to(wrong.as_bytes(), udp).await.unwrap();
            assert!(
                timeout(Duration::from_millis(60), query.recv_from(&mut buf))
                    .await
                    .is_err()
            );
            let tag = "e44e73d527d5a6a71166ffe02e30390cdc36382cc24e187d53237b119222353a";
            let right = format!("NightRush/1 find {id} {tag}");
            query.send_to(right.as_bytes(), udp).await.unwrap();
            let (n, source) = query.recv_from(&mut buf).await.unwrap();
            assert_eq!(source, udp);
            let response = std::str::from_utf8(&buf[..n])
                .unwrap()
                .strip_prefix(&format!("NightRush/1 server {id} "))
                .unwrap();
            assert_eq!(
                serde_json::from_str::<Value>(response).unwrap(),
                json!({
                    "port": port, "protocol": 1, "rules": "test", "pin": pin,
                    "proof": proof("001234", id, port, pin)
                })
            );

            assert_eq!(
                connect_loopback(url, "").await.unwrap_err(),
                format!("pin:{pin}")
            );
            let mut socket = connect_loopback(url, pin).await.unwrap();
            let opened = next.recv().await.unwrap();
            let peer = opened["peer"].as_str().unwrap().to_owned();
            assert_eq!(
                opened,
                json!({"type":"open", "peer":peer, "host":"127.0.0.1"})
            );
            socket.send(Message::Text("hello".into())).await.unwrap();
            assert_eq!(
                next.recv().await.unwrap(),
                json!({"type":"message", "peer":peer, "data":"hello"})
            );
            tx.send((peer.clone(), Some("world".into()))).await.unwrap();
            assert_eq!(
                socket.next().await.unwrap().unwrap().into_text().unwrap(),
                "world"
            );
            tx.send((peer.clone(), None)).await.unwrap();
            assert_eq!(
                next.recv().await.unwrap(),
                json!({"type":"close", "peer":peer})
            );

            for invalid in [
                Message::Binary(vec![1].into()),
                Message::Text("x".repeat(4097).into()),
            ] {
                let mut guest = connect_loopback(url, pin).await.unwrap();
                assert_eq!(next.recv().await.unwrap()["type"], "open");
                guest.send(invalid).await.unwrap();
                assert_eq!(next.recv().await.unwrap()["type"], "close");
            }
            let mut guest = connect_loopback(url, pin).await.unwrap();
            let host = Host(Mutex::new(Some(("active".into(), tx))));
            host.stop("stale");
            assert_eq!(next.recv().await.unwrap()["type"], "open");
            host.stop("active");
            running.await.unwrap().unwrap();
            assert!(!matches!(guest.next().await, Some(Ok(Message::Text(_)))));
            assert!(TcpStream::connect((IP, port)).await.is_err());
            UdpSocket::bind(udp).await.unwrap();
        })
        .await
        .unwrap();
    }
}
