//! Inici de sessió amb Google a l'app d'escriptori.
//!
//! PER QUÈ: a la web, Google només dona testimonis d'una hora i no els pot
//! renovar sense un clic del docent. Una app instal·lada pot fer servir el
//! flux d'«app d'escriptori» de Google: s'obre el navegador del sistema, el
//! docent tria el compte, Google torna a 127.0.0.1 (un port lliure que obre
//! l'app un moment) i l'app rep un testimoni de renovació. Aquest es desa al
//! magatzem segur del sistema (Gestor de credencials de Windows, Clauer de
//! macOS) i serveix per treure testimonis nous en silenci: s'entra un cop.
//!
//! Es fa servir PKCE (RFC 7636) i un `state` aleatori. El client OAuth és de
//! tipus «App d'escriptori» del mateix projecte de Google Cloud que la web,
//! perquè els fitxers de Drive (permís drive.file) es vegin des de tots dos.
//! El «secret» d'aquest tipus de client no és secret (Google ho diu així per a
//! apps instal·lades), però no el posam al repositori: es dona en compilar.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const REVOKE_URL: &str = "https://oauth2.googleapis.com/revoke";
const KEYRING_SERVICE: &str = "online.mestral.desktop";
const KEYRING_USER: &str = "google-refresh-token";
/// Temps per triar el compte al navegador abans de donar-ho per cancel·lat.
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(5 * 60);

/// Errors que la web reconeix pel codi (la resta es mostren tal qual).
pub const NO_SESSION: &str = "NO_SESSION";
pub const SESSION_EXPIRED: &str = "SESSION_EXPIRED";

#[derive(Debug, Serialize, Clone)]
pub struct AccessToken {
    pub access_token: String,
    pub expires_in: u64,
}

#[derive(Debug, Deserialize)]
struct TokenResponse {
    access_token: Option<String>,
    expires_in: Option<u64>,
    refresh_token: Option<String>,
    error: Option<String>,
    error_description: Option<String>,
}

pub struct ClientConfig {
    pub client_id: String,
    pub client_secret: String,
}

/// Client de Google d'escriptori, posat en compilar.
pub fn client_config() -> Result<ClientConfig, String> {
    match (
        option_env!("MESTRAL_GOOGLE_DESKTOP_CLIENT_ID"),
        option_env!("MESTRAL_GOOGLE_DESKTOP_CLIENT_SECRET"),
    ) {
        (Some(id), Some(secret)) if !id.trim().is_empty() && !secret.trim().is_empty() => Ok(ClientConfig {
            client_id: id.trim().to_string(),
            client_secret: secret.trim().to_string(),
        }),
        _ => Err(
            "Aquesta compilació de l'app no té el client de Google d'escriptori (vegeu DESKTOP.md). \
             Mentrestant, fes servir el mode local o la web."
                .to_string(),
        ),
    }
}

// ---------------------------------------------------------------------------
// Peces pures (amb proves)
// ---------------------------------------------------------------------------

pub fn random_token(bytes: usize) -> String {
    let mut buf = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut buf);
    URL_SAFE_NO_PAD.encode(buf)
}

/// code_challenge = BASE64URL(SHA256(code_verifier)) (RFC 7636, S256).
pub fn pkce_challenge(verifier: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}

pub fn build_auth_url(
    client_id: &str,
    redirect_uri: &str,
    scopes: &[String],
    state: &str,
    challenge: &str,
    login_hint: Option<&str>,
) -> String {
    let mut url = url::Url::parse(AUTH_URL).expect("URL fixa vàlida");
    {
        let mut q = url.query_pairs_mut();
        q.append_pair("client_id", client_id)
            .append_pair("redirect_uri", redirect_uri)
            .append_pair("response_type", "code")
            .append_pair("scope", &scopes.join(" "))
            .append_pair("state", state)
            .append_pair("code_challenge", challenge)
            .append_pair("code_challenge_method", "S256")
            // offline + consent: Google només dona el testimoni de renovació així
            .append_pair("access_type", "offline")
            .append_pair("prompt", "select_account consent");
        if let Some(hint) = login_hint.filter(|h| !h.trim().is_empty()) {
            q.append_pair("login_hint", hint.trim());
        }
    }
    url.into()
}

#[derive(Debug, PartialEq)]
pub enum Callback {
    /// Google ha tornat amb el codi.
    Code(String),
    /// Google ha tornat amb un error (p. ex. «access_denied»).
    Denied(String),
    /// Una altra petició al port (favicon...): s'ignora.
    Other,
}

/// Interpreta la primera línia de la petició HTTP que arriba a 127.0.0.1.
pub fn parse_callback(request_line: &str, expected_state: &str) -> Callback {
    let mut parts = request_line.split_whitespace();
    if parts.next() != Some("GET") {
        return Callback::Other;
    }
    let target = match parts.next() {
        Some(t) => t,
        None => return Callback::Other,
    };
    let url = match url::Url::parse(&format!("http://127.0.0.1{target}")) {
        Ok(u) => u,
        Err(_) => return Callback::Other,
    };
    if url.path() != "/" {
        return Callback::Other;
    }
    let mut code = None;
    let mut state = None;
    let mut error = None;
    for (k, v) in url.query_pairs() {
        match k.as_ref() {
            "code" => code = Some(v.into_owned()),
            "state" => state = Some(v.into_owned()),
            "error" => error = Some(v.into_owned()),
            _ => {}
        }
    }
    // Una resposta amb un altre `state` no és nostra (una altra pestanya, un atac)
    if state.as_deref() != Some(expected_state) {
        return Callback::Other;
    }
    match (code, error) {
        (_, Some(e)) => Callback::Denied(e),
        (Some(c), None) if !c.is_empty() => Callback::Code(c),
        _ => Callback::Other,
    }
}

/// Missatge per al docent a partir de l'error que torna Google.
pub fn explain_denied(error: &str) -> String {
    match error {
        "access_denied" => "Has cancel·lat l'inici de sessió amb Google (o el compte no hi ha donat permís).".into(),
        "admin_policy_enforced" | "org_internal" => format!(
            "El teu centre no permet aquesta app amb el compte de Google ({error}). \
             L'administrador l'ha d'autoritzar: vegeu mestral.online/administradors.html"
        ),
        other => format!("Google no ha permès iniciar la sessió ({other})."),
    }
}

fn page(title: &str, body: &str) -> String {
    format!(
        "<!doctype html><html lang=\"ca\"><head><meta charset=\"utf-8\"><title>{title}</title>\
         <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"></head>\
         <body style=\"font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;color:#0f172a;\
         display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0\">\
         <div style=\"max-width:420px;text-align:center;padding:32px;background:#fff;border:1px solid #e2e8f0;border-radius:24px\">\
         <h1 style=\"font-size:20px;margin:0 0 8px\">{title}</h1><p style=\"font-size:14px;color:#475569;margin:0\">{body}</p>\
         </div></body></html>"
    )
}

// ---------------------------------------------------------------------------
// Flux complet
// ---------------------------------------------------------------------------

fn keyring_entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER).map_err(|e| format!("Magatzem segur no disponible: {e}"))
}

fn store_refresh_token(token: &str) -> Result<(), String> {
    keyring_entry()?
        .set_password(token)
        .map_err(|e| format!("No s'ha pogut desar la sessió al magatzem segur del sistema: {e}"))
}

fn load_refresh_token() -> Option<String> {
    keyring_entry().ok()?.get_password().ok()
}

fn delete_refresh_token() {
    if let Ok(entry) = keyring_entry() {
        let _ = entry.delete_credential();
    }
}

async fn post_token(form: &[(&str, &str)]) -> Result<TokenResponse, String> {
    let res = reqwest::Client::new()
        .post(TOKEN_URL)
        .form(form)
        .timeout(Duration::from_secs(30))
        .send()
        .await
        .map_err(|e| format!("No s'ha pogut contactar amb Google. Comprova la connexió a internet. ({e})"))?;
    res.json::<TokenResponse>()
        .await
        .map_err(|e| format!("Resposta de Google inesperada: {e}"))
}

/// Llegeix una connexió a 127.0.0.1, hi respon i diu què duia.
async fn handle_connection(mut stream: tokio::net::TcpStream, state: &str) -> Callback {
    let mut buf = vec![0u8; 8192];
    // Una connexió que no envia res (el navegador n'obre per avançat) es tanca sola
    let n = tokio::time::timeout(Duration::from_secs(10), stream.read(&mut buf))
        .await
        .unwrap_or(Ok(0))
        .unwrap_or(0);
    let request = String::from_utf8_lossy(&buf[..n]);
    let first_line = request.lines().next().unwrap_or("");
    let result = parse_callback(first_line, state);
    let html = match &result {
        Callback::Code(_) => page("Sessió iniciada", "Ja pots tancar aquesta pestanya i tornar a Mestral."),
        Callback::Denied(e) => page("No s'ha iniciat la sessió", &explain_denied(e)),
        Callback::Other => String::new(),
    };
    let response = if html.is_empty() {
        "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".to_string()
    } else {
        format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\n\
             Cache-Control: no-store\r\nConnection: close\r\n\r\n{}",
            html.len(),
            html
        )
    };
    let _ = stream.write_all(response.as_bytes()).await;
    let _ = stream.shutdown().await;
    result
}

/// Espera que Google torni a 127.0.0.1 amb el codi. Cada connexió s'atén a
/// part: una connexió buida (el navegador n'obre per avançat) no fa esperar la bona.
async fn wait_for_code(listener: TcpListener, state: &str) -> Result<String, String> {
    let (tx, mut rx) = tokio::sync::mpsc::channel::<Callback>(8);
    let state = state.to_string();
    loop {
        tokio::select! {
            accepted = listener.accept() => {
                let (stream, _) = accepted.map_err(|e| format!("Error esperant la resposta de Google: {e}"))?;
                let tx = tx.clone();
                let state = state.clone();
                tokio::spawn(async move {
                    let _ = tx.send(handle_connection(stream, &state).await).await;
                });
            }
            Some(result) = rx.recv() => match result {
                Callback::Code(code) => return Ok(code),
                Callback::Denied(e) => return Err(explain_denied(&e)),
                Callback::Other => {}
            },
        }
    }
}

/// Inici de sessió explícit: obre el navegador del sistema perquè el docent triï el compte.
pub async fn sign_in(
    scopes: Vec<String>,
    login_hint: Option<String>,
    open_browser: impl FnOnce(&str) -> Result<(), String>,
) -> Result<AccessToken, String> {
    let client = client_config()?;
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("No s'ha pogut obrir el port local per a Google: {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect_uri = format!("http://127.0.0.1:{port}");
    let verifier = random_token(48);
    let state = random_token(24);
    let url = build_auth_url(
        &client.client_id,
        &redirect_uri,
        &scopes,
        &state,
        &pkce_challenge(&verifier),
        login_hint.as_deref(),
    );
    open_browser(&url)?;

    let code = tokio::time::timeout(SIGN_IN_TIMEOUT, wait_for_code(listener, &state))
        .await
        .map_err(|_| "No s'ha completat l'inici de sessió al navegador. Torna-ho a provar.".to_string())??;

    let res = post_token(&[
        ("code", code.as_str()),
        ("client_id", client.client_id.as_str()),
        ("client_secret", client.client_secret.as_str()),
        ("redirect_uri", redirect_uri.as_str()),
        ("grant_type", "authorization_code"),
        ("code_verifier", verifier.as_str()),
    ])
    .await?;
    if let Some(err) = res.error {
        return Err(format!(
            "Google no ha donat accés ({err}{}).",
            res.error_description.map(|d| format!(": {d}")).unwrap_or_default()
        ));
    }
    let access_token = res.access_token.ok_or("Google no ha retornat cap testimoni d'accés.")?;
    match res.refresh_token {
        Some(rt) => store_refresh_token(&rt)?,
        // Sense testimoni de renovació la sessió funciona una hora; la propera vegada es tornarà a demanar
        None => delete_refresh_token(),
    }
    Ok(AccessToken { access_token, expires_in: res.expires_in.unwrap_or(3600) })
}

/// Testimoni nou a partir del de renovació desat (sense finestres).
pub async fn access_token() -> Result<AccessToken, String> {
    let client = client_config()?;
    let refresh = load_refresh_token().ok_or(NO_SESSION)?;
    let res = post_token(&[
        ("client_id", client.client_id.as_str()),
        ("client_secret", client.client_secret.as_str()),
        ("refresh_token", refresh.as_str()),
        ("grant_type", "refresh_token"),
    ])
    .await?;
    if let Some(err) = res.error {
        if err == "invalid_grant" {
            // Revocat (canvi de contrasenya, permís retirat, 6 mesos sense ús): cal tornar a entrar
            delete_refresh_token();
            return Err(SESSION_EXPIRED.into());
        }
        return Err(format!("Google no ha renovat la sessió ({err})."));
    }
    let access_token = res.access_token.ok_or("Google no ha retornat cap testimoni d'accés.")?;
    Ok(AccessToken { access_token, expires_in: res.expires_in.unwrap_or(3600) })
}

/// Tanca la sessió: revoca el permís a Google i l'esborra del magatzem segur.
pub async fn sign_out() {
    if let Some(refresh) = load_refresh_token() {
        let _ = reqwest::Client::new()
            .post(REVOKE_URL)
            .form(&[("token", refresh.as_str())])
            .timeout(Duration::from_secs(10))
            .send()
            .await;
    }
    delete_refresh_token();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pkce_rfc7636_example() {
        // Exemple de l'apèndix B de l'RFC 7636
        assert_eq!(
            pkce_challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
        );
    }

    #[test]
    fn random_tokens_are_long_and_different() {
        let a = random_token(48);
        let b = random_token(48);
        assert!(a.len() >= 43 && a.len() <= 128, "PKCE: entre 43 i 128 caràcters");
        assert_ne!(a, b);
        assert!(a.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'));
    }

    #[test]
    fn auth_url_has_everything() {
        let url = build_auth_url(
            "123-abc.apps.googleusercontent.com",
            "http://127.0.0.1:5555",
            &["https://www.googleapis.com/auth/drive.file".into(), "openid".into()],
            "estat",
            "repte",
            Some("mestra@educaib.eu"),
        );
        let parsed = url::Url::parse(&url).unwrap();
        let q: std::collections::HashMap<_, _> = parsed.query_pairs().into_owned().collect();
        assert_eq!(q["redirect_uri"], "http://127.0.0.1:5555");
        assert_eq!(q["scope"], "https://www.googleapis.com/auth/drive.file openid");
        assert_eq!(q["code_challenge_method"], "S256");
        assert_eq!(q["access_type"], "offline");
        assert_eq!(q["login_hint"], "mestra@educaib.eu");
        assert_eq!(q["state"], "estat");
    }

    #[test]
    fn callback_parsing() {
        assert_eq!(parse_callback("GET /?state=s1&code=4%2Fabc HTTP/1.1", "s1"), Callback::Code("4/abc".into()));
        assert_eq!(parse_callback("GET /?error=access_denied&state=s1 HTTP/1.1", "s1"), Callback::Denied("access_denied".into()));
        // Un altre state, una altra ruta o una altra petició: s'ignoren
        assert_eq!(parse_callback("GET /?state=altre&code=x HTTP/1.1", "s1"), Callback::Other);
        assert_eq!(parse_callback("GET /favicon.ico HTTP/1.1", "s1"), Callback::Other);
        assert_eq!(parse_callback("POST /?state=s1&code=x HTTP/1.1", "s1"), Callback::Other);
        assert_eq!(parse_callback("", "s1"), Callback::Other);
    }

    #[tokio::test]
    async fn loopback_ignores_other_requests_and_returns_the_code() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let waiter = tokio::spawn(async move { wait_for_code(listener, "st").await });
        async fn get(port: u16, path: &str) -> String {
            let mut s = tokio::net::TcpStream::connect(("127.0.0.1", port)).await.unwrap();
            s.write_all(format!("GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n").as_bytes()).await.unwrap();
            let mut out = String::new();
            s.read_to_string(&mut out).await.unwrap();
            out
        }
        assert!(get(port, "/favicon.ico").await.starts_with("HTTP/1.1 404"));
        assert!(get(port, "/?state=un-altre&code=fals").await.starts_with("HTTP/1.1 404"));
        let page = get(port, "/?state=st&code=4%2Fbo").await;
        assert!(page.starts_with("HTTP/1.1 200") && page.contains("tornar a Mestral"));
        assert_eq!(waiter.await.unwrap(), Ok("4/bo".to_string()));
    }

    #[tokio::test]
    async fn an_idle_connection_does_not_delay_the_code() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let waiter = tokio::spawn(async move { wait_for_code(listener, "st").await });
        // Connexió oberta per avançat que no envia res
        let _idle = tokio::net::TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        tokio::time::sleep(Duration::from_millis(50)).await;
        let started = std::time::Instant::now();
        let mut s = tokio::net::TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        s.write_all(b"GET /?state=st&code=rapid HTTP/1.1\r\n\r\n").await.unwrap();
        assert_eq!(waiter.await.unwrap(), Ok("rapid".to_string()));
        assert!(started.elapsed() < Duration::from_secs(2), "no ha d'esperar la connexió buida");
    }

    #[tokio::test]
    async fn loopback_reports_a_denied_sign_in() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let waiter = tokio::spawn(async move { wait_for_code(listener, "st").await });
        let mut s = tokio::net::TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        s.write_all(b"GET /?error=admin_policy_enforced&state=st HTTP/1.1\r\n\r\n").await.unwrap();
        let err = waiter.await.unwrap().unwrap_err();
        assert!(err.contains("administrador"));
    }

    #[test]
    fn denied_messages_mention_admin_when_blocked() {
        assert!(explain_denied("admin_policy_enforced").contains("administrador"));
        assert!(explain_denied("access_denied").contains("cancel·lat"));
    }
}
