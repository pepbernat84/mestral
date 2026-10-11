# App d'escriptori (Windows)

Mestral per a Windows és una finestra pròpia que obre **https://mestral.online**. És
la mateixa web, i el que hi afegeix l'app és:

- **La sessió de Google no caduca.** A la web, Google només dona testimonis d'una hora.
  L'app fa servir el flux d'«app d'escriptori» de Google: s'entra un cop al navegador del
  sistema i el testimoni de renovació es desa al **Gestor de credencials de Windows**.
- **S'actualitza sola.** Com que obre la web, cada desplegament al Mac mini ja arriba a
  l'app. Només cal un instal·lador nou si canvia la part de Rust (`desktop/`).
- **Funciona sense connexió**, amb la mateixa memòria cau que la web.
- **No cal ser administrador** per instal·lar-la: s'instal·la per a l'usuari.
- La finestra **només mostra mestral.online**. Qualsevol altre enllaç s'obre al navegador.

> **Les dades no es comparteixen amb el navegador.** L'app té el seu espai propi, igual
> que un altre navegador. Per passar-hi les classes: amb Google Drive (sessió iniciada,
> «Classes al Drive») o amb una còpia de seguretat («Restaurar còpia»).

## Com està fet

| Peça | On |
|---|---|
| App (Tauri 2, Rust) | `desktop/` |
| Inici de sessió amb Google (PKCE, retorn a 127.0.0.1, magatzem segur) | `desktop/src/google.rs` |
| Finestra, ordres i enllaços externs | `desktop/src/lib.rs` |
| Què pot cridar la web (només mestral.online) | `desktop/capabilities/default.json` |
| Part web: detectar l'app i fer-la servir | `src/services/native/desktop.ts`, `src/services/gdrive/native-auth.ts` |
| Compilació a GitHub (Windows) | `.github/workflows/desktop.yml` |

## Posar-la en marxa (una vegada)

### 1. Client de Google «App d'escriptori»

A [Google Cloud](https://console.cloud.google.com/), al **mateix projecte** que la web
(si no, els fitxers de Drive de la web no es veurien des de l'app):

1. **APIs i serveis → Credencials → Crea credencials → ID de client d'OAuth**.
2. Tipus d'aplicació: **App d'escriptori**. Nom: `Mestral Windows`.
3. Copia l'**ID de client** i el **secret de client**.

### 2. Secrets a GitHub

Al repositori, **Settings → Secrets and variables → Actions → New repository secret**:

- `MESTRAL_GOOGLE_DESKTOP_CLIENT_ID`: l'ID de client.
- `MESTRAL_GOOGLE_DESKTOP_CLIENT_SECRET`: el secret.

Google no considera confidencial el secret d'una app instal·lada (va dins el programa),
però no el posam al codi.

### 3. Identificador per als administradors

Passa'm l'**ID de client** (no el secret): el posarem a `.env.production`
(`VITE_GOOGLE_DESKTOP_CLIENT_ID`) i a `public/administradors.html`, perquè el missatge per a
l'administrador del centre l'inclogui. Els centres que bloquegen apps externes l'han
d'autoritzar igual que el de la web.

### 4. Compilar

A GitHub: **Actions → App d'escriptori → Run workflow**. En uns 10-15 minuts, a la
mateixa execució hi ha l'artefacte **Mestral-Windows** amb l'instal·lador
(`Mestral_1.18.0_x64-setup.exe`).

Per publicar-lo com a versió descarregable:

```
git tag escriptori-v1.18.0 && git push origin escriptori-v1.18.0
```

### 5. Instal·lar

Obre l'instal·lador. Com que encara no està signat, Windows mostra «Windows ha protegit
l'ordinador» (SmartScreen): **Més informació → Executa igualment**. L'app queda al menú
Inici com a «Mestral».

## Proves que cal fer a Windows

- [ ] S'instal·la sense permisos d'administrador i s'obre Mestral.
- [ ] «Inicia sessió amb Google» obre el navegador, i en acabar torna a Mestral amb la sessió iniciada.
- [ ] Tancar i tornar a obrir l'app l'endemà: la sessió continua (no torna a demanar el compte).
- [ ] Sincronització amb Drive i «Classes al Drive» (selector de Google Drive).
- [ ] Còpies automàtiques: «Triar carpeta i activar» obre el selector de carpetes de Windows.
- [ ] Exportar una còpia o un butlletí: el fitxer arriba a Baixades.
- [ ] Imprimir els butlletins.
- [ ] Un enllaç extern (p. ex. «Administradors de centre») s'obre al navegador, no dins l'app.
- [ ] «Tancar la sessió»: en tornar a obrir, demana el compte.

## Més endavant

- **Signar l'instal·lador** perquè Windows no avisi: [Azure Trusted Signing](https://learn.microsoft.com/azure/trusted-signing/)
  (uns 10 $/mes) o un certificat de signatura de codi. Alternativa: publicar-la a la Microsoft
  Store (compte de desenvolupador individual gratuït), que la signa.
- **Mac**: l'app d'iPad ja funciona als Mac amb Apple Silicon. Si calgués per a Mac Intel,
  Tauri també en fa (`--bundles dmg`), però cal signar-la i notaritzar-la amb el compte d'Apple.
- **Provar en local** (Linux o Windows amb Rust):

  ```
  cd desktop
  MESTRAL_URL=http://localhost:4173/ cargo run     # amb `npm run preview` en marxa
  cargo test                                       # proves de l'inici de sessió
  ```
