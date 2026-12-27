//! Tray icon, close-to-tray and the single window. See `docs/plans/desktop-tray-lifecycle.md`.

use std::fs;
use std::path::PathBuf;
use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Manager, Webview, Window, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

const NAME: &str = "Waifu Agent Office";
const WINDOW: &str = "main";
const TRAY: &str = "main";
const NOTICE: &str = "The office keeps running in the tray. Click its icon to open it again.\n\n\
                      Right-click the icon and choose Quit to stop it.";

/// Visibility is left out on purpose: an app quit from the tray is hidden, and restoring that
/// would start the next one without a window.
pub fn saved_state() -> StateFlags {
    StateFlags::POSITION | StateFlags::SIZE | StateFlags::MAXIMIZED
}

#[derive(Debug, PartialEq)]
enum Close {
    Quit,
    Explain,
    Hide,
}

/// Without a tray there is nothing to explain or click, so closing quits.
/// Do not ask Windows where the icon is (`TrayIcon::rect`) to decide this: that call can stall the
/// close. If Windows is slow to add the icon, launching the app again still shows the window.
fn on_close(has_tray: bool, explained: bool) -> Close {
    match (has_tray, explained) {
        (false, _) => Close::Quit,
        (true, false) => Close::Explain,
        (true, true) => Close::Hide,
    }
}

/// A missing tray icon is not fatal: the office still works, and closing it quits.
///
/// `tauri.conf.json` creates the window hidden, and it is shown only here. A window that is on
/// screen while WebView2 starts can be closed before `on_window_event` hears about it.
pub fn setup(app: &App) {
    if let Err(error) = add_tray(app) {
        eprintln!("tray icon unavailable, closing the window will quit: {error}");
    }
    on_launch(app.handle(), &std::env::args().collect::<Vec<_>>());
}

/// Runs in the first copy, for its own launch and for every later one.
/// The installer launches the app with `--quit` to close it before replacing its files.
pub fn on_launch(app: &AppHandle, args: &[String]) {
    if wants_quit(args) {
        app.exit(0);
    } else {
        show(app);
    }
}

fn wants_quit(args: &[String]) -> bool {
    args.iter().skip(1).any(|arg| arg == "--quit")
}

fn add_tray(app: &App) -> tauri::Result<()> {
    let open = MenuItemBuilder::with_id("open", "Open").build(app)?;
    let quit = MenuItemBuilder::with_id("quit", "Quit").build(app)?;
    let menu = MenuBuilder::new(app).item(&open).separator().item(&quit).build()?;
    let mut tray = TrayIconBuilder::with_id(TRAY)
        .tooltip(NAME)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

fn show(app: &AppHandle) {
    let Some(window) = app.get_webview_window(WINDOW) else { return };
    let page: &Webview = window.as_ref();
    let shown = page
        .show()
        .and_then(|()| window.show())
        .and_then(|()| window.unminimize())
        .and_then(|()| window.set_focus());
    if let Err(error) = shown {
        eprintln!("cannot show the office window: {error}");
    }
}

fn hide(app: &AppHandle) {
    // An app in the tray is often ended by a Windows shutdown, which never reaches Quit.
    if let Err(error) = app.save_window_state(saved_state()) {
        eprintln!("cannot save the window position: {error}");
    }
    let Some(window) = app.get_webview_window(WINDOW) else { return };
    // Hiding only the window leaves the page "visible" to WebView2, and its animations running.
    let page: &Webview = window.as_ref();
    if let Err(error) = window.hide().and_then(|()| page.hide()) {
        eprintln!("cannot hide the office window: {error}");
    }
}

fn notice_file(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_config_dir().ok()?.join("tray-notice-shown"))
}

fn remember_notice(app: &AppHandle) {
    let Some(file) = notice_file(app) else { return };
    let saved = file.parent().map_or(Ok(()), fs::create_dir_all).and_then(|()| fs::write(&file, ""));
    if let Err(error) = saved {
        eprintln!("the tray notice will appear again: {error}");
    }
}

pub fn on_window_event(window: &Window, event: &WindowEvent) {
    let WindowEvent::CloseRequested { api, .. } = event else { return };
    let app = window.app_handle();
    let explained = notice_file(app).is_some_and(|file| file.exists());
    match on_close(app.tray_by_id(TRAY).is_some(), explained) {
        Close::Quit => {}
        Close::Hide => {
            api.prevent_close();
            hide(app);
        }
        Close::Explain => {
            api.prevent_close();
            let app = app.clone();
            window
                .dialog()
                .message(NOTICE)
                .title(NAME)
                .kind(MessageDialogKind::Info)
                .parent(window)
                .show(move |_| {
                    remember_notice(&app);
                    // The answer comes on another thread. Saving the window state from there can
                    // deadlock with a move or resize event, which takes the same lock.
                    let handle = app.clone();
                    if let Err(error) = app.run_on_main_thread(move || hide(&handle)) {
                        eprintln!("cannot hide the office window: {error}");
                    }
                });
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn closing_never_strands_a_hidden_window() {
        assert_eq!(on_close(false, false), Close::Quit);
        assert_eq!(on_close(false, true), Close::Quit);
        assert_eq!(on_close(true, false), Close::Explain);
        assert_eq!(on_close(true, true), Close::Hide);
    }

    #[test]
    fn only_the_exact_option_quits() {
        let args = |rest: &[&str]| [&["office.exe"], rest].concat().iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert!(wants_quit(&args(&["--quit"])));
        assert!(!wants_quit(&args(&[])));
        assert!(!wants_quit(&args(&["--quit-later"])));
        assert!(!wants_quit(&["--quit".to_string()]), "the program path is not an option");
        assert!(!wants_quit(&[]));
    }

    #[test]
    fn a_window_quit_while_hidden_opens_visible() {
        assert!(!saved_state().contains(StateFlags::VISIBLE));
        assert!(saved_state().contains(StateFlags::POSITION | StateFlags::SIZE | StateFlags::MAXIMIZED));
    }
}
