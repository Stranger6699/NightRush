//! Read only NightRush storage keys from a private, in-memory LevelDB copy.
use rusty_leveldb::{in_memory, DB};
use std::collections::BTreeMap;
use std::fs::{self, OpenOptions};
use std::io::{self, Read};
use std::path::Path;

const MEMORY_DB: &str = ".nightrush-legacy-memory";
const MAX_BYTES: u64 = 32 * 1024 * 1024;
const PROFILE: &str = "nightrush.v1";

#[derive(Clone, Copy)]
enum Source {
    Electron,
    Stable,
}

impl Source {
    fn path(self) -> &'static [&'static str] {
        match self {
            Self::Electron => &["NightRush", "Local Storage", "leveldb"],
            Self::Stable => &[
                "com.nightrush.game",
                "EBWebView",
                "Default",
                "Local Storage",
                "leveldb",
            ],
        }
    }

    fn origin(self) -> &'static str {
        match self {
            Self::Electron => "file://",
            Self::Stable => "https://tauri.localhost",
        }
    }
}

fn db_file(name: &str) -> bool {
    let number = name
        .strip_prefix("MANIFEST-")
        .or_else(|| name.strip_suffix(".log"))
        .or_else(|| name.strip_suffix(".ldb"));
    name == "CURRENT"
        || number.is_some_and(|n| !n.is_empty() && n.bytes().all(|c| c.is_ascii_digit()))
}

fn is_link(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        // Also reject junctions and other reparse points.
        meta.file_attributes() & 0x400 != 0
    }
    #[cfg(not(windows))]
    {
        meta.is_symlink()
    }
}

fn snapshot(app_data: &Path, source: Source) -> Option<DB> {
    if !app_data.is_absolute() || is_link(&app_data.symlink_metadata().ok()?) {
        return None;
    }
    let mut dir = app_data.to_owned();
    for component in source.path() {
        dir.push(component);
        let meta = dir.symlink_metadata().ok()?;
        if !meta.is_dir() || is_link(&meta) {
            return None;
        }
    }

    // LevelDB needs writable files for recovery. Only its memory Env ever sees
    // a DB open, a lock, or a write. The original may still be in use.
    let mut options = in_memory();
    options.create_if_missing = false;
    let mut remaining = MAX_BYTES;
    for (index, entry) in fs::read_dir(dir).ok()?.enumerate() {
        if index >= 256 {
            return None;
        }
        let entry = entry.ok()?;
        let name = entry.file_name();
        if !name.to_str().is_some_and(db_file) {
            continue;
        }
        let meta = entry.metadata().ok()?;
        if !meta.is_file() || is_link(&meta) {
            return None;
        }
        remaining = remaining.checked_sub(meta.len())?;
        let mut open = OpenOptions::new();
        open.read(true);
        #[cfg(windows)]
        {
            use std::os::windows::fs::OpenOptionsExt;
            open.custom_flags(0x0020_0000); // FILE_FLAG_OPEN_REPARSE_POINT
        }
        let file = open.open(entry.path()).ok()?;
        let mut copy = options
            .env
            .open_writable_file(&Path::new(MEMORY_DB).join(name))
            .ok()?;
        if io::copy(&mut file.take(meta.len() + 1), &mut copy).ok()? != meta.len() {
            return None;
        }
    }
    DB::open(MEMORY_DB, options).ok()
}

fn decode(value: &[u8]) -> Option<String> {
    // Chromium prefixes DOM strings with the representation used for storage.
    if value.len() > 1024 * 1024 {
        return None;
    }
    match value.split_first()? {
        (1, bytes) => Some(bytes.iter().copied().map(char::from).collect()),
        (0, bytes) => {
            let (pairs, []) = bytes.as_chunks::<2>() else {
                return None;
            };
            let units = pairs.iter().copied().map(u16::from_le_bytes);
            char::decode_utf16(units).collect::<Result<_, _>>().ok()
        }
        _ => None,
    }
}

fn read_saves(app_data: &Path, source: Source) -> Option<BTreeMap<String, String>> {
    let mut db = snapshot(app_data, source)?;
    let mut saves = BTreeMap::new();
    for suffix in ["", ".ghost.0", ".ghost.1", ".ghost.2", ".ghost.3"] {
        let key = format!("{PROFILE}{suffix}");
        let raw_key = format!("_{}\0\x01{key}", source.origin());
        if let Some(value) = db.get(raw_key.as_bytes()).and_then(|raw| decode(&raw)) {
            saves.insert(key, value);
        }
    }
    saves.contains_key(PROFILE).then_some(saves)
}

#[tauri::command]
pub async fn legacy_saves(stable: bool) -> Option<BTreeMap<String, String>> {
    // The frontend checks the WebView profile before requesting Electron.
    // A stable upgrade already sees its own localStorage at the same origin.
    let (root, source) = if stable {
        if env!("CARGO_PKG_VERSION_PRE").is_empty() {
            return None;
        }
        ("LOCALAPPDATA", Source::Stable)
    } else {
        ("APPDATA", Source::Electron)
    };
    tauri::async_runtime::spawn_blocking(move || {
        read_saves(Path::new(&std::env::var_os(root)?), source)
    })
    .await
    .ok()
    .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn chromium_encodings() {
        assert_eq!(decode(b"\x01caf\xe9").as_deref(), Some("café"));
        let mut wide = vec![0];
        wide.extend("夜行者🌙".encode_utf16().flat_map(u16::to_le_bytes));
        assert_eq!(decode(&wide).as_deref(), Some("夜行者🌙"));
        assert_eq!(decode(b"\x00\x12"), None);
        assert_eq!(decode(b"\x00\x00\xd8"), None);
        assert_eq!(decode(b"\x02unknown"), None);
        assert_eq!(decode(&vec![1; 1024 * 1024 + 1]), None);
    }

    #[test]
    fn reads_only_live_game_keys_without_writing_to_electron() {
        verify_storage(Source::Electron)
    }

    #[test]
    fn candidates_can_copy_v11_without_touching_the_stable_webview() {
        verify_storage(Source::Stable)
    }

    fn verify_storage(source: Source) {
        let root = tempdir().unwrap();
        let dir = root.path().join(source.path().join("/"));
        fs::create_dir_all(&dir).unwrap();
        let mut options = in_memory();
        options.compressor = 1; // Snappy, used by Chromium in compacted tables.
        let memory = Path::new(MEMORY_DB);
        {
            let mut db = DB::open(memory, options.clone()).unwrap();
            let prefix = match source {
                Source::Electron => "_file://\0\x01nightrush.v1",
                Source::Stable => "_https://tauri.localhost\0\x01nightrush.v1",
            };
            let key = prefix.as_bytes();
            db.put(key, b"\x01old").unwrap();
            db.put(format!("{prefix}.ghost.0").as_bytes(), b"\x01lap")
                .unwrap();
            let deleted = format!("{prefix}.ghost.1");
            db.put(deleted.as_bytes(), b"\x01stale").unwrap();
            db.compact_range(b"_", b"z").unwrap();
            db.put(key, b"\x01new").unwrap();
            db.delete(deleted.as_bytes()).unwrap();
            db.put(format!("{prefix}.ghost.4").as_bytes(), b"\x01skip")
                .unwrap();
            db.put(b"_https://example.com\0\x01nightrush.v1", b"\x01skip")
                .unwrap();
            db.flush().unwrap();
        }
        let mut expected = BTreeMap::new();
        for name in options.env.children(memory).unwrap() {
            if db_file(name.to_str().unwrap()) {
                let mut file = options
                    .env
                    .open_sequential_file(&memory.join(&name))
                    .unwrap();
                let mut data = Vec::new();
                file.read_to_end(&mut data).unwrap();
                fs::write(dir.join(&name), &data).unwrap();
                expected.insert(name, data);
            }
        }
        let saves = read_saves(root.path(), source).unwrap();
        assert_eq!(saves.len(), 2);
        assert_eq!(saves[PROFILE], "new");
        assert_eq!(saves["nightrush.v1.ghost.0"], "lap");
        assert_eq!(fs::read_dir(&dir).unwrap().count(), expected.len());
        for (name, data) in expected {
            assert_eq!(fs::read(dir.join(name)).unwrap(), data);
        }
        let huge = fs::File::create(dir.join("000777.ldb")).unwrap();
        huge.set_len(MAX_BYTES + 1).unwrap();
        assert!(read_saves(root.path(), source).is_none());
    }
}
