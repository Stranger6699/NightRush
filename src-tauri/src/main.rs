#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod discovery;
mod lan_host;
mod legacy;
mod photo;
mod race_socket;

use tauri::{
    webview::NewWindowResponse, window::Color, App, Manager, PhysicalPosition, Theme, WebviewUrl,
    WebviewWindowBuilder,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};

const TITLE: &str = "极夜狂飙 · NIGHTRUSH";

fn game_page(url: &tauri::Url) -> bool {
    matches!(
        url.as_str(),
        "https://tauri.localhost/" | "https://tauri.localhost/index.html"
    )
}

fn window_size(work_width: f64, work_height: f64) -> (f64, f64) {
    let width = (work_width - 48.0)
        .min((work_height - 84.0) * 16.0 / 9.0)
        .clamp(320.0, 1600.0)
        .floor();
    (width, (width * 9.0 / 16.0).round())
}

fn open_game(app: &App) -> tauri::Result<()> {
    let screen = app
        .cursor_position()
        .and_then(|p| app.monitor_from_point(p.x, p.y))
        .ok()
        .flatten()
        .or_else(|| app.primary_monitor().ok().flatten());
    let (width, height) = screen.as_ref().map_or((1280.0, 720.0), |m| {
        let size = m.work_area().size.to_logical::<f64>(m.scale_factor());
        window_size(size.width, size.height)
    });

    let game = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
        .title(TITLE)
        .theme(Some(Theme::Dark))
        .background_color(Color(9, 11, 22, 255))
        .inner_size(width, height)
        .min_inner_size(width.min(840.0), height.min(500.0))
        .visible(false)
        .use_https_scheme(true)
        .devtools(cfg!(debug_assertions))
        .disable_drag_drop_handler()
        .on_navigation(game_page)
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .build()?;

    if let Some(monitor) = screen {
        let area = monitor.work_area();
        let outer = game.outer_size()?;
        game.set_position(PhysicalPosition::new(
            area.position.x + area.size.width.saturating_sub(outer.width) as i32 / 2,
            area.position.y + area.size.height.saturating_sub(outer.height) as i32 / 2,
        ))?;
    }
    game.show()?;
    game.set_focus()
}

fn startup_error(error: tauri::Error) -> ! {
    let message = format!(
        "游戏窗口无法启动。请检查 Microsoft Edge WebView2 运行时是否已安装，或尝试修复该运行时。\n\nNightRush could not open. Install or repair the Microsoft Edge WebView2 Runtime.\n\n{error}"
    );
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<_>>();
    let title = wide(TITLE);
    let body = wide(&message);
    // A release build has no console, and the webview itself may be unavailable.
    // SAFETY: both NUL-terminated buffers live until the synchronous dialog returns.
    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            body.as_ptr(),
            title.as_ptr(),
            MB_OK | MB_ICONERROR,
        );
    }
    std::process::exit(1);
}

fn game_context() -> tauri::Context<tauri::Wry> {
    let mut context = tauri::generate_context!();
    // The WebView2 directory and single-instance mutex both use this ID.
    // Candidates of one minor version share a profile, separate from stable.
    let version = &context.package_info().version;
    if !version.pre.is_empty() {
        let suffix = format!(".rc{}{}", version.major, version.minor);
        context.config_mut().identifier.push_str(&suffix);
    }
    context
}

fn main() {
    let result = tauri::Builder::default()
        .manage(race_socket::Connection::default())
        .manage(lan_host::Host::default())
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(game) = app.get_webview_window("main") {
                let _ = game.unminimize();
                let _ = game.set_focus();
            }
        }))
        .invoke_handler(tauri::generate_handler![
            photo::save_photo,
            legacy::legacy_saves,
            discovery::race_discover,
            lan_host::race_host,
            lan_host::race_host_send,
            lan_host::race_host_stop,
            race_socket::race_open,
            race_socket::race_send,
            race_socket::race_close
        ])
        .setup(|app| {
            if let Err(error) = open_game(app) {
                startup_error(error);
            }
            Ok(())
        })
        .run(game_context());
    if let Err(error) = result {
        startup_error(error);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn desktop_version_and_profile_match_the_cargo_release_channel() {
        let context = game_context();
        assert_eq!(
            context.package_info().version.to_string(),
            env!("CARGO_PKG_VERSION")
        );
        let expected = if env!("CARGO_PKG_VERSION_PRE").is_empty() {
            "com.nightrush.game"
        } else {
            concat!(
                "com.nightrush.game.rc",
                env!("CARGO_PKG_VERSION_MAJOR"),
                env!("CARGO_PKG_VERSION_MINOR")
            )
        };
        assert_eq!(context.config().identifier, expected);
    }

    #[test]
    fn only_the_bundled_entry_can_navigate_or_reload() {
        for (url, allowed) in [
            ("https://tauri.localhost/", true),
            ("https://tauri.localhost/index.html", true),
            ("http://tauri.localhost/", false),
            ("https://tauri.localhost/other.html", false),
            ("https://tauri.localhost.example.com/", false),
            ("file:///C:/windows/", false),
            ("data:text/html,test", false),
        ] {
            assert_eq!(game_page(&url.parse().unwrap()), allowed);
        }
    }

    #[test]
    fn start_in_a_centerable_widescreen_window() {
        assert_eq!(window_size(3840.0, 2160.0), (1600.0, 900.0));
        assert_eq!(window_size(1280.0, 660.0), (1024.0, 576.0));
        assert_eq!(window_size(800.0, 1200.0), (752.0, 423.0));
    }
}
