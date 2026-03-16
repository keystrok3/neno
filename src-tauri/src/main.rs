#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .build(),
        )
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("Could not find app data dir");

            // Create the app data directory if it doesn't exist
            std::fs::create_dir_all(&app_data_dir)
                .expect("Could not create app data dir");

            let db_dest = app_data_dir.join("bible.db");

            if !db_dest.exists() {
                // In dev mode, resolve from the src-tauri/resources folder directly
                let resource_path = app
                    .path()
                    .resource_dir()
                    .expect("Could not find resource dir")
                    .join("resources")
                    .join("bible.db");

                std::fs::copy(&resource_path, &db_dest)
                    .expect("Could not copy bible.db");
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}