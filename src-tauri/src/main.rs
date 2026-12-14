// Prevents an extra console window on Windows in release builds. Do not remove.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// TFLOW only serves the bundled static Next.js export; no commands, plugins or IPC.
fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running TFLOW");
}
