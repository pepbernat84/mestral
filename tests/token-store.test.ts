/**
 * tests/token-store.test.ts
 * Persistència de la sessió de Google.
 *
 * El defecte original: el testimoni s'escrivia a sessionStorage però només es
 * llegia si ja n'hi havia còpia en memòria — cosa que després d'una recàrrega mai
 * és certa. El docent tornava a la pantalla d'inici de sessió a cada F5.
 */

import { check } from './helpers';

// Magatzem de sessió falsat, instal·lat ABANS d'importar el mòdul.
function makeStorage() {
  const data: Record<string, string> = {};
  return {
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => { data[k] = String(v); },
    removeItem: (k: string) => { delete data[k]; },
    clear: () => { for (const k of Object.keys(data)) delete data[k]; },
    key: () => null,
    length: 0,
  } as unknown as Storage;
}
(globalThis as any).sessionStorage = makeStorage();

// eslint-disable-next-line @typescript-eslint/no-var-requires
const store = require('../src/services/gdrive/token-store') as
  typeof import('../src/services/gdrive/token-store');

/** Simula un F5: el mòdul perd la memòria del procés, sessionStorage sobreviu. */
const reloadPage = () => store.__resetMemoryCacheForTests();

const validToken = () => ({
  access_token: 'ya29.TESTTOKEN',
  expires_in: 3600,
  expiresAt: Date.now() + 3_600_000,
});

store.clearToken();
store.storeToken(validToken());
store.storeUser({ email: 'mestre@educaib.eu', name: 'Mestre', sub: '123' });

check('el testimoni es llegeix abans de recarregar',
  store.loadToken()?.access_token === 'ya29.TESTTOKEN');

reloadPage();
check('DESPRÉS DE RECARREGAR es recupera de sessionStorage',
  store.loadToken()?.access_token === 'ya29.TESTTOKEN');
check('i el compte del docent també', store.loadUser()?.email === 'mestre@educaib.eu');
check('hasUsableToken ho confirma', store.hasUsableToken() === true);

// La caducitat és el límit real per a ordinadors compartits: un testimoni de
// Google dura una hora, així que una sessió restaurada queda acotada.
store.clearToken();
store.storeToken({ access_token: 'CADUCAT', expires_in: 3600, expiresAt: Date.now() - 1000 });
reloadPage();
check('un testimoni caducat no es retorna', store.loadToken() === null);
check("i s'esborra del magatzem en lloc de quedar-s'hi",
  sessionStorage.getItem('nc_gapi_token') === null);

store.clearToken();
store.storeToken({ access_token: 'GAIREBE', expires_in: 3600, expiresAt: Date.now() + 30_000 });
reloadPage();
check('un testimoni a punt de caducar (<60s) es tracta com a caducat',
  store.loadToken() === null);

// La identitat no és un credencial: es conserva perquè la interfície segueixi
// essent coherent i Google pugui renovar l'autorització en silenci.
store.clearToken();
store.storeToken({ access_token: 'CADUCAT2', expires_in: 3600, expiresAt: Date.now() - 1000 });
store.storeUser({ email: 'mestre@educaib.eu', name: 'Mestre', sub: '123' });
reloadPage();
store.loadToken();
check('en caducar el testimoni la identitat del docent es conserva',
  store.loadUser()?.email === 'mestre@educaib.eu');

store.clearToken();
sessionStorage.setItem('nc_gapi_token', '{no és json');
reloadPage();
check('un testimoni il·legible no fa caure res', store.loadToken() === null);
check('i també es neteja', sessionStorage.getItem('nc_gapi_token') === null);

store.clearToken();
sessionStorage.setItem('nc_gapi_token', JSON.stringify({ foo: 'bar' }));
reloadPage();
check('un testimoni amb forma incorrecta es rebutja', store.loadToken() === null);

store.storeToken(validToken());
store.storeUser({ email: 'x@y.z', name: 'X', sub: '1' });
store.clearToken();
check('clearToken buida testimoni i identitat',
  store.loadToken() === null && store.loadUser() === null);

// Mode privat: sense sessionStorage en absolut
const realStorage = (globalThis as any).sessionStorage;
delete (globalThis as any).sessionStorage;
store.__resetMemoryCacheForTests();
store.storeToken(validToken());
check('sense sessionStorage (mode privat) encara funciona en memòria',
  store.loadToken()?.access_token === 'ya29.TESTTOKEN');

// sessionStorage que llança en accedir-hi (quota, polítiques del navegador)
(globalThis as any).sessionStorage = {
  getItem: () => { throw new Error('bloquejat'); },
  setItem: () => { throw new Error('bloquejat'); },
  removeItem: () => { throw new Error('bloquejat'); },
};
store.__resetMemoryCacheForTests();
let threw = false;
try {
  store.storeToken(validToken());
  store.loadToken();
  store.clearToken();
} catch {
  threw = true;
}
check('un sessionStorage que llança no trenca la sessió', threw === false);

(globalThis as any).sessionStorage = realStorage;
