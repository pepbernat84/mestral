/**
 * tests/service-worker.test.ts — public/sw.js: obrir Mestral sense connexió o amb una wifi dolenta.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test, assert } from './helpers';

const SOURCE = fs.readFileSync(path.resolve(__dirname, '..', '..', 'public', 'sw.js'), 'utf8');
const ORIGIN = 'https://mestral.test';

/** Un worker de mentida: `net` diu què contesta la xarxa a cada adreça (o llança). */
function worker(net: (url: string) => Promise<Response>, saved: Record<string, string>) {
  const listeners: Record<string, (e: any) => void> = {};
  const key = (r: any) => new URL(typeof r === 'string' ? r : r.url, `${ORIGIN}/`).href;
  const store = new Map(Object.entries(saved).map(([k, v]) => [key(k), v]));
  const caches = {
    match: async (r: any) => (store.has(key(r)) ? new Response(store.get(key(r))) : undefined),
    open: async () => ({ put: async (r: any, res: Response) => { store.set(key(r), await res.text()); }, add: async () => {} }),
    keys: async () => [],
  };
  const self = { location: { href: `${ORIGIN}/sw.js`, origin: ORIGIN }, addEventListener: (n: string, f: any) => { listeners[n] = f; } };
  vm.runInNewContext(SOURCE, { self, caches, fetch: (r: any) => net(key(r)), URL, Response, Promise, console, setTimeout: (f: () => void) => setTimeout(f, 20) });
  return {
    store,
    /** null: el worker no hi intervé (va directe a la xarxa). */
    async get(url: string, mode = 'cors', method = 'GET'): Promise<string | null> {
      let answer: Promise<Response> | null = null;
      const pending: Promise<unknown>[] = [];
      listeners.fetch({ request: { url: key(url), method, mode }, respondWith: (p: Promise<Response>) => { answer = p; }, waitUntil: (p: Promise<unknown>) => { pending.push(p); } });
      if (!answer) return null;
      const res = await (answer as Promise<Response>);
      const text = res.type === 'error' ? 'ERROR' : await res.text();
      await Promise.all(pending);
      return text;
    },
  };
}
const ok = (body: string) => async () => new Response(body);
const later = (body: string, ms = 60) => () => new Promise<Response>(r => setTimeout(() => r(new Response(body)), ms));
const offline = async () => { throw new TypeError('Failed to fetch'); };

test('amb connexió, sempre la versió de la xarxa, i es desa', async () => {
  const w = worker(ok('nova'), { './index.html': 'antiga' });
  assert.equal(await w.get('./index.html', 'navigate'), 'nova');
  assert.equal(w.store.get(`${ORIGIN}/index.html`), 'nova');
});

test('sense connexió, l\'app s\'obre igualment; un fitxer absent falla de veritat', async () => {
  const w = worker(offline, { './index.html': 'app', './': 'app' });
  assert.equal(await w.get('./?picker=1&x=2', 'navigate'), 'app');
  assert.equal(await w.get('./altra.pdf'), 'ERROR');
});

test('wifi lenta: la còpia de seguida i, quan arriba, la nova queda desada', async () => {
  const w = worker(later('nova'), { './': 'antiga' });
  assert.equal(await w.get('./', 'navigate'), 'antiga');
  assert.equal(w.store.get(`${ORIGIN}/`), 'nova');
});

test('wifi lenta i sense còpia: s\'espera, no falla', async () => {
  const w = worker(later('manual'), { './index.html': 'app' });
  assert.equal(await w.get('./manual.pdf'), 'manual');
  assert.equal(await w.get('./info', 'navigate'), 'manual', 'la pàgina d\'informació no es canvia per l\'app');
});

test('servidor caigut (5xx): la còpia, si n\'hi ha', async () => {
  const w = worker(async () => new Response('error 530', { status: 530 }), { './index.html': 'app' });
  assert.equal(await w.get('./', 'navigate'), 'app');
  assert.equal(await w.get('./x.png'), 'error 530');
  assert.equal(w.store.size, 1, 'un error no es desa');
});

test('no es desen adreces amb paràmetres, ni es toca res de Google', async () => {
  const w = worker(ok('pàgina'), {});
  await w.get('./?picker=1&state=abc', 'navigate');
  assert.equal(w.store.size, 0);
  assert.equal(await w.get('https://www.googleapis.com/drive/v3/files'), null);
  assert.equal(await w.get('./desa', 'cors', 'POST'), null);
});
