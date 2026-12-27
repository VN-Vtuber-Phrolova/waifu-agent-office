#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

mod chat;
mod lifecycle;
mod office;

use serde_json::Value;

#[tauri::command]
async fn office_snapshot() -> Result<String, ()> {
    tauri::async_runtime::spawn_blocking(office::read_office).await.map_err(|_| ())
}

/// Sends the user's own message to one agent (ADR-015). The page can name a session and a text, nothing else.
#[tauri::command]
async fn chat_send(session: String, text: String) -> Result<Value, ()> {
    tauri::async_runtime::spawn_blocking(move || chat::send_message(&session, &text)).await.map_err(|_| ())
}

#[tauri::command]
async fn chat_read(session: String) -> Result<Value, ()> {
    tauri::async_runtime::spawn_blocking(move || chat::read_messages(&session)).await.map_err(|_| ())
}

fn main() {
    tauri::Builder::default()
        // Must stay first: a second launch hands over here before anything else starts.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| lifecycle::on_launch(app, &args)))
        .plugin(tauri_plugin_window_state::Builder::new().with_state_flags(lifecycle::saved_state()).build())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![office_snapshot, chat_send, chat_read])
        .setup(|app| {
            lifecycle::setup(app);
            Ok(())
        })
        .on_window_event(lifecycle::on_window_event)
        .run(tauri::generate_context!())
        .expect("failed to launch the office");
}
