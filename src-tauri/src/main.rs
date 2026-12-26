#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

mod office;

#[tauri::command]
async fn office_snapshot() -> Result<String, ()> {
    tauri::async_runtime::spawn_blocking(office::read_office).await.map_err(|_| ())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![office_snapshot])
        .run(tauri::generate_context!())
        .expect("failed to launch the office");
}
