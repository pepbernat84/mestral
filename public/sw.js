/**
 * public/sw.js — Service worker de Mestral
 *
 * Fa dues coses i prou:
 *  1. Que l'app s'obri sense connexió (aules amb wifi dolenta).
 *  2. Que es pugui instal·lar a l'escriptori de Windows com una aplicació.
 *
 * Estratègia: xarxa primer, memòria cau com a reserva. Així el docent sempre
 * rep l'última versió publicada quan hi ha connexió, i mai es queda amb una
 * versió antiga enganxada — cosa que amb una app d'avaluació importa.
 *
 * IMPORTANT: només s'intercepten peticions del mateix origen. Res de Google
 * (inici de sessió, Drive) passa mai per aquí ni es desa mai a la memòria cau.
 *
 * En publicar una versió nova, canvia CACHE_NAME perquè els navegadors
 * descartin la memòria cau anterior.
 */

const CACHE_NAME = 'mestral-v124';

const APP_SHELL = [
  './',
  './index.html',
  './favicon.svg',
  './apple-touch-icon.png',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './manifest.webmanifest',
  // El lector de PDF (importar del GestIB, obrir adjunts): també sense connexió
  './vendor/pdfjs/pdf.min.js',
  './vendor/pdfjs/pdf.worker.min.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      // addAll falla sencer si un sol recurs falla: els afegim d'un en un
      // perquè un fitxer opcional absent no impedeixi instal·lar el worker.
      .then(cache => Promise.all(APP_SHELL.map(url => cache.add(url).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

/** Si la xarxa tarda més (wifi d'aula deficient, portal captiu penjat), s'obre la còpia desada. */
const NETWORK_TIMEOUT_MS = 2500;
/** Adreces de l'app mateixa (l'arrel): les altres pàgines (informació, manual) no s'han de confondre amb ella. */
const APP_PATHS = ['./', './index.html'].map(path => new URL(path, self.location.href).pathname);

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;

  // Tot el que no sigui del nostre origen (Google Identity, Drive API) va
  // directe a la xarxa, sense passar pel worker ni desar-se enlloc.
  if (url.origin !== self.location.origin) return;

  const isNavigation = request.mode === 'navigate';
  const network = fetch(request);

  // El que arriba bé es desa, també si arriba tard. Les pàgines amb paràmetres no: són
  // adreces d'un sol ús (triar un fitxer des de l'app d'iPhone) i s'hi anaven acumulant.
  event.waitUntil(
    network
      .then(response => {
        if (!response.ok || response.status === 206 || (isNavigation && url.search)) return undefined;
        const copy = response.clone();
        return caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      })
      .catch(() => {})
  );

  /** La còpia desada; per obrir l'app, sempre la pàgina principal. */
  const saved = async () =>
    (await caches.match(request)) || (isNavigation && APP_PATHS.includes(url.pathname) ? caches.match('./index.html') : undefined);

  const slow = new Promise(resolve => setTimeout(() => resolve(null), NETWORK_TIMEOUT_MS));
  event.respondWith(
    Promise.race([network, slow])
      .then(async response => {
        // La xarxa tarda: la còpia. Si no n'hi ha, s'espera el que faci falta (abans fallava:
        // amb una wifi lenta, el manual o el lector de PDF no s'obrien mai)
        if (response === null) return (await saved()) || network;
        // El servidor no respon bé (p. ex. Cloudflare torna 52x o 530 quan el
        // Mac mini està aturat): és com estar sense connexió. Abans es mostrava
        // la pàgina d'error en lloc de l'app desada, i Mestral «queia» per a
        // tothom encara que el tingués al navegador.
        if (response.status >= 500) return (await saved()) || response;
        return response;
      })
      // Sense connexió i sense còpia: només una navegació (obrir l'app) ha de
      // rebre l'index.html. Una imatge o un PDF absents han de fallar, no rebre
      // HTML disfressat.
      .catch(async () => (await caches.match(request)) || (isNavigation && (await caches.match('./index.html'))) || Response.error())
  );
});
