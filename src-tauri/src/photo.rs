use base64::{engine::general_purpose::STANDARD, Engine};
use std::{
    fs::{self, File},
    io::{Cursor, Write},
    os::windows::fs::MetadataExt,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::Manager;
use uuid::Uuid;
use windows_sys::Win32::Storage::FileSystem::FILE_ATTRIBUTE_REPARSE_POINT;

const PREFIX: &str = "data:image/png;base64,";
const MAX_URL_BYTES: usize = 32 * 1024 * 1024;

fn decode(data_url: &str) -> Option<Vec<u8>> {
    if data_url.len() > MAX_URL_BYTES {
        return None;
    }
    let bytes = STANDARD.decode(data_url.strip_prefix(PREFIX)?).ok()?;
    if !bytes.ends_with(b"\0\0\0\0IEND\xaeB\x60\x82") {
        return None;
    }
    let mut reader = png::Decoder::new(Cursor::new(&bytes)).read_info().ok()?;
    let info = reader.info();
    if info.width > 8192
        || info.height > 8192
        || info.width * info.height > 16_777_216
        || info.animation_control.is_some()
    {
        return None;
    }
    // Check the compressed pixels a row at a time. Keep the original canvas bytes.
    while reader.next_row().ok()?.is_some() {}
    reader.finish().ok()?;
    Some(bytes)
}

fn export(pictures: &Path, data_url: &str) -> Option<PathBuf> {
    let bytes = decode(data_url)?;
    let album = pictures.join("NightRush");
    fs::create_dir_all(&album).ok()?;
    let meta = album.symlink_metadata().ok()?;
    if !meta.is_dir() || meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
        return None;
    }
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()?
        .as_millis();
    let path = album.join(format!("NightRush-{stamp}-{}.png", Uuid::new_v4().simple()));
    let mut file = File::create_new(&path).ok()?;
    if file.write_all(&bytes).is_err() {
        drop(file);
        let _ = fs::remove_file(path);
        return None;
    }
    Some(path)
}

#[tauri::command]
pub async fn save_photo(app: tauri::AppHandle, png: String) -> Option<PathBuf> {
    let pictures = app.path().picture_dir().ok()?;
    tauri::async_runtime::spawn_blocking(move || export(&pictures, &png))
        .await
        .ok()
        .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &[u8] = include_bytes!("../icons/icon.png");

    fn url(bytes: &[u8]) -> String {
        format!("{PREFIX}{}", STANDARD.encode(bytes))
    }

    #[test]
    fn only_writes_complete_images_with_distinct_names() {
        let pictures = tempfile::tempdir().unwrap();
        let data = url(SAMPLE);
        let first = export(pictures.path(), &data).unwrap();
        let second = export(pictures.path(), &data).unwrap();
        assert_ne!(first, second);
        for photo in [first, second] {
            assert_eq!(photo.parent().unwrap(), pictures.path().join("NightRush"));
            assert_eq!(fs::read(photo).unwrap(), SAMPLE);
        }
    }

    #[test]
    fn invalid_input_does_not_create_an_album() {
        let pictures = tempfile::tempdir().unwrap();
        let mut corrupt = SAMPLE.to_vec();
        let mid = corrupt.len() / 2;
        corrupt[mid] ^= 0xff;
        let mut wide = Vec::new();
        png::Encoder::new(&mut wide, 8193, 1)
            .write_header()
            .unwrap()
            .write_image_data(&[0; 8193])
            .unwrap();
        for bad in [
            "../../file.png".to_string(),
            "data:image/png;base64,AAAA".to_string(),
            url(&SAMPLE[..SAMPLE.len() - 12]),
            url(&corrupt),
            url(&wide),
        ] {
            assert!(export(pictures.path(), &bad).is_none());
        }
        assert_eq!(fs::read_dir(pictures.path()).unwrap().count(), 0);
    }
}
