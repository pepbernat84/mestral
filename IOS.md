# App de Mestral per a iPhone, iPad i Mac

L'app és **la mateixa web** empaquetada amb [Capacitor](https://capacitorjs.com):
el codi de `src/` es compila a `dist/` i va dins l'app. El que canvia a l'app:

| | Web | App d'iPhone/iPad |
|---|---|---|
| Sessió de Google | 1 hora; després, un clic | **Permanent**: el SDK natiu la desa al clauer i la renova sol |
| Còpies de seguretat i rúbriques exportades | Es descarreguen | Full de compartir d'iOS (Desar a Fitxers, AirDrop, Correu…) |
| Butlletins i «Per àrea» | Imprimir del navegador | Impressió d'iOS (també «Desar en PDF») |
| Guia en PDF, privadesa… | Pestanya nova | Safari dins l'app |
| Afegir classes i rúbriques compartides | Selector de Google | S'obre mestral.online a Safari, es tria i es torna a l'app |
| Actualitzacions | Automàtiques en minuts | Nova versió a l'App Store |
| Mac | Qualsevol navegador | Mac amb xip d'Apple (M1 o posterior), la mateixa app |

Fitxers: `capacitor.config.ts`, la carpeta `ios/` (projecte d'Xcode),
`src/services/native/platform.ts`, `src/services/gdrive/native-auth.ts` i
`src/services/gdrive/picker-bridge.ts`.

---

## 1. Registrar l'app a Apple (un cop)

A https://developer.apple.com/account → *Certificates, Identifiers & Profiles* →
*Identifiers* → **+** → *App IDs* → *App*:

- *Description*: `Mestral`
- *Bundle ID* (Explicit): **`online.mestral.app`**
- Cap *Capability* especial.

(Si al pas 5 deixes que Xcode gestioni la signatura automàticament, també el
crea sol; fer-ho aquí primer evita sorpreses.)

## 2. Client de Google per a iOS (un cop)

A https://console.cloud.google.com, **al mateix projecte** que el de la web
(el del Client ID `1090189907149-…`), *APIs & Services → Credentials →
Create credentials → OAuth client ID*:

- *Application type*: **iOS**
- *Name*: `Mestral iOS`
- *Bundle ID*: **`online.mestral.app`**
- *Team ID*: el teu (el trobes a developer.apple.com → *Membership*). Opcional.

Google et dona un **Client ID** (acaba en `.apps.googleusercontent.com`) i un
**iOS URL scheme** (comença per `com.googleusercontent.apps.`).

➡️ **Passa'm el Client ID** i el poso a `.env.production`
(`VITE_GOOGLE_IOS_CLIENT_ID`) i a `ios/App/App/Info.plist`. No és secret.

Ha de ser el mateix projecte que la web perquè les classes que l'app desa al
Drive (permís `drive.file`) les vegi també la web, i a l'inrevés.

## 3. Preparar el Mac (un cop)

- **Xcode** de l'App Store (obre'l un cop i accepta la llicència).
- A Xcode → *Settings → Accounts*, afegeix el teu Apple ID de desenvolupador.
- Node ja el tens (`~/.local/node`).

## 4. Compilar l'app

```
cd ~/Projectes/mestral
git pull
npm ci
npm run ios        # compila la web, la copia a l'app i posa la versió
npm run ios:open   # obre el projecte a Xcode
```

La primera vegada Xcode baixa les dependències (Capacitor, Google Sign-In):
tarda uns minuts. Cada cop que canviï el codi: `git pull && npm ci && npm run ios`.

## 5. Provar-la al teu iPhone o iPad

1. A Xcode, a l'esquerra, clica **App** (la icona blava) → pestanya
   **Signing & Capabilities** → *Team*: el teu equip. Deixa marcat
   *Automatically manage signing*.
2. Connecta l'iPhone/iPad amb el cable (la primera vegada: «Confiar en aquest
   ordinador» i activar el **Mode de desenvolupador** a Configuració →
   Privacitat i seguretat).
3. A dalt, tria el dispositiu i prem **▶︎ (Run)**.

També pots provar-la al simulador (tria un iPhone o iPad de la llista).

### Què cal provar

- [ ] Entrar amb Google. Tancar l'app del tot, tornar-la a obrir **l'endemà**:
      ha de continuar amb la sessió oberta i sincronitzar sense demanar res.
- [ ] Mode local (sense compte).
- [ ] Posar notes, arrossegar columnes, fitxa d'alumne, plànol, assistència.
- [ ] Foto d'alumne (càmera i fototeca).
- [ ] Còpia de seguretat → full de compartir → *Desar a Fitxers*. Restaurar-la.
- [ ] Butlletins → Imprimir → (a la previsualització) compartir com a PDF.
- [ ] «Classes al Drive» → afegir una classe compartida (s'obre Safari, tries
      el fitxer, tornes a l'app).
- [ ] Guia en PDF i política de privadesa (s'obren a Safari).
- [ ] iPad en horitzontal i vertical; iPhone amb la «illa» o el notch.

### Al Mac

La mateixa app funciona als **Mac amb xip d'Apple** (M1 o posterior, del
2020 ençà) com a app «dissenyada per a iPad»: no cal cap altra compilació.
Els Mac amb Intel no la poden instal·lar; poden continuar fent servir la web.

Per provar-la al Mac mini: a dalt d'Xcode tria **My Mac (Designed for iPad)** i
prem ▶︎. A més de la llista anterior, comprova:

- [ ] Entrar amb Google (s'obre una finestra de Google) i que la sessió es mantingui.
- [ ] Redimensionar la finestra i posar-la a pantalla completa.
- [ ] Teclat: moure's per la graella, Alt+N, Alt+F, Alt+M.
- [ ] Còpia de seguretat → *Desar a Fitxers* / Finder, i imprimir un butlletí.

## 6. TestFlight (provadors abans de publicar)

1. A https://appstoreconnect.apple.com → *Apps* → **+** → *Nova app*:
   plataforma iOS, nom **Mestral**, idioma principal **Català**, Bundle ID
   `online.mestral.app`, SKU `mestral`.
2. A Xcode: dispositiu **Any iOS Device (arm64)** → *Product → Archive* →
   *Distribute App* → *App Store Connect* → *Upload*.
3. A App Store Connect → *TestFlight*: quan la compilació estigui processada
   (uns minuts), afegeix-te com a provador intern i instal·la-la amb l'app
   TestFlight. Per a docents de fora, grup extern (Apple fa una revisió breu).

## 7. Publicar a l'App Store

A la fitxa de l'app, a App Store Connect:

- **Categoria**: Educació. **Classificació d'edat**: 4+.
- **Mac**: a *Pricing and Availability*, deixa marcat **«Make this app
  available on Mac»** (*iPhone and iPad Apps on Apple Silicon Macs*). Els
  docents la troben a l'App Store del Mac amb el mateix nom.
- **Privadesa** (*App Privacy*): **«Data Not Collected»**. Mestral no envia
  cap dada al desenvolupador: tot queda al dispositiu i, si el docent ho
  activa, al seu propi Google Drive.
- **URL de privadesa**: `https://mestral.online/privacitat.html`
- **URL de suport**: `https://mestral.online`
- **Captures**: iPhone de 6,9" i iPad de 13" (es poden fer amb el simulador:
  *File → Save Screen*), amb dades de la classe de demostració.
- **Notes per a la revisió d'Apple** (en anglès), per exemple:

  > Mestral is a gradebook for teachers. All data is stored on the device.
  > No account is needed: tap "Continuar en mode local / fora de línia" on the
  > first screen and then "Carregar Classe Demo (6è Primària A)" to load a
  > sample class. Google Sign-In is optional and
  > is used only to sync the teacher's own classes to their Google Drive
  > (drive.file scope), so Sign in with Apple is not applicable (guideline 4.8,
  > third-party service exception).

Després, *Enviar a revisió*. Apple sol respondre en 1-3 dies.

### Versions noves

`package.json` mana: `npm run ios` posa la mateixa versió a l'app i un número
de compilació nou (data i hora). Després, *Archive* i *Upload* com al pas 6.

---

## Notes tècniques

- **Selector de Google Drive**: el Google Picker no funciona dins la vista web
  de l'app (la clau està lligada a mestral.online). L'app obre
  `https://mestral.online/?picker=1&state=…` a Safari; la pàgina
  (`PickerBridgePage.tsx`) torna amb `mestral://picker?state=…&files=…`, i
  l'app només accepta la resposta amb el mateix `state` que ha enviat.
  **Per verificar a la primera prova**: que el permís que Google dona en triar
  el fitxer a la web també valgui per al client iOS (han de ser el mateix
  projecte de Google Cloud).
- **Sessió**: `native-auth.ts` fa servir `@capgo/capacitor-social-login`
  (només Google; Facebook i Apple desactivats a `capacitor.config.ts`, així el
  seu SDK no entra a l'app).
- **Sense service worker** dins l'app (els fitxers ja hi són).
- `ios/App/App/public` i `capacitor.config.json` es generen amb `npm run ios`:
  no es desen a git.
