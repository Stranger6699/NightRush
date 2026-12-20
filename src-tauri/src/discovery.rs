//! A short LAN query. Only the datagram source can supply a host address.
use futures_util::future::join_all;
use ring::hmac;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fmt::Write,
    net::{Ipv4Addr, SocketAddr},
    sync::Mutex,
    time::Duration,
};
use tokio::{
    net::UdpSocket,
    sync::oneshot,
    time::{timeout, timeout_at, Instant},
};
use windows_sys::Win32::{
    NetworkManagement::{
        IpHelper::{
            FreeMibTable, GetIfEntry2, GetUnicastIpAddressTable, IF_TYPE_ETHERNET_CSMACD,
            IF_TYPE_IEEE80211, MIB_IF_ROW2, MIB_UNICASTIPADDRESS_ROW,
        },
        Ndis::IfOperStatusUp,
    },
    Networking::WinSock::{IpDadStatePreferred, AF_INET, WSAECONNRESET, WSAEMSGSIZE},
};

pub(super) const PORT: u16 = 8789;
const MAX_REPLIES: usize = 32;
const MAX_BYTES: usize = 1024;
const FAILED: &str = "failed";

pub(super) fn valid_id(id: &str) -> bool {
    uuid::Uuid::try_parse(id).is_ok_and(|uuid| {
        uuid.get_version_num() == 4
            && uuid.get_variant() == uuid::Variant::RFC4122
            && uuid.to_string() == id
    })
}

const FIND: &str = "NightRush/1 find ";

fn valid_tag(tag: &str) -> bool {
    tag.len() == 64
        && tag
            .bytes()
            .all(|b| b.is_ascii_digit() || matches!(b, b'a'..=b'f'))
}

pub(super) fn matching_id<'a>(packet: &'a [u8], code: &str) -> Option<&'a str> {
    let query = std::str::from_utf8(packet).ok()?.strip_prefix(FIND)?;
    let (id, tag) = query.split_once(' ')?;
    if !valid_id(id) || !valid_tag(tag) {
        return None;
    }
    let digest = Sha256::digest(format!("{FIND}{id} {code}"));
    (tag == hex(&digest)).then_some(id)
}

pub(super) fn proof(code: &str, id: &str, port: u16, pin: &str) -> String {
    let key = hmac::Key::new(hmac::HMAC_SHA256, code.as_bytes());
    let message = format!("NightRush/1 room {id} {port} {pin}");
    hex(hmac::sign(&key, message.as_bytes()).as_ref())
}

fn hex(bytes: &[u8]) -> String {
    let mut hex = String::with_capacity(64);
    for byte in bytes {
        write!(hex, "{byte:02x}").unwrap();
    }
    hex
}

#[derive(Clone, Copy)]
pub(super) struct Adapter {
    pub ip: Ipv4Addr,
    prefix: u8,
}

impl Adapter {
    fn broadcast(self) -> Ipv4Addr {
        Ipv4Addr::from(self.ip.to_bits() | (u32::MAX >> self.prefix))
    }

    pub fn accepts(self, peer: Ipv4Addr) -> bool {
        peer == self.ip
            || (peer.is_private()
                && peer != self.broadcast()
                && (peer.to_bits() ^ self.ip.to_bits()).leading_zeros() >= self.prefix.into())
    }

    #[cfg(test)]
    pub fn loopback() -> Self {
        Self {
            ip: Ipv4Addr::LOCALHOST,
            prefix: 8,
        }
    }
}

pub(super) fn interfaces() -> Result<Vec<Adapter>, &'static str> {
    let mut table = std::ptr::null_mut();
    // SAFETY: on success Win32 owns a contiguous table of NumEntries IPv4 rows.
    // Copy out only the addresses, then release it before any socket operations.
    unsafe {
        if GetUnicastIpAddressTable(AF_INET, &mut table) != 0 || table.is_null() {
            return Err(FAILED);
        }
        let rows = std::slice::from_raw_parts(
            (&raw const (*table).Table).cast::<MIB_UNICASTIPADDRESS_ROW>(),
            (*table).NumEntries as usize,
        );
        let mut physical = Vec::new();
        let mut fallback = Vec::new();
        for row in rows {
            let ip = Ipv4Addr::from(row.Address.Ipv4.sin_addr.S_un.S_addr.to_ne_bytes());
            let prefix = row.OnLinkPrefixLength;
            let adapter = Adapter { ip, prefix };
            if row.DadState != IpDadStatePreferred
                || row.SkipAsSource
                || !ip.is_private()
                || !(1..=30).contains(&prefix)
                || !adapter.broadcast().is_private()
            {
                continue;
            }
            let mut info = MIB_IF_ROW2 {
                InterfaceIndex: row.InterfaceIndex,
                ..Default::default()
            };
            if GetIfEntry2(&mut info) != 0
                || info.OperStatus != IfOperStatusUp
                || !matches!(info.Type, IF_TYPE_ETHERNET_CSMACD | IF_TYPE_IEEE80211)
            {
                continue;
            }
            // HardwareInterface is bit zero. Keep virtual Ethernet for VM-only systems.
            if info.InterfaceAndOperStatusFlags._bitfield & 1 != 0 {
                physical.push(adapter);
            } else {
                fallback.push(adapter);
            }
        }
        FreeMibTable(table.cast());
        let mut result = if physical.is_empty() {
            fallback
        } else {
            physical
        };
        result.truncate(16);
        Ok(result)
    }
}

fn reply(host: Ipv4Addr, packet: &[u8], prefix: &str) -> Option<Value> {
    if !host.is_private() || packet.len() > MAX_BYTES {
        return None;
    }
    let data = std::str::from_utf8(packet).ok()?.strip_prefix(prefix)?;
    Some(json!({ "host": host, "data": data }))
}

async fn query(adapter: Adapter, id: &str, tag: &str) -> std::io::Result<Vec<Value>> {
    let socket = UdpSocket::bind((adapter.ip, 0)).await?;
    socket.set_broadcast(true)?;
    socket.set_ttl(1)?;
    let request = format!("{FIND}{id} {tag}");
    let prefix = format!("NightRush/1 server {id} ");
    let mut buffer = [0u8; MAX_BYTES + 1];
    let mut found = Vec::new();
    for _ in 0..2 {
        if found.len() == MAX_REPLIES {
            break;
        }
        // Some adapters don't loop broadcasts back to a server on this PC.
        let bytes = request.as_bytes();
        let subnet = socket.send_to(bytes, (adapter.broadcast(), PORT)).await;
        socket.send_to(bytes, (adapter.ip, PORT)).await.or(subnet)?;
        let end = Instant::now() + Duration::from_millis(600);
        while Instant::now() < end && found.len() < MAX_REPLIES {
            match timeout_at(end, socket.recv_from(&mut buffer)).await {
                Ok(Ok((n, SocketAddr::V4(from)))) => {
                    if !adapter.accepts(*from.ip()) {
                        continue;
                    }
                    if let Some(row) = reply(*from.ip(), &buffer[..n], &prefix) {
                        if !found.contains(&row) {
                            found.push(row);
                        }
                    }
                }
                // Windows may report an unbound local port or an oversized packet here.
                Ok(Err(e)) if matches!(e.raw_os_error(), Some(WSAECONNRESET | WSAEMSGSIZE)) => {
                    continue
                }
                _ => break,
            }
        }
    }
    Ok(found)
}

async fn discover(id: &str, tag: &str) -> Result<Vec<Value>, &'static str> {
    let adapters = tokio::task::spawn_blocking(interfaces)
        .await
        .map_err(|_| FAILED)??;
    let results = join_all(adapters.into_iter().map(|adapter| query(adapter, id, tag))).await;
    if !results.is_empty() && results.iter().all(Result::is_err) {
        return Err(FAILED);
    }
    Ok(results
        .into_iter()
        .flatten()
        .flatten()
        .take(MAX_REPLIES)
        .collect())
}

#[tauri::command]
pub async fn race_discover(id: String, tag: String) -> Result<Vec<Value>, &'static str> {
    if !valid_id(&id) || !valid_tag(&tag) {
        return Err(FAILED);
    }
    // A new search drops the previous sender, cancelling any pending receives.
    static CURRENT: Mutex<Option<oneshot::Sender<()>>> = Mutex::new(None);
    let (sender, cancelled) = oneshot::channel();
    *CURRENT.lock().map_err(|_| FAILED)? = Some(sender);
    tokio::select! {
        _ = cancelled => Err(FAILED),
        result = timeout(Duration::from_millis(1800), discover(&id, &tag)) => result.map_err(|_| FAILED)?,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn query_and_proof_match_web_crypto_with_leading_zeroes() {
        let id = "2af066b1-f6b3-4409-bf7d-3ff84f1f8c7b";
        let tag = "e44e73d527d5a6a71166ffe02e30390cdc36382cc24e187d53237b119222353a";
        let request = format!("NightRush/1 find {id} {tag}");
        assert_eq!(matching_id(request.as_bytes(), "001234"), Some(id));
        assert_eq!(matching_id(request.as_bytes(), "123400"), None);
        assert_eq!(
            matching_id(format!("NightRush/1 discover {id}").as_bytes(), "001234"),
            None
        );
        assert_eq!(
            matching_id(format!("{request}\n").as_bytes(), "001234"),
            None
        );
        assert!(!valid_id(&id.to_uppercase()));
        assert!(!valid_tag(&tag.to_uppercase()));
        assert_eq!(
            proof("001234", id, 8787, &"AB".repeat(32)),
            "129c41ba9006171f43cfcc074bbbeeb0bfc8545bd6d1274b85897f10d89515de"
        );
    }

    #[test]
    fn source_must_match_a_local_private_subnet_and_current_search() {
        let adapter = Adapter {
            ip: Ipv4Addr::new(192, 168, 8, 75),
            prefix: 26,
        };
        let host = Ipv4Addr::new(192, 168, 8, 100);
        assert_eq!(adapter.broadcast(), Ipv4Addr::new(192, 168, 8, 127));
        assert!(adapter.accepts(host));
        assert!(adapter.accepts(adapter.ip));
        assert!(!adapter.accepts(adapter.broadcast()));
        assert!(!adapter.accepts(Ipv4Addr::new(192, 168, 8, 128)));
        assert!(!adapter.accepts(Ipv4Addr::LOCALHOST));
        let prefix = "NightRush/1 server current ";
        let packet = format!("{prefix}{{}}");
        assert_eq!(
            reply(host, packet.as_bytes(), prefix),
            Some(json!({ "host": "192.168.8.100", "data": "{}" }))
        );
        assert!(reply(Ipv4Addr::LOCALHOST, packet.as_bytes(), prefix).is_none());
        assert!(reply(host, packet.as_bytes(), "NightRush/1 server other ").is_none());
        assert!(reply(host, &[0u8; MAX_BYTES + 1], prefix).is_none());
        assert!(reply(host, &[0xff], prefix).is_none());
        for local in interfaces().unwrap() {
            assert!(local.ip.is_private() && local.broadcast().is_private());
        }
    }
}
