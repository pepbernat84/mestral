/**
 * tests/deployment.test.ts
 *
 * Comprova la configuració de desplegament web: la Content Security Policy, la
 * PWA i que el servei worker no toqui res de Google.
 *
 * La comprovació més útil és la darrera: recorre el codi font buscant orígens
 * externs i falla si algú n'afegeix un que la CSP no cobreix.
 */

import fs from 'node:fs';
import path from 'node:path';
import { check } from './helpers';

const ROOT = path.resolve(__dirname, '..', '..');
const read = (...p: string[]) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');

const indexHtml = read('index.html');
const deployDoc = read('DESPLEGAMENT.md');
const swSource = read('public', 'sw.js');

// ---------------------------------------------------------- Analitzador CSP
const FETCH_DIRECTIVES = new Set([
  'script-src', 'style-src', 'img-src', 'font-src',
  'connect-src', 'frame-src', 'object-src', 'media-src', 'worker-src',
]);

function parsePolicy(csp: string): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const part of csp.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length) map[tokens[0].toLowerCase()] = tokens.slice(1);
  }
  return map;
}

function matchesSource(source: string, url: string): boolean {
  if (source === "'none'") return false;
  if (source === '*') return true;
  if (source.startsWith("'")) return false; // 'self' mai casa amb un origen extern
  if (/^[a-z][a-z0-9+.-]*:$/i.test(source)) return url.startsWith(source);
  let s = source;
  let scheme: string | null = null;
  const m = s.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (m) { scheme = m[1].toLowerCase(); s = s.slice(m[0].length); }
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (scheme && u.protocol.replace(':', '') !== scheme) return false;
  const host = s.split('/')[0];
  return host.startsWith('*.') ? u.hostname.endsWith(host.slice(1)) : u.hostname === host;
}

function allows(policy: Record<string, string[]>, directive: string, url: string): boolean {
  const sources = policy[directive]
    ?? (FETCH_DIRECTIVES.has(directive) ? policy['default-src'] : undefined);
  return sources ? sources.some(s => matchesSource(s, url)) : true;
}

// ------------------------------------------------------------------ Proves
const metaMatch = indexHtml.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
check('index.html porta la CSP en un <meta>', !!metaMatch);

const csp = metaMatch ? metaMatch[1] : '';
const policy = parsePolicy(csp);

check("default-src és 'self'", JSON.stringify(policy['default-src']) === JSON.stringify(["'self'"]));
check('permet la llibreria d\'inici de sessió de Google',
  allows(policy, 'script-src', 'https://accounts.google.com/gsi/client'));
check("permet l'API de Google Drive",
  allows(policy, 'connect-src', 'https://www.googleapis.com/drive/v3/files'));
check("permet les fotos de l'alumnat (data: URI)",
  allows(policy, 'img-src', 'data:image/jpeg;base64,AA'));
check('permet la foto de perfil del docent',
  allows(policy, 'img-src', 'https://lh3.googleusercontent.com/a/x'));

check('NO permet exfiltrar dades a un origen arbitrari',
  !allows(policy, 'connect-src', 'https://evil.example.com/collect'));
check('NO permet carregar scripts d\'una CDN',
  !allows(policy, 'script-src', 'https://cdn.jsdelivr.net/x.js'));
check("object-src és 'none'", JSON.stringify(policy['object-src']) === JSON.stringify(["'none'"]));
check("no hi ha 'unsafe-eval' enlloc", !csp.includes('unsafe-eval'));
check("frame-ancestors no va al <meta>, perquè allà s'ignora",
  !csp.includes('frame-ancestors'));
check('...però sí a la capçalera documentada a DESPLEGAMENT.md',
  /Content-Security-Policy:[^\n]*frame-ancestors 'none'/.test(deployDoc));

// --------------------------------- Cap origen del codi pot quedar fora de la CSP
const origins = new Set<string>();
const walk = (dir: string) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else if (/\.(ts|tsx|html)$/.test(entry.name)) {
      // Cal exigir almenys un punt: si no, un "https://" dins un text en prosa
      // (per exemple el missatge d'avís de connexió no segura) es prendria per un origen.
      for (const m of read(path.relative(ROOT, p)).matchAll(/https?:\/\/[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+/g)) {
        const host = new URL(m[0]).hostname;
        // Els espais de noms XML (xmlns) i els enllaços de documentació dins
        // comentaris no són recursos que es descarreguin mai. mestral.online és
        // la pròpia web: l'app d'iPhone/iPad l'obre a Safari, no la carrega.
        // mail.google.com: «Suggeriments» hi obre una pestanya nova per escriure un
        // correu (navegació), no és cap recurs que la pàgina descarregui. www.gnu.org:
        // l'enllaç al text de la llicència (AGPL) de «Quant a».
        if (!/^(www\.w3\.org|tauri\.app|schema\.tauri\.app|vitejs\.dev|developer\.mozilla\.org|github\.com|cdn\.sheetjs\.com|localhost|mestral\.online|mail\.google\.com|www\.gnu\.org)$/.test(host)) {
          origins.add(m[0]);
        }
      }
    }
  }
};
walk(path.join(ROOT, 'src'));
for (const m of indexHtml.matchAll(/https?:\/\/[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+/g)) origins.add(m[0]);

const uncovered = [...origins].filter(o =>
  !['script-src', 'connect-src', 'img-src', 'frame-src', 'style-src'].some(d => allows(policy, d, o)));
check('cap origen extern usat pel codi queda fora de la CSP',
  uncovered.length === 0, `sense cobrir: ${uncovered.join(', ')}`);

// El motor de fórmules és un analitzador de veritat: això és el que permet no
// haver de posar 'unsafe-eval' a la política.
let usesEval = false;
const scanEval = (dir: string) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) scanEval(p);
    else if (/\.(ts|tsx)$/.test(entry.name)) {
      const text = read(path.relative(ROOT, p))
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      if (/\beval\s*\(|new\s+Function\s*\(/.test(text)) usesEval = true;
    }
  }
};
scanEval(path.join(ROOT, 'src'));
check("cap codi usa eval() ni new Function()", !usesEval);

// ------------------------------------------------------------------ PWA
let manifest: any = null;
try { manifest = JSON.parse(read('public', 'manifest.webmanifest')); } catch { /* queda null */ }

check('el manifest és JSON vàlid', manifest !== null);
check('declara nom, abast i mode de visualització',
  !!manifest?.name && !!manifest?.scope && manifest?.display === 'standalone');
check('té almenys una icona', Array.isArray(manifest?.icons) && manifest.icons.length > 0);
check('index.html enllaça el manifest', /<link rel="manifest"/.test(indexHtml));
check('el service worker es registra des de main.tsx',
  /serviceWorker[\s\S]*register\('\.\/sw\.js'\)/.test(read('src', 'main.tsx')));

check('el service worker ignora explícitament els altres orígens',
  /origin !== self\.location\.origin/.test(swSource));
check('només intercepta peticions GET', /method !== 'GET'/.test(swSource));
check('fa xarxa primer, per no servir versions velles amagades',
  swSource.indexOf('fetch(request)') < swSource.indexOf('caches.match(request)'));
check('neteja les memòries cau antigues en activar-se', /caches\.delete/.test(swSource));

// ----------------------------------------------- Requisits per al servidor
for (const [what, re] of [
  ['HTTPS és obligatori', /HTTPS és obligatori/i],
  ["registrar l'origen a Google", /Authorized\s+JavaScript\s+origins/],
  ['no guardar index.html ni sw.js a la memòria cau', /no-cache/],
  ['pujar CACHE_NAME en publicar una versió', /CACHE_NAME/],
] as [string, RegExp][]) {
  check(`DESPLEGAMENT.md explica: ${what}`, re.test(deployDoc));
}

// ------------------------------------ Purga d'ordinadors compartits (RGPD)
// `GoogleAuthService.signOut()` sense argument recarrega la pàgina. Cridat abans
// de `purgeAllLocalData()`, la recàrrega matava la transacció d'IndexedDB i les
// dades de l'alumnat es quedaven a l'ordinador de la sala de professors.
// (SyncStatusBadge.tsx tenia un diàleg de purga que no s'obria enlloc; s'ha
//  tret i la purga és només a Configuració.)
for (const file of [
  ['src', 'components', 'modals', 'AppSettingsModal.tsx'],
]) {
  const source = read(...file).replace(/\/\/.*$/gm, '');
  const name = file[file.length - 1];
  const purgeAt = source.indexOf('await purgeAllLocalData()');
  const reloadAt = source.indexOf('window.location.reload()', purgeAt);

  check(`${name}: la purga s'espera (await) abans de recarregar`,
    purgeAt !== -1 && reloadAt !== -1 && purgeAt < reloadAt);
  check(`${name}: cap signOut() amb recàrrega implícita abans de la purga`,
    !/GoogleAuthService\.signOut\(\s*\)/.test(source.slice(0, purgeAt)));
}

// ------------------------------------------------ Cap diàleg natiu del navegador
// alert()/confirm()/prompt() no es poden estilar, en una PWA d'iOS o un WebView
// poden quedar bloquejats i retornar «cancel·lat» sense explicació. Tot passa
// pels diàlegs propis (ConfirmDialog, PasswordDialog).
let nativeDialogs: string[] = [];
const scanDialogs = (dir: string) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) scanDialogs(p);
    else if (/\.(ts|tsx)$/.test(entry.name)) {
      const text = read(path.relative(ROOT, p)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      // `prompt(): Promise<void>` és la signatura del BeforeInstallPromptEvent (PWA), no un diàleg.
      if (/(?<![\w.])(window\.)?(alert|confirm|prompt)\s*\((?!\)\s*:)/.test(text)) nativeDialogs.push(path.relative(ROOT, p));
    }
  }
};
scanDialogs(path.join(ROOT, 'src'));
check('cap component usa alert(), confirm() ni prompt() natius', nativeDialogs.length === 0, nativeDialogs.join(', '));

// La pàgina per a administradors de centre mostra l'identificador de client
// de Google: ha de ser el mateix que fa servir l'app (si no, autoritzarien
// una aplicació que no és la nostra i els docents continuarien bloquejats).
{
  const authSrc = read('src/services/gdrive/auth.ts');
  const clientId = /DEFAULT_CLIENT_ID = '([^']+)'/.exec(authSrc)?.[1] ?? '';
  const adminPage = read('public/administradors.html');
  check("la pàgina d'administradors porta el Client ID de l'app", clientId.length > 20 && adminPage.includes(clientId));
}

// Cloudflare Tunnel (docker-compose.tunnel.yml): el mateix Caddyfile per als dos
// modes, cap port obert, i el testimoni del túnel mai dins la imatge ni al repositori.
{
  const caddyfile = read('Caddyfile');
  const stats = read('stats.caddy');
  const tunnel = read('docker-compose.tunnel.yml');
  const sites = [...caddyfile.matchAll(/^(\S*mestral\.online)\s*\{/gm)].map(m => m[1]);
  check('tots els llocs de Caddy porten {$SITE_PREFIX} (http:// darrere del túnel)',
    sites.length >= 2 && sites.every(s => s.startsWith('{$SITE_PREFIX}')) && /^\{\$SITE_PREFIX\}stats\.mestral\.online/m.test(stats));
  check('darrere del túnel, el registre agafa la IP real del visitant (Cf-Connecting-Ip)',
    /trusted_proxies static private_ranges/.test(caddyfile) && /client_ip_headers Cf-Connecting-Ip/.test(caddyfile));
  const open = read('docker-compose.ports.yml');
  const base = read('docker-compose.yml');
  check('els registres amb adreces IP caduquen: un fitxer cada dia, 29 dies, i nginx no n\'apunta cap',
    /roll_at 00:00/.test(caddyfile) && /roll_keep_for 696h/.test(caddyfile) && /image: caddy:2\.11-alpine/.test(base) && /^\s*access_log off;/m.test(read('nginx.conf')));
  check('per defecte no es publica cap port cap a fora (només el de comprovació, dins el Mac)',
    [...base.matchAll(/^\s*- "([^"]*\d:\d+[^"]*)"/gm)].map(m => m[1]).join() === '127.0.0.1:8080:80' && /SITE_PREFIX: "http:\/\/"/.test(base) && /ports: !reset \[\]/.test(tunnel));
  check('els ports 80 i 443 només s\'obren si es demana, i llavors amb certificat propi', /"80:80"/.test(open) && /"443:443"/.test(open) && /SITE_PREFIX: ""/.test(open));
  check('el testimoni del túnel no va ni al repositori ni a la imatge de Docker',
    /^tunnel\.env$/m.test(read('.gitignore')) && /^tunnel\.env\*$/m.test(read('.dockerignore')) && !/TUNNEL_TOKEN=eyJ[A-Za-z0-9_-]{20,}/.test(tunnel));
}
