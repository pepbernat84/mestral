# Pendents

Coses que queden per fer quan hi hagi temps. Marca-les o esborra-les en fer-les.

## Al Mac mini / Google (no cal codi)

- [ ] **Desplegar l'última versió**: `cd ~/Projectes/mestral && git pull && docker compose up -d --build`
      (inclou el text «app gratuïta» a «Quant a» i la pantalla d'accés).
- [ ] **Google Cloud → Branding**: nom «Mestral», correu de suport, `https://mestral.online`,
      política `https://mestral.online/privacitat.html`, condicions `https://mestral.online/condicions.html`.
- [ ] **Google Cloud → Audience**: deixar en *Testing* afegint *test users* (correus dels docents
      del pilot), o **Publish app** per obrir-ho a tothom.
- [ ] **Provar** l'inici de sessió amb Google des de `mestral.online` i la sincronització amb
      Drive entre dos comptes (co-tutoria). És l'única part no verificada.
- [ ] **Estadístiques d'ús** (`stats.mestral.online`), passos a DESPLEGAMENT.md:
  1. DNS a Spaceship: registre `A` `stats` → `84.120.90.205`.
  2. `docker run --rm caddy:2-alpine caddy hash-password --plaintext 'CONTRASENYA'` i crear
     `stats.env` (a partir de `stats.env.example`, hash entre cometes simples).
  3. Afegir a `.env`: `COMPOSE_FILE=docker-compose.yml:docker-compose.stats.yml`.
  4. `docker compose up -d` i obrir https://stats.mestral.online.
- [ ] **Ethernet** al Mac mini: en connectar-lo, tornar a fixar la IP (`networksetup
      -setmanualwithdhcprouter "Ethernet" ...`) i actualitzar la regla de ports del router.

## A l'app (cal versió nova)

- [ ] **Enllaç d'aportacions**: crear la pàgina (Ko-fi recomanat), posar l'URL a
      `DONATION_URL` (src/version.ts), pujar versió i `CACHE_NAME`, desplegar.
- [ ] Repassar la política de privadesa i les condicions (`public/privacitat.html`,
      `public/condicions.html`) per si vols canviar-hi res.
