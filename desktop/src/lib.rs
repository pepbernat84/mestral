//! Mestral per a Windows i Mac.
//!
//! L'app obre https://mestral.online en una finestra pròpia (la mateixa web:
//! s'actualitza sola en desplegar i funciona sense connexió gràcies a la
//! memòria cau de la web). El que hi afegeix:
//!  - inici de sessió amb Google que no caduca (google.rs);
//!  - els enllaços a altres webs s'obren al navegador del sistema; la finestra
//!    no surt mai de mestral.online.

mod google;

use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

/// Adreça de Mestral. En proves es pot canviar en compilar (MESTRAL_URL).
fn app_url() -> url::Url {
    let raw = option_env!("MESTRAL_URL").unwrap_or("https://mestral.online");
    url::Url::parse(raw).expect("MESTRAL_URL no és una adreça vàlida")
}

fn same_origin(a: &url::Url, b: &url::Url) -> bool {
    a.scheme() == b.scheme() && a.host_str() == b.host_str() && a.port_or_known_default() == b.port_or_known_default()
}

/**
 * Pot navegar la finestra cap aquí? Mestral, i també el que la web fa servir
 * per si mateixa: fitxers `blob:` creats per la mateixa web (descàrregues de
 * còpies i exportacions) i `about:blank`/`about:srcdoc`.
 */
fn stays_in_window(url: &url::Url, home: &url::Url) -> bool {
    match url.scheme() {
        "about" => true,
        // blob:https://mestral.online/uuid → l'origen és el de dins
        "blob" => url::Url::parse(url.path()).map(|inner| same_origin(&inner, home)).unwrap_or(false),
        _ => same_origin(url, home),
    }
}

/// Enllaços que es poden obrir fora de l'app (mai fitxers locals ni programes).
fn is_openable_externally(url: &url::Url) -> bool {
    matches!(url.scheme(), "https" | "http" | "mailto")
}

#[tauri::command]
async fn google_sign_in(
    app: tauri::AppHandle,
    scopes: Vec<String>,
    login_hint: Option<String>,
) -> Result<google::AccessToken, String> {
    let opener = app.clone();
    let result = google::sign_in(scopes, login_hint, move |url| {
        opener
            .opener()
            .open_url(url, None::<&str>)
            .map_err(|e| format!("No s'ha pogut obrir el navegador: {e}"))
    })
    .await;
    // Torna Mestral al davant (el docent era al navegador)
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    result
}

#[tauri::command]
async fn google_access_token() -> Result<google::AccessToken, String> {
    google::access_token().await
}

#[tauri::command]
async fn google_sign_out() -> Result<(), String> {
    google::sign_out().await;
    Ok(())
}

#[tauri::command]
fn open_external(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let parsed = url::Url::parse(&url).map_err(|_| "Adreça no vàlida".to_string())?;
    if !is_openable_externally(&parsed) {
        return Err("Aquest tipus d'enllaç no es pot obrir".into());
    }
    app.opener().open_url(parsed.as_str(), None::<&str>).map_err(|e| e.to_string())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            google_sign_in,
            google_access_token,
            google_sign_out,
            open_external
        ])
        .setup(|app| {
            let home = app_url();
            let mut config = app
                .config()
                .app
                .windows
                .iter()
                .find(|w| w.label == "main")
                .cloned()
                .expect("falta la finestra principal a tauri.conf.json");
            config.url = WebviewUrl::External(home.clone());
            let handle = app.handle().clone();
            let allowed = home.clone();
            WebviewWindowBuilder::from_config(app.handle(), &config)?
                // La finestra només navega dins Mestral; qualsevol altra adreça va al navegador
                .on_navigation(move |url| {
                    if stays_in_window(url, &allowed) {
                        return true;
                    }
                    if is_openable_externally(url) {
                        let _ = handle.opener().open_url(url.as_str(), None::<&str>);
                    }
                    false
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error en arrencar Mestral");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_mestral_stays_in_the_window() {
        let home = url::Url::parse("https://mestral.online").unwrap();
        assert!(same_origin(&url::Url::parse("https://mestral.online/?picker=1").unwrap(), &home));
        assert!(!same_origin(&url::Url::parse("https://mestral.online.evil.com/").unwrap(), &home));
        assert!(!same_origin(&url::Url::parse("http://mestral.online/").unwrap(), &home));
        assert!(!same_origin(&url::Url::parse("https://accounts.google.com/").unwrap(), &home));
    }

    #[test]
    fn downloads_and_blank_pages_stay_in_the_window() {
        let home = url::Url::parse("https://mestral.online").unwrap();
        let ok = |s: &str| stays_in_window(&url::Url::parse(s).unwrap(), &home);
        assert!(ok("blob:https://mestral.online/5b1c6c1e-1111-2222-3333-444455556666"));
        assert!(ok("about:blank") && ok("about:srcdoc"));
        assert!(ok("https://mestral.online/administradors.html"));
        assert!(!ok("blob:https://evil.example/5b1c6c1e"));
        assert!(!ok("data:text/html,<h1>hola</h1>"));
        assert!(!ok("https://example.com/"));
    }

    #[test]
    fn external_links_only_web_and_mail() {
        let ok = |s: &str| is_openable_externally(&url::Url::parse(s).unwrap());
        assert!(ok("https://ko-fi.com/mestral") && ok("mailto:algu@educaib.eu"));
        assert!(!ok("file:///C:/Windows/System32/cmd.exe") && !ok("ms-settings:privacy"));
    }
}
