#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use reqwest::header::{HeaderMap, HeaderName, HeaderValue, SET_COOKIE};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use url::Url;

const ASIK_ORIGIN: &str = "https://sehatindonesiaku.kemkes.go.id";
const FORM_ORIGIN: &str = "https://form.kemkes.go.id";
const CHROME_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CookieEntry {
    name: String,
    value: String,
    domain: String,
    path: String,
    secure: bool,
    http_only: bool,
    expires: Option<i64>,
}

struct AppState {
    http: reqwest::Client,
    cookies: Arc<Mutex<HashMap<String, HashMap<String, CookieEntry>>>>,
    cookie_file: PathBuf,
    is_running: Arc<AtomicBool>,
    is_quitting: Arc<AtomicBool>,
    tray_hint_shown: Arc<AtomicBool>,
    tray: Mutex<Option<TrayIcon>>,
}

impl AppState {
    fn save_cookies_to_disk(&self) {
        let guard = match self.cookies.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        let now = now_ms();
        let mut out: HashMap<String, Vec<CookieEntry>> = HashMap::new();
        for (host, map) in guard.iter() {
            let list: Vec<CookieEntry> = map
                .values()
                .filter(|c| c.expires.map(|e| e >= now).unwrap_or(true))
                .cloned()
                .collect();
            if !list.is_empty() {
                out.insert(host.clone(), list);
            }
        }
        if let Some(parent) = self.cookie_file.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if let Ok(json) = serde_json::to_string_pretty(&out) {
            let _ = fs::write(&self.cookie_file, json);
        }
    }

    fn host_from_url(url_str: &str) -> String {
        Url::parse(url_str)
            .ok()
            .and_then(|u| u.host_str().map(|h| h.to_lowercase()))
            .unwrap_or_else(|| "sehatindonesiaku.kemkes.go.id".to_string())
    }

    fn get_cookies_for_url(&self, url_str: &str) -> Vec<CookieEntry> {
        let host = Self::host_from_url(url_str);
        let now = now_ms();
        let mut guard = match self.cookies.lock() {
            Ok(g) => g,
            Err(_) => return Vec::new(),
        };
        let mut matched: HashMap<String, CookieEntry> = HashMap::new();
        for (jar_host, map) in guard.iter_mut() {
            let clean = jar_host.trim_start_matches('.');
            if host == clean || host.ends_with(&format!(".{clean}")) {
                map.retain(|_, c| c.expires.map(|e| e >= now).unwrap_or(true));
                for (name, entry) in map.iter() {
                    matched.insert(name.clone(), entry.clone());
                }
            }
        }
        matched.into_values().collect()
    }

    fn build_cookie_header(&self, url_str: &str) -> String {
        let list = self.get_cookies_for_url(url_str);
        list.into_iter()
            .map(|c| format!("{}={}", c.name, c.value))
            .collect::<Vec<_>>()
            .join("; ")
    }

    fn set_cookie_entry(
        &self,
        url_str: &str,
        name: &str,
        value: &str,
        domain: Option<&str>,
        path: Option<&str>,
        secure: bool,
        http_only: bool,
        expires: Option<i64>,
        delete: bool,
    ) {
        let host = domain
            .map(|d| d.trim().trim_start_matches('.').to_lowercase())
            .filter(|d| !d.is_empty())
            .unwrap_or_else(|| Self::host_from_url(url_str));

        {
            let mut guard = match self.cookies.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            let map = guard.entry(host.clone()).or_default();
            if delete || value.is_empty() {
                map.remove(name);
            } else {
                map.insert(
                    name.to_string(),
                    CookieEntry {
                        name: name.to_string(),
                        value: value.to_string(),
                        domain: host,
                        path: path.unwrap_or("/").to_string(),
                        secure,
                        http_only,
                        expires,
                    },
                );
            }
        }
        self.save_cookies_to_disk();
    }

    fn capture_set_cookies(&self, url_str: &str, raw_headers: &[String]) {
        if raw_headers.is_empty() {
            return;
        }
        let default_host = Self::host_from_url(url_str);
        const ATTR_NAMES: &[&str] = &[
            "path",
            "domain",
            "expires",
            "max-age",
            "samesite",
            "secure",
            "httponly",
            "priority",
            "partitioned",
        ];

        for raw in raw_headers {
            let parts: Vec<&str> = raw
                .split(';')
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .collect();
            if parts.is_empty() {
                continue;
            }
            let Some((name_raw, val_raw)) = parts[0].split_once('=') else {
                continue;
            };
            let name = name_raw.trim();
            let value = val_raw.trim();
            if name.is_empty() || ATTR_NAMES.contains(&name.to_lowercase().as_str()) {
                continue;
            }

            let mut domain = default_host.clone();
            let mut cookie_path = "/".to_string();
            let mut expires: Option<i64> = None;
            let mut max_age_zero = false;
            let mut http_only = false;
            let mut secure = true;

            for attr in parts.iter().skip(1) {
                let (k_raw, v_raw) = match attr.split_once('=') {
                    Some((k, v)) => (k, v),
                    None => (*attr, ""),
                };
                let k = k_raw.trim().to_lowercase();
                let v = v_raw.trim();
                match k.as_str() {
                    "domain" if !v.is_empty() => {
                        let cand = v.trim_start_matches('.').to_lowercase();
                        if !cand.is_empty()
                            && (default_host == cand
                                || default_host.ends_with(&format!(".{cand}")))
                        {
                            domain = cand;
                        }
                    }
                    "path" if !v.is_empty() => {
                        cookie_path = v.to_string();
                    }
                    "httponly" => http_only = true,
                    "secure" => secure = true,
                    "max-age" => {
                        if let Ok(sec) = v.parse::<i64>() {
                            if sec <= 0 {
                                max_age_zero = true;
                            } else {
                                expires = Some(now_ms() + sec * 1000);
                            }
                        }
                    }
                    "expires" if !v.is_empty() => {
                        let parsed = chrono::DateTime::parse_from_rfc2822(v)
                            .or_else(|_| chrono::DateTime::parse_from_rfc3339(v));
                        if let Ok(dt) = parsed {
                            let ts = dt.timestamp_millis();
                            if ts <= now_ms() {
                                max_age_zero = true;
                            } else {
                                expires = Some(ts);
                            }
                        }
                    }
                    _ => {}
                }
            }

            self.set_cookie_entry(
                url_str,
                name,
                value,
                Some(&domain),
                Some(&cookie_path),
                secure,
                http_only,
                expires,
                max_age_zero || value.is_empty(),
            );
        }
    }
}

fn load_cookies_file(path: &PathBuf) -> HashMap<String, HashMap<String, CookieEntry>> {
    let mut jar: HashMap<String, HashMap<String, CookieEntry>> = HashMap::new();
    let Ok(raw) = fs::read_to_string(path) else {
        return jar;
    };
    let Ok(parsed) = serde_json::from_str::<HashMap<String, Vec<CookieEntry>>>(&raw) else {
        return jar;
    };
    let now = now_ms();
    for (host, list) in parsed {
        let mut map = HashMap::new();
        for c in list {
            if c.name.is_empty() {
                continue;
            }
            if c.expires.map(|e| e < now).unwrap_or(false) {
                continue;
            }
            map.insert(c.name.clone(), c);
        }
        if !map.is_empty() {
            jar.insert(host, map);
        }
    }
    jar
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct HttpRequestPayload {
    url: String,
    method: Option<String>,
    headers: Option<HashMap<String, String>>,
    body: Option<String>,
    body_base64: Option<String>,
    include_credentials: Option<bool>,
    redirect: Option<String>,
    timeout_ms: Option<u64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct HttpResponsePayload {
    ok: bool,
    status: u16,
    status_text: String,
    url: String,
    headers: HashMap<String, String>,
    body_base64: String,
}

#[tauri::command]
async fn enco_http_request(
    state: State<'_, AppState>,
    req: HttpRequestPayload,
) -> Result<HttpResponsePayload, String> {
    let mut current_url = req.url.clone();
    if !current_url.starts_with("http://") && !current_url.starts_with("https://") {
        return Err(format!("URL tidak valid: {current_url}"));
    }

    let mut current_method = req
        .method
        .as_deref()
        .unwrap_or("GET")
        .trim()
        .to_uppercase();
    let follow_redirects = req.redirect.as_deref().unwrap_or("follow") != "manual";
    let include_creds = req.include_credentials.unwrap_or(true);
    let timeout = Duration::from_millis(req.timeout_ms.unwrap_or(30_000).max(5_000));

    let mut current_body: Option<Vec<u8>> = if current_method != "GET" && current_method != "HEAD" {
        if let Some(b64) = &req.body_base64 {
            Some(
                B64.decode(b64)
                    .map_err(|e| format!("Decode bodyBase64 gagal: {e}"))?,
            )
        } else {
            req.body.as_ref().map(|s| s.as_bytes().to_vec())
        }
    } else {
        None
    };

    let mut custom_headers = req.headers.unwrap_or_default();

    for _hop in 0..10 {
        let mut hdrs = HeaderMap::new();
        for (k, v) in &custom_headers {
            if let (Ok(hn), Ok(hv)) = (
                HeaderName::from_bytes(k.as_bytes()),
                HeaderValue::from_str(v),
            ) {
                hdrs.insert(hn, hv);
            }
        }

        let has_header = |target: &str| -> bool {
            custom_headers
                .keys()
                .any(|k| k.eq_ignore_ascii_case(target))
        };

        if !has_header("User-Agent") {
            hdrs.insert("User-Agent", HeaderValue::from_static(CHROME_UA));
        }
        if !has_header("Accept-Language") {
            hdrs.insert(
                "Accept-Language",
                HeaderValue::from_static("id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7"),
            );
        }

        let is_asik = current_url.starts_with(&format!("{ASIK_ORIGIN}/"));
        let is_form = current_url.starts_with(&format!("{FORM_ORIGIN}/"));
        if is_asik || is_form {
            if !has_header("Origin") {
                hdrs.insert("Origin", HeaderValue::from_static(ASIK_ORIGIN));
            }
            if !has_header("Referer") {
                let ref_val = if is_asik {
                    "https://sehatindonesiaku.kemkes.go.id/ckg-pelayanan"
                } else {
                    "https://sehatindonesiaku.kemkes.go.id/"
                };
                hdrs.insert("Referer", HeaderValue::from_static(ref_val));
            }
            if !has_header("Sec-Fetch-Site") {
                hdrs.insert(
                    "Sec-Fetch-Site",
                    HeaderValue::from_static(if is_asik { "same-origin" } else { "same-site" }),
                );
            }
            if !has_header("Sec-Fetch-Mode") {
                hdrs.insert("Sec-Fetch-Mode", HeaderValue::from_static("cors"));
            }
            if !has_header("Sec-Fetch-Dest") {
                hdrs.insert("Sec-Fetch-Dest", HeaderValue::from_static("empty"));
            }
        }

        if include_creds && !has_header("Cookie") {
            let cookie_str = state.build_cookie_header(&current_url);
            if !cookie_str.is_empty() {
                if let Ok(hv) = HeaderValue::from_str(&cookie_str) {
                    hdrs.insert("Cookie", hv);
                }
            }
        }

        let method = reqwest::Method::from_bytes(current_method.as_bytes())
            .map_err(|e| format!("HTTP method tidak valid: {e}"))?;
        let mut builder = state.http.request(method, &current_url).headers(hdrs).timeout(timeout);
        if let Some(ref b) = current_body {
            builder = builder.body(b.clone());
        }

        let mut res = builder
            .send()
            .await
            .map_err(|e| format!("Gagal terhubung ke {current_url}: {e}"))?;

        let set_cookies: Vec<String> = res
            .headers()
            .get_all(SET_COOKIE)
            .iter()
            .filter_map(|v| v.to_str().ok().map(|s| s.to_string()))
            .collect();
        if !set_cookies.is_empty() {
            state.capture_set_cookies(&current_url, &set_cookies);
        }

        let status = res.status();
        if follow_redirects && status.is_redirection() {
            if let Some(loc) = res.headers().get("location").and_then(|v| v.to_str().ok()) {
                if let Ok(base) = Url::parse(&current_url) {
                    if let Ok(next_url) = base.join(loc) {
                        if base.origin() != next_url.origin() {
                            custom_headers.retain(|k, _| {
                                !k.eq_ignore_ascii_case("authorization")
                                    && !k.eq_ignore_ascii_case("cookie")
                                    && !k.eq_ignore_ascii_case("proxy-authorization")
                                    && !k.eq_ignore_ascii_case("apikey")
                            });
                        }
                        current_url = next_url.to_string();
                        if status.as_u16() == 301 || status.as_u16() == 302 || status.as_u16() == 303 {
                            current_method = "GET".to_string();
                            current_body = None;
                        }
                        continue;
                    }
                }
            }
        }

        let mut out_headers = HashMap::new();
        for (k, v) in res.headers().iter() {
            let key = k.as_str().to_lowercase();
            if key == "set-cookie" {
                continue;
            }
            if let Ok(val) = v.to_str() {
                out_headers.insert(key, val.to_string());
            }
        }

        let final_url = res.url().to_string();
        let status_code = status.as_u16();
        let status_text = status.canonical_reason().unwrap_or("").to_string();
        const MAX_RESP_BYTES: u64 = 50 * 1024 * 1024;
        if res.content_length().unwrap_or(0) > MAX_RESP_BYTES {
            return Err("Ukuran respons server melebihi batas maksimum (50 MB).".to_string());
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = res
            .chunk()
            .await
            .map_err(|e| format!("Gagal membaca respons: {e}"))?
        {
            if (bytes.len() as u64) + (chunk.len() as u64) > MAX_RESP_BYTES {
                return Err("Ukuran respons server melebihi batas maksimum (50 MB).".to_string());
            }
            bytes.extend_from_slice(&chunk);
        }

        return Ok(HttpResponsePayload {
            ok: status.is_success(),
            status: status_code,
            status_text,
            url: final_url,
            headers: out_headers,
            body_base64: B64.encode(&bytes),
        });
    }

    Err(format!("Terlalu banyak redirect ke {current_url}"))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CookieDetails {
    url: Option<String>,
    name: Option<String>,
    value: Option<String>,
    domain: Option<String>,
    path: Option<String>,
    secure: Option<bool>,
    http_only: Option<bool>,
}

#[tauri::command]
fn enco_cookies_get_all(
    state: State<'_, AppState>,
    details: Option<CookieDetails>,
) -> Vec<CookieEntry> {
    let d = details.unwrap_or(CookieDetails {
        url: None,
        name: None,
        value: None,
        domain: None,
        path: None,
        secure: None,
        http_only: None,
    });
    let url = d.url.unwrap_or_else(|| format!("{ASIK_ORIGIN}/"));
    let list = state.get_cookies_for_url(&url);
    if let Some(target_name) = d.name {
        list.into_iter().filter(|c| c.name == target_name).collect()
    } else {
        list
    }
}

#[tauri::command]
fn enco_cookies_set(
    state: State<'_, AppState>,
    details: CookieDetails,
) -> Option<serde_json::Value> {
    let name = details.name.unwrap_or_default();
    if name.is_empty() {
        return None;
    }
    let url = details.url.unwrap_or_else(|| format!("{ASIK_ORIGIN}/"));
    let value = details.value.unwrap_or_default();
    let path = details.path.unwrap_or_else(|| "/".to_string());
    state.set_cookie_entry(
        &url,
        &name,
        &value,
        details.domain.as_deref(),
        Some(&path),
        details.secure.unwrap_or(true),
        details.http_only.unwrap_or(false),
        None,
        false,
    );
    Some(serde_json::json!({ "name": name, "value": value, "path": path }))
}

#[tauri::command]
fn enco_cookies_remove(
    state: State<'_, AppState>,
    details: CookieDetails,
) -> Option<serde_json::Value> {
    let name = details.name.unwrap_or_default();
    if name.is_empty() {
        return None;
    }
    let url = details.url.unwrap_or_else(|| format!("{ASIK_ORIGIN}/"));
    state.set_cookie_entry(
        &url,
        &name,
        "",
        details.domain.as_deref(),
        None,
        true,
        false,
        None,
        true,
    );
    Some(serde_json::json!({ "url": url, "name": name }))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveFilePayload {
    file_name: Option<String>,
    base64_data: Option<String>,
}

#[tauri::command]
async fn enco_save_file(
    app: AppHandle,
    payload: SaveFilePayload,
) -> Result<serde_json::Value, String> {
    let raw_name = payload
        .file_name
        .unwrap_or_else(|| "ENCO_Export.xlsx".to_string());
    let safe_name: String = raw_name
        .chars()
        .map(|c| {
            if matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') {
                '_'
            } else {
                c
            }
        })
        .collect();
    let bytes = B64
        .decode(payload.base64_data.unwrap_or_default())
        .map_err(|e| format!("Data file tidak valid: {e}"))?;

    let mut builder = app.dialog().file().set_title("Simpan File ENCO").set_file_name(&safe_name);
    if let Ok(dl_dir) = app.path().download_dir() {
        builder = builder.set_directory(dl_dir);
    }
    if safe_name.to_lowercase().ends_with(".xlsx") {
        builder = builder
            .add_filter("Excel Workbook (*.xlsx)", &["xlsx"])
            .add_filter("Semua File", &["*"]);
    } else {
        builder = builder.add_filter("Semua File", &["*"]);
    }

    let picked = builder.blocking_save_file();
    let Some(file_path) = picked else {
        return Ok(serde_json::json!({ "saved": false, "canceled": true }));
    };

    let path_buf = file_path
        .into_path()
        .map_err(|e| format!("Path tidak didukung: {e}"))?;
    fs::write(&path_buf, bytes).map_err(|e| format!("Gagal menulis file: {e}"))?;
    Ok(serde_json::json!({ "saved": true, "filePath": path_buf.to_string_lossy() }))
}

#[tauri::command]
fn enco_open_external(app: AppHandle, url: String) -> bool {
    if url.starts_with("http://") || url.starts_with("https://") {
        app.opener().open_url(url, None::<&str>).is_ok()
    } else {
        false
    }
}

fn detect_windows_os_label() -> String {
    static OS_CACHE: OnceLock<String> = OnceLock::new();
    OS_CACHE
        .get_or_init(|| {
            if cfg!(target_os = "windows") {
                if let Ok(out) = std::process::Command::new("cmd").args(["/C", "ver"]).output() {
                    let s = String::from_utf8_lossy(&out.stdout);
                    if let Some(start) = s.find("10.0.") {
                        let rest = &s[start + 5..];
                        let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
                        if let Ok(build) = digits.parse::<u32>() {
                            if build >= 22000 {
                                return "Windows 11".to_string();
                            }
                            return "Windows 10".to_string();
                        }
                    }
                }
                "Windows".to_string()
            } else {
                std::env::consts::OS.to_string()
            }
        })
        .clone()
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfoPayload {
    version: String,
    user_data: String,
    platform: String,
    hostname: String,
    os_label: String,
    device_name: String,
    hwid: String,
    runtime: String,
}

#[tauri::command]
fn enco_app_info(app: AppHandle, state: State<'_, AppState>) -> AppInfoPayload {
    let host = std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "Windows-PC".to_string())
        .trim()
        .to_string();
    let os_label = detect_windows_os_label();
    let user_data = state
        .cookie_file
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let raw_seed = format!(
        "{}|{}|{}|{}",
        host,
        std::env::consts::OS,
        std::env::consts::ARCH,
        user_data
    );
    let mut hasher = Sha256::new();
    hasher.update(raw_seed.as_bytes());
    let digest = hasher.finalize();
    let hex: String = digest.iter().take(10).map(|b| format!("{b:02X}")).collect();

    AppInfoPayload {
        version: app.package_info().version.to_string(),
        user_data,
        platform: std::env::consts::OS.to_string(),
        hostname: host.clone(),
        os_label: os_label.clone(),
        device_name: format!("{host} ({os_label}) · ENCO Desktop"),
        hwid: format!("WIN-{hex}"),
        runtime: "tauri-rust".to_string(),
    }
}

fn show_native_notification(app: &AppHandle, title: &str, body: &str) {
    let _ = app
        .notification()
        .builder()
        .title(title)
        .body(body)
        .show();
}

fn focus_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

fn hide_to_tray(app: &AppHandle, state: &AppState, reason: Option<&str>) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
    let already_shown = state.tray_hint_shown.swap(true, Ordering::SeqCst);
    if !already_shown || reason.is_some() {
        let msg = reason.unwrap_or(
            "Aplikasi diminimize ke System Tray agar proses tetap berjalan lancar. Klik ikon ENCO di pojok kanan bawah untuk membuka kembali.",
        );
        show_native_notification(app, "ENCO Desktop Aktif di Background", msg);
    }
}

#[tauri::command]
fn enco_window_hide_to_tray(app: AppHandle, state: State<'_, AppState>) -> bool {
    hide_to_tray(&app, &state, None);
    true
}

#[tauri::command]
fn enco_window_close(app: AppHandle, state: State<'_, AppState>) -> bool {
    if state.is_running.load(Ordering::SeqCst) {
        hide_to_tray(
            &app,
            &state,
            Some("Otomasi masih berjalan. Jendela disembunyikan ke System Tray (klik kanan ikon tray untuk Keluar)."),
        );
        return false;
    }
    state.is_quitting.store(true, Ordering::SeqCst);
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.close();
    }
    true
}

#[tauri::command]
fn enco_window_force_close(app: AppHandle, state: State<'_, AppState>) -> bool {
    state.is_quitting.store(true, Ordering::SeqCst);
    app.exit(0);
    true
}

#[tauri::command]
fn enco_set_running_state(state: State<'_, AppState>, running: bool) -> bool {
    state.is_running.store(running, Ordering::SeqCst);
    if let Ok(guard) = state.tray.lock() {
        if let Some(ref tray) = *guard {
            let tip = if running {
                "ENCO Desktop — Sedang Menjalankan Otomasi..."
            } else {
                "ENCO Desktop — Entry CKG Otomatis"
            };
            let _ = tray.set_tooltip(Some(tip));
        }
    }
    running
}

#[derive(Debug, Deserialize)]
struct NotificationPayload {
    title: Option<String>,
    message: Option<String>,
    body: Option<String>,
}

#[tauri::command]
fn enco_show_notification(app: AppHandle, payload: NotificationPayload) -> bool {
    let title = payload
        .title
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "ENCO Desktop".to_string());
    let body = payload.message.or(payload.body).unwrap_or_default();
    show_native_notification(&app, &title, &body);
    true
}

const DESKTOP_R2_UPDATE_URL: &str = "https://github.com/oziepuskesmas/encosiap/releases/latest/download/desktop-latest.json";

fn parse_semver_parts(v: &str) -> Vec<u32> {
    v.trim()
        .trim_start_matches('v')
        .split('.')
        .map(|s| {
            let digits: String = s.chars().take_while(|c| c.is_ascii_digit()).collect();
            digits.parse::<u32>().unwrap_or(0)
        })
        .collect()
}

fn is_newer_semver(remote: &str, local: &str) -> bool {
    let r = parse_semver_parts(remote);
    let l = parse_semver_parts(local);
    let len = r.len().max(l.len());
    for i in 0..len {
        let rv = *r.get(i).unwrap_or(&0);
        let lv = *l.get(i).unwrap_or(&0);
        if rv > lv {
            return true;
        }
        if rv < lv {
            return false;
        }
    }
    false
}

fn local_desktop_build() -> u64 {
    if let Some(env_val) = option_env!("ENCO_DESKTOP_BUILD") {
        if let Ok(parsed) = env_val.trim().parse::<u64>() {
            if parsed > 0 {
                return parsed;
            }
        }
    }
    serde_json::from_str::<serde_json::Value>(include_str!("../../build-meta.json"))
        .ok()
        .and_then(|v| v.get("build").and_then(|b| b.as_u64()))
        .unwrap_or(1)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopUpdateCheckResult {
    has_update: bool,
    local_version: String,
    remote_version: String,
    local_build: u64,
    remote_build: u64,
    exe_url: String,
    sha256: String,
    changelog: Vec<String>,
}

#[tauri::command]
async fn enco_check_desktop_update(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DesktopUpdateCheckResult, String> {
    let local_version = app.package_info().version.to_string();
    let local_build = local_desktop_build();
    let bust_url = format!("{DESKTOP_R2_UPDATE_URL}?t={}", now_ms());
    let res = state
        .http
        .get(&bust_url)
        .header("Cache-Control", "no-store, no-cache")
        .timeout(Duration::from_millis(8000))
        .send()
        .await
        .map_err(|e| format!("Gagal cek update: {e}"))?;

    if !res.status().is_success() {
        return Ok(DesktopUpdateCheckResult {
            has_update: false,
            local_version,
            remote_version: String::new(),
            local_build,
            remote_build: 0,
            exe_url: String::new(),
            sha256: String::new(),
            changelog: Vec::new(),
        });
    }

    let body_text = res
        .text()
        .await
        .map_err(|e| format!("Gagal membaca metadata update: {e}"))?;
    let json: serde_json::Value = serde_json::from_str(&body_text)
        .map_err(|e| format!("Format metadata update tidak valid: {e}"))?;

    let remote_version = json
        .get("version")
        .or_else(|| json.get("versionName"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let remote_build = json
        .get("build")
        .or_else(|| json.get("versionCode"))
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let exe_url = json
        .get("exeUrl")
        .or_else(|| json.get("url"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let sha256 = json
        .get("sha256")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_lowercase();

    let changelog: Vec<String> = match json.get("changelog") {
        Some(serde_json::Value::Array(arr)) => arr
            .iter()
            .filter_map(|v| v.as_str().map(|s| s.trim().to_string()))
            .filter(|s| !s.is_empty())
            .collect(),
        Some(serde_json::Value::String(s)) => s
            .split(['\n', ';'])
            .map(|x| x.trim().to_string())
            .filter(|x| !x.is_empty())
            .collect(),
        _ => Vec::new(),
    };

    let valid_url = exe_url.starts_with("https://") || exe_url.starts_with("http://127.0.0.1");
    let same_semver = !remote_version.is_empty()
        && parse_semver_parts(&remote_version) == parse_semver_parts(&local_version);
    let has_update = valid_url
        && !remote_version.is_empty()
        && (is_newer_semver(&remote_version, &local_version)
            || (same_semver && remote_build > local_build));

    Ok(DesktopUpdateCheckResult {
        has_update,
        local_version,
        remote_version,
        local_build,
        remote_build,
        exe_url,
        sha256,
        changelog,
    })
}

#[tauri::command]
async fn enco_download_and_apply_update(
    app: AppHandle,
    state: State<'_, AppState>,
    exe_url: String,
    expected_sha256: Option<String>,
) -> Result<bool, String> {
    let parsed_update_url = Url::parse(&exe_url).map_err(|_| "URL update tidak valid".to_string())?;
    let upd_host = parsed_update_url.host_str().unwrap_or("");
    let upd_allowed = (parsed_update_url.scheme() == "https"
        && (upd_host.eq_ignore_ascii_case("apk.tokozie.web.id")
            || upd_host.eq_ignore_ascii_case("apk.enco.web.id")
            || upd_host.eq_ignore_ascii_case("github.com")
            || upd_host.eq_ignore_ascii_case("objects.githubusercontent.com")
            || upd_host.eq_ignore_ascii_case("release-assets.githubusercontent.com")))
        || (parsed_update_url.scheme() == "http" && upd_host == "127.0.0.1");
    if !upd_allowed {
        return Err("Host URL update tidak diizinkan".to_string());
    }

    let mut res = state
        .http
        .get(&exe_url)
        .timeout(Duration::from_secs(180))
        .send()
        .await
        .map_err(|e| format!("Gagal mengunduh pembaruan: {e}"))?;

    if !res.status().is_success() {
        return Err(format!("Server update mengembalikan status {}", res.status()));
    }

    let total = res.content_length().unwrap_or(0);
    let mut downloaded: u64 = 0;
    let mut buf: Vec<u8> = if total > 0 {
        Vec::with_capacity(total as usize)
    } else {
        Vec::new()
    };
    let mut hasher = Sha256::new();
    let mut last_pct: i32 = -1;

    const MAX_UPDATE_BYTES: u64 = 250 * 1024 * 1024;
    while let Some(chunk) = res
        .chunk()
        .await
        .map_err(|e| format!("Unduhan terputus: {e}"))?
    {
        downloaded += chunk.len() as u64;
        if downloaded > MAX_UPDATE_BYTES {
            return Err("Ukuran file update melebihi batas maksimum.".to_string());
        }
        hasher.update(&chunk);
        buf.extend_from_slice(&chunk);
        let pct = if total > 0 {
            ((downloaded * 100) / total).min(100) as i32
        } else {
            -1
        };
        if pct != last_pct {
            last_pct = pct;
            let _ = app.emit(
                "enco://update-progress",
                serde_json::json!({
                    "downloaded": downloaded,
                    "total": total,
                    "pct": pct
                }),
            );
        }
    }

    if let Some(exp) = expected_sha256.filter(|s| !s.trim().is_empty()) {
        let actual_hex: String = hasher
            .finalize()
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        if actual_hex != exp.trim().to_lowercase() {
            return Err("Verifikasi SHA-256 file update gagal (file korup).".to_string());
        }
    }

    let temp_dir = std::env::temp_dir();
    let is_setup_installer = exe_url.to_lowercase().contains("setup");
    let temp_file_name = if is_setup_installer {
        "ENCO-Desktop-Setup-update.exe"
    } else {
        "ENCO-Desktop-update.exe"
    };
    let temp_exe = temp_dir.join(temp_file_name);
    fs::write(&temp_exe, &buf).map_err(|e| format!("Gagal menyimpan file update: {e}"))?;

    let current_exe =
        std::env::current_exe().map_err(|e| format!("Gagal membaca lokasi aplikasi: {e}"))?;
    let pid = std::process::id();

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let ps_script = temp_dir.join("enco-apply-update.ps1");
        let cur_str = current_exe.to_string_lossy().replace('\'', "''");
        let tmp_str = temp_exe.to_string_lossy().replace('\'', "''");
        let apply_block = if is_setup_installer {
            format!(
                "Start-Process -FilePath '{tmp_str}' -ArgumentList '/S' -Wait\r\n\
                 Remove-Item -LiteralPath '{tmp_str}' -Force -ErrorAction SilentlyContinue\r\n\
                 Start-Process -FilePath '{cur_str}'\r\n"
            )
        } else {
            format!(
                "Copy-Item -LiteralPath '{tmp_str}' -Destination '{cur_str}' -Force\r\n\
                 Remove-Item -LiteralPath '{tmp_str}' -Force -ErrorAction SilentlyContinue\r\n\
                 Start-Process -FilePath '{cur_str}'\r\n"
            )
        };
        let script_body = format!(
            "$pidToWait = {pid}\r\n\
             for ($i = 0; $i -lt 40; $i++) {{\r\n\
               if (-not (Get-Process -Id $pidToWait -ErrorAction SilentlyContinue)) {{ break }}\r\n\
               Start-Sleep -Milliseconds 250\r\n\
             }}\r\n\
             {apply_block}\
             Remove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue\r\n"
        );
        fs::write(&ps_script, script_body)
            .map_err(|e| format!("Gagal menyiapkan skrip updater: {e}"))?;

        std::process::Command::new("powershell")
            .args([
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-WindowStyle",
                "Hidden",
                "-File",
                &ps_script.to_string_lossy(),
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Gagal menjalankan updater: {e}"))?;
    }

    state.is_quitting.store(true, Ordering::SeqCst);
    app.exit(0);
    Ok(true)
}

fn main() {
    let http = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_millis(3000))
        .gzip(true)
        .deflate(true)
        .build()
        .expect("Gagal membuat HTTP client Rust");

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focus_main_window(app);
        }))
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| PathBuf::from("."));
            let cookie_file = data_dir.join("asik-cookies.json");
            let initial_cookies = load_cookies_file(&cookie_file);

            let open_item = MenuItem::with_id(app, "tray_open", "Buka / Fokuskan ENCO Desktop", true, None::<&str>)?;
            let hide_item = MenuItem::with_id(app, "tray_hide", "Sembunyikan ke System Tray", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "tray_quit", "Keluar Aplikasi", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &hide_item, &sep, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("ENCO Desktop — Entry CKG Otomatis")
                .on_menu_event(|app_handle, event| match event.id.as_ref() {
                    "tray_open" => focus_main_window(app_handle),
                    "tray_hide" => {
                        if let Some(win) = app_handle.get_webview_window("main") {
                            let _ = win.hide();
                        }
                    }
                    "tray_quit" => {
                        let st = app_handle.state::<AppState>();
                        st.is_quitting.store(true, Ordering::SeqCst);
                        app_handle.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        focus_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let tray = tray_builder.build(app)?;

            app.manage(AppState {
                http,
                cookies: Arc::new(Mutex::new(initial_cookies)),
                cookie_file,
                is_running: Arc::new(AtomicBool::new(false)),
                is_quitting: Arc::new(AtomicBool::new(false)),
                tray_hint_shown: Arc::new(AtomicBool::new(false)),
                tray: Mutex::new(Some(tray)),
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let app_handle = window.app_handle();
                let st = app_handle.state::<AppState>();
                if !st.is_quitting.load(Ordering::SeqCst) && st.is_running.load(Ordering::SeqCst) {
                    api.prevent_close();
                    hide_to_tray(
                        app_handle,
                        &st,
                        Some("Otomasi CKG masih berjalan di background. Aplikasi dipindahkan ke System Tray."),
                    );
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            enco_http_request,
            enco_cookies_get_all,
            enco_cookies_set,
            enco_cookies_remove,
            enco_save_file,
            enco_open_external,
            enco_app_info,
            enco_window_hide_to_tray,
            enco_window_close,
            enco_window_force_close,
            enco_set_running_state,
            enco_show_notification,
            enco_check_desktop_update,
            enco_download_and_apply_update,
        ])
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan ENCO Desktop");
}
