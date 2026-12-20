/**
 * scripts/perf-test.mjs
 *
 * Prova de rendiment amb una classe gran inventada: 28 alumnes × 80 activitats
 * (numèriques, qualitatives, rúbriques i 5 notes combinades), gairebé totes
 * les cel·les amb nota, i 5 classes més de 25 × 40. Mesura obrir la classe,
 * posar notes, desplaçar-se, filtrar, vistes i butlletins amb la CPU alentida
 * (per defecte ×4, com un portàtil modest d'escola).
 *
 * No va a GitHub Actions (els temps varien massa d'una màquina a l'altra): és
 * per executar-la a mà quan es toca la graella o el càlcul de notes.
 *
 *   npm run build && npm run perf            (THROTTLE=1 per no alentir)
 *
 * Referència (octubre 2026, ×4): obrir la classe gran ~1,5 s, posar una nota
 * ~1 s, 10 notes seguides ~5,5 s. Abans de memoritzar les fórmules i les
 * cel·les: 19 s, 31 s i 142 s.
 * Desembre 2026 (v1.37): passar el ratolí per 60 cel·les ~3 s (abans ~7 s: cada
 * cel·la tornava a calcular tota la graella); ~1 s d'això és el cost de la prova.
 * v1.38: 10 notes seguides ~2,6 s (abans ~4,8 s: cada nota tornava a pintar ~3.000
 * cel·les perquè les dades rellegides eren objectes nous; vegeu db/replace-equal-deep.ts).
 * v1.58 (desembre 2026): el llapis d'observació (v1.47) era a totes les cel·les
 * i alentia la graella un 30-70 % (ratolí 4,1 s, desplaçar 3,4 s, filtrar 0,86 s);
 * ara només a la cel·la activa: ratolí ~3,2 s, desplaçar ~2,4 s, filtrar ~0,55 s,
 * canviar de classe ~2,1 s (com la v1.46). Aquesta màquina varia ±20 %: compara
 * sempre dues versions a la mateixa sessió (git worktree + npm run build).
 */

import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4320;
const URL = `http://localhost:${PORT}/`;
const THROTTLE = Number(process.env.THROTTLE || 4);

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(URL)).ok) return; } catch { /* encara arrenca */ }
    await sleep(500);
  }
  throw new Error('El servidor de prova no ha arrencat');
}

// ---- Generador (s'executa dins la pàgina): classes grans amb dades inventades ----
const seed = async () => {
  const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
  const put = (s, items) => new Promise((res, rej) => { const tx = db.transaction(s, 'readwrite'); items.forEach(i => tx.objectStore(s).put(i)); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  const now = new Date().toISOString();
  let seedN = 7; const rnd = () => (seedN = (seedN * 16807) % 2147483647) / 2147483647;
  const NOMS = ['Aina','Biel','Carla','Dani','Elna','Ferran','Gina','Hug','Iria','Joan','Laia','Marc','Nora','Oriol','Pau','Queralt','Roc','Sara','Toni','Uma','Vera','Xavi','Zoe','Adrià','Bruna','Cesc','Dalia','Eloi'];
  const LLIN = ['Alfa','Beta','Gamma','Delta','Èpsilon','Zeta','Eta','Theta','Iota','Kappa','Lambda','Mu','Nu','Xi','Òmicron','Pi','Rho','Sigma','Tau','Ípsilon','Fi','Khi','Psi','Omega','Àlef','Bet','Guímel','Dàlet'];
  const SUBJ = ['MATES', 'CATALA', 'CASTELLA', 'ANGLES', 'CONEIXEMENT', 'ARTS'];
  const QUAL = [
    { code: 'AE', label: 'Assoliment excel·lent', shortLabel: 'AE', color: 'bg-emerald-50 text-emerald-800 border-emerald-200', numericalEquivalent: 9.5, minScoreThreshold: 8.5 },
    { code: 'AN', label: 'Assoliment notable', shortLabel: 'AN', color: 'bg-sky-50 text-sky-800 border-sky-200', numericalEquivalent: 7.5, minScoreThreshold: 6.5 },
    { code: 'AS', label: 'Assoliment satisfactori', shortLabel: 'AS', color: 'bg-amber-50 text-amber-800 border-amber-200', numericalEquivalent: 5.5, minScoreThreshold: 5 },
    { code: 'NA', label: 'No assolit', shortLabel: 'NA', color: 'bg-rose-50 text-rose-800 border-rose-200', numericalEquivalent: 3, minScoreThreshold: 0 },
  ];
  const makeClass = async (gid, name, nStudents, nAct) => {
    await put('groups', [{ id: gid, name, academicYear: '2026-2027', stage: 'EP', gradingMode: 'QUALITATIVE', createdAt: now, updatedAt: now, isDeleted: false }]);
    const students = Array.from({ length: nStudents }, (_, i) => ({ id: `${gid}-s${i}`, groupId: gid, name: NOMS[i % NOMS.length], firstSurname: LLIN[i % LLIN.length], secondSurname: LLIN[(i * 7) % LLIN.length], fullName: `${LLIN[i % LLIN.length]} ${LLIN[(i * 7) % LLIN.length]}, ${NOMS[i % NOMS.length]}`, createdAt: now, updatedAt: now, isDeleted: false }));
    await put('students', students);
    const acts = []; const grades = [];
    for (let k = 0; k < nAct; k++) {
      const code = `A${k + 1}`; const term = ['T1', 'T2', 'T3'][Math.floor(k / Math.ceil(nAct / 3))] || 'T3';
      const day = String(1 + (k % 28)).padStart(2, '0'); const month = ['10', '01', '04'][['T1', 'T2', 'T3'].indexOf(term)];
      const year = term === 'T1' ? '2026' : '2027';
      const base = { id: `${gid}-a${k}`, groupId: gid, code, title: `Activitat ${k + 1}`, date: `${year}-${month}-${day}`, term, weight: 1, subject: SUBJ[k % SUBJ.length], createdAt: now, updatedAt: now, isDeleted: false };
      const type = k % 16 === 15 ? 'CALCULATED' : k % 8 === 7 ? 'RUBRIC' : k % 5 === 4 ? 'QUALITATIVE' : 'NUMERIC';
      if (type === 'CALCULATED') {
        acts.push({ ...base, title: `Mitjana ${k + 1}`, evaluationType: 'CALCULATED', weight: 0, config: { calculatedConfig: { formula: `MITJANA(A${k - 2}, A${k - 1}, A${k})` } } });
        continue;
      }
      if (type === 'RUBRIC') {
        const criteria = [0, 1, 2, 3].map(c => ({ id: `c${c}`, title: `Criteri ${c + 1}`, weight: 1, levels: [1, 2, 3, 4].map(p => ({ title: `Nivell ${p}`, points: p, description: '' })) }));
        acts.push({ ...base, evaluationType: 'RUBRIC', config: { rubricConfig: { criteria } } });
        students.forEach(s => {
          if (rnd() < 0.05) return;
          const crit = {}; let total = 0;
          criteria.forEach(c => { const idx = Math.floor(rnd() * 4); total += idx + 1; crit[c.id] = { criterionId: c.id, criterionTitle: c.title, selectedLevelIndex: idx, points: idx + 1, maxPoints: 4 }; });
          grades.push({ id: `${s.id}_${base.id}`, studentId: s.id, activityId: base.id, groupId: gid, value: { type: 'RUBRIC', criteria: crit, totalScore: total, maxTotalScore: 16, percentage: (total / 16) * 100 }, feedback: rnd() < 0.2 ? 'Bona feina, cal revisar l\'ortografia.' : undefined, createdAt: now, updatedAt: now, isDeleted: false });
        });
        continue;
      }
      if (type === 'QUALITATIVE') {
        acts.push({ ...base, evaluationType: 'QUALITATIVE' });
        students.forEach(s => { if (rnd() < 0.05) return; const l = QUAL[Math.floor(rnd() * 4)]; grades.push({ id: `${s.id}_${base.id}`, studentId: s.id, activityId: base.id, groupId: gid, value: { type: 'QUALITATIVE', level: l.code, label: l.label }, createdAt: now, updatedAt: now, isDeleted: false }); });
        continue;
      }
      acts.push({ ...base, evaluationType: 'NUMERIC', config: { numericConfig: { minScore: 0, maxScore: 10, step: 0.25 } } });
      students.forEach(s => { if (rnd() < 0.05) return; grades.push({ id: `${s.id}_${base.id}`, studentId: s.id, activityId: base.id, groupId: gid, value: { type: 'NUMERIC', score: Math.round((2 + rnd() * 8) * 4) / 4 }, createdAt: now, updatedAt: now, isDeleted: false }); });
    }
    await put('activities', acts);
    await put('grades', grades);
    return { acts: acts.length, grades: grades.length };
  };
  const big = await makeClass('gran', '6è A (gran)', 28, 80);
  for (let c = 0; c < 5; c++) await makeClass(`altra${c}`, `Classe ${c + 1}`, 25, 40);
  return big;
};

(async () => {
  await waitForServer();
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(() => {
    window.__longtasks = [];
    try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__longtasks.push(e.duration))).observe({ type: 'longtask', buffered: true }); } catch {}
    localStorage.setItem('mestral_selected_group', 'gran');
  });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(URL); await page.getByText('Continuar en mode local / fora de línia').click(); await page.waitForTimeout(600);
  const size = await page.evaluate(seed);
  console.log(`dades: classe gran ${size.acts} activitats, ${size.grades} notes; + 5 classes de 25×40`);

  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  const resetLT = () => page.evaluate(() => { window.__longtasks = []; });
  const lt = () => page.evaluate(() => { const a = window.__longtasks; return { n: a.length, max: Math.round(Math.max(0, ...a)), total: Math.round(a.reduce((x, y) => x + y, 0)) }; });
  const results = [];
  const measure = async (name, fn) => {
    await resetLT();
    const t0 = Date.now(); await fn(); const ms = Date.now() - t0;
    const l = await lt();
    results.push({ name, ms, ...l });
    console.log(`${name.padEnd(42)} ${String(ms).padStart(6)} ms   tasques llargues: ${l.n} (màx ${l.max} ms)`);
  };

  const pickClass = async name => {
    // Canviador de classe (v1.52): el menú es pinta fora de la barra lateral
    await page.getByTestId('class-switcher-sidebar').click();
    await page.getByTestId('class-switcher-menu').getByRole('menuitemradio', { name: new RegExp(name.replace(/[()]/g, '.')) }).click();
    await page.getByRole('heading', { name }).first().waitFor({ timeout: 60000 });
    await page.locator('tbody tr').nth(10).waitFor({ timeout: 60000 });
  };
  await measure('obrir l\'app fins veure la graella', async () => {
    await page.reload();
    await page.locator('tbody tr').nth(10).waitFor({ timeout: 60000 });
  });
  await measure('obrir la classe gran (28×80)', async () => { await pickClass('6è A (gran)'); });
  console.log('files a la graella:', await page.locator('tbody tr').count(), '· columnes:', await page.locator('thead th').count());

  await measure('posar una nota (clic, escriure, Enter)', async () => {
    const cell = page.locator('tbody tr').nth(3).locator('td').nth(1);
    await cell.click();
    const input = page.getByRole('textbox', { name: /Nota numèrica/ }).or(page.locator('input[aria-label^="Nota numèrica"]'));
    await input.first().fill('7.5'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('tbody tr:nth-child(4) td:nth-child(2)')?.innerText.includes('7'), null, { timeout: 20000 });
  });
  await measure('10 notes seguides amb el teclat', async () => {
    for (let i = 0; i < 10; i++) { await page.keyboard.type(String(5 + (i % 5))); await page.keyboard.press('Enter'); }
    await page.waitForTimeout(300);
  });
  await page.keyboard.press('Escape');
  // Les posicions abans de mesurar: localitzar cada cel·la costa més que moure-hi el ratolí
  const boxes = [];
  for (let i = 0; i < 60; i++) boxes.push(await page.locator('tbody tr').nth(2 + (i % 12)).locator('td').nth(1 + (i % 8)).boundingBox());
  await measure('passar el ratolí per 60 cel·les', async () => {
    // Cada cel·la nova ressalta la seva fila i columna: no ha de tornar a pintar tota la graella
    // (el ratolí sol, fora de la graella, ja triga ~1 s aquí: és el cost de la prova)
    for (const box of boxes) if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  });
  await measure('desplaçar la graella a la dreta i avall', async () => {
    await page.evaluate(async () => {
      const sc = [...document.querySelectorAll('*')].find(e => e.scrollWidth > e.clientWidth + 200 && getComputedStyle(e).overflowX !== 'visible');
      for (let i = 0; i < 20; i++) { sc.scrollLeft += 150; sc.scrollTop += 40; await new Promise(r => requestAnimationFrame(() => r())); }
    });
  });
  await measure('filtrar per trimestre (2n trim.)', async () => {
    await page.getByRole('button', { name: '2n trim.' }).click(); await page.waitForTimeout(100);
    await page.locator('tbody tr').nth(10).waitFor();
  });
  await measure('tornar a «Tot el curs»', async () => {
    await page.getByRole('button', { name: /Tot el curs/ }).click(); await page.waitForTimeout(100);
    await page.locator('tbody tr').nth(10).waitFor();
  });
  await measure('vista «Per àrea» (notes finals)', async () => {
    await page.getByRole('button', { name: /Vista/ }).first().click(); await page.getByRole('menuitemradio', { name: /Per àrea/ }).click();
    await page.getByText(/Nota final per àrea/).first().waitFor({ timeout: 30000 });
  });
  await measure('fitxa d\'un alumne', async () => {
    await page.getByRole('button', { name: /Vista/ }).first().click(); await page.getByRole('menuitemradio', { name: /^Graella/ }).click();
    await page.locator('tbody tr').nth(10).waitFor();
    await page.locator('tbody tr').nth(5).locator('td').first().getByRole('button').first().click();
    await page.waitForTimeout(800);
  });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await measure('butlletins de tota la classe', async () => {
    await page.locator('aside').getByRole('button', { name: /Butlletins/ }).click();
    await page.getByRole('dialog').waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
  });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await measure('canviar a una altra classe i tornar', async () => {
    await pickClass('Classe 3');
    await pickClass('6è A (gran)');
  });
  const mem = await page.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);
  console.log('memòria JS:', mem, 'MB · errors:', errors);
  await b.close();
  server.kill();
})().catch(e => { console.error('ERROR', e.message.split('\n')[0]); server.kill(); process.exit(1); });
