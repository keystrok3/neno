#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .build(),
        )
        .setup(|app| {
            // tauri-plugin-sql resolves `sqlite:bible.db` relative to AppConfig.
            // Keep the bundled database in the same directory so this also
            // works on Linux, where AppConfig and AppData are different paths.
            let app_config_dir = app
                .path()
                .app_config_dir()
                .expect("Could not find app config dir");

            std::fs::create_dir_all(&app_config_dir)
                .expect("Could not create app config dir");

            let db_dest = app_config_dir.join("bible.db");

            let resource_path = app
                .path()
                .resource_dir()
                .expect("Could not find resource dir")
                .join("resources")
                .join("bible.db");

            let bundled = std::fs::read(&resource_path).expect("Could not read bundled bible.db");
            let installed = std::fs::read(&db_dest).unwrap_or_default();
            if installed != bundled {
                std::fs::write(&db_dest, bundled).expect("Could not update bible.db");
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
