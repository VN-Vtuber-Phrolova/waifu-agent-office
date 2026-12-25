#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

#[tauri::command]
async fn office_snapshot() -> Result<String, ()> {
    tauri::async_runtime::spawn_blocking(|| {
        use std::process::Command;
        let node = std::path::PathBuf::from(std::env::var_os("ProgramFiles").ok_or(())?)
            .join("nodejs/node.exe");
        let mut command = Command::new(node);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }
        let output = command
            .env_remove("NODE_OPTIONS")
            .args(["--input-type=module", "--eval", concat!(
                include_str!("../../scripts/live-office.mjs"),
                "\nconsole.log(JSON.stringify(await readOffice()))"
            )])
            .output()
            .map_err(|_| ())?;
        if !output.status.success() {
            return Err(());
        }
        String::from_utf8(output.stdout).map_err(|_| ())
    })
    .await
    .map_err(|_| ())?
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![office_snapshot])
        .run(tauri::generate_context!())
        .expect("failed to launch the office");
}
