import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/common/ErrorBoundary';
// Tipografia de l'app, servida des del mateix origen (la CSP no permet fonts externes).
// Fins ara «Inter» es declarava però mai es carregava: cada ordinador mostrava una lletra diferent.
import './fonts.css';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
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
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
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
