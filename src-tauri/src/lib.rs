mod commands;
mod dev_log;

use commands::compress::{gzip_compress, gzip_decompress};
use commands::parquet::{
    csv_to_parquet, inspect_avro, inspect_parquet, merge_csvs_to_parquet, parquet_to_csv,
    preview_csv_schema, preview_parquet_schema, validate_merge_schemas,
};
use dev_log::dev_log_frontend;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            dev_log_frontend,
            preview_csv_schema,
            preview_parquet_schema,
            inspect_parquet,
            inspect_avro,
            validate_merge_schemas,
            csv_to_parquet,
            parquet_to_csv,
            merge_csvs_to_parquet,
            gzip_compress,
            gzip_decompress,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
