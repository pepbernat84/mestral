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

const CACHE_NAME = 'mestral-v120';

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

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') return;

  // Tot el que no sigui del nostre origen (Google Identity, Drive API) va
  // directe a la xarxa, sense passar pel worker ni desar-se enlloc.
  if (new URL(request.url).origin !== self.location.origin) return;

  // Si la xarxa tarda més de 2,5 s (wifi d'aula deficient o portal captiu
  // penjat), recorrem directament a la memòria cau sense fer esperar el docent.
  const networkTimeoutMs = 2500;
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('NetworkTimeout')), networkTimeoutMs)
  );

  event.respondWith(
    Promise.race([fetch(request), timeoutPromise])
      .then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
          return response;
        }
        // El servidor no respon bé (p. ex. Cloudflare torna 52x o 530 quan el
        // Mac mini està aturat): és com estar sense connexió. Abans es mostrava
        // la pàgina d'error en lloc de l'app desada, i Mestral «queia» per a
        // tothom encara que el tingués al navegador.
        if (response && response.status >= 500) {
          return caches.match(request).then(cached => {
            if (cached) return cached;
            if (request.mode === 'navigate') return caches.match('./index.html').then(index => index || response);
            return response;
          });
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then(cached => {
          if (cached) return cached;
          // Sense connexió i sense còpia: només una navegació (obrir l'app) ha
          // de rebre l'index.html. Una imatge o un PDF absents han de fallar,
          // no rebre HTML disfressat.
          if (request.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        })
      )
  );
});
