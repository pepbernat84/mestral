/**
 * scripts/sync-test.mjs
 *
 * Prova de la sincronització amb Google Drive entre DOS ordinadors, amb un
 * Drive fals compartit (no surt res a internet; alumnes inventats).
 *
 * Reprodueix els casos en què els docents perdien feina en canviar
 * d'ordinador: tancar Mestral just després de posar una nota (xarxa lenta),
 * tornar-lo a obrir, obrir la classe a l'altre ordinador, canviar notes
 * mentre es puja i treballar amb la sessió caducada.
 *
 *   npm run build && npm run sync-test
 */

import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';

const PORT = 4321;
const APP = `http://localhost:${PORT}/`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(APP)).ok) return; } catch { /* encara arrenca */ }
    await sleep(500);
  }
  throw new Error('El servidor de prova no ha arrencat');
}
const failures = [];
function expect(name, ok, detail = '') {
  console.log(`  ${ok ? '✓' : '✗'} ${name}${ok || !detail ? '' : `\n      ${detail}`}`);
  if (!ok) failures.push(name);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------- Drive fals, compartit pels dos «ordinadors» ----------------
const drive = { files: new Map(), folder: null, n: 0, patchDelay: 0, allDelay: 0, offline: false, corruptNext: false, log: [] };
const md5 = text => createHash('md5').update(Buffer.from(text, 'utf8')).digest('hex');
/** Desa el contingut com a versió nova del fitxer (amb historial, com Drive). */
function storeContent(f, content, keepForever) {
  // Drive «espatllat»: desa una altra cosa (prova de la comprovació després de desar)
  if (drive.corruptNext) { drive.corruptNext = false; content = content.replace(/"version": ?1/, '"version":2'); drive.log.push('CORRUPT'); }
  f.content = content; f.version = (f.version || 0) + 1; f.modifiedTime = new Date().toISOString();
  f.revisions = [...(f.revisions || []), { id: `rev${f.version}`, modifiedTime: f.modifiedTime, content, keepForever: !!keepForever }];
  return md5(content);
}
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
/** Adjunts (fitxers binaris amb la marca mestralAttachment), a part dels fitxers de classe. */
const attachments = new Map();
async function driveHandler(route, view = {}) {
  const req = route.request(); const url = new URL(req.url()); const method = req.method(); const page = req.frame()?.page();
  if (!drive.offline && !drive.allDelay) {
    const wanted = (url.searchParams.get('q') || '').match(/mestralAttachment' and value='([^']+)'/);
    if (wanted) return json(route, { files: [...attachments].filter(([, f]) => f.mark === wanted[1] && !view.cotutor).map(([id]) => ({ id })) });
    const one = url.pathname.match(/^\/drive\/v3\/files\/(adj[^/]+)$/);
    if (one && method === 'GET') return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: attachments.get(one[1]).data });
    if (one && method === 'DELETE') { attachments.delete(one[1]); return route.fulfill({ status: 204, body: '' }); }
    if (url.pathname === '/upload/drive/v3/files' && (req.postDataBuffer()?.includes('mestralAttachment'))) {
      const raw = req.postDataBuffer(); const first = raw.indexOf('\r\n\r\n') + 4; const metaEnd = raw.indexOf('\r\n--', first);
      const meta = JSON.parse(raw.subarray(first, metaEnd).toString('utf8')); const start = raw.indexOf('\r\n\r\n', metaEnd) + 4; const end = raw.lastIndexOf('\r\n--');
      const id = `adj${attachments.size + 1}`; const data = Buffer.from(raw.subarray(start, end));
      attachments.set(id, { name: meta.name, mark: meta.appProperties.mestralAttachment, data });
      return json(route, { id, size: String(data.length) });
    }
  }
  if (drive.allDelay) await sleep(drive.allDelay);
  if (drive.offline) return route.abort('internetdisconnected');
  const p = url.pathname;
  if (p === '/oauth2/v3/userinfo') return json(route, { email: 'mestra@prova.cat', name: 'Mestra Prova', sub: '1' });
  if (p === '/drive/v3/files' && method === 'GET') {
    const q = url.searchParams.get('q') || '';
    if (q.includes('vnd.google-apps.folder')) return json(route, { files: drive.folder ? [{ id: drive.folder, name: 'Mestral' }] : [] });
    // Drive que no contesta bé a les llistes (prova: no s'ha de llegir com «no hi ha cap fitxer»)
    if (drive.failList) { drive.log.push('LIST-FAIL'); return json(route, { error: { code: 500, message: 'Internal Error' } }, 500); }
    const list = keep => {
      const all = [...drive.files.entries()].filter(([, f]) => keep(f)).map(([id, f]) => ({ id, name: f.name, modifiedTime: f.modifiedTime, shared: !!(f.shared || f.sharedWithMe), ownedByMe: !f.sharedWithMe, appProperties: f.appProperties, owners: [{ emailAddress: 'mestra@prova.cat' }], size: String(f.content.length) }));
      // Llistes per pàgines, com Drive quan hi ha molts fitxers
      if (!drive.pageSize) return json(route, { files: all });
      const from = Number(url.searchParams.get('pageToken') || 0);
      const to = from + drive.pageSize;
      if (from > 0) drive.log.push('PAGE');
      return json(route, { files: all.slice(from, to), ...(to < all.length ? { nextPageToken: String(to) } : {}) });
    };
    // Cerca per la marca de la classe (appProperties)
    const marked = q.match(/appProperties has \{ key='mestralGroupId' and value='([^']+)' \}/);
    if (marked) return list(f => !f.trashed && f.appProperties?.mestralGroupId === marked[1] && (!f.sharedWithMe || view.cotutor));
    // Compartits amb mi: només els veu l'ordinador de la co-tutora
    if (q.includes('sharedWithMe')) return list(f => view.cotutor && f.sharedWithMe && !f.trashed);
    if (q.includes('trashed = true')) return list(f => f.trashed && !f.sharedWithMe);
    return list(f => !f.trashed && !f.sharedWithMe && !f.elsewhere);
  }
  if (p === '/drive/v3/files' && method === 'POST') { drive.folder = 'carpeta1'; return json(route, { id: drive.folder }); }
  let m = p.match(/^\/drive\/v3\/files\/([^/]+)\/revisions(?:\/([^/]+))?$/);
  if (m && method === 'GET') {
    const f = drive.files.get(m[1]); if (!f) return json(route, { error: { code: 404 } }, 404);
    if (m[2]) { const r = (f.revisions || []).find(x => x.id === m[2]); return r ? route.fulfill({ status: 200, contentType: 'application/json', body: r.content }) : json(route, {}, 404); }
    return json(route, { revisions: (f.revisions || []).map(r => ({ id: r.id, modifiedTime: r.modifiedTime, keepForever: r.keepForever })) });
  }
  m = p.match(/^\/drive\/v3\/files\/([^/]+)$/);
  if (m && method === 'GET') {
    const f = drive.files.get(m[1]); if (!f) return json(route, { error: { code: 404 } }, 404);
    if (url.searchParams.get('alt') === 'media') return route.fulfill({ status: 200, contentType: 'application/json', body: f.content });
    // Drive que no diu la versió del fitxer (prova: no s'hi ha d'escriure a cegues)
    if (drive.failVersion && (url.searchParams.get('fields') || '').startsWith('version')) return json(route, { error: { code: 500, message: 'Internal Error' } }, 500);
    return json(route, { version: String(f.version), modifiedTime: f.modifiedTime });
  }
  if (m && method === 'PATCH') { // enviar a la paperera o treure'n
    const f = drive.files.get(m[1]); const t = JSON.parse(req.postData() || '{}').trashed;
    if (f && t === true) { f.trashed = true; drive.log.push('TRASH'); }
    if (f && t === false) { f.trashed = false; drive.log.push('RESTORE'); }
    const newName = JSON.parse(req.postData() || '{}').name;
    if (f && newName) { f.name = newName; drive.log.push('RENAME'); }
    const props = JSON.parse(req.postData() || '{}').appProperties;
    if (f && props) { f.appProperties = { ...f.appProperties, ...props }; drive.log.push('MARK'); }
    return json(route, { id: m[1] });
  }
  m = p.match(/^\/upload\/drive\/v3\/files\/([^/]+)$/);
  if (m && method === 'PATCH') {
    const body = req.postData();
    if (drive.patchDelay) await sleep(drive.patchDelay);
    if (page && page.isClosed()) { drive.log.push('pujada perduda en tancar'); return; } // la pàgina s'ha tancat: no arriba
    const f = drive.files.get(m[1]);
    const keep = url.searchParams.get('keepRevisionForever') === 'true';
    if (keep && drive.keepLimitReached) return json(route, { error: { code: 400, message: 'The maximum number of revisions that can be kept forever has been reached' } }, 400);
    const md5Checksum = storeContent(f, body, keep);
    drive.log.push('PATCH');
    return json(route, { id: m[1], md5Checksum });
  }
  if (p === '/upload/drive/v3/files' && method === 'POST') {
    const body = req.postData(); const parts = body.split(/\r\n--[-0-9]+(?:--)?\r?\n?/).filter(x => x.includes('{'));
    const meta = JSON.parse(parts[0].slice(parts[0].indexOf('{'))); const content = parts[1].slice(parts[1].indexOf('{'));
    const id = 'fitxer' + (++drive.n); const f = { name: meta.name, appProperties: meta.appProperties };
    drive.files.set(id, f); const md5Checksum = storeContent(f, content);
    drive.log.push('CREATE'); return json(route, { id, md5Checksum });
  }
  return json(route, {}, 404);
}
/** El fitxer de Drive té aquesta activitat? (mirant el contingut, no el format del text) */
const hasActivity = (file, id) => JSON.parse(file.content).entities.activities.some(a => a.id === id);
const gradeInDrive = (studentId) => {
  const f = [...drive.files.values()][0]; if (!f) return undefined;
  const g = JSON.parse(f.content).entities.grades.find(x => x.studentId === studentId && !x.isDeleted);
  return g?.value?.score;
};

// ---------------- Un «ordinador»: context de navegador amb sessió de Google ----------------
async function computer(browser, name, tokenMinutes = 50, view = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 850 } });
  await ctx.route('https://www.googleapis.com/**', route => driveHandler(route, view));
  await ctx.route('https://accounts.google.com/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await ctx.route('https://apis.google.com/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await ctx.addInitScript(([mins]) => {
    if (!localStorage.getItem('nc_gapi_user')) {
      localStorage.setItem('nc_gapi_user', JSON.stringify({ email: 'mestra@prova.cat', name: 'Mestra Prova', sub: '1' }));
      localStorage.setItem('nc_gapi_token', JSON.stringify({ access_token: 'tok_prova', expires_in: 3600, expiresAt: Date.now() + mins * 60000 }));
    }
  }, [tokenMinutes]);
  const errors = [];
  const open = async () => {
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
    await page.goto(APP);
    return page;
  };
  return { ctx, open, errors, name };
}
const seed = (page, group, students, activities, grades) => page.evaluate(async ([group, students, activities, grades]) => {
  const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
  const put = (s, items) => new Promise(res => { const tx = db.transaction(s, 'readwrite'); items.forEach(i => tx.objectStore(s).put(i)); tx.oncomplete = res; });
  await put('groups', [group]); await put('students', students); await put('activities', activities); await put('grades', grades);
}, [group, students, activities, grades]);
const localGrade = (page, studentId) => page.evaluate(async sid => {
  const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
  const all = await new Promise(res => { const q = db.transaction('grades').objectStore('grades').getAll(); q.onsuccess = () => res(q.result); });
  return all.find(g => g.studentId === sid && !g.isDeleted)?.value?.score;
}, studentId);
const badge = async page => { const b = page.getByTestId('sync-status'); return (await b.count()) ? `${await b.getAttribute('data-phase')} «${(await b.innerText()).trim()}»` : '(sense botó)'; };
const waitPhase = async (page, phases, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const b = page.getByTestId('sync-status'); if ((await b.count()) && phases.includes(await b.getAttribute('data-phase'))) return true; await sleep(150); } return false; };
const setGrade = async (page, row, value) => {
  await page.locator('tbody tr').nth(row).locator('td').nth(1).click();
  await page.locator('input[aria-label^="Nota numèrica"]').first().fill(String(value));
  await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
};

(async () => {
  await waitForServer();
  const browser = await chromium.launch();
  const now = new Date().toISOString();
  const G = { id: 'g5a', name: '5è A', academicYear: '2026-2027', syncEnabled: true, createdAt: now, updatedAt: now, isDeleted: false };
  const S = ['s1', 's2', 's3'].map((id, i) => ({ id, groupId: 'g5a', name: ['Aina', 'Biel', 'Carla'][i], firstSurname: ['Alfa', 'Beta', 'Gamma'][i], secondSurname: 'Prova', fullName: `${['Alfa', 'Beta', 'Gamma'][i]} Prova, ${['Aina', 'Biel', 'Carla'][i]}`, createdAt: now, updatedAt: now, isDeleted: false }));
  const A = [{ id: 'a1', groupId: 'g5a', code: 'A1', title: 'Control', date: '2026-10-10', term: 'T1', weight: 1, subject: 'MATES', evaluationType: 'NUMERIC', createdAt: now, updatedAt: now, isDeleted: false }];
  const Gr = S.map(s => ({ id: `${s.id}_a1`, studentId: s.id, activityId: 'a1', groupId: 'g5a', value: { type: 'NUMERIC', score: 5 }, createdAt: now, updatedAt: now, isDeleted: false }));

  // ===== Ordinador A: classe nova, primera pujada =====
  const pcA = await computer(browser, 'A');
  let a = await pcA.open();
  await a.evaluate(() => 0); await seed(a, G, S, A, Gr); await a.reload();
  await a.locator('tbody tr').first().waitFor();
  for (let i = 0; i < 80 && !drive.log.includes('CREATE'); i++) await sleep(250);
  await waitPhase(a, ['IDLE'], 20000);
  expect('la primera sincronització crea el fitxer a Drive', drive.log.includes('CREATE') && gradeInDrive('s1') === 5, drive.log.join(','));
  expect('el botó diu «Tot desat»', (await badge(a)).startsWith('IDLE «Tot desat'), await badge(a));
  {
    const devices = Object.values(JSON.parse([...drive.files.values()][0].content).devices || {});
    expect('el fitxer de la classe porta la marca de la classe (appProperties)', [...drive.files.values()][0].appProperties?.mestralGroupId === 'g5a');
    expect('el fitxer de Drive registra qui hi desa i des de quin dispositiu',
      devices.length === 1 && devices[0].email === 'mestra@prova.cat' && /^Web/.test(devices[0].label) && !!devices[0].appVersion, JSON.stringify(devices));
  }

  // ===== Tancar just després de posar una nota (xarxa lenta) =====
  drive.patchDelay = 4000;
  await setGrade(a, 0, 9);
  await sleep(1500); // la pujada ha començat però no ha acabat
  expect('mentre puja, el botó ho diu', (await badge(a)).includes('SYNCING'), await badge(a));
  let askedOnClose = false;
  a.on('dialog', d => { if (d.type() === 'beforeunload') askedOnClose = true; d.accept().catch(() => {}); });
  await a.close({ runBeforeUnload: true }); await sleep(600);
  if (!a.isClosed()) await a.close();
  await sleep(4500);
  expect('tancar amb canvis per desar avisa', askedOnClose);
  expect('(la pujada interrompuda no ha arribat a Drive)', gradeInDrive('s1') === 5);

  // ===== Tornar a obrir al mateix ordinador: es puja el que va quedar pendent =====
  drive.patchDelay = 0;
  a = await pcA.open();
  await a.locator('tbody tr').first().waitFor();
  await sleep(500); await waitPhase(a, ['IDLE'], 20000);
  expect('en tornar a obrir Mestral es puja el que va quedar pendent', gradeInDrive('s1') === 9, String(gradeInDrive('s1')));

  // ===== Ordinador B: té la classe d'abans; en obrir-la baixa la feina d'A =====
  const pcB = await computer(browser, 'B');
  const b = await pcB.open();
  const fileId = [...drive.files.keys()][0];
  await seed(b, { ...G, driveFileId: fileId, lastSyncedAt: new Date(Date.now() + 1000).toISOString() }, S, A, Gr); // còpia vella (s1 = 5), sincronitzada abans
  const t0 = Date.now(); await b.reload(); await b.locator('tbody tr').first().waitFor();
  let seen = false; for (let i = 0; i < 40 && !seen; i++) { await sleep(250); seen = (await localGrade(b, 's1')) === 9; }
  expect(`l'altre ordinador baixa la feina en obrir la classe (${((Date.now() - t0) / 1000).toFixed(1)} s)`, (await localGrade(b, 's1')) === 9 && (await b.locator('tbody').innerText()).includes('9'));

  // ===== Canvis durant una pujada: no es perden =====
  drive.patchDelay = 2500;
  await setGrade(b, 1, 7);            // comença una pujada (1 s d'espera + 2,5 s de pujada)
  await sleep(1800);
  await setGrade(b, 2, 6);            // durant la pujada
  await sleep(300);

  drive.patchDelay = 0;
  await sleep(1500); await waitPhase(b, ['IDLE'], 20000);
  expect('una nota posada durant una pujada no torna al valor d\'abans', (await localGrade(b, 's3')) === 6, String(await localGrade(b, 's3')));
  expect('i també arriba a Drive', gradeInDrive('s2') === 7 && gradeInDrive('s3') === 6, `${gradeInDrive('s2')} ${gradeInDrive('s3')}`);

  // ===== Sessió caducada: avís visible i canvis pendents =====
  await b.evaluate(() => { const t = JSON.parse(localStorage.getItem('nc_gapi_token')); t.expiresAt = Date.now() - 1000; localStorage.setItem('nc_gapi_token', JSON.stringify(t)); });
  await b.reload(); await b.locator('tbody tr').first().waitFor(); await sleep(1500);
  await setGrade(b, 0, 4);
  await sleep(2500);
  const banner = b.getByTestId('sync-attention');
  expect('amb la sessió caducada, el botó diu «Còpia aturada»', (await badge(b)).startsWith('ERROR «Còpia aturada'), await badge(b));
  expect('i surt la franja d\'avís amb la classe', (await banner.count()) > 0 && (await banner.innerText()).includes('5è A'));
  expect('cap conflicte fals', (await b.evaluate(() => JSON.parse(localStorage.getItem('mestral_sync_conflicts') || '[]').length)) === 0);

  // ===== Una rúbrica amb un criteri sense títol al fitxer de Drive =====
  // Abans: «El fitxer de Drive té un format que no reconeixem» i la classe deixava de sincronitzar-se
  {
    const f = drive.files.get(fileId); const content = JSON.parse(f.content);
    content.entities.activities.push({ ...A[0], id: 'a2', code: 'A2', title: 'Exposició', evaluationType: 'RUBRIC', updatedAt: new Date().toISOString(),
      config: { rubricConfig: { criteria: [{ id: 'c1', weight: 1, levels: [{ title: 'Excel·lent', points: 4, description: 'Molt bé' }, { title: 'No assolit', points: 1, description: 'Encara no' }] }] } } });
    f.content = JSON.stringify(content); f.version++; f.modifiedTime = new Date().toISOString();
    await a.reload(); await a.locator('tbody tr').first().waitFor(); await sleep(500);
    const ok = await waitPhase(a, ['IDLE'], 15000);
    const local = await a.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      return new Promise(res => { const q = db.transaction('activities').objectStore('activities').get('a2'); q.onsuccess = () => res(q.result); });
    });
    expect('un criteri de rúbrica sense títol a Drive no atura la sincronització', ok && local?.config?.rubricConfig?.criteria?.[0]?.title === '', await badge(a));
  }

  // ===== La mateixa classe en dos fitxers de Drive (cas real) =====
  // Un altre ordinador va crear un segon fitxer de 5è A amb una activitat que només hi és.
  {
    const original = drive.files.get(fileId);
    const content = JSON.parse(original.content);
    content.entities.activities.push({ ...A[0], id: 'a-dup', code: 'A9', title: 'Activitat del duplicat', updatedAt: new Date().toISOString() });
    drive.files.set('fitxer0', { name: original.name, content: JSON.stringify(content), version: 1, modifiedTime: new Date().toISOString() });
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    let merged = false; for (let i = 0; i < 60 && !merged; i++) { await sleep(250); merged = drive.log.includes('RENAME'); }
    await waitPhase(a, ['IDLE'], 15000);
    const local = await a.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const all = await new Promise(res => { const q = db.transaction('activities').objectStore('activities').getAll(); q.onsuccess = () => res(q.result); });
      const g = await new Promise(res => { const q = db.transaction('groups').objectStore('groups').get('g5a'); q.onsuccess = () => res(q.result); });
      return { dup: all.some(x => x.id === 'a-dup' && !x.isDeleted), driveFileId: g.driveFileId };
    });
    const kept = drive.files.get('fitxer0');
    expect('dos fitxers de la mateixa classe: es fusionen en un (el mateix per a tothom) i l\'altre no s\'esborra',
      merged && local.dup && local.driveFileId === 'fitxer0' && !drive.files.get(fileId).trashed && drive.files.get(fileId).name.startsWith('Fusionada_')
      && !drive.log.includes('TRASH')
      && hasActivity(kept, 'a-dup') && hasActivity(kept, 'a2'),
      JSON.stringify({ merged, ...local }));
    const toastText = await a.locator('body').innerText();
    expect('i el docent en rep l\'avís', /còpies de «5è A» a Drive s'han unificat/.test(toastText));

    // El fitxer de la classe s'esborra de Drive (p. ex. el docent sense voler).
    // Abans se'n creava un de nou en silenci; ara s'atura i ho decideix el docent.
    drive.files.delete('fitxer0');
    const createsBefore = drive.log.filter(x => x === 'CREATE').length;
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    const stopped = await waitPhase(a, ['ERROR'], 15000);
    expect('si el fitxer desapareix de Drive, NO se\'n crea un de nou: s\'atura i ho diu',
      stopped && drive.log.filter(x => x === 'CREATE').length === createsBefore, await badge(a));
    await a.getByTitle('Ajustos de la classe (àrees, centre, capçalera)').click();
    await a.getByRole('button', { name: /Seguretat i sincronització/ }).click();
    await a.getByRole('button', { name: 'Crear un fitxer nou a Drive' }).click();
    await a.getByRole('button', { name: 'Crear un fitxer nou', exact: true }).click();
    let recreated = false; for (let i = 0; i < 60 && !recreated; i++) { await sleep(250); recreated = drive.log.filter(x => x === 'CREATE').length > createsBefore; }
    await waitPhase(a, ['IDLE'], 15000);
    const created = [...drive.files.values()].find(f => f.appProperties?.mestralGroupId === 'g5a' && !f.name.startsWith('Fusionada_'));
    expect('...i el docent el pot crear des del panell (ja amb la marca de la classe)', recreated && !!created && (await badge(a)).startsWith('IDLE'), await badge(a));
    await a.keyboard.press('Escape'); await sleep(200); await a.keyboard.press('Escape'); await sleep(300);
  }

  // ===== Co-tutoria: la còpia COMPARTIDA va anar a la paperera en unificar duplicats (cas real) =====
  // La co-tutora hi ha continuat desant feina que la tutora no veia
  {
    const currentId = await a.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      return new Promise(res => { const q = db.transaction('groups').objectStore('groups').get('g5a'); q.onsuccess = () => res(q.result.driveFileId); });
    });
    const content = JSON.parse(drive.files.get(currentId).content);
    content.entities.activities.push({ ...A[0], id: 'a-cotutora', code: 'A14', title: 'Activitat de la co-tutora', updatedAt: new Date().toISOString() });
    drive.files.set('zzcompartit', { name: drive.files.get(currentId).name, content: JSON.stringify(content), version: 1, modifiedTime: new Date().toISOString(), shared: true, trashed: true });
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    let restored = false; for (let i = 0; i < 60 && !restored; i++) { await sleep(250); restored = drive.log.includes('RESTORE'); }
    await waitPhase(a, ['IDLE'], 15000);
    const local = await a.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const all = await new Promise(res => { const q = db.transaction('activities').objectStore('activities').getAll(); q.onsuccess = () => res(q.result); });
      const g = await new Promise(res => { const q = db.transaction('groups').objectStore('groups').get('g5a'); q.onsuccess = () => res(q.result); });
      return { cotutora: all.some(x => x.id === 'a-cotutora' && !x.isDeleted), driveFileId: g.driveFileId };
    });
    const comp = drive.files.get('zzcompartit');
    expect('la còpia compartida que era a la paperera es recupera i torna a ser la de la classe',
      restored && !comp.trashed && local.cotutora && local.driveFileId === 'zzcompartit' && drive.files.get(currentId).name.startsWith('Fusionada_')
      && hasActivity(comp, 'a2'),
      JSON.stringify({ restored, ...local, oldName: drive.files.get(currentId).name }));
    let told = false; for (let i = 0; i < 20 && !told; i++) { await sleep(250); told = /S'ha recuperat el fitxer compartit de «5è A»/.test(await a.locator('body').innerText()); }
    expect('i la tutora en rep l\'avís', told);

    // La tutora havia compartit la classe des de dos dispositius: una còpia compartida
    // fora de la paperera i una altra a dins, amb feina de la co-tutora (cas real)
    const c2 = JSON.parse(comp.content);
    c2.entities.activities.push({ ...A[0], id: 'a-cotutora-2', code: 'A15', title: 'Més feina de la co-tutora', updatedAt: new Date().toISOString() });
    drive.files.set('zzz2', { name: comp.name, content: JSON.stringify(c2), version: 1, modifiedTime: new Date().toISOString(), shared: true, trashed: true });
    const restoresBefore = drive.log.filter(x => x === 'RESTORE').length;
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    let again = false; for (let i = 0; i < 60 && !again; i++) { await sleep(250); again = drive.log.filter(x => x === 'RESTORE').length > restoresBefore; }
    let both = false; for (let i = 0; i < 60 && !both; i++) { await sleep(250); both = hasActivity(drive.files.get('zzz2'), 'a-cotutora') && hasActivity(drive.files.get('zzcompartit'), 'a-cotutora-2'); }
    await waitPhase(a, ['IDLE'], 15000);
    const local2 = await a.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const all = await new Promise(res => { const q = db.transaction('activities').objectStore('activities').getAll(); q.onsuccess = () => res(q.result); });
      const g = await new Promise(res => { const q = db.transaction('groups').objectStore('groups').get('g5a'); q.onsuccess = () => res(q.result); });
      return { cotutora2: all.some(x => x.id === 'a-cotutora-2' && !x.isDeleted), driveFileId: g.driveFileId };
    });
    expect('amb dues còpies compartides, es recupera la de la paperera i totes dues queden iguals',
      again && both && local2.cotutora2 && local2.driveFileId === 'zzcompartit' && !drive.files.get('zzz2').trashed && !drive.files.get('zzcompartit').trashed,
      JSON.stringify({ again, both, ...local2 }));
  }

  // ===== Co-tutoria: l'ordinador de la co-tutora desava en una còpia pròpia =====
  {
    const G7 = { ...G, id: 'g7', name: '7è B' };
    const S7 = S.map(s => ({ ...s, id: `${s.id}_7`, groupId: 'g7' }));
    const act = (id, title) => ({ ...A[0], id, groupId: 'g7', title, updatedAt: new Date().toISOString() });
    const payload = activities => JSON.stringify({ version: 1, groupId: 'g7', groupName: '7è B', academicYear: G.academicYear, lastSyncedAt: now, syncedBy: 'mestra@prova.cat', deviceOrigin: 'prova', entities: { group: G7, students: S7, activities, grades: [] } }, null, 2);
    drive.files.set('propiD', { name: 'Notes_7è_B_2026-2027.json', content: payload([act('act-propia', 'Feina de la co-tutora')]), version: 1, modifiedTime: now });
    drive.files.set('compD', { name: 'Notes_7è_B_2026-2027.json', content: payload([act('act-tutora', 'Activitat de la tutora')]), version: 1, modifiedTime: now, sharedWithMe: true });
    const pcD = await computer(browser, 'D', 50, { cotutor: true });
    const d = await pcD.open();
    await seed(d, { ...G7, driveFileId: 'propiD', lastSyncedAt: now }, S7, [act('act-propia', 'Feina de la co-tutora')], []);
    await d.reload(); await d.locator('tbody tr').first().waitFor();
    let joined = false; for (let i = 0; i < 60 && !joined; i++) { await sleep(250); joined = drive.files.get('compD').content.includes('act-propia'); }
    await waitPhase(d, ['IDLE'], 15000);
    const local = await d.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const all = await new Promise(res => { const q = db.transaction('activities').objectStore('activities').getAll(); q.onsuccess = () => res(q.result); });
      const g = await new Promise(res => { const q = db.transaction('groups').objectStore('groups').get('g7'); q.onsuccess = () => res(q.result); });
      return { tutora: all.some(x => x.id === 'act-tutora'), driveFileId: g.driveFileId };
    });
    expect('la co-tutora torna al fitxer compartit: hi afegeix la seva feina i veu la de la tutora',
      joined && local.tutora && local.driveFileId === 'compD' && drive.files.get('propiD').name.startsWith('Fusionada_') && !drive.files.get('propiD').trashed,
      JSON.stringify({ joined, ...local }));
    let told = false; for (let i = 0; i < 20 && !told; i++) { await sleep(250); told = /«7è B» torna a anar amb el fitxer compartit/.test(await d.locator('body').innerText()); }
    expect('i en rep l\'avís', told);

    // La tutora li treu l'accés: NO es crea una còpia privada en silenci
    drive.files.delete('compD');
    const createsBefore = drive.log.filter(x => x === 'CREATE').length;
    await d.reload(); await d.locator('tbody tr').first().waitFor();
    const stopped = await waitPhase(d, ['ERROR'], 15000);
    expect('si perd l\'accés al fitxer compartit, s\'atura i ho diu (sense crear-ne un de nou)',
      stopped && drive.log.filter(x => x === 'CREATE').length === createsBefore, await badge(d));
    let offered = false; for (let i = 0; i < 20 && !offered; i++) { await sleep(250); offered = (await d.getByRole('button', { name: 'Triar el fitxer ara' }).count()) > 0; }
    expect('...i ofereix «Triar el fitxer ara» per tornar-hi a donar accés', offered);
    await d.close();
    pcD.errors.length = 0;
  }

  // ===== «Passar al GestIB»: es passa a l'escola i la nota es canvia des de casa (v1.71.0) =====
  {
    const G8 = { ...G, id: 'g8', name: '8è C', gradingMode: 'QUALITATIVE' };
    const S8 = S.map(s => ({ ...s, id: `${s.id}_8`, groupId: 'g8' }));
    const A8 = [{ ...A[0], id: 'a8', groupId: 'g8' }];
    const Gr8 = S8.map(s => ({ ...Gr[0], id: `${s.id}_a8`, studentId: s.id, activityId: 'a8', groupId: 'g8', value: { type: 'NUMERIC', score: 9.5 } }));
    drive.files.set('fitxer8', { name: 'Notes_8è_C_2026-2027.json', version: 1, modifiedTime: now, appProperties: { mestralGroupId: 'g8' },
      content: JSON.stringify({ version: 1, groupId: 'g8', groupName: '8è C', academicYear: G.academicYear, lastSyncedAt: now, syncedBy: 'mestra@prova.cat', deviceOrigin: 'prova', entities: { group: G8, students: S8, activities: A8, grades: Gr8 } }) });
    const [school, home] = await Promise.all(['escola', 'casa'].map(name => computer(browser, name)));
    const openClass = async pc => {
      const page = await pc.open();
      await seed(page, { ...G8, driveFileId: 'fitxer8', lastSyncedAt: now }, S8, A8, Gr8);
      await page.reload(); await page.locator('tbody tr').first().waitFor(); await waitPhase(page, ['IDLE'], 15000);
      return page;
    };
    const e = await openClass(school);
    await e.getByTestId('open-gestib-transfer').click();
    await e.getByText('Alumne 1 de 3').waitFor();
    for (let i = 0; i < 3; i++) { await e.keyboard.press('Enter'); await sleep(50); }
    await e.getByText(/Ja has passat totes les notes/).waitFor();
    await e.keyboard.press('Escape');
    const inDrive = () => JSON.parse(drive.files.get('fitxer8').content).entities.students.map(s => s.gestibMarks?.['T1|MATES']?.mark ?? '·').join();
    for (let i = 0; i < 60 && inDrive() !== 'AE,AE,AE'; i++) await sleep(250);
    const h = await openClass(home);
    await setGrade(h, 0, 3);
    const told = h.getByRole('alert').filter({ hasText: 'Aquesta nota ja era al GestIB' });
    await told.waitFor({ timeout: 10000 }).catch(() => {});
    expect('el que es passa al GestIB en un ordinador arriba a l\'altre, que avisa si es canvia la nota',
      inDrive().includes('AE') && (await told.count()) === 1 && /hi ha AE i ara és NA/.test(await told.innerText()) && (await h.getByTestId('gestib-changes').innerText()) === '1', inDrive());
    for (let i = 0; i < 60 && JSON.parse(drive.files.get('fitxer8').content).entities.grades.find(g => g.studentId === 's1_8')?.value?.score !== 3; i++) await sleep(250);
    await e.reload(); await e.locator('tbody tr').first().waitFor();
    const seen = e.getByTestId('gestib-changes');
    await seen.waitFor({ timeout: 10000 }).catch(() => {});
    expect('i a l\'ordinador de l\'escola també es veu que s\'ha de canviar', (await seen.count()) === 1 && (await seen.innerText()) === '1');
    // La nota final ajustada en un ordinador (de 9,5 a AN) també arriba a l'altre
    await e.locator('tbody tr').nth(1).getByRole('button', { name: /D'on surt la nota/ }).click();
    await e.getByTestId('adjust-grade').getByRole('button', { name: 'AN', exact: true }).click();
    await e.getByRole('button', { name: 'Desar la nota' }).click();
    const adjusted = () => JSON.parse(drive.files.get('fitxer8').content).entities.students.find(s => s.id === 's2_8')?.adjustedGrades?.['T1|MATES']?.score;
    for (let i = 0; i < 60 && adjusted() !== 8.9; i++) await sleep(250);
    await h.reload(); await h.locator('tbody tr').first().waitFor();
    const mark = h.locator('tbody tr').nth(1).getByTestId('adjusted-mark');
    await mark.waitFor({ timeout: 10000 }).catch(() => {});
    expect('la nota final ajustada en un ordinador és la que es veu a l\'altre', adjusted() === 8.9 && (await mark.count()) === 1 && /8,9/.test(await h.locator('tbody tr').nth(1).innerText()), String(adjusted()));
    pcA.errors.push(...school.errors, ...home.errors);
    await Promise.all([school.ctx.close(), home.ctx.close()]);
    drive.files.delete('fitxer8'); // (les proves de després miren tots els fitxers de Drive)
  }

  // ===== Còpies de la classe: fer-ne una, canviar una nota i recuperar-la =====
  {
    const fileOfA = async () => drive.files.get(await a.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      return new Promise(res => { const q = db.transaction('groups').objectStore('groups').get('g5a'); q.onsuccess = () => res(q.result.driveFileId); });
    }));
    const scoreInDrive = async sid => JSON.parse((await fileOfA()).content).entities.grades.find(x => x.studentId === sid && !x.isDeleted)?.value?.score;
    const before = await localGrade(a, 's1');
    const openPanel = async () => {
      await a.getByTitle('Ajustos de la classe (àrees, centre, capçalera)').click();
      await a.getByRole('button', { name: /Seguretat i sincronització/ }).click();
      await a.getByTestId('class-safety').waitFor();
    };
    await openPanel();
    await a.getByRole('button', { name: 'Fer-ne una ara' }).click();
    await a.getByTestId('class-snapshots').locator('li', { hasText: 'Feta a mà' }).first().waitFor();
    // L'estat es consulta a Drive: s'espera que acabi («Comprovant…»), no es llegeix a mig fer
    await a.getByTestId('class-safety').getByText('Comprovant…').waitFor({ state: 'detached', timeout: 20000 }).catch(() => {});
    const panelText = await a.getByTestId('class-safety').innerText();
    expect('el panell mostra l\'estat de la sincronització i les còpies de la classe',
      /Tot correcte|Dispositius que hi desen/.test(panelText) && /Còpia del dia|Feta a mà/.test(panelText), panelText.slice(0, 300));
    await a.keyboard.press('Escape'); await sleep(200); await a.keyboard.press('Escape'); await sleep(300);

    const changed = before === 2 ? 3 : 2;
    await setGrade(a, 0, changed);
    let up = false; for (let i = 0; i < 60 && !up; i++) { await sleep(250); up = (await scoreInDrive('s1')) === changed; }
    await openPanel();
    await a.getByTestId('class-snapshots').locator('li', { hasText: 'Feta a mà' }).first().getByRole('button', { name: 'Recuperar' }).click();
    await a.getByRole('button', { name: 'Recuperar aquesta còpia' }).click();
    let back = false; for (let i = 0; i < 60 && !back; i++) { await sleep(250); back = (await localGrade(a, 's1')) === before; }
    let backInDrive = false; for (let i = 0; i < 60 && !backInDrive; i++) { await sleep(250); backInDrive = (await scoreInDrive('s1')) === before; }
    const kinds = await a.getByTestId('class-snapshots').innerText();
    expect('recuperar una còpia torna la nota al valor d\'abans, també a Drive, i deixa una còpia de com era',
      up && back && backInDrive && /Abans de recuperar una còpia/.test(kinds), JSON.stringify({ before, changed, up, back, backInDrive }));
    await a.keyboard.press('Escape'); await sleep(200); await a.keyboard.press('Escape'); await sleep(300);
  }

  // ===== Fase 2: fitxer mogut, comprovació després de desar i versions de Drive =====
  {
    const groupOfA = () => a.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      return new Promise(res => { const q = db.transaction('groups').objectStore('groups').get('g5a'); q.onsuccess = () => res(q.result); });
    });
    // El fitxer s'ha mogut fora de la carpeta de Mestral i aquest dispositiu l'ha perdut de vista
    const fileId = (await groupOfA()).driveFileId;
    drive.files.get(fileId).elsewhere = true;
    await a.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const g = await new Promise(res => { const q = db.transaction('groups').objectStore('groups').get('g5a'); q.onsuccess = () => res(q.result); });
      await new Promise(res => { const tx = db.transaction('groups', 'readwrite'); tx.objectStore('groups').put({ ...g, driveFileId: 'perdut' }); tx.oncomplete = res; });
    });
    const createsBefore = drive.log.filter(x => x === 'CREATE').length;
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    let found = false; for (let i = 0; i < 60 && !found; i++) { await sleep(250); found = (await groupOfA()).driveFileId === fileId; }
    expect('un fitxer mogut de carpeta es troba per la marca de la classe (sense crear-ne cap de nou)',
      found && drive.log.filter(x => x === 'CREATE').length === createsBefore, (await groupOfA()).driveFileId);
    drive.files.get(fileId).elsewhere = false;
    await waitPhase(a, ['IDLE'], 15000);

    // Drive desa una cosa diferent de la que s'ha enviat: no es diu «Tot desat»
    drive.corruptNext = true;
    const before = await localGrade(a, 's2');
    await setGrade(a, 1, before === 6 ? 8 : 6);
    const caught = await waitPhase(a, ['ERROR'], 15000);
    expect('si Drive no desa exactament el que s\'ha enviat, no diu «Tot desat»', caught && drive.log.includes('CORRUPT'), await badge(a));
    // (els avisos de la cantonada tapen el botó de la franja: es prem directament)
    await a.getByTestId('sync-attention').getByRole('button').dispatchEvent('click');
    const ok = await waitPhase(a, ['IDLE'], 15000);
    const sOk = JSON.parse(drive.files.get(fileId).content).entities.grades.find(g => g.studentId === 's2' && !g.isDeleted)?.value?.score;
    expect('...i en tornar-ho a provar queda ben desat', ok && sOk === (before === 6 ? 8 : 6), `${await badge(a)} ${sOk}`);

    // Drive ja no en deixa guardar més «per sempre»: es desa igualment
    drive.keepLimitReached = true;
    await a.evaluate(() => localStorage.removeItem('mestral_kept_revision_v1'));
    const s3 = await localGrade(a, 's3');
    await setGrade(a, 2, s3 === 7 ? 5 : 7);
    let saved = false; for (let i = 0; i < 60 && !saved; i++) { await sleep(250); saved = JSON.parse(drive.files.get(fileId).content).entities.grades.find(g => g.studentId === 's3' && !g.isDeleted)?.value?.score === (s3 === 7 ? 5 : 7); }
    expect('si Drive ja no guarda més versions «per sempre», es desa igualment', saved && (await waitPhase(a, ['IDLE'], 10000)), await badge(a));
    drive.keepLimitReached = false;

    // Versions anteriors a Drive (una per dia es guarda per sempre)
    await a.getByTitle('Ajustos de la classe (àrees, centre, capçalera)').click();
    await a.getByRole('button', { name: /Seguretat i sincronització/ }).click();
    await a.getByRole('button', { name: 'Mostrar-les' }).click();
    await a.getByTestId('drive-versions').waitFor();
    const versionsText = await a.getByTestId('drive-versions').innerText();
    await a.getByTestId('drive-versions').getByRole('button', { name: 'Recuperar' }).last().dispatchEvent('click');
    const asked = await a.getByRole('button', { name: 'Recuperar aquesta versió' }).waitFor({ timeout: 10000 }).then(() => true, () => false);
    expect('el panell mostra les versions de Drive (alguna es guarda per sempre) i en deixa recuperar una',
      /es guarda sempre/.test(versionsText) && asked, versionsText.replace(/\n/g, ' | ').slice(0, 600));
    await a.getByRole('button', { name: /Cancel/ }).last().click().catch(() => {});
    await sleep(200);
    await a.getByTestId('class-safety').getByRole('button', { name: 'Tancar' }).dispatchEvent('click');
    await sleep(200); await a.keyboard.press('Escape'); await sleep(300);
  }

  // ===== Auditoria: no es puja res si no hi ha canvis, i fusió camp per camp =====
  {
    const groupOfA = () => a.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      return new Promise(res => { const q = db.transaction('groups').objectStore('groups').get('g5a'); q.onsuccess = () => res(q.result); });
    });
    const studentOfA = id => a.evaluate(async id => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      return new Promise(res => { const q = db.transaction('students').objectStore('students').get(id); q.onsuccess = () => res(q.result); });
    }, id);
    await waitPhase(a, ['IDLE'], 15000);
    const fileId = (await groupOfA()).driveFileId;
    const file = drive.files.get(fileId);

    // Obrir Mestral sense haver canviat res: abans es tornava a pujar el fitxer sencer cada vegada
    const versionBefore = file.version;
    const contentBefore = file.content;
    const syncedBefore = (await groupOfA()).lastSyncedAt;
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    let checked = false; for (let i = 0; i < 60 && !checked; i++) { await sleep(250); checked = (await groupOfA()).lastSyncedAt !== syncedBefore; }
    await waitPhase(a, ['IDLE'], 15000);
    expect('obrir Mestral sense canvis mira Drive però no hi puja res (l\'historial de Drive no s\'omple de còpies iguals)',
      checked && file.version === versionBefore, JSON.stringify({ checked, before: versionBefore, after: file.version, diff: (() => {
        if (process.env.SYNC_DEBUG !== '1') return undefined;
        const x = JSON.parse(contentBefore), y = JSON.parse(file.content); const out = [];
        for (const k of ['students', 'activities', 'grades']) for (const e of y.entities[k]) { const o = x.entities[k].find(z => z.id === e.id); if (JSON.stringify(o) !== JSON.stringify(e)) out.push([k, o, e]); }
        if (JSON.stringify(x.entities.group) !== JSON.stringify(y.entities.group)) out.push(['group', x.entities.group, y.entities.group]);
        out.push(['devices', x.devices, y.devices]);
        return out;
      })() }).slice(0, 3000));

    // La tutora escriu el diari d'un alumne aquí; la co-tutora, en un altre ordinador,
    // li escriu l'observació del butlletí. Abans guanyava l'alumne sencer més recent.
    const t = Date.now();
    await a.evaluate(async at => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const st = await new Promise(res => { const q = db.transaction('students').objectStore('students').get('s2'); q.onsuccess = () => res(q.result); });
      await new Promise(res => { const tx = db.transaction('students', 'readwrite'); tx.objectStore('students').put({ ...st, notes: 'Diari escrit per la tutora', updatedAt: at }); tx.oncomplete = res; });
    }, new Date(t).toISOString());
    const content = JSON.parse(file.content);
    const remoteStudent = content.entities.students.find(x => x.id === 's2');
    remoteStudent.reportComment = 'Observació de la co-tutora';
    remoteStudent.updatedAt = new Date(t + 5000).toISOString();
    file.content = JSON.stringify(content, null, 2); file.version++; file.modifiedTime = new Date().toISOString();
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    let both = false;
    for (let i = 0; i < 60 && !both; i++) {
      await sleep(250);
      const local = await studentOfA('s2');
      const remote = JSON.parse(file.content).entities.students.find(x => x.id === 's2');
      both = local?.notes === 'Diari escrit per la tutora' && local?.reportComment === 'Observació de la co-tutora'
        && remote?.notes === 'Diari escrit per la tutora' && remote?.reportComment === 'Observació de la co-tutora';
    }
    expect('dos docents canvien camps diferents del mateix alumne: es conserven tots dos canvis, aquí i a Drive', both,
      JSON.stringify(await studentOfA('s2')).slice(0, 300));
    await waitPhase(a, ['IDLE'], 15000);

    // --- Si Drive no diu la versió del fitxer, no s'hi escriu a cegues
    const putRaw = (store, patch) => a.evaluate(async ([store, patch]) => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const cur = await new Promise(res => { const q = db.transaction(store).objectStore(store).get(patch.id); q.onsuccess = () => res(q.result); });
      const next = { ...cur, ...patch };
      for (const k of Object.keys(patch)) if (patch[k] === null) delete next[k];
      await new Promise(res => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(next); tx.oncomplete = res; });
    }, [store, patch]);
    drive.failVersion = true;
    const vBlind = file.version;
    await putRaw('students', { id: 's2', notes: 'Canvi fet sense poder comprovar Drive', updatedAt: new Date(Date.now() + 60000).toISOString() });
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    const blindError = await waitPhase(a, ['ERROR'], 20000);
    expect('si no es pot saber la versió del fitxer de Drive, no s\'hi escriu (i queda com a error per reintentar)',
      blindError && file.version === vBlind && !file.content.includes('sense poder comprovar'), `${await badge(a)} v${vBlind}→${file.version}`);
    drive.failVersion = false;
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    let recovered = false; for (let i = 0; i < 60 && !recovered; i++) { await sleep(250); recovered = file.content.includes('sense poder comprovar'); }
    expect('quan Drive torna a contestar, el canvi es puja', recovered, await badge(a));
    await waitPhase(a, ['IDLE'], 15000);

    // --- Una classe sense fitxer en aquest ordinador, i Drive que no contesta a les llistes:
    //     NO se'n crea cap de nou (abans la llista fallida es llegia com «no n'hi ha cap»)
    const filesBefore = drive.files.size;
    const logFrom = drive.log.length;
    drive.failList = true;
    await putRaw('groups', { id: 'g5a', driveFileId: null });
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    const listError = await waitPhase(a, ['ERROR'], 20000);
    expect('amb la llista de Drive fallant, una classe sense fitxer no en crea cap de nou',
      listError && drive.files.size === filesBefore && !drive.log.slice(logFrom).includes('CREATE'), `${await badge(a)} ${drive.log.slice(logFrom).join(',')}`);

    // --- Drive torna, amb molts fitxers (llistes per pàgines): troba el seu fitxer i hi torna
    drive.failList = false;
    drive.pageSize = 1;
    const pageFrom = drive.log.length;
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    let back = false; for (let i = 0; i < 80 && !back; i++) { await sleep(250); back = (await groupOfA()).driveFileId === fileId; }
    await waitPhase(a, ['IDLE'], 15000);
    expect('amb les llistes de Drive per pàgines, la classe troba el seu fitxer (no en crea cap de nou)',
      back && drive.files.size === filesBefore && !drive.log.slice(pageFrom).includes('CREATE') && drive.log.slice(pageFrom).includes('PAGE'),
      `${(await groupOfA()).driveFileId} vs ${fileId} · ${drive.log.slice(pageFrom).join(',')}`);
    drive.pageSize = 0;

    // --- Dues pestanyes: el que es desa en una es veu a l'altra sense recarregar
    const tab2 = await a.context().newPage();
    await tab2.goto(a.url()); await tab2.locator('tbody tr').first().waitFor();
    const cellOf = async page => (await page.locator('tbody tr').nth(0).locator('td').nth(1).innerText()).trim();
    const beforeTab = await cellOf(tab2);
    const newValue = beforeTab.startsWith('3') ? 2 : 3;
    await a.bringToFront();
    await setGrade(a, 0, newValue);
    let ownValue = ''; for (let i = 0; i < 40 && !ownValue.startsWith(String(newValue)); i++) { await sleep(250); ownValue = await cellOf(a); }
    let seen = false; for (let i = 0; i < 60 && !seen; i++) { await sleep(250); seen = (await cellOf(tab2)).startsWith(String(newValue)); }
    expect('amb dues pestanyes obertes, la nota posada en una apareix a l\'altra sense recarregar', seen, `volia ${newValue}; abans ${beforeTab}; pestanya A ${ownValue}; pestanya B ${await cellOf(tab2)}`);
    await tab2.close();
    await waitPhase(a, ['IDLE'], 15000);
  }

  // ===== Esborrar definitivament un alumne: A l'esborra i la co-tutora l'havia canviat sense connexió =====
  {
    /** Tot el que el navegador guarda (totes les bases de dades i el localStorage), en un sol text. */
    const everything = page => page.evaluate(async () => {
      const out = [JSON.stringify({ ...localStorage })];
      for (const { name } of await indexedDB.databases()) {
        const db = await new Promise(res => { const r = indexedDB.open(name); r.onsuccess = () => res(r.result); });
        for (const store of db.objectStoreNames) out.push(await new Promise(res => { const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => res(JSON.stringify(q.result)); }));
        db.close();
      }
      return out.join('\n');
    });
    const patchStudent = (page, change) => page.evaluate(async change => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const s = await new Promise(res => { const q = db.transaction('students').objectStore('students').get('s2'); q.onsuccess = () => res(q.result); });
      await new Promise(res => { const tx = db.transaction('students', 'readwrite'); tx.objectStore('students').put({ ...s, ...change, updatedAt: new Date(Math.max(Date.now(), Date.parse(s.updatedAt) + 1)).toISOString() }); tx.oncomplete = res; });
      db.close();
    }, change);
    const TRACES = /Beta Prova|DADA-SECRETA|OFFLINE-SECRET/;
    const file = () => drive.files.get('' + driveIdOfClass);
    const driveIdOfClass = await a.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const g = await new Promise(res => { const q = db.transaction('groups').objectStore('groups').get('g5a'); q.onsuccess = () => res(q.result); });
      db.close(); return g.driveFileId;
    });
    const shared = JSON.parse(file().content).entities;
    const pcE = await computer(browser, 'E');
    let e = await pcE.open();
    await seed(e, { ...G, ...shared.group, driveFileId: driveIdOfClass }, shared.students, shared.activities, shared.grades);
    await patchStudent(e, { notes: 'DADA-SECRETA', support: { profiles: ['NEE'], note: 'DADA-SECRETA' }, familyMeetings: [{ id: 'm1', date: '2026-11-01', summary: 'DADA-SECRETA' }] });
    await e.reload(); await e.locator('tbody tr').first().waitFor();
    let up = false; for (let i = 0; i < 80 && !up; i++) { await sleep(250); up = file().content.includes('DADA-SECRETA'); }
    await waitPhase(e, ['IDLE'], 15000);
    await a.reload(); await a.locator('tbody tr').first().waitFor();
    let inA = false; for (let i = 0; i < 80 && !inA; i++) { await sleep(250); inA = (await everything(a)).includes('DADA-SECRETA'); }
    await waitPhase(a, ['IDLE'], 15000);
    // Adjunts: A hi posa un PDF; es puja a Drive a part i E el baixa en obrir-lo
    const PDF = Buffer.from('%PDF-1.4 prova-adjunt');
    const openCard = async page => { await page.locator('tbody tr').filter({ hasText: 'Beta Prova' }).getByRole('button', { name: /^Fitxa de/ }).click(); await page.getByTestId('attachments').scrollIntoViewIfNeeded(); };
    await openCard(a);
    await a.getByTestId('attachment-input').setInputFiles({ name: 'Informe Beta Prova.pdf', mimeType: 'application/pdf', buffer: PDF });
    await a.getByTestId('attachment').waitFor({ timeout: 5000 });
    let sent = false; for (let i = 0; i < 80 && !sent; i++) { await sleep(250); sent = attachments.size === 1; }
    const stored = [...attachments.values()][0];
    let said = false; for (let i = 0; i < 40 && !said; i++) { await sleep(150); said = /Desat a Drive/.test(await a.getByTestId('attachment').innerText()); }
    expect('un adjunt es puja a Drive sencer, a part del fitxer de la classe i sense el nom de l\'alumne', sent && said && stored.data.equals(PDF) && !/Beta|Informe/.test(stored.name) && !file().content.includes('prova-adjunt'), JSON.stringify({ sent, said, name: stored?.name, len: stored?.data.length }));
    await a.keyboard.press('Escape');
    await waitPhase(a, ['IDLE'], 15000);
    await e.reload(); await e.locator('tbody tr').first().waitFor();
    for (let i = 0; i < 80 && !(await everything(e)).includes('Informe Beta'); i++) await sleep(250);
    await openCard(e);
    const before = /Es baixa en obrir-lo/.test(await e.getByTestId('attachment').innerText());
    await e.getByRole('button', { name: /^Obrir Informe/ }).click();
    let got = false; for (let i = 0; i < 40 && !got; i++) { await sleep(250); got = await e.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('Mestral_Adjunts'); r.onsuccess = () => res(r.result); });
      const all = await new Promise(res => { const q = db.transaction('files').objectStore('files').getAll(); q.onsuccess = () => res(q.result); }); db.close();
      return all.some(f => f.data && new TextDecoder().decode(f.data).includes('prova-adjunt'));
    }); }
    expect('a l\'altre dispositiu, l\'adjunt surt a la fitxa i es baixa en obrir-lo', before && got, JSON.stringify({ before, got }));
    // La co-tutora se'n va sense connexió i continua escrivint sobre l'alumne
    await patchStudent(e, { notes: 'OFFLINE-SECRET' });
    await e.close();

    const rows = await a.locator('tbody tr').count();
    await a.locator('aside').getByRole('button', { name: /Gestió de l'alumnat/ }).first().click();
    await a.getByRole('listitem').or(a.locator('div,tr')).filter({ hasText: 'Beta Prova' }).filter({ has: a.getByTitle('Eliminar alumne') }).last().getByTitle('Eliminar alumne').first().click();
    await a.getByRole('button', { name: "Eliminar l'alumne" }).click();
    await a.keyboard.press('Escape');
    for (let i = 0; i < 40 && await a.locator('tbody tr').count() !== rows - 1; i++) await sleep(250);
    await a.locator('aside').getByRole('button', { name: /Paperera/ }).first().click();
    await a.getByRole('button', { name: /^Esborrar definitivament .*Beta/ }).click();
    const confirm = a.getByRole('button', { name: 'Esborrar definitivament', exact: true });
    const blocked = await confirm.isDisabled();
    await a.locator('input[type="text"]').last().fill('ESBORRAR');
    await confirm.click();
    let gone = false; for (let i = 0; i < 80 && !gone; i++) { await sleep(250); gone = !TRACES.test(file().content); }
    await waitPhase(a, ['IDLE'], 15000);
    let noFile = false; for (let i = 0; i < 40 && !noFile; i++) { await sleep(250); noFile = attachments.size === 0; }
    expect('i el seu adjunt s\'esborra de Drive', noFile, String(attachments.size));
    const leftA = (await everything(a)).match(TRACES);
    expect('esborrar definitivament un alumne: cal escriure-ho, i desapareix del fitxer de Drive', up && inA && blocked && gone, JSON.stringify({ up, inA, blocked, gone }));
    expect('i no en queda res al navegador (quadern, còpies automàtiques, referència, conflictes)', !leftA, String(leftA));
    await a.keyboard.press('Escape');

    e = await pcE.open(); await e.locator('tbody tr').first().waitFor();
    let clean = false; for (let i = 0; i < 80 && !clean; i++) { await sleep(250); clean = !TRACES.test(await everything(e)); }
    const filesInE = await e.evaluate(async () => { const db = await new Promise(res => { const r = indexedDB.open('Mestral_Adjunts'); r.onsuccess = () => res(r.result); }); const all = await new Promise(res => { const q = db.transaction('files').objectStore('files').getAll(); q.onsuccess = () => res(q.result); }); db.close(); return all.filter(f => f.data).length; });
    await waitPhase(e, ['IDLE'], 15000);
    // (les altres còpies compartides de la classe que Mestral encara manté també queden netes)
    const cleanCopies = [...drive.files.values()].every(f => f.trashed || /^Fusionada_/.test(f.name) || !TRACES.test(f.content));
    const others = JSON.parse(file().content).entities.students.filter(s => !s.isDeleted).length;
    expect('a la co-tutora també desapareix, encara que l\'hagués canviat sense connexió, i no el torna a pujar',
      clean && filesInE === 0 && !TRACES.test(file().content) && cleanCopies && others === rows - 1, JSON.stringify({ clean, filesInE, cleanCopies, drive: TRACES.test(file().content), others, rows, left: (await everything(e)).match(TRACES) }));
    pcA.errors.push(...pcE.errors);
    await pcE.ctx.close();
  }

  // ===== Banc de rúbriques: A en desa una =====
  await a.getByTitle("Banc de rúbriques i criteris d'avaluació").click(); await sleep(400);
  await a.locator('input[aria-label^="Importar rúbrica"]').setInputFiles('tests/fixtures/rubrica-expressio-escrita.docx');
  await a.getByRole('button', { name: 'Afegir al meu banc' }).click();
  let bankUp = false; for (let i = 0; i < 40 && !bankUp; i++) { await sleep(250); bankUp = [...drive.files.values()].some(f => f.name === 'Mestral_Banc_Rubriques.json' && f.content.includes("expressió escrita")); }
  expect('una rúbrica desada al banc es puja a Drive', bankUp, [...drive.files.values()].map(f => f.name).join(', '));
  await a.keyboard.press('Escape');

  // ===== Frases per als comentaris: A afegeix les d'exemple (van al mateix fitxer del banc) =====
  await a.locator('aside').getByRole('button', { name: /Butlletins/ }).first().click();
  await a.getByRole('button', { name: /▸ Frases/ }).first().click();
  await a.getByRole('button', { name: /afegeix les d'exemple/ }).first().click();
  await a.getByRole('button', { name: "Afegir les frases d'exemple" }).click();
  let phrasesUp = false; for (let i = 0; i < 40 && !phrasesUp; i++) { await sleep(250); phrasesUp = [...drive.files.values()].some(f => f.name === 'Mestral_Banc_Rubriques.json' && f.content.includes('trimestre excel')); }
  expect('les frases dels comentaris es pugen a Drive', phrasesUp);
  await a.keyboard.press('Escape'); await sleep(300); await a.keyboard.press('Escape'); await sleep(300);

  // ===== Ordinador C: Mestral buit (res per sincronitzar en obrir) =====
  // Abans la primera passada, sense res a fer, deixava la còpia «en marxa» per
  // sempre: el botó es quedava en «Per desar» i no es pujava res.
  const pcC = await computer(browser, 'C');
  const c = await pcC.open();
  const createsBefore = drive.log.filter(x => x === 'CREATE').length;
  await c.getByText('Carregar la classe de demostració').click();
  await c.getByText('Només en local').click();
  await c.getByText('Activar la còpia a Drive').click();
  expect('en un Mestral buit, la classe nova es puja a Drive', await waitPhase(c, ['IDLE'], 15000) && drive.log.filter(x => x === 'CREATE').length > createsBefore, await badge(c));
  const bankTemplates = page => page.evaluate(async () => {
    const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
    return new Promise(res => { const q = db.transaction('rubric_templates').objectStore('rubric_templates').getAll(); q.onsuccess = () => res(q.result); });
  });
  let inC = false; for (let i = 0; i < 40 && !inC; i++) { await sleep(250); inC = (await bankTemplates(c)).some(t => t.title === "Rúbrica d'expressió escrita" && !t.isDeleted); }
  expect('a l\'altre ordinador, el banc té la rúbrica', inC);
  // C l'esborra del banc → també s'esborra a A
  await c.getByTitle("Banc de rúbriques i criteris d'avaluació").click(); await sleep(400);
  await c.getByText("Rúbrica d'expressió escrita").first().click(); await sleep(200);
  await c.getByTitle('Eliminar plantilla').click();
  await c.getByRole('button', { name: 'Eliminar', exact: true }).last().click(); await sleep(1500);
  await a.reload(); await a.locator('tbody tr').first().waitFor();
  let goneInA = false; for (let i = 0; i < 40 && !goneInA; i++) { await sleep(250); goneInA = (await bankTemplates(a)).some(t => t.title === "Rúbrica d'expressió escrita" && t.isDeleted); }
  expect('esborrar-la del banc en un ordinador l\'esborra a l\'altre', goneInA);
  const phrasesInC = await c.evaluate(async () => {
    const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
    if (!db.objectStoreNames.contains('comment_phrases')) return 0;
    return new Promise(res => { const q = db.transaction('comment_phrases').objectStore('comment_phrases').getAll(); q.onsuccess = () => res(q.result.length); });
  });
  expect('a l\'altre ordinador hi ha les mateixes frases', phrasesInC >= 10, String(phrasesInC));
  expect('cap error de JavaScript', pcA.errors.length + pcB.errors.length + pcC.errors.length === 0, [...pcA.errors, ...pcB.errors, ...pcC.errors].join(' | '));
  await browser.close();
})().catch(e => { failures.push(e.message.split('\n')[0]); console.error(e); }).finally(() => {
  server.kill();
  if (failures.length) { console.error(`\n${failures.length} comprovació(ns) han fallat.`); process.exit(1); }
  console.log('\nTot correcte.');
});
