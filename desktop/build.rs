fn main() {
    // El client de Google d'escriptori es posa en compilar (vegeu DESKTOP.md):
    // si canvia, cal recompilar.
    println!("cargo:rerun-if-env-changed=MESTRAL_GOOGLE_DESKTOP_CLIENT_ID");
    println!("cargo:rerun-if-env-changed=MESTRAL_GOOGLE_DESKTOP_CLIENT_SECRET");
    println!("cargo:rerun-if-env-changed=MESTRAL_URL");
    // Ordres de l'app: cada una té el seu permís (allow-…), i capabilities/default.json
    // diu quines pot cridar la web. Sense això, una pàgina remota no en pot cridar cap.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "google_sign_in",
            "google_access_token",
            "google_sign_out",
            "open_external",
        ]),
    ))
    .expect("error en preparar l'app")
}
