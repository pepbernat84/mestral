import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/common/ErrorBoundary';
// Tipografia de l'app, servida des del mateix origen (la CSP no permet fonts externes).
// Fins ara «Inter» es declarava però mai es carregava: cada ordinador mostrava una lletra diferent.
import './fonts.css';
import './index.css';

import { isNativeApp, installNativeLinkHandler } from './services/native/platform';
import { initTheme } from './services/theme';
import { initDisplay } from './services/a11y/display';
import { watchLabels } from './services/a11y/link-labels';
import { PickerBridgePage } from './components/sync/PickerBridgePage';

// https://mestral.online/?picker=1: pàgina que l'app d'iPhone/iPad obre a Safari
// per triar fitxers compartits de Google Drive (vegeu picker-bridge.ts).
const isPickerBridge = !isNativeApp() && new URLSearchParams(window.location.search).get('picker') === '1';

installNativeLinkHandler();
initTheme();
initDisplay();
watchLabels();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      {isPickerBridge ? <PickerBridgePage /> : <App />}
    </ErrorBoundary>
  </React.StrictMode>
);

/**
 * Registre del service worker: permet obrir Mestral sense connexió i
 * instal·lar-lo com a aplicació a l'escriptori.
 *
 * Només en producció (en desenvolupament faria servir una versió en memòria cau
 * en lloc dels canvis que estàs editant) i només en context segur, perquè els
 * service workers requereixen HTTPS.
 */
// A l'app d'iPhone/iPad no cal: els fitxers ja són dins l'app i s'actualitzen amb l'App Store.
if (import.meta.env.PROD && !isNativeApp() && !isPickerBridge && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then(registration => {
        // El navegador només comprova sw.js en obrir l'app. Una pestanya oberta
        // tot el dia no s'assabentaria mai d'una versió nova: ho demanem cada
        // 30 min (App.tsx mostra l'avís «Actualitzar» quan arriba).
        setInterval(() => registration.update().catch(() => {}), 30 * 60 * 1000);
      })
      .catch(err => {
        console.warn('[SW] No s\'ha pogut registrar el service worker:', err);
      });
  });
}
