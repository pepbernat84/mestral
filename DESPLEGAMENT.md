# Desplegament de Mestral

Mestral és una aplicació web estàtica. El servidor **només serveix fitxers**: no hi ha
backend, no hi ha base de dades i **cap dada d'alumnat hi arriba mai**. Tot es desa a
l'IndexedDB del navegador de cada docent.

```bash
npm install
npm test           # 150+ proves: fusió amb Drive, còpies xifrades, parser de GestIB, CSP...
npm run build      # tsc + vite: genera dist/
```

Publica el contingut de `dist/` com a lloc estàtic (a producció ho fa el `Dockerfile`, apartat 4).

> **Si el projecte viu dins OneDrive:** exclou `node_modules/` de la sincronització (o
> treu el projecte de la carpeta). OneDrive converteix els enllaços simbòlics de
> `node_modules/.bin/` en fitxers de text i `tsc`/`vite` deixen de funcionar. Si passa,
> `rm -rf node_modules && npm install` ho arregla.

---

## 1. HTTPS és obligatori

No és una recomanació. Sense context segur (`https://`, o `localhost` en
desenvolupament):

- **`crypto.subtle` no existeix** → les còpies de seguretat xifrades deixen de
  funcionar del tot. L'app ho detecta i mostra un error clar, però la funció no hi és.
- **El service worker no es registra** → ni ús sense connexió, ni instal·lació com a app.
- **L'inici de sessió amb Google no funciona** → Google Identity Services exigeix https.

L'app avisa amb una notificació si detecta que no s'està servint de manera segura.

## 2. Registrar l'origen a Google Cloud Console

Al client OAuth que fa servir l'app, afegeix el domini a **«Authorized JavaScript
origins»**:

```
https://el-teu-domini.example
```

Sense això, l'inici de sessió i la sincronització amb Drive fallen amb un error
d'origen no autoritzat. El Client ID surt de `VITE_GOOGLE_CLIENT_ID` (fitxer `.env`),
i qui vulgui usar-ne un altre (el seu propi projecte de Google) l'introdueix obrint l'app amb
`?config` a l'adreça (`https://mestral.online/?config`) → «Configuració tècnica».

### Selector de Google Drive (co-tutoria i rúbriques compartides)

Mestral demana el permís `drive.file`: només veu els fitxers que ha creat per a
aquell compte. Un fitxer que un company comparteix (una classe, una rúbrica) no
és visible per a l'app fins que el docent el tria al **selector de Google Drive**
(Google Picker). Per activar-lo, al mateix projecte de Google Cloud:

1. *APIs & Services → Library* → **Google Picker API** → *Enable*.
2. *APIs & Services → Credentials* → *Create credentials* → **API key**.
   Restringeix-la: *Application restrictions* → **Websites** → `https://mestral.online/*`;
   *API restrictions* → només **Google Picker API**.
3. Posa-la a `.env.production` (a l'arrel del projecte, desat a GitHub):
   `VITE_GOOGLE_API_KEY=...`, i torna a compilar (`docker compose up -d --build`).
   Es pot desar al repositori perquè és una clau de navegador (acaba igualment dins
   la pàgina) i està restringida al domini i a la Picker API. Si canvies de domini,
   actualitza la restricció a Google Cloud.

   **Ja fet per a mestral.online** (clau creada i a `.env.production`).

Sense la clau, compartir continua funcionant; el que no funciona és que el
company afegeixi la classe o la rúbrica al seu Mestral.

## 3. Capçaleres del servidor

L'HTML ja porta la CSP en un `<meta>` com a xarxa de seguretat, però **`frame-ancestors`
s'ignora quan la CSP arriba per `<meta>`**. Serveix-la també com a capçalera HTTP
(`nginx-security-headers.conf` ja ho fa; HSTS la posa Caddy):

```
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://accounts.google.com https://apis.google.com; style-src 'self' 'unsafe-inline' https://accounts.google.com; img-src 'self' data: https://*.googleusercontent.com https://*.gstatic.com https://accounts.google.com; font-src 'self' data:; connect-src 'self' https://www.googleapis.com https://accounts.google.com https://oauth2.googleapis.com ipc: http://ipc.localhost; frame-src https://accounts.google.com https://docs.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
```

**Sobre `'unsafe-inline'` a `script-src`:** hi és perquè `vite-plugin-singlefile`
incrusta tot el JavaScript dins l'HTML. Si algun dia es treu aquest connector, els
scripts passen a ser fitxers propis i `script-src 'self'` ja n'hi ha prou —
val la pena, perquè és el que dona sentit real a la resta de la política.

### Memòria cau

- `index.html`, `sw.js` i `manifest.webmanifest`: **no els guardis a la memòria cau**
  (`Cache-Control: no-cache`). Si el navegador es queda amb un `index.html` antic, els
  docents no reben les correccions.
- Un `sw.js` guardat a la memòria cau és pitjor encara: l'app queda encallada en una
  versió vella.

## 4. Producció: Mac mini + OrbStack + mestral.online

Tot va amb Docker Compose: **`caddy`** davant de **`mestral`** (nginx amb el `dist/`
compilat pel `Dockerfile`). S'hi entra de dues maneres: amb **Cloudflare Tunnel**, sense
cap port obert (el que va per defecte i el muntatge actual; secció «Cloudflare Tunnel»
més avall), o amb **ports oberts** al router (Caddy fa el TLS amb Let's Encrypt; és el que
es descriu just a sota). Fitxers: `docker-compose.yml`, `docker-compose.ports.yml`, `Caddyfile`, `Dockerfile`,
`nginx.conf`, `nginx-security-headers.conf`.

### Una sola vegada (amb ports oberts, sense túnel)

1. **DNS.** Al registrador de `mestral.online`, un registre `A` per a `mestral.online`
   i un altre per a `www` apuntant a la **IP pública** del Mac mini (la que surt a
   https://ifconfig.me). Si la IP canvia sovint, activa un DNS dinàmic.
2. **Router.** Redirigeix els ports **80 i 443** (TCP; 443 també UDP si ho permet) a la
   IP local del Mac mini, i reserva-li aquesta IP al DHCP perquè no canviï.
   > Si l'operador fa CG-NAT (la IP pública que veu el router comença per `100.64`–`100.127`
   > o no coincideix amb ifconfig.me), no es poden obrir ports. Alternativa: un
   > *Cloudflare Tunnel* (vegeu més avall).
3. **Mac mini.** OrbStack amb «Start at login» i, a Configuració del sistema → Energia,
   evitar que es posi en repòs. Cal que `.env` (amb `VITE_GOOGLE_CLIENT_ID`) existeixi
   al projecte: el Dockerfile el llegeix en compilar.
4. **Google Cloud Console.** Afegeix `https://mestral.online` a «Authorized JavaScript
   origins» del client OAuth (apartat 2).
5. A `.env`, `COMPOSE_FILE=docker-compose.yml:docker-compose.ports.yml` (sense aquesta línia
   Caddy no publica cap port). Arrenca:

   ```bash
   cd ~/Projectes/mestral && docker compose up -d --build
   ```

   Caddy demana el certificat en la primera petició; triga uns segons. Comprova-ho:

   ```bash
   curl -sI https://mestral.online | grep -i -E "HTTP/|content-security|strict-transport|cache-control"
   ```

   Has de veure `HTTP/2 200`, la CSP, `strict-transport-security` i `cache-control: no-cache`.
   Si alguna cosa falla: `docker compose logs -f caddy`.

### Cada versió nova

1. Puja `version` a `package.json`. És l'única font: surt a «Quant a», a la pantalla
   d'accés i dins les còpies de seguretat (`src/version.ts`).
2. Canvia `CACHE_NAME` a [`public/sw.js`](public/sw.js) (`mestral-v4` → `mestral-v5`...).
   Sense això, els navegadors que ja tenen el service worker instal·lat poden servir la
   versió anterior des de la memòria cau.
3. `npm test`, commit i `git push`.
4. Al Mac mini:

   ```bash
   cd ~/Projectes/mestral && git pull && docker compose up -d --build
   ```

   La imatge es recompila (Node + Vite dins Docker) i nginx es reinicia amb el nou
   `dist/`. Caddy no es toca i el certificat es manté.
5. **Si la versió canvia el `Caddyfile`** (`git pull` el llista), recrea Caddy: el
   fitxer està muntat sol i, quan git el substitueix, el contenidor continua veient
   l'antic.

   ```bash
   docker compose up -d --force-recreate caddy
   docker compose exec caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
   ```

   No editis el `Caddyfile` al Mac mini: si cal un canvi, que vagi al repositori
   (si no, el `git pull` següent s'atura amb «Your local changes … would be overwritten»).

### Publicació automàtica (cada nit)

Opcional. El Mac mini es publica sol cada nit a les 3:15 amb la darrera versió que
**ha passat totes les proves**, sense haver d'escriure el `git pull` a mà.

**Com sap quina versió és bona.** Quan les proves de GitHub d'un commit de `main` acaben
en verd, la mateixa CI mou la branca `desplegable` fins a aquell commit
(`.github/workflows/ci.yml`, feina «desplegable»). El Mac mini publica aquesta branca i
res més: una versió en vermell no hi arriba mai. Fa servir les mateixes credencials
que el `git pull` de sempre (cap token nou).

**Què fa cada nit** (`scripts/mac-mini/auto-deploy.sh`):

1. Si `desplegable` no ha canviat, no fa res.
2. No toca res si hi ha canvis locals al projecte, si no és a la branca `main` o si la
   versió provada no ve després de la que hi ha.
3. Avança fins a la versió provada i fa `docker compose up -d --build` (i recrea Caddy
   si ha canviat el `Caddyfile`).
4. Comprova que `https://mestral.online` respon amb la versió nova (el `CACHE_NAME`
   del `sw.js`), i també `/` i `/info`.
5. Si no, **torna a la versió que hi havia**, l'apunta com a dolenta (no la tornarà a
   provar) i surt una notificació al Mac. La versió següent que passi les proves es
   publicarà normalment.
6. Si la culpa no és de la versió, no l'apunta: amb OrbStack aturat no toca res i avisa;
   si no es pot construir (sense xarxa), la web continua amb la d'abans i ho torna a
   provar cada nit (a la tercera, ho deixa estar); si la web ja no responia abans, també
   es tornarà a provar. I si una publicació es va tallar a mitges (el Mac es va apagar),
   la nit següent treu el cadenat que va quedar.

**Activar-la** (una sola vegada, al Mac mini, amb la sessió iniciada):

```bash
cd ~/Projectes/mestral && git pull
bash scripts/mac-mini/install-auto-deploy.sh
bash scripts/mac-mini/install-auto-deploy.sh --ara     # la prova ara mateix
tail -n 20 ~/Library/Logs/mestral-auto-deploy.log      # què ha fet
```

Cal que el Mac no faci repòs (vegeu «Una sola vegada», punt 3) i que la sessió de
l'usuari estigui oberta, com per a OrbStack. Si el Mac està apagat a les 3:15, ho fa en
encendre's.

**Treure-la:** `bash scripts/mac-mini/install-auto-deploy.sh --treure`. Publicar a mà
continua funcionant igual tant si està activada com si no.

**Si una nit ha fallat:** mira el registre. Les versions apuntades com a dolentes són a
`~/Library/Application Support/mestral-auto-deploy/versions-dolentes.txt`; esborra'n
la línia si vols que la torni a provar.

**Les imatges de base** (nginx i Caddy) no s'actualitzen soles. Un cop cada uns quants
mesos, per rebre'n les correccions de seguretat:

```bash
cd ~/Projectes/mestral && docker compose build --pull && docker compose pull caddy && docker compose up -d
```

### Estadístiques d'ús (stats.mestral.online)

Mestral no té analítica al client (ho promet la política de privadesa). El recompte
surt del **registre d'accés de Caddy** (IP, data, fitxer; 30 dies) processat per
**GoAccess**: visitants únics per dia, dispositius, hores. Sense noms. Una IP de
centre pot amagar molts docents: és una estimació a la baixa.

Posada en marxa (una vegada):

1. DNS: registre `A` `stats` → la mateixa IP pública.
2. Credencials, al Mac mini (el fitxer `stats.env` no va al repositori):

   ```bash
   cd ~/Projectes/mestral && docker run --rm caddy:2.11-alpine caddy hash-password --plaintext 'LA_TEVA_CONTRASENYA'
   ```

   Crea `stats.env` a partir de `stats.env.example` amb l'usuari i el hash
   **entre cometes simples** (conté `$`).
3. Perquè el desplegament normal inclogui les estadístiques, afegeix a `.env`:

   ```
   COMPOSE_FILE=docker-compose.yml:docker-compose.stats.yml
   ```

4. `docker compose up -d` i obre https://stats.mestral.online.

Sense `stats.env` ni aquesta línia, `docker compose up` continua funcionant igual
que sempre (només web); el registre de Caddy s'escriu igualment.

### Cloudflare Tunnel compartit (el muntatge actual del Mac mini)

Al Mac mini hi ha un sol túnel per a tots els serveis (Mestral, autoavaluació…), a
`~/serveis/cloudflared` (fora d'aquest repositori). El contenidor `cloudflared`
s'uneix a la xarxa `mestral_default` i porta les peticions a
**`http://mestral-caddy:8081`**: una entrada interna del `Caddyfile`, sense certificat
(el posa Cloudflare) i que no es publica al Mac. Al tauler de Cloudflare (Zero Trust →
Tunnels → Public hostnames), `mestral.online` i `www.mestral.online` apunten a aquest
servei; `www` es redirigeix a `mestral.online`.

Detalls que cal tenir bé (la caiguda del 20-10-2026 venia d'aquí):

- **Token**: al fitxer `~/serveis/cloudflared/.env` (`TUNNEL_TOKEN=eyJ…`, permisos 600,
  fora de git). És el text llarg que surt després de `--token` a Tunnels → mac-mini →
  instal·lar connector (Docker); **no** és el *Tunnel ID*. Sense `.env`, el contenidor
  no arrenca.
- **Rutes** (Tunnels → mac-mini → Routes): `mestral.online` i `www.mestral.online` →
  Service URL **`http://mestral-caddy:8081`** (amb `http://`).
- **DNS** (mestral.online → DNS → Records): `mestral.online` i `www` han de ser
  **CNAME** → `<Tunnel ID>.cfargotunnel.com` (Proxied). Si hi queda un registre `A` cap a
  la IP de casa, el trànsit no passa pel túnel (error 523 si el router no hi arriba).
- `compose.yaml` del túnel té `restart: unless-stopped`: es torna a aixecar sol si el
  Mac es reinicia. Comprovació: `docker logs --tail 20 cloudflared | grep -i registered`
  i, al tauler, el túnel *Healthy*.

El Mac mini **no escolta als ports 80 ni 443** (des del desembre de 2026): encara que el
router els hi enviï, no hi contesta res. La redirecció del router es pot esborrar.
Comprovació al Mac mini: `docker ps --filter name=mestral-caddy --format '{{.Ports}}'`
no ha de dir `0.0.0.0:80` ni `0.0.0.0:443`.

**Si un dia el túnel no va** i cal tornar a entrar directament: a `.env`,
`COMPOSE_FILE=docker-compose.yml:docker-compose.ports.yml`; `docker compose up -d`; al
router, els ports 80 i 443 cap al Mac mini; i a Cloudflare, registres `A` a la IP de casa
amb el núvol gris (*DNS only*).

### Cloudflare Tunnel (sense obrir ports) (alternativa: túnel propi d'aquest projecte)

Amb el túnel, el router no té cap port obert i la IP de casa no es veu. Cloudflare fa
el HTTPS i el contenidor `cloudflared` porta les peticions fins a Caddy per la xarxa
interna de Docker. Caddy continua fent el registre d'accés (estadístiques, amb la IP
real del visitant que envia Cloudflare), la contrasenya de `stats` i les capçaleres.

```
Ports oberts:  Internet → router :80/:443 → Caddy (Let's Encrypt) → mestral
Túnel:         Internet → Cloudflare (HTTPS) → túnel → Caddy (HTTP intern) → mestral
```

El mateix `Caddyfile` serveix per a tots dos modes: per defecte `SITE_PREFIX=http://` i cap
port publicat; amb `docker-compose.ports.yml`, ports publicats i certificats propis.

**Migració (una vegada, uns 30 minuts; la web pot fallar uns minuts en el canvi de DNS):**

1. **Compte de Cloudflare** (pla gratuït) → *Add a domain* → `mestral.online`. Cloudflare
   importa els registres DNS actuals i et dona **dos servidors de noms**.
2. **Spaceship** → *Domains* → `mestral.online` → *Nameservers* → *Custom* → posa els dos de
   Cloudflare. Espera que Cloudflare digui *Active* (de minuts a unes hores). Fins
   llavors tot continua funcionant com ara.
3. **Crear el túnel**: Cloudflare → *Zero Trust* → *Networks* → *Tunnels* → *Create a tunnel*
   → *Cloudflared* → nom `mac-mini` → a «Install connector» tria *Docker* i copia el
   testimoni (el text llarg després de `--token`).
4. **Public hostnames** del túnel (un per línia; *Service* = `HTTP`, URL = `caddy:80`):
   - `mestral.online` → `HTTP` `caddy:80`
   - `www.mestral.online` → `HTTP` `caddy:80`
   - `stats.mestral.online` → `HTTP` `caddy:80` (si fas servir les estadístiques)

   Si Cloudflare avisa que ja hi ha un registre amb aquest nom, esborra primer el
   registre `A` antic a *DNS → Records* (el túnel hi posa un `CNAME`).
5. **Ajustos de Cloudflare** (al domini):
   - *SSL/TLS* → mode **Full**; *Edge Certificates* → **Always Use HTTPS** activat.
   - *Speed* → **Rocket Loader desactivat** (reescriu els scripts i pot trencar l'app).
   - No cal tocar la memòria cau: nginx envia `Cache-Control: no-cache` a `index.html`
     i `sw.js`, i Cloudflare ho respecta.
6. **Al Mac mini**:

   ```bash
   cd ~/Projectes/mestral && git pull
   cp tunnel.env.example tunnel.env     # i enganxa-hi el testimoni a TUNNEL_TOKEN=
   ```

   A `.env`, la línia `COMPOSE_FILE` (crea-la si no hi és):

   ```
   COMPOSE_FILE=docker-compose.yml:docker-compose.tunnel.yml
   # o, amb estadístiques:
   COMPOSE_FILE=docker-compose.yml:docker-compose.stats.yml:docker-compose.tunnel.yml
   ```

   ```bash
   docker compose up -d --build
   docker compose logs cloudflared | grep -i "registered tunnel connection"
   curl -sI https://mestral.online | grep -i -E "HTTP/|strict-transport|server"
   ```

   Has de veure 4 connexions registrades, `HTTP/2 200` i `server: cloudflare`.
7. **Router**: esborra les redireccions dels ports 80 i 443. Ja no calen (ni la IP fixa
   del Mac mini per als ports, tot i que la reserva DHCP no fa nosa).

**Tornar enrere**: a `COMPOSE_FILE`, canvia `docker-compose.tunnel.yml` per
`docker-compose.ports.yml`, torna a obrir els
ports 80/443 i, a Cloudflare, posa registres `A` a la IP de casa amb el núvol gris
(*DNS only*), o torna als servidors de noms de Spaceship. `docker compose up -d`.

Res de l'app canvia: el domini és el mateix, i l'origen autoritzat a Google Cloud
(`https://mestral.online`) també.

## 5. Compatibilitat de dades entre versions

Les dades dels docents viuen al seu navegador i al seu Drive, **no** al servidor: una
versió nova no les toca en publicar-se, però sí quan l'app les llegeix. Regles perquè cap
actualització deixi ningú sense les seves notes:

1. **Els camps nous són sempre opcionals** (`camp?: tipus` a `src/types/models.ts`) i
   l'app ha de funcionar quan no hi són. Així una classe creada fa dos anys s'obre igual.
2. **No es renombra ni es canvia el tipus** d'un camp existent. Si un dia cal, es fa amb
   una migració a `onupgradeneeded` (`src/db/native-db.ts`) pujant `DB_VERSION`, i es
   prova amb una base de dades antiga real abans de publicar.
3. **Els esquemes Zod** (`src/services/backup/backup-schema.ts`) es mantenen al dia amb
   el model i són «loose»: un camp desconegut es conserva, no s'elimina. Això protegeix
   el cas d'un co-tutor amb l'app encara no actualitzada que sincronitza una classe
   compartida (abans hauria esborrat els camps nous del fitxer de Drive). Hi ha proves
   que ho garanteixen (`tests/backup.test.ts`, «versió futura»).
4. **Cada canvi al model porta prova de còpia de seguretat**: un fitxer amb el camp nou
   ha de passar `validateBackupPayload` i conservar-lo.
5. **Les còpies de seguretat antigues s'han de poder restaurar sempre.** Si una
   validació nova pogués rebutjar fitxers vells (com va passar amb el correu
   «mal format»), es relaxa la validació, no es rebutja el fitxer.
6. **Service worker**: `CACHE_NAME` nou a cada versió i estratègia xarxa-primer, així
   tots els docents tenen la versió nova en pocs minuts i el cas «versions barrejades»
   dura poc.

Prova ràpida abans de publicar: obrir la versió nova en un navegador que ja tingui
dades de la versió anterior (sense purgar) i comprovar que tot es veu i que una còpia
de seguretat exportada amb la versió anterior es restaura.

---

## Què han de saber els docents

- **Les dades viuen al navegador d'aquell ordinador.** Obrir l'enllaç des d'un altre
  equip vol dir començar de zero. Buidar les «dades del lloc» del navegador les esborra.
- **Per tant, la còpia de seguretat i la sincronització amb Drive no són opcionals.**
  Són l'única continuïtat que hi ha.
- **En ordinadors compartits d'aula**, qui obri l'enllaç veurà les dades de qui l'hagi
  fet servir abans en aquell navegador. Cal fer servir el botó de purga en acabar.

## PWA i Compatibilitat Mòbil (iOS i Android)

- S'han generat i configurat les icones d'alta resolució (`pwa-192x192.png`, `pwa-512x512.png` i `apple-touch-icon.png`) a `public/`.
- El manifest (`public/manifest.webmanifest`) i el service worker (`public/sw.js`) ja incorporen aquests actius.
- L'aplicació compta amb detecció automàtica de PWA i guia pas a pas adaptada a Safari per a iPhone i iPad.

