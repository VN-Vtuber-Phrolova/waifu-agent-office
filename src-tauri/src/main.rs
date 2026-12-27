#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

mod lifecycle;
mod office;

#[tauri::command]
async fn office_snapshot() -> Result<String, ()> {
    tauri::async_runtime::spawn_blocking(office::read_office).await.map_err(|_| ())
}

fn main() {
    tauri::Builder::default()
        // Must stay first: a second launch hands over here before anything else starts.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| lifecycle::on_launch(app, &args)))
        .plugin(tauri_plugin_window_state::Builder::new().with_state_flags(lifecycle::saved_state()).build())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![office_snapshot])
        .setup(|app| {
            lifecycle::setup(app);
            Ok(())
        })
        .on_window_event(lifecycle::on_window_event)
        .run(tauri::generate_context!())
        .expect("failed to launch the office");
}
