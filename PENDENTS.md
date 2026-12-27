# Pendents

Coses que queden per fer quan hi hagi temps. Marca-les o esborra-les en fer-les.

## Al Mac mini / Google (no cal codi)

- [x] **Fet públic el repositori de GitHub** (16-12-2026; les comprovacions automàtiques tornen a funcionar, gratuïtes) (Settings → General → Danger Zone → Change visibility).
      Mestral és AGPL-3.0 des de la v1.34.1 i els enllaços «Codi font» de l'app, de /info i de les
      condicions hi porten. Revisat (desembre de 2026): a l'historial no hi ha secrets ni dades
      d'alumnes; hi surt el correu personal de l'autor (ja era públic a la web) i la clau de navegador
      de Google Picker (ja és visible a la web i està restringida a mestral.online). De retruc, les
      proves de GitHub Actions passen a ser gratuïtes.
- [ ] Apps d'escriptori i d'iPhone: quan es distribueixin, afegir-hi l'avís de llicències de les
      llibreries natives (crates de Rust/Tauri, pods/paquets de Swift); el de la web es genera sol
      (`scripts/third-party-licenses.mjs`).

- [x] Comprovada la pàgina de presentació (15-12-2026): `curl -sI https://mestral.online/info`
      ha de donar `200`, i `curl -sI https://mestral.online/presentacio.html` un `301` cap a `/info`.
      (L'ordre de les regles de `nginx.conf` s'ha provat amb una simulació, no amb nginx.) Provar també
      que en compartir l'enllaç per WhatsApp surt la targeta amb la imatge (`img/og-info.png`).

- [x] **Selector de Google Drive**: clau creada i desada a `.env.production` (v1.10.2).
      Només cal desplegar i provar-ho amb dos comptes (punt «Provar» de sota).

- [x] **Desplegada la 1.41.0** (18-12-2026; comprovat: `sw.js` diu `mestral-v90`). Per a les properes: `cd ~/Projectes/mestral && git pull && docker compose up -d --build`
      (i, si el `git pull` llista el `Caddyfile`, `docker compose up -d --force-recreate caddy`).
      Abans, mira que a GitHub → Actions «Proves» estigui en verd (✓) per a l'últim commit de `main`.
- [x] **Desplegament automàtic nocturn** activat (18-12-2026): cada nit a les 3:15 el Mac mini publica la branca `desplegable`
      (l'últim commit de `main` que ha passat les proves de GitHub). Registre: `~/Library/Logs/mestral-auto-deploy.log`.
- [x] **Google Cloud → Branding i Audience**: fet el 20-09-2026; l'app és *In production*,
      qualsevol compte de Google hi pot entrar.
- [ ] **Provar** l'inici de sessió amb Google des de `mestral.online` i la sincronització amb
      Drive entre dos comptes (co-tutoria). És l'única part no verificada.
- [ ] **Provar amb comptes reals** les funcions noves (aquí no es poden provar sense sessió de Google):
  - «Compartir estructura» per Google Drive i «Importar estructura» → «Des de Google Drive» (v1.16.0).
  - Còpies automàtiques a una carpeta de OneDrive/iCloud Drive i restaurar-ne una en un altre
    navegador amb la contrasenya (v1.17.0).
  - Sincronització nova (v1.20.0) amb dos ordinadors reals: posar notes i tancar de seguida
    (ha de preguntar si vols sortir), tornar-lo a obrir, obrir la classe a l'altre ordinador
    (ha de portar la feina en segons), i deixar caducar la sessió (franja vermella i «Reprendre»).
- [ ] **Estadístiques d'ús** (`stats.mestral.online`), passos a DESPLEGAMENT.md:
  1. DNS: registre `A` `stats` → la IP pública, a Spaceship (o, amb el túnel, el
     *public hostname* `stats.mestral.online` a Cloudflare).
  2. `docker run --rm caddy:2-alpine caddy hash-password --plaintext 'CONTRASENYA'` i crear
     `stats.env` (a partir de `stats.env.example`, hash entre cometes simples).
  3. Afegir a `.env`: `COMPOSE_FILE=docker-compose.yml:docker-compose.stats.yml`.
  4. `docker compose up -d` i obrir https://stats.mestral.online.
- [x] **Cloudflare Tunnel** en marxa de debò (20-10-2026): túnel `mac-mini` a `~/serveis/cloudflared`
      (token a `.env`), rutes `mestral.online` i `www` → `http://mestral-caddy:8081`, DNS en CNAME
      al túnel (DESPLEGAMENT.md §4 «Cloudflare Tunnel compartit»). Abans d'aquell dia la web
      encara entrava pels ports del router (registres `A`) i va caure en reiniciar-se el Mac.
- [x] **Ethernet** al Mac mini: IP fixada a `192.168.68.54` (`networksetup -setmanualwithdhcprouter`);
      la Wi‑Fi torna a anar per DHCP.
- [x] El Mac mini ja no escolta als ports 80 i 443 (27-12-2026): només s'hi entra pel túnel. Per tornar enrere,
      `docker-compose.ports.yml` (DESPLEGAMENT.md §4).
- [ ] **Al Deco** (sense pressa): esborrar les redireccions dels ports 80 i 443 i, si vols, reservar la IP
      `192.168.68.54` per al Mac mini.
- [ ] Esborrar els túnels que no facin servei i revisar que l'autoavaluació (si ha de sortir a
      internet) tingui la seva ruta al túnel `mac-mini` (`http://autoavaluacio-pilot:8080`).

## App d'iPhone, iPad i Mac (IOS.md)

- [ ] Registrar el Bundle ID `online.mestral.app` a Apple (IOS.md, pas 1).
- [ ] Crear el client OAuth de tipus **iOS** a Google Cloud i passar el Client ID (pas 2).
- [ ] Compilar i provar-la al dispositiu amb Xcode (passos 3-5, llista de proves), també al Mac («My Mac (Designed for iPad)»).
- [ ] TestFlight i publicació (passos 6-7).

## App de Windows (DESKTOP.md)

- [ ] Crear el client OAuth de tipus **App d'escriptori** a Google Cloud (mateix projecte).
- [ ] Posar l'ID i el secret com a secrets del repositori a GitHub i passar-me l'ID (per a
      `.env.production` i `public/administradors.html`).
- [ ] Actions → «App d'escriptori» → Run workflow; instal·lar-la i fer la llista de proves.
- [ ] **Microsoft Store** (quan l'app de Windows funcioni):
  1. Compte de desenvolupador a https://partner.microsoft.com (particular: gratuït; cal
     verificar la identitat, pot tardar uns dies: es pot començar ja).
  2. Paquet **MSIX** generat a GitHub (Microsoft el signa: no cal certificat; la Store fa les
     actualitzacions). El preparo jo.
  3. Fitxa: nom, descripció, categoria Educació, captures (mín. 1366×768), icones, URL de la
     política de privadesa, contacte de suport, qüestionari d'edats. Textos: els preparo jo.
  4. Notes per al revisor: explicar què aporta l'app a més de la web (inici de sessió nadiu de
     Google que no caduca), perquè la Store no accepta «una web dins una finestra».
  5. Revisió d'1-3 dies. Les novetats de Mestral arriben sense passar per la Store; només cal un
     paquet nou si canvia `desktop/`.
  - Alternativa ràpida (no recomanada): PWABuilder genera l'MSIX de la PWA, però la sessió de
    Google tornaria a caducar cada hora.
- [ ] Pàgina de descàrrega a mestral.online («Descarrega per a Windows», amb l'avís de
      SmartScreen: «Més informació → Executa igualment» mentre no estigui signada).

## Comptes de centre (Google Workspace for Education)

- [ ] Si un centre (o la Conselleria) bloqueja les apps externes, el docent veu «Accés bloquejat».
      No es pot saltar (ni amb la verificació de Google): ho ha d'autoritzar l'administrador.
      Pàgina per a administradors: https://mestral.online/administradors.html; l'app ofereix
      «Copiar el missatge per a l'administrador» quan falla l'inici de sessió.
- [ ] **Els centres que ja han autoritzat la web hauran d'autoritzar també les apps.** L'autorització
      de la consola de Google Workspace va per identificador de client OAuth, i cada app en té un
      de propi (web, «App d'escriptori» de Windows, «iOS» d'iPhone/iPad/Mac).
  1. Quan es creïn els clients d'escriptori i d'iOS, passar-me els dos **identificadors** (no els
     secrets).
  2. Jo els afegeixo a `public/administradors.html` (els tres junts, cadascun amb «Copiar») i al
     missatge «Copiar el missatge per a l'administrador» de l'app.
  3. **Abans de publicar les apps**, avisar els centres que ja tenen la web autoritzada perquè hi
     afegeixin els dos nous (mateixos passos, una sola vegada).
  - Als centres que no restringeixen apps de tercers no cal fer res.

## A l'app (cal versió nova)

- [ ] **Enllaç d'aportacions**: crear la pàgina (Ko-fi recomanat), posar l'URL a
      `DONATION_URL` (src/version.ts), pujar versió i `CACHE_NAME`, desplegar.
- [x] Política de privadesa al dia: dades NESE, què no va xifrat, co-tutoria i paperera (v1.60.1).
- [ ] Que el DPD del centre revisi la política de privadesa (`public/privacitat.html`).
- [x] Esborrar definitivament un sol alumne (petició d'una família), des de la Paperera (v1.61.0).
- [ ] Que l'esborrat definitiu també tregui l'alumne de l'historial de versions de Drive: ara s'ha de fer
      a mà. Vol dir perdre les versions antigues de tota la classe, que són una xarxa de seguretat.
- [x] Manual d'inici al dia (v1.65.2): es revisa a `public/manual-docent-mestral.html` i el PDF es regenera amb
      `npm run manual`. Cal repassar-lo quan canviïn els passos bàsics (crear classe, importar, posar notes, butlletins).
- [x] `README.md` i `public/info.html` amb les funcions de desembre, i captures noves de la pàgina d'informació
      (`npm run info-captures`, amb l'app compilada servida al port 4401) (v1.65.2).
- [x] Sonòmetre a les eines d'aula (v1.66.0). Només mesura el volum; no grava.
- [x] La imatge per a xarxes socials (`public/img/og-info.png`): revisada; és un cartell amb el lema, sense cap captura
      de l'app, i continua valent.
- [x] Adjunts i classe eliminada (v1.67.1): eliminar una classe no esborra res de Drive (ni el fitxer ni els adjunts, que
      farien falta per recuperar-la). Ara l'avís ho diu i compta els adjunts, i els que es pugen de nou duen el nom
      de la classe a la descripció del fitxer de Drive.
- [x] El lector de PDF es desa amb l'app: els PDF adjunts s'obren sense connexió (v1.67.1).
- [x] Adjunts: s'avisa quan queda poc espai, i els darrers 20 MB es reserven per a les notes (v1.73.0). El
      Chrome no diu l'espai real (sempre «10 GB»): es comprova escrivint-hi un tros buit.
- [x] Noms del GestIB en majúscules: es passen a minúscules en importar i, si es vol, els que ja hi eren (v1.73.0).
- [ ] Sense la referència de la darrera sincronització (cas rar: dades del navegador mig esborrades), dos canvis
      a la mateixa nota es resolen per data i el que perd pot no quedar al registre de conflictes.
- [ ] Dependències: queden 7 avisos de `npm audit` (glob, minimatch, plist), tots d'eines per compilar l'app
      d'iPhone; no van dins la web. Es resolen pujant Capacitor CLI de versió major.
- [x] Registres de Caddy: un fitxer cada dia, i cap de més de 30 dies; nginx ja no apunta visites (v1.73.0). El fitxer
      que hi havia abans del canvi caduca cap al 27-01-2027.

## Blindar el desat i la sincronització

Principis: Mestral no esborra mai res pel seu compte; cada classe té un sol fitxer i se sap
quin és; «Tot desat» només surt quan és veritat; qualsevol desajust es mostra al docent.

**Fase 1 (fet, v1.27.0):** còpies diàries de cada classe dins Mestral (30 dies) i abans de
rebre canvis d'un altre dispositiu, amb «Recuperar»; les còpies fusionades es reanomenen
«Fusionada_…» en lloc d'anar a la paperera; registre de qui desa a cada fitxer i avís si un
co-tutor amb accés fa 10 dies que no hi desa; panell «Seguretat i sincronització» a la
configuració de la classe, amb «Copiar l'estat» (sense dades d'alumnes).

**Fase 2 (fet, v1.28.0):** cada fitxer de classe porta una marca invisible amb l'identificador
de la classe (`appProperties`) i les còpies es troben per aquí, encara que s'hagin mogut de
carpeta; Mestral ja no crea mai pel seu compte un fitxer nou per a una classe que ja en tenia
(s'atura, avisa, i el docent el pot crear des del panell); després de pujar es comprova amb
l'MD5 de Drive que s'ha desat exactament el que s'ha enviat (si no quadra, es torna a llegir el
fitxer abans de donar error); una versió per dia es marca per guardar-la sempre a l'historial
de Drive i el panell en deixa recuperar qualsevol.

**Auditoria (fet, v1.30.0):** revisió de tot el desat i la sincronització.

- *Fitxer il·legible:* una dada estranya d'un docent (una nota sense valor, un nombre no vàlid,
  un text molt llarg) ja no pot deixar el fitxer de Drive il·legible per a tothom: l'esquema és
  tolerant en llegir i, abans de pujar, es comprova que el que es puja es podrà tornar a llegir.
- *Fusió:* amb la referència de la darrera sincronització (`sync-base.ts`) se sap qui ha canviat
  cada cosa pel contingut, no pels rellotges. Camps diferents del mateix element es conserven
  tots dos; reunions amb famílies, observacions per trimestre i conjunts d'equips es fusionen
  element per element; una nota o una rúbrica mai es barregen per dins. Els empats es desfan
  igual a tots els dispositius. La configuració de la classe es fusiona com la resta i deixa
  registre. Un fitxer no pot esborrar la classe als altres.
- *Historial de Drive:* el fitxer només es torna a pujar si el resultat és diferent del que hi
  ha (abans cada 3 minuts, i s'esgotaven les ~100 versions que guarda Drive).
- *Desat local:* «desat» vol dir que la base de dades ho ha confirmat; un canvi mai duu una data
  anterior a allò que substitueix; es demana al navegador emmagatzematge persistent.
- *Còpies de seguretat:* restaurar és una sola escriptura, amb còpia prèvia de cada classe, no
  canvia el fitxer de Drive de la classe i el que es restaura arriba a Drive.
- *No encallar-se:* temps màxim a totes les peticions a Drive; una classe amb error no fa esperar
  les altres; una sola sincronització per classe (també entre pestanyes); una llista de Drive
  fallida no es llegeix com «no hi ha cap fitxer»; no s'escriu si no es pot comprovar la versió;
  llistes de més de 100 fitxers; les pestanyes s'avisen dels canvis.
- *Conflictes:* el registre diu quins camps s'havien perdut; recuperar-ne un ja no treu la foto de
  l'alumne ni desconnecta la classe de Drive.
- *Proves:* simulació de 2-4 dispositius amb milers d'històries a l'atzar (sense connexió,
  pujades fallides, rellotges mal posats): tots acaben igual i cap canvi es perd en silenci.

Queda obert de l'auditoria:

- [ ] Primera sincronització d'un dispositiu amb la v1.30 (encara sense referència): es fa com
      abans, per dates. A partir de la segona ja és camp per camp.
- [x] Esborrats reals (no marcats) en tres llocs. Revisats (desembre de 2026): cap dels tres
      pot fer perdre feina ni fer «ressuscitar» dades des de Drive, i es deixen com estan:
  - *Desfer una importació d'estructura a mitges*: esborra activitats d'una classe que no
    s'ha arribat a crear; sense classe no es poden haver pujat mai a Drive.
  - *Recarregar la demo*: demana confirmació, només toca «6è Primària A» de demostració i
    la torna a deixar sense còpia a Drive, així que res no hi pot tornar des del núvol.
  - *Notes duplicades d'una cel·la* (sincronització): l'índex únic alumne+activitat no deixa
    tenir-ne dues a la mateixa cel·la, ni que una estigui marcada com a esborrada. La que
    sobra queda al registre de conflictes (es pot recuperar) i, com que tots els
    dispositius trien la mateixa, no torna; ho prova la simulació amb notes antigues.
- [ ] Entre «comprovar la versió» i «escriure» a Drive queda una finestra d'uns mil·lisegons en
      què un altre docent pot desar. Es corregeix sol a la sincronització següent (el seu
      dispositiu torna a fusionar i pujar), però amb `If-Match`/ETag no existiria.
- [ ] El registre de conflictes guarda els 50 darrers. (Si no hi caben, se'n van primer els revisats i després
      els més antics; v1.70.0.)
- [ ] Versions 1.29 i anteriors pugen el fitxer cada 3 minuts: mentre un co-tutor no
      s'actualitzi, l'historial de Drive d'aquella classe es continua omplint.

- [ ] Comprovar amb comptes reals que els clients d'escriptori i d'iOS són al mateix projecte
      de Google Cloud que la web: si no, amb `drive.file` no veurien els fitxers creats per la
      web (ni la marca de la classe).
- [ ] **Fase 3 · proves molt més dures**
  - ~~Prova automàtica amb diversos «ordinadors» que fa operacions a l'atzar~~ (fet a
    l'auditoria, `tests/sync-simulation.test.ts`; falta fer-la també amb navegadors reals i el
    Drive simulat: sessió caducada, fitxers esborrats).
  - Prova real amb dos comptes de Google, obligatòria abans de publicar canvis de
    sincronització.
  - Canvis de sincronització primer a un dispositiu de prova una setmana.
- [ ] Les versions 1.26.x i anteriors no saben que una còpia «Fusionada_…» ja no és la bona:
      si algun dispositiu no s'actualitza, hi continuaria desant. Comprovar-ho al panell.

## Auditoria de tota l'aplicació (feta, v1.70.0, desembre de 2026)

Regla que en surt: **el que es veu és el que compta**, i cap pantalla escriu un element sencer: només el que el
docent hi ha canviat, damunt de com és en aquell moment (`nativeDb.update`).

- *Càlculs:* el soroll dels decimals binaris feia que un 5 just pogués sortir com a NA o suspès
  (`services/calculations/round.ts`); fórmules amb coma decimal i comparacions; comprovat amb milers de classes a
  l'atzar contra un càlcul fet a part (`tests/calculation-differential.test.ts`).
- *Canviar l'escala o el tipus d'una activitat amb notes:* es pregunta què se'n fa, es passen i es pot desfer.
- *Formularis:* un canvi que arriba (co-tutor, una altra pestanya) ja no esborra el que s'està escrivint, ni a l'inrevés.
- *Canviar de classe:* cada classe neix de nou; res de l'anterior hi passa.
- *Còpies:* restaurar no fa perdre el que s'ha fet després; una dada estranya no invalida tota la còpia; prova de cap a
  cap (exportar, esborrar-ho tot i restaurar) a la prova de fum.
- *Llistes del GestIB:* el primer alumne ja no es pot perdre; columnes separades, fitxers de l'Excel, repetits.
- *iPad:* la base de dades es torna a obrir sola si el sistema en talla la connexió.
- *Errors:* si una vista falla, la resta continua funcionant; els desats que fallen ho diuen.

Queda obert:

- [x] «Passar al GestIB»: avisar si una nota ha canviat després de marcar l'alumne com a «fet». (v1.71.0: a cada
      alumne es desa què s'hi va posar, `Student.gestibMarks`; avís, recompte al botó, «Ja l'he canviada» i «Deixar-hi AN»)
- [ ] Provar en un iPad de veritat la reconnexió de la base de dades i l'avís sonor del temporitzador (aquí s'han simulat).

## Exportar les notes al GestIB (en espera del servei tècnic)

- [ ] **Preguntar al servei tècnic del GestIB** com s'activa el botó d'importar notes (no tothom
      el té) i quin format de fitxer accepta (CSV/Excel, columnes, identificador de l'alumne,
      escala a primària i a ESO). Amb aquesta resposta i un fitxer d'exemple sense dades reals:
  - Part 1 (feta: v1.26.0, v1.71.0 i v1.72.0): recorregut per trimestre i matèria, en l'ordre del GestIB,
    amb l'arrodoniment visible, alumnes a la frontera marcats i nota final ajustable pel docent.
  - Part 2: botó «Descarregar per al GestIB» amb el fitxer en el format exacte (aparellant
    per `gestibId` si el fitxer el porta).
  - No omplir el formulari del GestIB automàticament (extensió/bookmarklet): fràgil i
    toca un sistema oficial.

## Propostes de funcions (per triar)

Del panell de docents (simulat, 21-10-2026): tutora de primària, professor de mates d'ESO,
especialista itinerant (tauleta/mòbil), mestre de PT i cap d'estudis. Els errors que hi van
sortir ja estan corregits a la v1.24.0; això són les propostes, agrupades. Cal contrastar-les
amb docents reals.

**Final de trimestre (el que més temps estalvia)**
- [x] Banc de frases pròpies per als comentaris del butlletí, amb el nom de l'alumne posat sol
      i suggeriments segons la nota i l'àrea (v1.25.0; sincronitzat amb Drive i a les còpies).
- [x] Nota final d'una àrea ajustable pel docent, amb el motiu, sense perdre el càlcul, i avís si després canvia; alumnes
      a la frontera del nivell següent (v1.72.0, `Student.adjustedGrades`, `services/grades/adjusted-grades.ts`).
- [x] Recorregut guiat per passar les notes al GestIB: alumne per alumne, en l'ordre del GestIB,
      nivell ben gros i marca de «fet» que es recorda (v1.26.0, Vista → Per àrea).
- [ ] Exportació «per al GestIB» (GEST-ID + nivell) quan se sàpiga si el GestIB pot importar.
- [x] Butlletí configurable pel centre: logo del centre, text «el butlletí oficial és el del (logotip fet a la v1.42.0; la resta del text, pendent)
      GestIB», escala IN/SU/BÉ/NT/EX amb nota entera a ESO.

**Nota final defensable (secundària)**
- [x] Marcar una fórmula com a **nota de l'àrea** (que vagi a «Per àrea» i al butlletí), per a les
      recuperacions (`MAX(examen, recuperació)`). Fet a la v1.50.0.
- [x] NP (= 0) i «Exempt» a les cel·les, i avís quan a una fórmula li falta una nota. Fet a la v1.32.0
      (es guarden amb tipus de nota que ja existien: les versions anteriors continuen llegint el fitxer).
- [x] Categories amb percentatge (exàmens 70 %, treball 15 %…) i desglossament de la nota final. Fet a
      la v1.34.0, per àrea (Ajustos de la Classe → Nota per categories). Amb categories, la mitjana global
      és la mitjana de les àrees.
- [ ] Lligar activitats a criteris d'avaluació i competències específiques, amb nota per criteri.
- [x] Exportar la graella a CSV/Excel (notes com a nombres, no «8,5 AN»). Fet a la v1.31.0: botó «Exportar»
      de la graella; respecta el trimestre i les àrees triats, amb nota per àrea, final i nivell.
- [x] Pesos amb dos decimals (ara el camp no accepta 0,25). Fet a la v1.31.1 (també les notes a tota una
      columna, la d'un equip i els punts dels nivells qualitatius).

**Avaluació adaptada (NESE/NEE)**
- [x] Marcar l'alumne amb NESE/NEE i ACS/PI per àrees (icona a la graella). Fet a la v1.55.0 (fitxa, graella, mòbil, diari, filtre «Només NESE» i dreceres a «Qui la fa»).
- [x] Activitats només per a alguns alumnes (sense columnes buides per a la resta). Fet a la v1.51.0.
- [x] Exempt d'una activitat (fora de la mitjana) i «(ACS)» a l'àrea del butlletí. (Exempt fet a la v1.32.0; falta «(ACS)» al butlletí)
- [ ] Objectius del PI a la fitxa, amb estat per trimestre.

**Seguiment de l'alumne**
- [x] Observacions amb data, autor i etiqueta, en ordre cronològic (no un sol quadre). (v1.48.0)
- [x] Una observació curta a qualsevol nota (p. ex. «ha fet la prova amb més temps»), no només a rúbriques. (v1.47.0)
- [x] Recompte de faltes i retards a la fitxa i al butlletí. (v1.43.0: fitxa, fitxa del mòbil, columna «Total» a l'assistència i butlletí)
- [x] Gràfic d'evolució de les notes a la fitxa de l'alumne. (v1.41.0: amb el valor de cada barra)
- [x] Avisos d'alumnes en risc (no arriben al 5 en alguna àrea o moltes faltes). (v1.44.0: marca a la graella, «N alumnes necessiten atenció» amb la llista, fitxa i mòbil)

**Idees d'iDoceo que no tenim (comparativa del desembre de 2026)**
- [x] Estadístiques d'una columna: histograma, mediana, aprovats i suspesos, per nivells (v1.57.0).
- [x] Eines d'aula: triar un alumne a l'atzar (excloent-ne, sense repetir) i temporitzador / cronòmetre a pantalla completa (v1.60.0).
- [x] Icones a les cel·les (deures no fets, material, positiu…) amb comptador per columna i per alumne (v1.62.0).
- [x] Icones pròpies: nom, dibuix, lletra o emoji i color; canviar o amagar les de sempre (v1.63.0).
- [x] Planificador (v1.68.0): horari setmanal i programació per sessió de cada classe, estat de cada sessió i
      passar el pendent a la següent. Es desa amb la classe (`Group.timetable` i `sessionPlans`).
- [x] Planificador: dies no lectius (a una classe o a totes) i imprimir la setmana en A4 apaïsat (v1.69.0).
- [ ] Planificador: copiar la programació a un grup paral·lel i lligar una sessió amb una activitat de la graella.
- [x] Adjunts (fotos i PDF) a una nota o a un alumne; cada fitxer va a part al Drive de qui l'adjunta (v1.65.0).
- [ ] Adjunts: àudio, i que un co-tutor els pugui obrir (amb el permís `drive.file` caldria que triàs cada fitxer,
      o demanar un permís de Drive més ampli). Les còpies automàtiques a una carpeta no els porten.
- [ ] Correu a les famílies (butlletí o avís a un o diversos alumnes); caldrien els correus de les famílies.
- [ ] Dictar notes amb la veu («fila 3, set i mig»).
- [x] Paperera per recuperar una activitat, un alumne o una classe esborrats (v1.59.0).
- [x] Bloquejar una columna perquè no es canviï per error (v1.59.0).
- No: IA integrada (dades a serveis externs), Classroom/Moodle/Teams, exàmens en línia (iDoceo Connect), Apple Pencil.

**Mòbil i tauleta (especialistes)**
- [x] Canviador de classe ràpid des de la barra de dalt i amb la barra plegada (darreres classes a dalt). Fet a la v1.52.0.
- [x] Mode «una activitat × tots els alumnes»: llista vertical amb botons grossos, un toc per alumne. (v1.46.0: vista «Per activitat»)
- [x] Passar llista a pantalla completa (toc = falta, toc llarg = retard) i sense llistes duplicades del mateix dia. Fet a la v1.54.0.
- [x] Nom de l'alumne sempre visible a la «Fitxa alumne» al mòbil; desplegable AE/AN/AS/NA que no surti de la pantalla. (fet a la v1.41.0: el nom i la nota queden fixos a dalt)
- [x] Recordar la darrera vista (v1.52.0).
- [x] Activitats Sí/No amb pes 0 per defecte (seguiment), amb l'explicació al costat del pes (v1.53.0).
- [x] Copiar una activitat a diverses classes alhora (v1.49.0).

**Centre**
- [ ] PIN en obrir l'app i dades xifrades a l'ordinador (portàtil perdut o compartit).
- [x] «Enviar les meves notes d'àrea al tutor» (especialistes → junta) sense obrir tota la classe. Fet a la v1.56.0 («Per àrea» → «Enviar al tutor» / «Rebre notes», per Drive o fitxer).
- [ ] Traspàs d'una sola classe (exportar-la, o crear la de l'any següent a partir d'ella).
- [ ] Rols de co-tutoria per àrea; barem de nivell protegit dins l'estructura compartida.
- [ ] Pàgina per a equips directius: pla de desplegament, guió de formació, FAQ i registre de canvis.
- [ ] Material per al DPD del centre (clàusula per a famílies, esborrany per al registre de tractaments).

**Accessibilitat**
- [x] Graella amb lector de pantalla: la nota dins l'etiqueta de la cel·la, avís en desar, rols de taula (v1.67.0).
- [x] Menú qualitatiu amb fletxes i Enter (Alt+fletxa avall per entrar-hi); etiquetes lligades als camps
      dels formularis, en un sol lloc (`src/services/a11y/link-labels.ts`) (v1.67.0).
- [x] Mode fosc a la configuració de l'app: clar, fosc o com el dispositiu (v1.64.0).
- [x] Mida de lletra i «Més contrast» a la configuració; blau dels botons i gris secundari a 4,5:1 o més (v1.67.0).
- [x] Enllaç «saltar al contingut» (v1.67.0); botons Fitxa/Butlletí amb el nom de l'alumne (v1.39.0).
- [x] Auditoria automàtica amb axe-core a totes les pantalles, en clar, fosc i amb més contrast: `npm run a11y`,
      i a la CI. Cap incompliment greu de WCAG 2.1 AA (v1.67.0). Una eina automàtica en troba una part: no s'ha
      provat amb un lector de pantalla de veritat (VoiceOver, NVDA) ni amb persones que en facin servir.
- [x] Amb la lletra gran al mòbil, la barra de dalt es queda amb el logotip, «Instal·lar» (només la icona) i la classe (v1.67.1).

**Altres**
- [ ] Accés amb Microsoft (OneDrive): aturat fins que la Conselleria aprovi l'aplicació.
- [x] Noms de l'alumnat tallats a la graella a 1366 px; importar del GestIB en majúscules → format de nom. (v1.39.0: nom sencer en dues línies; el nom importat en majúscules, a la v1.73.0)

## A valorar més endavant (amb dades d'ús)

- [ ] **App nativa perquè la sessió de Google no caduqui.** iPhone/iPad: en marxa (IOS.md). Windows: feta (DESKTOP.md), falta el client de Google i provar-la. El web només pot tenir
      testimonis d'1 h (Google no dona testimonis de renovació a pàgines web). Una app
      instal·lada sí que pot guardar-los al lloc segur del sistema: s'entra un cop i prou.
  - Com: embolicar el mateix codi web amb **Capacitor** (iPhone/iPad/Android) i
    **Tauri** o **Electron** (Windows/Mac), amb l'inici de sessió nadiu de Google
    (client OAuth de tipus «iOS», «Android» i «Escriptori» a Google Cloud).
  - Cost: Apple Developer (99 €/any) + Google Play (25 € un cop); revisió de les
    botigues a cada versió; signatura de l'app de Windows (certificat o Microsoft Store);
    mantenir 3-4 distribucions a més del web.
  - Windows: oferir dues descàrregues: **Microsoft Store** (signada; passa les
    polítiques dels ordinadors de centre, actualització automàtica) i **portable**
    (un sol .exe sense instal·lar, opcionalment amb les dades xifrades al costat per
    portar-lo en un llapis USB). La portable no arrenca on hi hagi política de només
    programes aprovats, i no s'actualitza sola.
  - Quan: si les estadístiques mostren molts docents i el clic diari d'inici de sessió
    és la queixa principal. Alternativa descartada: servidor propi amb les claus de
    Drive de tothom (barat, però trenca «cap dada al servidor»).

- [ ] **Inici de sessió amb Microsoft (OneDrive)**, com a alternativa a Google. Avantatge:
      Microsoft dona a les webs sessions de 24 h renovades en silenci (Google, 1 h).
  - Prova feta el 19-09-2026: app de prova registrada al directori propi d'Azure
    (compte personal), **Application (client) ID `7f550929-7e46-4246-9d6f-1578395e5a86`**,
    SPA, redirect `https://mestral.online`, multitenant + comptes personals.
    Entrant amb el compte de la Conselleria (`ibeducacio.eu`) → **«Need admin approval»**:
    el tenant no permet que els docents autoritzin apps externes; cal que un
    administrador de la Conselleria l'aprovi (un cop per a tothom).
  - Següent pas: demanar-ho a informàtica de la Conselleria amb l'ID, els permisos
    (`openid profile email offline_access Files.ReadWrite.AppFolder`), l'enllaç d'aprovació
    `https://login.microsoftonline.com/organizations/adminconsent?client_id=7f550929-7e46-4246-9d6f-1578395e5a86`
    i la política de privadesa. Pendent també de provar amb només permisos d'identitat
    (sense OneDrive) per saber si el bloqueig és total o només per a permisos de fitxers.
  - Feina si s'aprova: capa de núvol amb dos proveïdors (Drive/OneDrive via Microsoft
    Graph), dos botons a la pantalla d'accés, CSP (login.microsoftonline.com,
    graph.microsoft.com), política de privadesa. Co-tutoria només entre docents del
    mateix proveïdor. Opcional: restringir l'accés per domini/tenant al codi.
