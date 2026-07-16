//! Dev-only logging helpers. All output is gated behind `cfg!(debug_assertions)` so
//! release builds (`tauri build`) produce no terminal noise.

pub fn enabled() -> bool {
    cfg!(debug_assertions)
}

pub fn debug(scope: &str, message: &str) {
    if enabled() {
        eprintln!("[dataengutils:{scope}] {message}");
    }
}

pub fn info(scope: &str, message: &str) {
    if enabled() {
        eprintln!("[dataengutils:{scope}] {message}");
    }
}

pub fn warn(scope: &str, message: &str) {
    if enabled() {
        eprintln!("[dataengutils:{scope}] WARN: {message}");
    }
}

pub fn error(scope: &str, message: &str) {
    if enabled() {
        eprintln!("[dataengutils:{scope}] ERROR: {message}");
    }
}

/// Log a command failure and return the message for `Err(...)`.
#[allow(dead_code)]
pub fn command_err(scope: &str, context: &str, err: impl std::fmt::Display) -> String {
    let msg = format!("{context}: {err}");
    error(scope, &msg);
    msg
}

/// Receives log lines from the frontend WebView and prints them to stderr (dev only).
#[tauri::command]
pub fn dev_log_frontend(scope: String, level: String, message: String, detail: Option<String>) {
    if !enabled() {
        return;
    }
    let detail_suffix = detail
        .filter(|d| !d.is_empty())
        .map(|d| format!(" | {d}"))
        .unwrap_or_default();
    match level.as_str() {
        "error" => error(&scope, &format!("{message}{detail_suffix}")),
        "warn" => warn(&scope, &format!("{message}{detail_suffix}")),
        "info" => info(&scope, &format!("{message}{detail_suffix}")),
        _ => debug(&scope, &format!("{message}{detail_suffix}")),
    }
}
