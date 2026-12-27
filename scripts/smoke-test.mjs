/**
 * scripts/smoke-test.mjs
 *
 * Prova de fum: obre l'app compilada (dist/) en un Chromium de veritat i hi fa
 * uns recorreguts curts, com un docent nou. Falla si hi ha cap error de
 * JavaScript, si una vista no es pinta o si falta alguna cosa bàsica.
 *
 * No toca cap servei extern: mode local i la classe de demostració (alumnes
 * inventats). La fa servir GitHub Actions (.github/workflows/ci.yml).
 *
 *   npm run build && npm run smoke
 *
 * Són diversos recorreguts independents (RECORREGUTS, al final), cadascun amb la seva
 * base de dades, i es fan alhora: en fila tardava més de tres minuts.
 *   SMOKE_ONLY=teclat,auditoria   només aquests
 *   SMOKE_JOBS=1                  d'un en un
 *   SMOKE_SLOW=6                  simula un ordinador 6 vegades més lent
 *   SMOKE_DATE=2027-01-15         fa veure que és un altre dia (els trimestres en depenen)
 *   SMOKE_DEBUG=carpeta           captura de cada fallada
 *   SMOKE_PORT=4329               un altre port (per fer-ne més d'una alhora)
 */

import http from 'node:http';
import os from 'node:os';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = Number(process.env.SMOKE_PORT) || 4319;
const URL = `http://localhost:${PORT}/`;

// SMOKE_DATE: tant aquí com a les pàgines (vegeu `start`)
const dayOffset = process.env.SMOKE_DATE ? new Date(`${process.env.SMOKE_DATE}T10:00:00`).getTime() - Date.now() : 0;
const shiftDate = offset => {
  const Real = Date;
  globalThis.Date = class extends Real {
    constructor(...args) { if (args.length > 0) super(...args); else super(Real.now() + offset); }
    static now() { return Real.now() + offset; }
  };
};
if (dayOffset) shiftDate(dayOffset);

// Errors de la consola que no són de Mestral: recursos de Google que fora
// d'internet (o en un entorn amb intermediari) no es poden carregar.
const IGNORED_CONSOLE = [/accounts\.google\.com/, /apis\.google\.com/, /Failed to load resource/, /ERR_CERT/, /net::ERR_/];

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
});

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(URL);
      if (res.ok) return;
    } catch { /* encara arrenca */ }
    await sleep(500);
  }
  throw new Error(`El servidor de prova no ha arrencat a ${URL}`);
}

const failures = [];
/** Els passos d'un recorregut: cadascun diu ✓ o ✗ i el següent es fa igualment. */
const stepsOf = (route, page) => async (name, fn) => {
  try {
    await fn();
    console.log(`  ✓ [${route}] ${name}`);
  } catch (err) {
    failures.push(`${name}: ${err.message.split('\n')[0]}`);
    if (process.env.SMOKE_DEBUG) {
      console.log(err.message.split('\n').slice(0, 6).join('\n'));
      await page.screenshot({ path: `${process.env.SMOKE_DEBUG}/fallada-${name.replace(/[^a-z0-9]+/gi, '_')}.png` }).catch(() => {});
    }
    console.log(`  ✗ [${route}] ${name}\n      ${err.message.split('\n')[0]}`);
    // A GitHub Actions surt com a avís al resum (es veu sense obrir el registre)
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=Prova de fum::${name}: ${err.message.split('\n')[0]}`);
    // Que una finestra que ha quedat oberta no faci fallar també els passos següents
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape').catch(() => {}); await sleep(150); }
  }
};
/** Espera que una condició es compleixi (les màquines de GitHub són més lentes). */
const until = async (fn, ms = 5000) => {
  const t = Date.now();
  let last;
  while (Date.now() - t < ms) {
    last = await fn();
    if (last) return last;
    await new Promise(r => setTimeout(r, 150));
  }
  return last;
};
/** Posa el focus en un element i espera que el tingui de debò: en un ordinador
 *  lent, un focus pendent del pas anterior (p. ex. després d'un Esc) arribava
 *  més tard i les tecles anaven a una altra casella. */
const focusOn = async loc => {
  for (let i = 0; i < 20; i++) {
    await loc.focus();
    await new Promise(r => setTimeout(r, 100));
    if (await loc.evaluate(el => el === document.activeElement)) return;
  }
  throw new Error('no s\'ha pogut posar el focus a la casella');
};

const expect = (cond, message) => { if (!cond) throw new Error(message); };

// ============================================================================
// Recorreguts. Cadascun comença a la graella de la classe de demostració, acabada de crear.
// ============================================================================

/** Posar notes amb el teclat (errors trobats pel panell de docents, v1.24.0: que no tornin). */
async function teclat(page, step) {
  await step('menú d\'una columna', async () => {
    await page.locator('thead th[draggable]').first().click();
    await page.getByRole('button', { name: /Editar configuració/ }).waitFor({ timeout: 5_000 });
    await page.getByRole('button', { name: 'Tancar', exact: true }).click();
  });

  await step('escriure «AE» en una cel·la qualitativa no toca l\'alumne següent', async () => {
    const cell = r => page.locator('tbody tr').nth(r).locator('td').nth(2).locator('button').first();
    await focusOn(cell(5));
    await page.keyboard.type('AE', { delay: 80 });
    await until(async () => (await cell(5).innerText()).trim() === 'AE');
    await page.waitForTimeout(900); // si la «A» hagués valgut sola, el següent ja tindria nota
    const a = (await cell(5).innerText()).trim(), b = (await cell(6).innerText()).trim();
    expect(a === 'AE' && (b === '-' || b === ''), `alumne 6: ${a}, alumne 7: ${b}`);
    await page.keyboard.press('Escape');
  });

  await step('NP i Exempt a la graella, i avís de nota que falta a la fórmula', async () => {
    // Fila 7 (sense notes a la demo): NP al control (A1) i EX (exempt) als problemes (A3)
    const numeric = (r, c) => page.locator('tbody tr').nth(r).locator('td').nth(c);
    const typeIn = async (r, c, text) => {
      await numeric(r, c).locator('[role=button]').first().click();
      const input = page.locator('input[aria-label^="Nota numèrica"]').first();
      await input.fill(text);
      await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
    };
    await typeIn(6, 1, 'np');
    await typeIn(6, 3, 'EX');
    await until(async () => (await numeric(6, 1).innerText()).includes('NP') && (await numeric(6, 3).innerText()).includes('Exempt'));
    const stored = await page.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const all = await new Promise(res => { const q = db.transaction('grades').objectStore('grades').getAll(); q.onsuccess = () => res(q.result); });
      return all.filter(g => !g.isDeleted && g.value?.mark).map(g => g.value.mark).sort().join(',');
    });
    // La fila 6 (només amb un AE a Català) no té cap nota de Mates: la «Mitjana de Mates» avisa que en falten
    const warned = await page.locator('tbody tr').nth(5).locator('[data-testid="calc-missing"]').count();
    // La fila 7 té NP (0) i Exempt: la mitjana es pot fer (0) i no falta cap nota
    const noWarn = await page.locator('tbody tr').nth(6).locator('[data-testid="calc-missing"]').count();
    expect(stored === 'EXEMPT,NP' && warned === 1 && noWarn === 0, `desat: ${stored}, avís fila 6: ${warned}, avís fila 7: ${noWarn}`);
  });

  await step('una nota fora de rang (85 sobre 10) es diu al costat de la casella', async () => {
    const cell = page.locator('tbody tr').nth(6).locator('td').nth(1);
    await cell.locator('[role=button]').first().click();
    const input = page.locator('input[aria-label^="Nota numèrica"]').first();
    await input.fill('85');
    await page.keyboard.press('Enter');
    const error = page.getByTestId('grade-error');
    await error.waitFor({ timeout: 3_000 });
    const [eb, cb] = [await error.boundingBox(), await cell.boundingBox()];
    const near = eb && cb && Math.abs(eb.y - (cb.y + cb.height)) < 40 && Math.abs((eb.x + eb.width / 2) - (cb.x + cb.width / 2)) < 60;
    const text = await error.innerText();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300); // l'Esc torna el focus a la casella un moment després
    expect(near && /entre 0 i 10/.test(text), `missatge «${text}» a ${JSON.stringify(eb)}, casella a ${JSON.stringify(cb)}`);
  });

  await step('«AE» i Enter de seguida no posa nota a l\'alumne següent', async () => {
    const cell = r => page.locator('tbody tr').nth(r).locator('td').nth(2).locator('button').first();
    await focusOn(cell(4));
    await page.keyboard.type('AE', { delay: 80 });
    await page.keyboard.press('Enter'); // costum de full de càlcul: abans saltava una fila de més
    await page.waitForTimeout(900);
    const a = (await cell(4).innerText()).trim(), b = (await cell(5).innerText()).trim(); // l'alumne 6 ja té AE (pas anterior)
    const focusOnNext = await cell(5).evaluate(el => el === document.activeElement || el.contains(document.activeElement));
    expect(a === 'AE' && b === 'AE' && focusOnNext, `alumne 5: ${a}, alumne 6: ${b}, focus a l'alumne 6: ${focusOnNext}`);
    await page.keyboard.press('Escape');
  });

  await step('«A», una pausa i «E» és AE (mai NA per temps); «A» + Enter sí que és NA', async () => {
    const cell = r => page.locator('tbody tr').nth(r).locator('td').nth(2).locator('button').first();
    await focusOn(cell(3));
    await page.keyboard.press('a');
    await page.waitForTimeout(1500); // un ordinador lent o un docent que escriu a poc a poc
    await page.keyboard.press('e');
    await until(async () => (await cell(3).innerText()).trim() === 'AE');
    const slow = (await cell(3).innerText()).trim();
    await focusOn(cell(3));
    await page.keyboard.press('a');
    await page.keyboard.press('Enter');
    await until(async () => (await cell(3).innerText()).trim() === 'NA');
    const na = (await cell(3).innerText()).trim();
    await page.keyboard.press('Escape');
    expect(slow === 'AE' && na === 'NA', `amb pausa: ${slow}; «A» + Enter: ${na}`);
  });

  await step('«EX» en una cel·la qualitativa és Exempt', async () => {
    const cell = r => page.locator('tbody tr').nth(r).locator('td').nth(2).locator('button').first();
    await focusOn(cell(6));
    await page.keyboard.type('EX', { delay: 80 });
    await until(async () => (await cell(6).innerText()).trim() === 'Exempt');
    await page.keyboard.press('Escape');
  });

  await step('Inici i Fi salten a la primera i l\'última columna, com en un full de càlcul', async () => {
    const label = async () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') || '');
    await focusOn(page.locator('tbody tr').nth(1).locator('td').nth(2).locator('button').first()); // A2, qualitativa
    await page.keyboard.press('End'); // → A3 (la calculada A4 no s'edita)
    await until(async () => /activitat Problemes/.test(await label()));
    await page.keyboard.press('Escape');
    await page.keyboard.press('Home'); // → A1
    await until(async () => /activitat Control Fraccions/.test(await label()));
    const first = await label();
    await page.keyboard.press('Escape');
    expect(/Bernat|activitat Control Fraccions/.test(first), `focus: ${first}`);
  });

  await step('menú qualitatiu amb teclat: Alt+fletxa avall, fletxes i Enter', async () => {
    const trigger = page.locator('tbody tr').nth(5).locator('td').nth(2).locator('button').first();
    const name = () => trigger.getAttribute('aria-label');
    const before = await name();
    await focusOn(trigger);
    await page.keyboard.press('Alt+ArrowDown');
    await page.getByRole('menuitemradio').first().waitFor({ timeout: 5_000 });
    await until(() => page.evaluate(() => document.activeElement?.getAttribute('role') === 'menuitemradio'));
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    const saved = await until(async () => /: AS$/.test((await name()) ?? ''));
    const focusBack = await until(() => trigger.evaluate(el => el === document.activeElement));
    // Deixar-ho com estava
    const original = /: (\S+)$/.exec(before ?? '')?.[1];
    if (/sense nota$/.test(before ?? '')) await page.keyboard.press('Delete');
    else { await page.keyboard.press('Alt+ArrowDown'); await page.getByRole('menuitemradio', { name: new RegExp(original) }).first().click(); }
    const restored = await until(async () => (await name()) === before);
    await page.keyboard.press('Escape');
    expect(saved && focusBack && restored, JSON.stringify({ before, after: await name(), saved, focusBack, restored }));
  });

  await step('teclat: «Saltar al contingut» du a la zona principal', async () => {
    const link = page.getByRole('link', { name: 'Saltar al contingut' });
    await link.focus();
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => document.activeElement?.id) === 'contingut', 'el focus no és al contingut');
  });

  await step('observació a una nota numèrica: Maj+F2, indicador «i» i treure-la', async () => {
    const cell = page.locator('tbody tr').nth(4).locator('td').nth(1);
    await focusOn(cell.locator('[role=button]').first());
    await page.keyboard.press('Shift+F2');
    const dialog = page.getByTestId('grade-note-dialog');
    await dialog.waitFor({ timeout: 5_000 });
    await dialog.getByRole('button', { name: 'Ha fet la prova amb més temps' }).click();
    await dialog.getByRole('button', { name: 'Desar', exact: true }).click();
    const flagged = await until(async () => (await cell.getByTestId('grade-note-flag').count()) === 1);
    const stored = await page.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const all = await new Promise(res => { const q = db.transaction('grades').objectStore('grades').getAll(); q.onsuccess = () => res(q.result); });
      return all.filter(g => !g.isDeleted && g.feedback).map(g => g.feedback);
    });
    // Treure-la des del mateix indicador
    await cell.getByTestId('grade-note-flag').click();
    await dialog.getByRole('button', { name: "Treure l'observació" }).click();
    const gone = await until(async () => (await cell.getByTestId('grade-note-flag').count()) === 0);
    expect(flagged && stored.includes('Ha fet la prova amb més temps') && gone, `indicador: ${flagged} · desada: ${JSON.stringify(stored)} · treta: ${gone}`);
  });

  await step('mòbil: el menú lateral es tanca en triar i el menú Vista cap a la pantalla', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    try {
      await page.getByTitle('Obrir menú de navegació').click();
      const drawer = page.locator('div.fixed.inset-0.z-50.lg\\:hidden');
      await drawer.waitFor({ timeout: 5_000 });
      await drawer.getByRole('button', { name: /Banc de rúbriques/ }).click();
      await until(async () => (await drawer.count()) === 0);
      await page.keyboard.press('Escape'); // tanca el Banc
      await page.locator('button[aria-haspopup="menu"]').filter({ hasText: 'Vista:' }).first().click();
      const box = await page.locator('[role="menu"]').first().boundingBox();
      expect(box && box.x >= 0 && box.x + box.width <= 390, `menú Vista fora de la pantalla: ${JSON.stringify(box)}`);
      await page.keyboard.press('Escape');
    } finally {
      await page.setViewportSize({ width: 1300, height: 900 });
    }
  });

  await step('nota per categories a Matemàtiques (exàmens 60 %, treballs 30 %, actitud 10 %)', async () => {
    const openSettings = async () => {
      await page.getByTitle('Ajustos de la classe (àrees, centre, capçalera)').click();
      await page.getByRole('button', { name: 'Desar els canvis' }).waitFor();
    };
    await openSettings();
    await page.getByRole('tab', { name: /Matemàtiques/ }).click();
    await page.getByRole('button', { name: /Exàmens 60 % · Treballs 30 % · Actitud 10 %/ }).click();
    // Les activitats que ja hi havia reben la categoria pel títol (abans, totes sense i no comptaven)
    const chosen = async label => page.getByLabel(label).evaluate(el => el.options[el.selectedIndex].text);
    const [cf, pr] = [await chosen('Categoria de Control Fraccions'), await chosen('Categoria de Problemes')];
    expect(cf === 'Exàmens' && pr === 'Treballs', `Control Fraccions → ${cf}, Problemes → ${pr}`);
    await page.getByTestId('category-proposal').waitFor({ timeout: 3_000 });
    await page.getByRole('button', { name: 'Desar els canvis' }).click();
    await page.getByRole('button', { name: 'Desar els canvis' }).waitFor({ state: 'hidden' });
    // Alcover: Matemàtiques = (8,5·60 + 9·30) / 90 = 8,67 (actitud encara sense notes) · Català (sense categories) = 9,5
    // Mitjana global = mitjana de les àrees = 9,08 (abans, la mitjana de les activitats: 9)
    const final = page.locator('tbody tr').nth(0).locator('[data-testid="final-breakdown"]');
    await until(async () => (await final.count()) > 0 && (await final.innerText()).includes('9,08'));
    const title = await final.getAttribute('title');
    expect(/Mitjana de les notes de cada àrea/.test(title) && /Matemàtiques: 8,67/.test(title) && /9,5/.test(title), `títol: ${title}`);
    // «D'on surt la nota?»: en clicar-la, el càlcul pas a pas
    await final.click();
    const panel = page.getByTestId('final-explanation');
    await panel.waitFor({ timeout: 5_000 });
    await panel.getByText('Matemàtiques').click(); // obre el detall de l'àrea
    const text = await panel.innerText();
    expect(/Exàmens/.test(text) && /Control Fraccions/.test(text) && /9,08/.test(text), `panell: ${text.slice(0, 200)}`);
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden', timeout: 3_000 });
    // Esc tanca els ajustos encara que el botó clicat hagi desaparegut (abans el focus
    // quedava a <body> i l'Esc no hi feia res); es tornen a obrir per treure-les
    await openSettings();
    await page.getByRole('tab', { name: /Matemàtiques/ }).click();
    await page.getByRole('button', { name: /No fer servir categories a Matemàtiques/ }).click(); // el botó desapareix
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Desar els canvis' }).waitFor({ state: 'hidden', timeout: 3_000 });
    // Es tornen a treure, perquè els passos següents comptin com sempre
    await openSettings();
    await page.getByRole('tab', { name: /Matemàtiques/ }).click();
    await page.getByRole('button', { name: /No fer servir categories a Matemàtiques/ }).click();
    await page.getByRole('button', { name: 'Desar els canvis' }).click();
    await page.getByRole('button', { name: 'Desar els canvis' }).waitFor({ state: 'hidden' });
    await until(async () => (await page.locator('[data-testid="final-breakdown"]').count()) === 0);
  });
}

/** Crear activitats, ajustos de la classe, assistència i butlletins. */
async function formularis(page, step) {
  await step('la puntuació màxima no passa a l\'activitat següent', async () => {
    await page.getByText('Nova activitat', { exact: true }).click();
    await page.getByPlaceholder('Ex: Control de Fraccions').fill('Projecte sobre 20');
    const max = page.getByLabel('Puntuació màxima:');
    await max.fill('20');
    await page.getByRole('button', { name: "Crear l'activitat" }).click();
    await page.getByPlaceholder('Ex: Control de Fraccions').waitFor({ state: 'hidden' });
    await page.getByText('Nova activitat', { exact: true }).click();
    await page.getByPlaceholder('Ex: Control de Fraccions').waitFor();
    let value = '';
    for (let i = 0; i < 20 && value !== '10'; i++) { await page.waitForTimeout(100); value = await max.inputValue(); }
    await page.getByRole('button', { name: 'Cancel·lar' }).last().click();
    await page.getByPlaceholder('Ex: Control de Fraccions').waitFor({ state: 'hidden' });
    expect(value === '10', `la nova activitat surt sobre ${value}`);
  });

  await step('una activitat Sí/No nova té pes 0 (seguiment) i es diu', async () => {
    await page.getByText('Nova activitat', { exact: true }).click();
    await page.getByPlaceholder('Ex: Control de Fraccions').waitFor();
    const weight = page.locator('label', { hasText: 'Pes (quant compta a la nota final)' }).locator('xpath=following-sibling::div//input');
    await page.getByRole('button', { name: /Sí \/ No/ }).click();
    const zero = await until(async () => (await weight.inputValue()) === '0');
    const hint = await page.getByTestId('yes-no-weight-hint').innerText().catch(() => '');
    // Tornar a una qualitativa normal: pes 1
    await page.getByRole('button', { name: /Qualitativa/ }).first().click();
    const one = await until(async () => (await weight.inputValue()) === '1');
    await page.getByRole('button', { name: 'Cancel·lar' }).last().click();
    await page.getByPlaceholder('Ex: Control de Fraccions').waitFor({ state: 'hidden' });
    expect(zero && /no compta a la nota/.test(hint) && one, `pes 0: ${zero} · avís: ${hint} · torna a 1: ${one}`);
  });

  await step('el pes d\'una activitat accepta dos decimals (0,25)', async () => {
    await page.getByText('Nova activitat', { exact: true }).click();
    await page.getByPlaceholder('Ex: Control de Fraccions').fill('Prova de pes');
    const weight = page.locator('label', { hasText: 'Pes (quant compta a la nota final)' }).locator('xpath=following-sibling::div//input');
    await weight.fill('0,25'); // (amb el navegador en anglès, un camp de número en feia 25)
    await page.getByRole('button', { name: "Crear l'activitat" }).click();
    // Si el navegador no accepta el valor, el formulari no s'envia i la finestra es queda oberta
    const closed = await page.getByPlaceholder('Ex: Control de Fraccions').waitFor({ state: 'hidden', timeout: 4000 }).then(() => true, () => false);
    if (!closed) await page.getByRole('button', { name: 'Cancel·lar' }).last().click();
    const saved = await page.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const all = await new Promise(res => { const q = db.transaction('activities').objectStore('activities').getAll(); q.onsuccess = () => res(q.result); });
      return all.find(a => a.title === 'Prova de pes')?.weight;
    });
    expect(closed && saved === 0.25, `finestra tancada: ${closed}, pes desat: ${saved}`);
  });

  await step('avisos d\'alumnes en risc: marca, recompte, llista i fitxa', async () => {
    // A la demo, en Bernat (fila 2) té 4,5 a Mates i NA a Català
    const flag = page.locator('tbody tr').nth(1).getByTestId('risk-flag');
    await flag.waitFor({ timeout: 5_000 });
    const why = await flag.getAttribute('aria-label');
    await page.getByTestId('risk-count').click();
    const list = page.getByTestId('risk-list');
    await list.waitFor({ timeout: 5_000 });
    const listText = await list.innerText();
    await list.getByRole('button', { name: /Bernat/ }).click();
    const fitxa = await page.getByTestId('inspector-risks').innerText();
    await page.keyboard.press('Escape');
    expect(/Mates: 4/.test(why) && /Bernat/.test(listText) && /Necessita atenció/.test(fitxa), `marca: ${why} · fitxa: ${fitxa}`);
  });

  await step('els llindars dels avisos es canvien als ajustos de la classe', async () => {
    const settings = async () => page.getByTitle('Ajustos de la classe (àrees, centre, capçalera)').click();
    const save = async () => { await page.getByRole('button', { name: 'Desar els canvis' }).click(); await page.getByRole('button', { name: 'Desar els canvis' }).waitFor({ state: 'hidden' }); };
    await settings();
    await page.getByLabel('Nota mínima per àrea').fill('3'); // en Bernat té 4,75 i 3,5: amb 3, cap àrea per sota
    await save();
    const gone = await until(async () => (await page.locator('tbody tr').nth(1).getByTestId('risk-flag').count()) === 0);
    await settings();
    await page.getByRole('button', { name: 'Tornar als valors per defecte' }).click();
    await save();
    const back = await until(async () => (await page.locator('tbody tr').nth(1).getByTestId('risk-flag').count()) === 1);
    expect(gone && back, `amb nota mínima 3 l'avís ${gone ? 'desapareix' : 'NO desapareix'}; en tornar als valors per defecte ${back ? 'torna' : 'NO torna'}`);
  });

  await step('el logotip del centre surt al butlletí', async () => {
    // Una imatge feta al moment (un requadre de 900×300): s'ha de reduir i desar com a PNG
    const png = Buffer.from((await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 900; c.height = 300;
      const x = c.getContext('2d'); x.fillStyle = '#0369a1'; x.fillRect(0, 0, 900, 300); x.fillStyle = '#fff'; x.fillRect(100, 100, 700, 100);
      return c.toDataURL('image/png');
    })).split(',')[1], 'base64');
    await page.getByTitle('Ajustos de la classe (àrees, centre, capçalera)').click();
    await page.getByLabel('Triar el logotip del centre').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png });
    await page.getByTestId('school-logo-setting').locator('img').waitFor({ timeout: 5_000 });
    await page.getByRole('button', { name: 'Desar els canvis' }).click();
    await page.getByRole('button', { name: 'Desar els canvis' }).waitFor({ state: 'hidden' });
    await page.locator('aside').getByRole('button', { name: /Butlletins/ }).first().click();
    const logo = page.getByTestId('report-school-logo').first();
    await logo.waitFor({ timeout: 5_000 });
    const info = await logo.evaluate(img => ({ src: img.getAttribute('src').slice(0, 22), w: img.naturalWidth, h: img.naturalHeight }));
    await page.keyboard.press('Escape');
    // Es treu, perquè la resta de passos vegin el butlletí de sempre
    await page.getByTitle('Ajustos de la classe (àrees, centre, capçalera)').click();
    await page.getByRole('button', { name: "Treure'l" }).click();
    await page.getByRole('button', { name: 'Desar els canvis' }).click();
    await page.getByRole('button', { name: 'Desar els canvis' }).waitFor({ state: 'hidden' });
    expect(info.src === 'data:image/png;base64,' && info.w === 600 && info.h === 200, `logotip: ${JSON.stringify(info)}`);
  });

  await step('les faltes i els retards es compten a l\'assistència, la fitxa i el butlletí', async () => {
    const view = async name => {
      await page.locator('button[aria-haspopup="menu"]').filter({ hasText: 'Vista:' }).first().click();
      await page.getByRole('menuitemradio', { name: new RegExp(name) }).first().click();
    };
    await view('Assistència');
    await page.getByRole('button', { name: 'Passar llista avui' }).first().click();
    // S'obre la pantalla completa: alumne 1, un toc (falta); alumne 2, un toc llarg (retard)
    const roll = page.getByTestId('roll-call');
    await roll.waitFor({ timeout: 5_000 });
    const tile = i => roll.getByTestId('roll-tile').nth(i);
    await tile(0).click();
    await tile(1).hover();
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    const marked = await until(async () => (await tile(0).getAttribute('data-status')) === 'ABSENT' && (await tile(1).getAttribute('data-status')) === 'LATE');
    const counts = await roll.getByTestId('roll-counts').innerText();
    await roll.getByRole('button', { name: 'Fet' }).click();
    await roll.waitFor({ state: 'detached', timeout: 5_000 });
    expect(marked && /1 falta · 1 retard/.test(counts), `pantalla completa: ${marked} · ${counts}`);
    await page.getByTestId('attendance-today-done').waitFor({ timeout: 5_000 });
    const row = r => page.locator('table tbody tr').nth(r);
    await until(async () => (await row(0).getByTestId('attendance-total').innerText()).includes('F 1'));
    await until(async () => (await row(1).getByTestId('attendance-total').innerText()).includes('R 1'));
    const totals = [await row(0).getByTestId('attendance-total').innerText(), await row(1).getByTestId('attendance-total').innerText()];
    await view('^Graella');
    await page.locator('tbody tr').nth(0).locator('td').first().click(); // fitxa de l'alumne 1
    const inspector = (await page.getByTestId('inspector-attendance').innerText()).replace(/\s+/g, ' ');
    await page.keyboard.press('Escape');
    await page.locator('aside').getByRole('button', { name: /Butlletins/ }).first().click();
    const report = await page.getByTestId('report-attendance').first().innerText();
    await page.keyboard.press('Escape');
    await page.getByText('Butlletí de notes', { exact: true }).first().waitFor({ state: 'hidden' });
    expect(/F 1/.test(totals[0]) && /R 1/.test(totals[1]) && /1 falta/.test(inspector) && /1 falta/.test(report),
      `totals: ${totals.join(' | ')} · fitxa: ${inspector} · butlletí: ${report}`);
  });

  await step('imprimir els butlletins de tota la classe treu una pàgina per alumne', async () => {
    await page.locator('aside').getByRole('button', { name: /Butlletins/ }).first().click();
    await page.getByText('Butlletí de notes', { exact: true }).first().waitFor();
    await page.waitForTimeout(500);
    const sheets = await page.getByText('Butlletí de notes', { exact: true }).count();
    const pdf = Buffer.from(await page.pdf({ format: 'A4' })).toString('latin1');
    const pages = (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length;
    await page.keyboard.press('Escape');
    await page.getByText('Butlletí de notes', { exact: true }).first().waitFor({ state: 'hidden' });
    // (abans: la finestra s'imprimia com a element fix de pantalla i en sortia un sol full, tallat)
    expect(sheets > 1 && pages === sheets, `${sheets} butlletins a la vista prèvia, ${pages} pàgines impreses`);
  });

  await step('tancar els butlletins amb Esc no perd l\'observació', async () => {
    const open = () => page.locator('aside').getByRole('button', { name: /Butlletins/ }).first().click();
    await open();
    const box = () => page.locator('textarea[aria-label^="Observació per a"]').first();
    await box().waitFor();
    await box().fill('Prova de fum: observació');
    await page.keyboard.press('Escape');
    await box().waitFor({ state: 'hidden' });
    await page.waitForTimeout(500);
    await open();
    await box().waitFor();
    const text = await until(async () => { const v = await box().inputValue(); return v === 'Prova de fum: observació' ? v : ''; }) || await box().inputValue();
    await page.keyboard.press('Escape');
    await box().waitFor({ state: 'hidden' });
    expect(text === 'Prova de fum: observació', `s'ha trobat «${text}»`);
  });

  await step('eines d\'aula: alumne a l\'atzar sense repetir, temporitzador i sonòmetre', async () => {
    await page.locator('aside').getByRole('button', { name: /Eines d'aula/ }).first().click();
    const tools = page.getByTestId('classroom-tools');
    await tools.waitFor({ timeout: 5_000 });
    const names = [];
    for (let i = 0; i < 3; i++) {
      await tools.getByTestId('pick-button').click();
      await until(async () => !(await tools.getByTestId('pick-button').isDisabled()));
      names.push((await tools.getByTestId('picked-name').innerText()).trim());
    }
    const status = await tools.getByTestId('picker-status').innerText();
    // Temporitzador: 1 minut, començar, passa el temps, reiniciar
    await tools.getByRole('tab', { name: /Temporitzador/ }).click();
    await tools.getByRole('button', { name: '1 min' }).click();
    const startText = await tools.getByTestId('clock-display').innerText();
    await tools.getByTestId('clock-start').click();
    const ticking = await until(async () => (await tools.getByTestId('clock-display').innerText()) === '00:59', 4000);
    await tools.getByRole('button', { name: 'Reiniciar' }).click();
    const resetText = await tools.getByTestId('clock-display').innerText();
    // Sonòmetre: en lloc del micròfon, un to fort i constant → passa del límit i compta un avís;
    // en canviar de pestanya, el «micròfon» s'atura
    await tools.getByRole('tab', { name: /Sonòmetre/ }).click();
    await page.evaluate(() => {
      window.__tracks = [];
      navigator.mediaDevices.getUserMedia = async () => {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.value = 0.3;
        const out = ctx.createMediaStreamDestination();
        osc.connect(gain).connect(out);
        osc.start();
        window.__tracks.push(...out.stream.getTracks());
        return out.stream;
      };
    });
    const tracks = () => page.evaluate(() => window.__tracks.filter(t => t.readyState === 'live').length);
    await tools.getByTestId('noise-start').click();
    const moved = await until(async () => Number(await tools.getByTestId('noise-level').getAttribute('data-level')) > 70, 8000);
    const loud = await until(async () => (await tools.getByTestId('noise-zone').innerText()).trim() === 'Massa renou');
    const alerted = await until(async () => /passat: 1/.test((await tools.getByTestId('noise-alerts').innerText()).replace(/\s+/g, ' ')), 6000);
    const live = await tracks();
    await tools.getByRole('tab', { name: /Temporitzador/ }).click();
    const released = await until(async () => (await tracks()) === 0);
    await page.keyboard.press('Escape');
    await tools.waitFor({ state: 'detached', timeout: 5_000 });
    expect(new Set(names).size === 3 && /Han sortit 3 de \d+/.test(status) && /falta avui/.test(status) && startText === '01:00' && ticking && resetText === '01:00' && moved && loud && alerted && live === 1 && released,
      `sonòmetre: nivell ${moved} · massa renou ${loud} · avís ${alerted} · ${live} micròfon → alliberat ${released} · noms: ${names.join(', ')} · ${status} · rellotge: ${startText} → ${ticking} → ${resetText}`);
  });
}

/** Totes les vistes, aspecte, horari, guia i mòbil. */
async function vistes(page, step) {
  for (const view of ["Plànol d'aula", "Diari d'aula", 'Assistència', 'Butlletins', 'Graella de notes']) {
    await step(`vista «${view}»`, async () => {
      await page.locator('aside').getByRole('button', { name: new RegExp(view) }).first().click();
      await page.waitForTimeout(600);
      expect((await page.locator('main, [role=main], body').first().innerText()).length > 50, 'la vista és buida');
      // Alguns són modals: es tanquen amb Escape
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    });
  }

  await step('configuració de l\'app', async () => {
    await page.locator('aside').getByTitle('Ajustos Generals').first().click();
    await page.getByTestId('auto-backup').waitFor({ timeout: 5_000 });
    await page.keyboard.press('Escape');
  });

  await step('mode fosc: es tria, es recorda en recarregar i s\'imprimeix en clar', async () => {
    const pageColor = () => page.locator('.app-page').first().evaluate(el => getComputedStyle(el).backgroundColor);
    const cardColor = () => page.locator('tbody tr td').first().evaluate(el => getComputedStyle(el).backgroundColor);
    const lightCard = await cardColor();
    await page.locator('aside').getByTitle('Ajustos Generals').first().click();
    await page.getByRole('radio', { name: 'Fosc' }).check({ force: true });
    await page.keyboard.press('Escape');
    await page.reload();
    await page.locator('tbody tr').first().waitFor({ timeout: 15_000 });
    const dark = await page.evaluate(() => document.documentElement.dataset.theme);
    const darkPage = await pageColor();
    const darkCard = await cardColor();
    await page.emulateMedia({ media: 'print' });
    const printed = await cardColor();
    await page.emulateMedia({ media: 'screen' });
    await page.locator('aside').getByTitle('Ajustos Generals').first().click();
    await page.getByRole('radio', { name: 'Clar' }).check({ force: true });
    await page.keyboard.press('Escape');
    const back = await until(async () => (await cardColor()) === lightCard);
    expect(dark === 'dark' && darkPage === 'rgb(14, 22, 37)' && darkCard !== lightCard && printed === lightCard && back, JSON.stringify({ dark, darkPage, lightCard, darkCard, printed, back }));
  });

  await step('lletra molt gran i més contrast: es trien, creix la graella i es recorden', async () => {
    const rowHeight = () => page.locator('tbody tr').first().evaluate(el => el.getBoundingClientRect().height);
    const root = () => page.evaluate(() => [document.documentElement.style.fontSize, document.documentElement.dataset.contrast ?? ''].join('|'));
    const before = await rowHeight();
    await page.locator('aside').getByTitle('Ajustos Generals').first().click();
    // Les etiquetes queden lligades al seu camp (link-labels.ts)
    const linked = await page.getByLabel('Tipus de nota predeterminat').evaluate(el => el.tagName);
    await page.getByRole('radio', { name: 'Molt gran' }).check({ force: true });
    await page.getByTestId('more-contrast').check();
    await page.keyboard.press('Escape');
    const grown = await until(async () => (await rowHeight()) > before);
    const chosen = await root();
    await page.reload();
    await page.locator('tbody tr').first().waitFor({ timeout: 15_000 });
    const kept = await root();
    const keptHeight = await rowHeight();
    await page.locator('aside').getByTitle('Ajustos Generals').first().click();
    await page.getByRole('radio', { name: 'Normal' }).check({ force: true });
    await page.getByTestId('more-contrast').uncheck();
    await page.keyboard.press('Escape');
    const back = await until(async () => (await rowHeight()) === before && (await root()) === '|');
    expect(linked === 'SELECT' && grown && chosen === '125%|more' && kept === '125%|more' && keptHeight > before && back, JSON.stringify({ linked, before, grown, chosen, kept, keptHeight, back }));
  });

  await step('horari i programació: horari, escriure una sessió, a mitges i passar-ho a la següent', async () => {
    await page.locator('aside').getByRole('button', { name: /Horari i programació/ }).first().click();
    const view = page.getByTestId('planner-view');
    await view.getByRole('button', { name: "Posar l'horari" }).click();
    const editor = page.getByTestId('timetable-editor');
    await editor.getByRole('button', { name: 'Dimecres' }).click();
    await editor.getByLabel('Àrea').selectOption({ label: 'Matemàtiques' });
    await editor.getByRole('button', { name: 'Afegir a 2 dies' }).click();
    const slots = await until(async () => (await editor.getByTestId('timetable-slot').count()) === 2);
    await editor.getByRole('button', { name: 'Fet' }).click();
    const cards = view.getByTestId('planner-session');
    await until(async () => (await cards.count()) === 2);
    await cards.nth(0).click();
    const dialog = page.getByTestId('session-dialog');
    await dialog.getByLabel('Què es fa').fill('Fraccions equivalents');
    await dialog.getByRole('button', { name: 'A mitges' }).click();
    await dialog.getByRole('checkbox').check();
    await dialog.getByLabel('Què queda pendent').fill('Exercici 5');
    await dialog.getByRole('button', { name: 'Desar' }).click();
    const carried = await until(async () => /Pendent del .*: Exercici 5/.test(await cards.nth(1).innerText()));
    const first = await cards.nth(0).innerText();
    // Es recorda en recarregar (la vista i el que s'ha escrit)
    await page.reload();
    await cards.first().waitFor({ timeout: 15_000 });
    const kept = /Fraccions equivalents/.test(await cards.nth(0).innerText());
    // Un dia no lectiu: dimecres deixa de tenir sessions buides, i el full s'imprimeix apaïsat
    const wednesday = await page.evaluate(() => {
      const d = new Date(); const w = d.getDay() || 7;
      d.setDate(d.getDate() + (w >= 6 ? 8 - w : 1 - w) + 9); // dimecres de la setmana següent a la que es veu
      const p = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    });
    await view.getByRole('button', { name: 'Dies no lectius' }).click();
    const daysOff = page.getByTestId('days-off');
    await daysOff.getByLabel('Primer dia').fill(wednesday);
    await daysOff.getByLabel('Nom (opcional)').fill('Festa local');
    await daysOff.getByRole('button', { name: 'Afegir' }).click();
    await daysOff.getByTestId('day-off').waitFor({ timeout: 5_000 });
    await daysOff.getByRole('button', { name: 'Fet' }).click();
    await view.getByRole('button', { name: 'Setmana següent' }).click();
    const off = await until(async () => (await cards.count()) === 1 && /Festa local/.test(await view.getByTestId('planner-day-off').innerText()));
    await view.getByRole('button', { name: 'Avui', exact: true }).click();
    await until(async () => (await cards.count()) === 2);
    await page.evaluate(() => { window.__print = window.print; window.print = () => {}; });
    await view.getByRole('button', { name: 'Imprimir' }).click();
    await page.locator('.planner-print').waitFor({ state: 'attached' });
    await page.emulateMedia({ media: 'print' });
    const sheet = await page.locator('.planner-print').innerText();
    const appHidden = !(await page.locator('#root').isVisible()); // (abans del PDF, que ja dispara «afterprint»)
    const box = /MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/.exec(Buffer.from(await page.pdf({ preferCSSPageSize: true })).toString('latin1'));
    const printed = /Fraccions equivalents/.test(sheet) && appHidden && Number(box?.[1]) > Number(box?.[2]);
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => { window.print = window.__print; window.dispatchEvent(new Event('afterprint')); });
    await until(async () => (await page.locator('.planner-print').count()) === 0);
    // Una hora treta de l'horari no s'endú el que s'hi havia escrit
    await view.getByRole('button', { name: /^Horari de/ }).click();
    await editor.getByRole('button', { name: /^Treure .*dilluns/ }).click();
    await page.getByRole('button', { name: "Treure l'hora" }).click();
    await until(async () => (await editor.getByTestId('timetable-slot').count()) === 1);
    await editor.getByRole('button', { name: 'Fet' }).click();
    const orphan = await until(async () => /Fora de l'horari/.test(await cards.nth(0).innerText()));
    await page.locator('aside').getByRole('button', { name: /Graella de notes/ }).first().click();
    await page.locator('tbody tr').first().waitFor();
    expect(slots && carried && /A mitges/.test(first) && kept && off && printed && orphan, JSON.stringify({ slots, carried, first, kept, off, printed, box: box?.[0], orphan }));
  });

  await step('guia', async () => {
    await page.locator('aside').getByRole('button', { name: /Guia/ }).first().click();
    await page.getByText(/Co-tutories i Treball Compartit/).first().waitFor({ timeout: 5_000 });
  });

  await step('mòbil: «Per activitat» posa la nota a tota la classe', async () => {
    // El pas anterior deixa la Guia oberta: primer, tornar a la graella
    const back = page.getByRole('button', { name: /Graella de notes/ }).first();
    if (await back.isVisible().catch(() => false)) await back.click();
    await page.locator('button[aria-haspopup="menu"]').filter({ hasText: 'Vista:' }).first().waitFor({ timeout: 5_000 });
    await page.setViewportSize({ width: 390, height: 844 });
    try {
      await page.locator('button[aria-haspopup="menu"]').filter({ hasText: 'Vista:' }).first().click();
      await page.getByRole('menuitemradio', { name: /Per activitat/ }).first().click();
      const roll = page.getByTestId('activity-roll');
      await roll.waitFor({ timeout: 5_000 });
      // Numèrica (A3, Problemes): la primera fila buida, nota i Enter → passa a la següent
      await page.getByLabel("Activitat que s'avalua").selectOption({ label: 'A3 · Problemes' });
      // Abans de llegir el comptador, que la llista ja sigui la d'A3 (en una màquina
      // lenta, «abans» podia ser encara el de l'activitat anterior)
      await until(async () => (await roll.getAttribute('data-activity')) === 'Problemes');
      const count = async () => parseInt((await roll.innerText()).match(/(\d+) de \d+\s*amb nota/)[1], 10);
      const before = await count();
      const inputs = roll.getByRole('textbox', { name: /^Nota de / });
      const n = await inputs.count();
      let empty = -1;
      for (let i = 0; i < n; i++) if ((await inputs.nth(i).inputValue()) === '') { empty = i; break; }
      await inputs.nth(empty).fill('7,5');
      await page.keyboard.press('Enter');
      const moved = await until(async () => inputs.nth(empty + 1).evaluate(el => el === document.activeElement));
      const counted = await until(async () => (await count()) === before + 1);
      // Qualitativa (A2): un nivell amb un toc
      await page.getByLabel("Activitat que s'avalua").selectOption({ label: 'A2 · Expressió Escrita' });
      await until(async () => (await roll.getAttribute('data-activity')) === 'Expressió Escrita');
      const row = roll.getByTestId('activity-roll-row').nth(empty);
      await row.getByRole('button', { name: 'AN', exact: true }).click();
      const pressed = await until(async () => (await row.getByRole('button', { name: 'AN', exact: true }).getAttribute('aria-pressed')) === 'true');
      expect(moved && counted && pressed, `passa al següent: ${moved} · comptador +1: ${counted} · AN marcat: ${pressed}`);
    } finally {
      await page.setViewportSize({ width: 1300, height: 900 });
      await page.locator('button[aria-haspopup="menu"]').filter({ hasText: 'Vista:' }).first().click();
      await page.getByRole('menuitemradio', { name: /^Graella/ }).first().click();
    }
  });

  await step('sense connexió es diu, i en tornar també', async () => {
    await page.context().setOffline(true);
    try {
      await page.getByTestId('offline-banner').waitFor({ timeout: 5_000 });
    } finally {
      await page.context().setOffline(false);
    }
    await page.getByTestId('online-again').waitFor({ timeout: 5_000 });
    expect(await page.getByTestId('offline-banner').count() === 0, 'l\'avís de sense connexió no ha marxat');
  });
}

/** El que es fa amb una classe: icones, adjunts, diari, copiar, NESE, paperera… */
async function classe(page, step) {
  await step('icones: a tota la columna, a una cel·la, recompte i fitxa, sense tocar la nota', async () => {
    const cellOf = i => page.locator('tbody tr').nth(i).locator('td').nth(1);
    const average = () => page.locator('tfoot').getByTestId('column-average').first().innerText();
    const before = await average();
    await page.locator('thead th[draggable]').first().click();
    await page.getByRole('button', { name: /Posar icones/ }).click();
    const modal = page.getByTestId('column-icons');
    await modal.getByRole('button', { name: /^Deures no fets/ }).click();
    const rows = modal.locator('li button');
    await rows.nth(0).click(); await rows.nth(2).click();
    const two = await until(async () => /Deures no fets: 2 de/.test(await modal.innerText()));
    await modal.getByRole('button', { name: 'Fet', exact: true }).click();
    const footer = await until(async () => (await page.locator('tfoot').getByTestId('column-icon-counts').first().getAttribute('title')) === 'Deures no fets: 2');
    // Una altra icona a una sola cel·la, des de la mateixa icona
    await cellOf(0).getByTestId('cell-icons').click();
    const dialog = page.getByTestId('grade-note-dialog');
    await dialog.getByRole('button', { name: 'Participa bé' }).click();
    await dialog.getByRole('button', { name: 'Desar', exact: true }).click();
    const both = await until(async () => (await cellOf(0).getByTestId('cell-icons').getAttribute('title')) === 'Deures no fets, Participa bé');
    // La fitxa
    await page.locator('tbody tr').nth(0).getByRole('button', { name: /^Fitxa de/ }).click();
    const card = await until(async () => /Deures no fets\s*1/.test(await page.getByTestId('inspector-icons').innerText()));
    await page.keyboard.press('Escape');
    // Treure-les totes
    await cellOf(0).getByTestId('cell-icons').click();
    await dialog.getByRole('button', { name: 'Participa bé' }).click();
    await dialog.getByRole('button', { name: 'Deures no fets' }).click();
    await dialog.getByRole('button', { name: 'Desar', exact: true }).click();
    const gone = await until(async () => (await cellOf(0).getByTestId('cell-icons').count()) === 0);
    const after = await average();
    expect(two && footer && both && card && gone && before === after, JSON.stringify({ two, footer, both, card, gone, before, after }));
  });

  await step('adjunts: foto reduïda i PDF a una nota, obrir-los i treure\'ls', async () => {
    const cell = page.locator('tbody tr').nth(4).locator('td').nth(1);
    await focusOn(cell.locator('[role=button]').first());
    await page.keyboard.press('Shift+F2');
    const dialog = page.getByTestId('grade-note-dialog');
    const input = dialog.getByTestId('attachment-input');
    // Una foto grossa feta aquí mateix, un PDF de veritat i un fitxer que no toca
    const photo = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 4000; c.height = 3000; const x = c.getContext('2d'); x.fillStyle = '#0a0'; x.fillRect(0, 0, 4000, 3000); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
    await input.setInputFiles([{ name: 'examen.png', mimeType: 'image/png', buffer: photo }, { name: 'guia.pdf', mimeType: 'application/pdf', buffer: readFileSync('public/Manual_Instruccions_Mestral.pdf') }, { name: 'virus.jpg.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') }]);
    const two = await until(async () => (await dialog.getByTestId('attachment').count()) === 2, 30_000); // (en una màquina lenta, reduir 12 megapíxels tarda)
    const refused = await until(async () => (await page.getByText(/No s'ha pogut adjuntar «virus/).count()) > 0);
    await dialog.getByRole('button', { name: 'Obrir examen.jpg' }).click();
    const viewer = page.getByTestId('attachment-viewer');
    const width = await until(async () => viewer.locator('img').evaluate(i => i.complete && i.naturalWidth === 1800));
    await page.keyboard.press('Escape');
    await dialog.getByRole('button', { name: 'Obrir guia.pdf' }).click();
    const pages = await until(async () => (await viewer.getByTestId('pdf-pages').locator('canvas').count()) > 0, 30_000);
    await page.keyboard.press('Escape');
    await dialog.getByRole('button', { name: 'Cancel·lar' }).click(); // els adjunts ja són desats
    const clip = await until(async () => /2 adjunts/.test((await cell.getByTestId('cell-icons').getAttribute('title')) ?? ''));
    await cell.getByTestId('cell-icons').click();
    for (const n of ['examen.jpg', 'guia.pdf']) {
      await dialog.getByRole('button', { name: `Treure ${n}` }).click();
      await page.getByRole('button', { name: 'Treure el fitxer' }).click();
      await until(async () => (await dialog.getByRole('button', { name: `Obrir ${n}` }).count()) === 0);
    }
    const left = await page.evaluate(async () => { const db = await new Promise(res => { const r = indexedDB.open('Mestral_Adjunts'); r.onsuccess = () => res(r.result); }); const n = await new Promise(res => { const q = db.transaction('files').objectStore('files').count(); q.onsuccess = () => res(q.result); }); db.close(); return n; });
    await dialog.getByRole('button', { name: 'Cancel·lar' }).click();
    expect(two && refused && width && pages && clip && left === 0, JSON.stringify({ two, refused, width, pages, clip, left }));
  });

  await step('adjunts amb el navegador gairebé ple: s\'avisa, i queda lloc per a les notes', async () => {
    // Un navegador nou, amb 34 MB des del principi (7 són la mateixa app) (el Chrome recorda una estona l'espai que hi havia)
    const context = await page.context().browser().newContext({ viewport: { width: 1300, height: 900 } });
    try {
      const small = await context.newPage();
      await small.goto(page.url());
      const cdp = await context.newCDPSession(small);
      await cdp.send('Storage.overrideQuotaForOrigin', { origin: await small.evaluate(() => location.origin), quotaSize: 34 * 1024 * 1024 });
      await small.getByText('Continuar en mode local / fora de línia').click();
      await small.getByText(/Carregar la classe de demostració/).first().click();
      const cell = small.locator('tbody tr').nth(4).locator('td').nth(1);
      await focusOn(cell.locator('[role=button]').first());
      await small.keyboard.press('Shift+F2');
      const dialog = small.getByTestId('grade-note-dialog');
      const pdf = (name, mb) => ({ name, mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4 '), Buffer.alloc(mb * 1024 * 1024)]) });
      await dialog.getByTestId('attachment-input').setInputFiles([pdf('petit.pdf', 0.1), pdf('gran.pdf', 9)]);
      const refused = await until(async () => (await small.getByText(/No queda prou espai en aquest navegador/).count()) > 0);
      const kept = (await dialog.getByTestId('attachment').count()) === 1;
      const low = await until(async () => (await dialog.getByTestId('low-space').count()) === 1);
      const leftover = await small.evaluate(async () => (await indexedDB.databases()).some(d => /Comprovar/.test(d.name)));
      await dialog.getByRole('textbox').first().fill('Encara s\'hi pot escriure');
      await dialog.getByRole('button', { name: 'Desar', exact: true }).click();
      const saved = await until(async () => JSON.stringify(await readAll(small, 'grades')).includes('Encara s\'hi pot escriure'));
      expect(refused && kept && low && !leftover && saved, JSON.stringify({ refused, kept, low, leftover, saved }));
    } finally { await context.close(); }
  });

  await step('icones pròpies: afegir-ne una amb un emoji, posar-la i amagar-la', async () => {
    const cell = page.locator('tbody tr').nth(1).locator('td').nth(1);
    await page.locator('thead th[draggable]').first().click();
    await page.getByRole('button', { name: /Posar icones/ }).click();
    const modal = page.getByTestId('column-icons');
    await modal.getByRole('button', { name: 'Personalitzar' }).click();
    const editor = page.getByTestId('icons-editor');
    await editor.getByRole('button', { name: 'Icona nova' }).click();
    await editor.getByRole('button', { name: 'Desar la icona' }).click();
    const needsName = await editor.getByRole('alert').innerText();
    await editor.getByLabel('Nom').fill('Agenda sense signar');
    await editor.getByLabel('Lletra o emoji').fill('📒');
    await editor.getByRole('button', { name: 'Lila' }).click();
    await editor.getByRole('button', { name: 'Desar la icona' }).click();
    await editor.getByRole('button', { name: 'Canviar Agenda sense signar' }).waitFor({ timeout: 5_000 });
    await editor.getByRole('button', { name: 'Fet', exact: true }).click();
    await modal.getByRole('button', { name: 'Agenda sense signar', exact: true }).click();
    await modal.locator('li button').nth(1).click();
    const title = () => cell.getByTestId('cell-icons').getAttribute('title', { timeout: 1000 }).catch(() => null);
    const placed = await until(async () => (await title()) === 'Agenda sense signar');
    // Amagar-la: a la cel·la es continua veient, i a una altra activitat no s'ofereix
    await modal.getByRole('button', { name: 'Personalitzar' }).click();
    await editor.getByRole('button', { name: 'Amagar Agenda sense signar' }).click();
    await editor.getByRole('button', { name: 'Mostrar Agenda sense signar' }).waitFor({ timeout: 5_000 });
    await editor.getByRole('button', { name: 'Fet', exact: true }).click();
    const still = (await title()) === 'Agenda sense signar';
    await modal.locator('li button').nth(1).click(); // treure-la
    const notOffered = await until(async () => (await modal.getByRole('button', { name: /Agenda sense signar/ }).count()) === 0);
    await modal.getByRole('button', { name: 'Fet', exact: true }).click();
    expect(/nom/.test(needsName) && placed && still && notOffered, JSON.stringify({ needsName, placed, still, notOffered }));
  });

  await step('diari d\'aula: una observació amb data i etiqueta per a dos alumnes', async () => {
    await page.locator('aside').getByRole('button', { name: /Diari d'aula/ }).first().click();
    const diary = page.getByTestId('observations-view');
    await diary.waitFor({ timeout: 5_000 });
    const chips = diary.getByRole('group', { name: "Alumnes de l'observació" }).getByRole('button');
    await chips.nth(0).click();
    await chips.nth(2).click();
    await diary.getByRole('radio', { name: 'Feina i deures' }).click();
    await diary.getByLabel("Text de l'observació").fill('No ha portat els deures de mates');
    await diary.getByRole('button', { name: 'Desar a 2 alumnes' }).click();
    const feed = diary.getByTestId('observations-feed');
    const two = await until(async () => (await feed.getByTestId('observation-item').count().catch(() => 0)) === 2);
    await diary.getByLabel('Filtrar per etiqueta').selectOption({ label: 'Comportament' });
    const filtered = await until(async () => (await diary.getByTestId('observation-item').count()) === 0);
    await diary.getByLabel('Filtrar per etiqueta').selectOption({ label: 'Totes les etiquetes' });
    // A la fitxa de l'alumne 1 també hi és
    await page.locator('aside').getByRole('button', { name: /Graella de notes/ }).first().click();
    await page.locator('tbody tr').nth(0).locator('td').first().click();
    const panel = page.getByTestId('student-observations');
    await panel.waitFor({ timeout: 5_000 });
    const inFitxa = (await panel.innerText()).includes('No ha portat els deures de mates');
    await page.keyboard.press('Escape');
    expect(two && filtered && inFitxa, `2 al diari: ${two} · filtre: ${filtered} · a la fitxa: ${inFitxa}`);
  });

  await step('copiar una activitat a dues classes alhora des del menú de la columna', async () => {
    const idb = fn => page.evaluate(fn);
    // Dues classes més (com un especialista que té diversos grups)
    await idb(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const now = new Date().toISOString();
      const tx = db.transaction('groups', 'readwrite');
      for (const [id, name] of [['smoke-5b', '5è B'], ['smoke-6b', '6è B']]) {
        tx.objectStore('groups').put({ id, name, academicYear: '2026-2027', createdAt: now, updatedAt: now, isDeleted: false });
      }
      await new Promise(res => { tx.oncomplete = res; });
    });
    // Escrites per fora de l'app: es tornen a llegir carregant la pàgina
    const reload = async () => { await page.reload(); await page.locator('tbody tr').first().waitFor({ timeout: 15_000 }); };
    await reload();
    try {
      await page.locator('thead th[draggable]').first().click();
      await page.getByRole('button', { name: /Copiar a altres classes/ }).click();
      const modal = page.getByTestId('copy-activities');
      await modal.waitFor({ timeout: 5_000 });
      const classes = modal.getByRole('group', { name: 'Classes destí' });
      await classes.getByRole('button', { name: /5è B/ }).click();
      await classes.getByRole('button', { name: /6è B/ }).click();
      const go = modal.getByRole('button', { name: 'Copiar a 2 classes' });
      await go.waitFor({ timeout: 5_000 });
      await go.click();
      await modal.waitFor({ state: 'detached', timeout: 5_000 });
      const copied = await until(async () => idb(async () => {
        const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
        const all = await new Promise(res => { const q = db.transaction('activities').objectStore('activities').getAll(); q.onsuccess = () => res(q.result); });
        const n = id => all.filter(a => a.groupId === id && !a.isDeleted).length;
        return n('smoke-5b') === 1 && n('smoke-6b') === 1;
      }));
      expect(copied, 'no s\'ha copiat una activitat a cada classe');
    } finally {
      await idb(async () => {
        const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
        const all = await new Promise(res => { const q = db.transaction('activities').objectStore('activities').getAll(); q.onsuccess = () => res(q.result); });
        const tx = db.transaction(['groups', 'activities'], 'readwrite');
        for (const id of ['smoke-5b', 'smoke-6b']) tx.objectStore('groups').delete(id);
        for (const a of all) if (a.groupId === 'smoke-5b' || a.groupId === 'smoke-6b') tx.objectStore('activities').delete(a.id);
        await new Promise(res => { tx.oncomplete = res; });
      });
      await reload();
    }
  });

  await step('una nota combinada com a nota de l\'àrea', async () => {
    const setFlag = async on => {
      await page.locator('thead th[draggable]').nth(3).click(); // A4 · Mitjana de Mates (calculada)
      await page.getByRole('button', { name: /Editar configuració/ }).click();
      const toggle = page.getByTestId('area-grade-toggle').locator('input');
      await toggle.waitFor({ timeout: 5_000 });
      if ((await toggle.isChecked()) !== on) await toggle.click();
      await page.getByRole('button', { name: 'Desar els canvis' }).click();
    };
    await setFlag(true);
    const badge = await until(async () => (await page.getByTestId('area-grade-badge').count()) === 1);
    const stored = await page.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const all = await new Promise(res => { const q = db.transaction('activities').objectStore('activities').getAll(); q.onsuccess = () => res(q.result); });
      return all.filter(a => a.isAreaGrade).map(a => a.title).join();
    });
    await setFlag(false);
    const gone = await until(async () => (await page.getByTestId('area-grade-badge').count()) === 0);
    expect(badge && /Mitjana de Mates/.test(stored) && gone, `marca: ${badge} · desada: ${stored} · treta: ${gone}`);
  });

  await step('una activitat només per a alguns alumnes (recuperació)', async () => {
    await page.locator('thead th[draggable]').nth(2).click(); // A3 · Problemes
    await page.getByRole('button', { name: /Qui la fa/ }).click();
    const modal = page.getByTestId('activity-students');
    await modal.waitFor({ timeout: 5_000 });
    const hasShortcut = (await modal.getByLabel('Drecera').count()) === 1;
    await modal.getByRole('button', { name: 'Cap', exact: true }).click();
    const chips = modal.getByRole('group', { name: 'Alumnes que la fan' }).getByRole('button');
    await chips.nth(1).click();
    await chips.nth(3).click();
    await modal.getByRole('button', { name: 'Desar', exact: true }).click();
    const badge = page.getByTestId('partial-badge');
    const shown = await until(async () => (await badge.count()) === 1 && /Només 2 alumnes/.test(await badge.innerText()));
    const closed = (await page.getByTestId('cell-not-assigned').count()) === 5;
    // Tornar-la a tota la classe
    await badge.click();
    await modal.waitFor({ timeout: 5_000 });
    await modal.getByRole('button', { name: 'Tota la classe' }).click();
    await modal.getByRole('button', { name: 'Desar', exact: true }).click();
    const back = await until(async () => (await page.getByTestId('partial-badge').count()) === 0 && (await page.getByTestId('cell-not-assigned').count()) === 0);
    expect(hasShortcut && shown && closed && back, `drecera: ${hasShortcut} · marca: ${shown} · 5 tancades: ${closed} · tornada: ${back}`);
  });

  await step('alumnat NESE: ACS a la fitxa, marca, filtre i drecera a «Qui la fa»', async () => {
    const openFitxa = async () => {
      await page.locator('tbody tr').nth(0).locator('td').first().click();
      await page.getByTestId('inspector-attendance').or(page.getByTestId('student-observations')).first().waitFor({ timeout: 5_000 });
    };
    const toggleSupport = async () => {
      await openFitxa();
      if (await page.getByTestId('support-open').count()) await page.getByTestId('support-open').click();
      const section = page.getByTestId('student-support');
      await section.getByRole('button', { name: 'NEE', exact: true }).click();
      await section.getByRole('button', { name: 'ACS a Matemàtiques' }).click();
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
    };
    await toggleSupport();
    const badge = await until(async () => (await page.locator('tbody tr').nth(0).getByTestId('support-badge').count()) === 1);
    await page.getByTestId('nese-filter').click();
    const filtered = await until(async () => (await page.locator('tbody tr').count()) === 1);
    await page.getByTestId('nese-filter').click();
    await until(async () => (await page.locator('tbody tr').count()) >= 5);
    // «Qui la fa» d'A1 (Mates): drecera «Amb ACS a Matemàtiques»
    await page.locator('thead th[draggable]').first().click();
    await page.getByRole('button', { name: /Qui la fa/ }).click();
    const modal = page.getByTestId('activity-students');
    const options = await modal.getByLabel('Drecera').locator('option').allInnerTexts();
    await modal.getByRole('button', { name: 'Cancel·lar' }).click();
    await toggleSupport(); // treure-ho
    const gone = await until(async () => (await page.getByTestId('support-badge').count()) === 0);
    expect(badge && filtered && options.some(o => /Amb ACS a Matemàtiques \(1\)/.test(o)) && gone, `marca: ${badge} · filtre: ${filtered} · dreceres: ${options.join(' | ')} · treta: ${gone}`);
  });

  await step('notes d\'àrea: l\'especialista les envia i el tutor les rep', async () => {
    const view = async name => {
      await page.locator('button[aria-haspopup="menu"]').filter({ hasText: 'Vista:' }).first().click();
      await page.getByRole('menuitemradio', { name: new RegExp(name) }).first().click();
    };
    await view('Per àrea');
    // Enviar: les de Català, descarregant el fitxer
    await page.getByTestId('send-area-grades-open').click();
    const send = page.getByTestId('send-area-grades');
    await send.waitFor({ timeout: 5_000 });
    await send.getByRole('button', { name: /Matemàtiques/ }).click(); // només Català
    await send.getByLabel('El teu nom').fill('Joana (prova)');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      send.getByRole('button', { name: /Descarregar el fitxer/ }).click(),
    ]);
    const path = await download.path();
    // Rebre-les (a la mateixa classe: tots els alumnes s'aparellen)
    await page.getByTestId('receive-area-grades-open').click();
    const receive = page.getByTestId('receive-area-grades');
    await receive.waitFor({ timeout: 5_000 });
    await receive.getByLabel("Fitxer de notes d'àrea").setInputFiles(path);
    const summary = await receive.getByTestId('receive-summary').innerText();
    await receive.getByRole('button', { name: 'Desar les notes' }).click();
    const marks = await until(async () => (await page.getByTestId('received-mark').count()) > 0);
    // Treure-les
    await page.getByTestId('receive-area-grades-open').click();
    await receive.getByTestId('received-list').getByRole('button', { name: 'Treure' }).click();
    await page.getByRole('button', { name: 'Treure', exact: true }).last().click();
    const gone = await until(async () => (await receive.getByTestId('received-list').count()) === 0);
    await receive.getByRole('button', { name: 'Tancar', exact: true }).last().click();
    await view('^Graella');
    expect(/Català|Catalana/.test(summary) && /7\s*de 7 alumnes trobats/.test(summary) && marks && gone, `resum: ${summary} · marques: ${marks} · tretes: ${gone}`);
  });

  await step('estadístiques d\'una columna: histograma, mediana i aprovats', async () => {
    await page.getByTestId('column-average').first().click(); // A1 · Control Fraccions
    const modal = page.getByTestId('column-stats');
    await modal.waitFor({ timeout: 5_000 });
    const counts = await modal.getByTestId('histogram-bar').evaluateAll(els => els.map(e => Number(e.dataset.count)));
    const total = counts.reduce((a, b) => a + b, 0);
    const tiles = await modal.getByTestId('column-stats-tiles').innerText();
    const pass = await modal.getByTestId('column-stats-pass').innerText();
    // Tocar la primera barra amb alumnes diu qui hi ha
    await modal.locator('[data-testid="histogram-bar"]:not([disabled])').first().click();
    const picked = await modal.getByTestId('column-stats-picked').innerText();
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'detached', timeout: 5_000 });
    expect(total >= 5 && /Mediana/.test(tiles) && /Aproven/.test(pass) && /\(\d/.test(picked), `barres: ${counts.join(',')} · ${tiles.replace(/\s+/g, ' ')} · ${pass.replace(/\s+/g, ' ')} · ${picked}`);
  });

  await step('bloquejar una columna: no es pot canviar ni esborrar', async () => {
    const header = page.locator('thead th[draggable]').first(); // A1 · Control Fraccions (numèrica)
    const cell = page.locator('tbody tr').nth(0).locator('td').nth(1);
    const before = (await cell.innerText()).trim();
    await header.click();
    await page.getByTestId('toggle-locked').click();
    await page.getByTestId('locked-badge').first().waitFor({ timeout: 5_000 });
    // Intentar canviar la nota: avís i la nota no canvia
    await cell.locator('button').first().click();
    const warned = await until(async () => (await page.getByText(/està bloquejada/).count()) > 0);
    const same = (await cell.innerText()).trim() === before;
    // Eliminar-la no es pot
    await header.click();
    await page.getByRole('button', { name: /Editar configuració/ }).click();
    const cannotDelete = await page.getByRole('button', { name: /Eliminar activitat/ }).isDisabled();
    await page.getByRole('button', { name: 'Cancel·lar' }).last().click();
    // Desbloquejar
    await header.click();
    await page.getByTestId('toggle-locked').click();
    const unlocked = await until(async () => (await page.getByTestId('locked-badge').count()) === 0);
    expect(warned && same && cannotDelete && unlocked, `avís: ${warned} · igual: ${same} (${before}) · no s'elimina: ${cannotDelete} · desbloquejada: ${unlocked}`);
  });

  await step('canviador de classe: des del títol, recents a dalt, i al mòbil', async () => {
    const idb = fn => page.evaluate(fn);
    await idb(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const now = new Date().toISOString();
      const tx = db.transaction('groups', 'readwrite');
      for (const [id, name] of [['smoke-sw-5b', '5è B'], ['smoke-sw-6b', '6è B']]) tx.objectStore('groups').put({ id, name, academicYear: '2026-2027', createdAt: now, updatedAt: now, isDeleted: false });
      await new Promise(res => { tx.oncomplete = res; });
    });
    const reload = async () => { await page.reload(); await page.locator('tbody tr').first().waitFor({ timeout: 15_000 }); };
    await reload();
    const demoName = (await page.getByTestId('class-switcher-title').innerText()).trim();
    try {
      await page.getByTestId('class-switcher-title').click();
      const menu = page.getByTestId('class-switcher-menu');
      await menu.getByRole('menuitemradio', { name: /5è B/ }).click();
      const switched = await until(async () => (await page.getByTestId('class-switcher-title').innerText()).includes('5è B'));
      // La classe d'abans, la primera de les «Darreres» (amb el teclat)
      await page.getByTestId('class-switcher-title').click();
      const items = await menu.getByRole('menuitemradio').allInnerTexts();
      const recentFirst = items[0].includes('5è B') && items[1].includes(demoName.split('\n')[0]);
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      const back = await until(async () => (await page.locator('tbody tr').count()) >= 5);
      // Al mòbil, des de la barra de dalt
      await page.setViewportSize({ width: 390, height: 844 });
      let mobile = false;
      try {
        await page.getByTestId('class-switcher-mobile').click();
        mobile = (await menu.getByRole('menuitemradio').count()) === 3;
        await page.keyboard.press('Escape');
      } finally {
        await page.setViewportSize({ width: 1300, height: 900 });
      }
      expect(switched && recentFirst && back && mobile, `canvi: ${switched} · recents: ${recentFirst} (${items.join(' | ')}) · tornada: ${back} · mòbil: ${mobile}`);
    } finally {
      await idb(async () => {
        const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
        const tx = db.transaction('groups', 'readwrite');
        for (const id of ['smoke-sw-5b', 'smoke-sw-6b']) tx.objectStore('groups').delete(id);
        await new Promise(res => { tx.oncomplete = res; });
      });
      await reload();
    }
  });

  await step('paperera: recuperar una activitat i un alumne esborrats', async () => {
    const headers = page.locator('thead th[draggable]');
    const n = await headers.count();
    // Esborrar la darrera activitat
    const last = headers.nth(n - 1);
    const title = (await last.innerText()).split('\n').find(t => t.length > 3 && !/^A\d+$/.test(t) && !/T\d/.test(t)) ?? '';
    await last.click();
    await page.getByRole('button', { name: /Editar configuració/ }).click();
    await page.getByRole('button', { name: /Eliminar activitat/ }).click();
    await page.getByRole('button', { name: "Eliminar l'activitat" }).click();
    await until(async () => (await headers.count()) === n - 1);
    // Esborrar un alumne (el darrer)
    const rows = await page.locator('tbody tr').count();
    await page.locator('aside').getByRole('button', { name: /Gestió de l'alumnat/ }).first().click();
    await page.getByTitle('Eliminar alumne').last().click();
    await page.getByRole('button', { name: "Eliminar l'alumne" }).click();
    await page.keyboard.press('Escape');
    await until(async () => (await page.locator('tbody tr').count()) === rows - 1);
    // Paperera: les dues coses hi són; recuperar-les
    await page.locator('aside').getByRole('button', { name: /Paperera/ }).first().click();
    const trash = page.getByTestId('trash');
    await trash.waitFor({ timeout: 5_000 });
    // La llista es llegeix de la base de dades: esperar-la (abans es comptava amb «Carregant…»)
    await until(async () => (await trash.getByTestId('trash-item').count()) >= 2);
    const listed = await trash.getByTestId('trash-item').count();
    for (let i = 0; i < 2; i++) {
      await trash.getByRole('button', { name: /^Recuperar / }).first().click();
      await page.waitForTimeout(400);
    }
    await page.keyboard.press('Escape');
    const back = await until(async () => (await headers.count()) === n && (await page.locator('tbody tr').count()) === rows);
    expect(listed >= 2 && back, `a la paperera: ${listed} · recuperades (${title}): ${back}`);
  });

  await step('paperera: esborrar definitivament un alumne', async () => {
    const rows = await page.locator('tbody tr').count();
    // Un alumne nou, per no treure'n cap dels que fan servir les altres proves
    const id = await page.evaluate(async () => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const all = s => new Promise(res => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => res(q.result); });
      const st = (await all('students')).find(s => !s.isDeleted);
      const now = new Date().toISOString();
      await new Promise(res => { const tx = db.transaction('students', 'readwrite'); tx.objectStore('students').put({ id: 'prova-esborrar', groupId: st.groupId, name: 'Prova', firstSurname: 'Definitiva', fullName: 'Definitiva, Prova', notes: 'xxx', createdAt: now, updatedAt: now, isDeleted: true }); tx.oncomplete = res; });
      db.close();
      return 'prova-esborrar';
    });
    await page.locator('aside').getByRole('button', { name: /Paperera/ }).first().click();
    await page.getByRole('button', { name: 'Esborrar definitivament Definitiva, Prova' }).click();
    const ok = page.getByRole('button', { name: 'Esborrar definitivament', exact: true });
    const blocked = await ok.isDisabled();
    await page.locator('input[type="text"]').last().fill('ESBORRAR');
    await ok.click();
    const gone = await until(async () => (await page.getByRole('button', { name: /Definitiva, Prova/ }).count()) === 0 && (await ok.count()) === 0);
    const left = await page.evaluate(async id => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const s = await new Promise(res => { const q = db.transaction('students').objectStore('students').get(id); q.onsuccess = () => res(q.result); });
      db.close();
      return s;
    }, id);
    await page.keyboard.press('Escape');
    expect(blocked && gone && left.erased && !JSON.stringify(left).match(/Definitiva|xxx/) && (await page.locator('tbody tr').count()) === rows, `bloquejat: ${blocked} · fora de la llista: ${gone} · queda: ${JSON.stringify(left)}`);
  });
}

/** Escriu a la base de dades per fora de l'app (com ho faria un altre dispositiu) i ho anuncia. */
const writeOutside = (page, store, items) => page.evaluate(async ([store, items]) => {
  const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
  await new Promise((res, rej) => { const tx = db.transaction(store, 'readwrite'); for (const i of items) tx.objectStore(store).put(i); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  db.close();
  const channel = new BroadcastChannel('mestral-db-v1');
  channel.postMessage({ store, groupIds: [], origin: 'sync' });
  setTimeout(() => channel.close(), 500);
}, [store, items]);
const readAll = (page, store) => page.evaluate(async store => {
  const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
  const all = await new Promise(res => { const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => res(q.result); });
  db.close();
  return all;
}, store);

/** Errors trobats a l'auditoria de desembre de 2026: que no tornin. */
async function auditoria(page, step) {
  const cell = (r, c) => page.locator('tbody tr').nth(r).locator('td').nth(c);
  const text = async (r, c) => (await cell(r, c).innerText()).replace(/\s+/g, ' ').trim();
  const typeIn = async (r, c, value) => {
    await cell(r, c).locator('[role=button]').first().click();
    const input = page.locator('input[aria-label^="Nota numèrica"]').first();
    await input.fill(value);
    await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
  };
  const undo = () => page.getByRole('button', { name: 'Desfer', exact: true }).last().click();
  const view = async name => {
    await page.locator('button[aria-haspopup="menu"]').filter({ hasText: 'Vista:' }).first().click();
    await page.getByRole('menuitemradio', { name: new RegExp(name) }).first().click();
  };
  const openEditor = async n => {
    await page.locator('thead th[draggable]').nth(n).click();
    await page.getByRole('button', { name: /Editar configuració/ }).click();
    await page.getByLabel("Títol de l'activitat *").waitFor();
  };
  const switchTo = async name => {
    await page.getByTestId('class-switcher-title').click();
    await page.getByTestId('class-switcher-menu').getByRole('menuitemradio', { name }).click();
    await until(async () => name.test(await page.getByTestId('class-switcher-title').innerText()));
  };

  await step('«Desfer» torna la nota d\'abans (substituïda i esborrada)', async () => {
    await until(async () => (await text(0, 1)) !== '-'); // que ja hi siguin les notes de la demo
    const before = await text(0, 1);
    await typeIn(0, 1, '3');
    const changed = await until(async () => (await text(0, 1)) === '3');
    await undo();
    const back = await until(async () => (await text(0, 1)) === before);
    await typeIn(0, 1, '');
    const erased = await until(async () => (await text(0, 1)) === '-');
    await undo();
    const again = await until(async () => (await text(0, 1)) === before);
    expect(changed && back && erased && again, JSON.stringify({ before, changed, back, erased, again, now: await text(0, 1) }));
  });

  await step('«6\'5» és un 6,5 i «8abc» no és cap nota', async () => {
    const before = await text(1, 1);
    await typeIn(1, 1, "6'5");
    const half = await until(async () => (await text(1, 1)) === '6,5');
    await cell(1, 1).locator('[role=button]').first().click();
    await page.locator('input[aria-label^="Nota numèrica"]').first().fill('8abc');
    await page.keyboard.press('Enter');
    const message = await page.getByTestId('grade-error').innerText();
    await page.keyboard.press('Escape');
    const kept = await until(async () => (await text(1, 1)) === '6,5');
    await page.waitForTimeout(300);
    await typeIn(1, 1, before);
    expect(half && /no és un nombre/.test(message) && kept, JSON.stringify({ half, message, kept }));
  });

  await step('un canvi que arriba d\'un altre dispositiu no esborra el formulari obert, ni a l\'inrevés', async () => {
    await openEditor(2); // A3 · Problemes
    const title = page.getByLabel("Títol de l'activitat *");
    await title.fill('Problemes de fraccions');
    // Mentrestant, el co-tutor li canvia el pes i la classe el nom del centre
    const activity = (await readAll(page, 'activities')).find(a => a.title === 'Problemes');
    const group = (await readAll(page, 'groups')).find(g => g.id === activity.groupId);
    const later = new Date(Date.now() + 1000).toISOString();
    await writeOutside(page, 'activities', [{ ...activity, weight: 3, updatedAt: later }]);
    await writeOutside(page, 'groups', [{ ...group, schoolName: 'CEIP Prova', updatedAt: later }]);
    await until(async () => /x3/.test(await page.locator('thead').innerText()));
    const typed = await title.inputValue();
    await page.getByRole('button', { name: 'Desar els canvis' }).click();
    await title.waitFor({ state: 'hidden' });
    const saved = (await readAll(page, 'activities')).find(a => a.id === activity.id);
    // El mateix amb els ajustos de la classe
    await page.getByTitle('Ajustos de la classe (àrees, centre, capçalera)').click();
    const settings = page.getByPlaceholder('Ex: Butlletí de notes');
    await settings.fill('Capçalera nova');
    const now = (await readAll(page, 'groups')).find(g => g.id === group.id);
    await writeOutside(page, 'groups', [{ ...now, academicYear: '2030-2031', updatedAt: new Date(Date.now() + 2000).toISOString() }]);
    await until(async () => /2030-2031/.test(await page.locator('main').innerText()));
    const settingsTyped = await settings.inputValue();
    await page.getByRole('button', { name: 'Desar els canvis' }).click();
    await settings.waitFor({ state: 'hidden' });
    const g = (await readAll(page, 'groups')).find(x => x.id === group.id);
    // Deixar-ho com estava
    await writeOutside(page, 'activities', [{ ...activity, updatedAt: new Date(Date.now() + 4000).toISOString() }]);
    await writeOutside(page, 'groups', [{ ...group, updatedAt: new Date(Date.now() + 4000).toISOString() }]);
    expect(typed === 'Problemes de fraccions' && saved.title === 'Problemes de fraccions' && saved.weight === 3 &&
      settingsTyped === 'Capçalera nova' && g.reportHeader === 'Capçalera nova' && g.academicYear === '2030-2031',
      JSON.stringify({ typed, title: saved.title, weight: saved.weight, settingsTyped, header: g.reportHeader, year: g.academicYear }));
  });

  await step('canviar l\'escala d\'una activitat amb notes: es pregunta, es passen i es desfà', async () => {
    const before = await text(0, 1);
    await openEditor(0); // A1 · Control Fraccions
    const max = page.getByLabel('Puntuació màxima:');
    await max.fill('20');
    const box = page.getByTestId('grade-conversion');
    await box.waitFor({ timeout: 5_000 });
    const asked = await box.innerText();
    await box.getByRole('radio', { name: /Passar-les a la nova escala/ }).check();
    await page.getByRole('button', { name: 'Desar els canvis' }).click();
    const scaled = await until(async () => (await text(0, 1)) === '17/20');
    await undo();
    const back = await until(async () => (await text(0, 1)) === before);
    // A nivells i sense passar-les: ni es veuen ni compten; en tornar al tipus d'abans, hi són
    await openEditor(0);
    await page.getByRole('button', { name: /Qualitativa/ }).first().click();
    await box.getByRole('radio', { name: /No passar-les/ }).check();
    await page.getByRole('button', { name: 'Desar els canvis' }).click();
    const hidden = await until(async () => (await text(0, 1)) === '-');
    const average = await page.locator('tfoot td').nth(1).innerText();
    await openEditor(0);
    await page.getByRole('button', { name: /Numèrica/ }).first().click();
    await page.getByRole('button', { name: 'Desar els canvis' }).click();
    const returned = await until(async () => (await text(0, 1)) === before);
    expect(/Què fer amb/.test(asked) && scaled && back && hidden && average.trim() === '-' && returned, JSON.stringify({ asked: asked.slice(0, 80), scaled, back, hidden, average, returned, before }));
  });

  await step('plànol: una nota fora d\'escala no es desa, NP sí, i «Barrejar» mou tota la classe', async () => {
    await view("Plànol");
    const desks = page.getByTestId('occupied-desk');
    await page.getByRole('button', { name: 'Alfabètic' }).click();
    await page.getByRole('button', { name: 'Ordenar', exact: true }).click();
    const seated = await until(async () => (await desks.count()) === 7);
    await page.getByLabel("Activitat que s'avalua").selectOption({ label: /Control Fraccions/ }).catch(async () => {
      const label = (await page.getByLabel("Activitat que s'avalua").locator('option').allInnerTexts()).find(o => /Control Fraccions/.test(o));
      await page.getByLabel("Activitat que s'avalua").selectOption({ label });
    });
    const desk = desks.filter({ hasText: 'Sense nota' }).first();
    const who = await desk.getByTestId('desk-grade-trigger').getAttribute('aria-label');
    const mine = desks.filter({ has: page.locator(`[aria-label^="${who.split(':')[0]}"]`) });
    await mine.getByTestId('desk-grade-trigger').click();
    const popover = page.getByTestId('desk-grade-popover');
    await popover.getByRole('textbox').fill('85');
    await popover.getByRole('button', { name: 'Desar' }).click();
    const refused = await popover.getByRole('alert').innerText();
    await popover.getByRole('button', { name: 'NP', exact: true }).click();
    const np = await until(async () => /: NP$/.test((await mine.getByTestId('desk-grade-trigger').getAttribute('aria-label')) ?? ''));
    const order = async () => (await desks.allInnerTexts()).map(t => t.split('\n')[1]).join('|');
    // Amb tota la classe asseguda, abans no feia res (es prova un parell de vegades: a l'atzar pot sortir igual)
    const first = await order();
    let moved = false;
    for (let i = 0; i < 4 && !moved; i++) {
      await page.getByRole('button', { name: 'Barrejar' }).first().click();
      await page.getByRole('button', { name: 'Barrejar', exact: true }).last().click();
      moved = !!(await until(async () => (await order()) !== first, 1500));
    }
    const all = (await desks.count()) === 7;
    await mine.getByTestId('desk-grade-trigger').click();
    await popover.getByRole('button', { name: 'Esborrar la nota' }).click();
    expect(seated && /entre 0 i 10/.test(refused) && np && moved && all, JSON.stringify({ seated, refused, np, moved, all }));
  });

  await step('equips: nota a tots els membres, amb «Desfer», i cap nota fora d\'escala', async () => {
    await page.locator('aside').getByRole('button', { name: /Equips/ }).first().click();
    await page.getByTestId('generate-coop-teams-btn').click();
    const cards = page.getByTestId('cooperative-team-card');
    await until(async () => (await cards.count()) === 2);
    const select = page.getByTestId('coop-activity-select');
    await select.selectOption({ label: (await select.locator('option').allInnerTexts()).find(o => /Control Fraccions/.test(o)) });
    const graded = async () => (await readAll(page, 'grades')).filter(g => !g.isDeleted && g.value?.type === 'NUMERIC' && !g.value.mark).length;
    const before = await graded();
    const old = (await readAll(page, 'grades')).map(g => `${g.id}:${JSON.stringify(g.value)}`).sort().join();
    await cards.first().getByTestId('team-grade-btn').click();
    await cards.first().getByRole('textbox').fill('12');
    await cards.first().getByRole('button', { name: 'Desar' }).click();
    const refused = await cards.first().getByRole('alert').innerText();
    await cards.first().getByRole('textbox').fill('7,25');
    await cards.first().getByRole('button', { name: 'Desar' }).click();
    const shown = await until(async () => ((await cards.first().innerText()).match(/7,25/g) ?? []).length >= 3);
    await undo();
    const back = await until(async () => (await graded()) === before);
    const same = await until(async () => { const now = (await readAll(page, 'grades')).filter(g => old.includes(g.id)).map(g => `${g.id}:${JSON.stringify(g.value)}`).sort().join(); return now === old; });
    await page.getByRole('button', { name: 'Fet', exact: true }).last().click();
    expect(/entre 0 i 10/.test(refused) && shown && back && same, JSON.stringify({ refused, shown, back, same }));
  });

  await step('en canviar de classe no hi passa res de l\'anterior: equips, plànol, fitxa i diari', async () => {
    const stamp = new Date().toISOString();
    const meta = { createdAt: stamp, updatedAt: stamp, isDeleted: false };
    await writeOutside(page, 'groups', [{ id: 'aud-b', name: '5è Prova', academicYear: '2026-2027', ...meta }]);
    await writeOutside(page, 'students', ['Zeta', 'Omega'].map((n, i) => ({ id: `aud-s${i}`, groupId: 'aud-b', name: n, firstSurname: 'Prova', fullName: `Prova, ${n}`, ...meta })));
    // Fitxa de l'alumne 7 → una classe de 2 (abans, pantalla d'error)
    await view('alumne|Alumne');
    await page.getByLabel('Alumne', { exact: true }).selectOption({ index: 6 });
    await switchTo(/5è Prova/);
    const card = await until(async () => /Prova, (Zeta|Omega)/.test(await page.getByLabel('Alumne', { exact: true }).locator('option').first().innerText()));
    // El plànol i els equips de l'altra classe no hi són
    await view('Plànol');
    const desks = await page.getByTestId('occupied-desk').count();
    await page.locator('aside').getByRole('button', { name: /Equips/ }).first().click();
    await page.getByTestId('generate-coop-teams-btn').waitFor();
    const teams = await page.getByTestId('cooperative-team-card').count();
    await page.getByRole('button', { name: 'Fet', exact: true }).last().click();
    // Al diari, un alumne triat a la classe d'abans no rep l'observació de la nova
    await switchTo(/6è/);
    await view('Diari');
    const chips = page.getByTestId('observations-view').getByRole('group', { name: "Alumnes de l'observació" }).getByRole('button');
    await chips.nth(0).click();
    await switchTo(/5è Prova/);
    const picked = await until(async () => (await chips.count()) === 2) && await chips.evaluateAll(els => els.filter(e => e.getAttribute('aria-pressed') === 'true').length);
    await view('^Graella');
    await switchTo(/6è/);
    const mine = (await readAll(page, 'groups')).find(g => g.id === 'aud-b');
    expect(card && desks === 0 && teams === 0 && picked === 0 && !mine.cooperativeSets && !mine.seatingChart, JSON.stringify({ card, desks, teams, picked, sets: mine.cooperativeSets?.length }));
  });

  await step('importar una llista enganxada: el primer alumne no es perd, i els repetits no es dupliquen', async () => {
    await switchTo(/5è Prova/);
    await page.locator('aside').getByRole('button', { name: /Importar GestIB/ }).first().click();
    await page.getByRole('button', { name: 'Enganxar una llista' }).click();
    // («Daniel» duia «nie» a dins: es prenia per la capçalera del NIE i aquell alumne desapareixia)
    await page.locator('#gestib-paste').fill('GARCIA PONS, DANIEL\nPROVA, ZETA\nNomdedéu Roig, Anna\nGarcia Pons, Daniel\nSobra, Aquest');
    await page.getByRole('button', { name: 'Llegir la llista' }).click();
    const states = await until(async () => { const t = await page.locator('table tbody tr td:nth-child(2)').allInnerTexts(); return t.length === 5 && t.map(s => s.trim()).join(); });
    await page.getByLabel('Importar Sobra, Aquest').uncheck();
    await page.getByRole('button', { name: 'Importar (3)' }).click();
    const names = async () => (await readAll(page, 'students')).filter(s => s.groupId === 'aud-b' && !s.isDeleted).map(s => s.fullName).sort().join(' · ');
    const added = await until(async () => (await names()) === 'Garcia Pons, Daniel · Nomdedéu Roig, Anna · Prova, Omega · Prova, Zeta');
    await switchTo(/6è/);
    expect(states === 'Nou,Ja hi és,Nou,Repetit,Nou' && added, JSON.stringify({ states, names: await names() }));
  });

  await step('noms en majúscules que ja hi eren: es veuen abans, es canvien i es desfà', async () => {
    await switchTo(/5è Prova/);
    const mine = async () => (await readAll(page, 'students')).filter(s => s.groupId === 'aud-b' && !s.isDeleted);
    const names = async () => (await mine()).map(s => s.fullName).sort().join(' · ');
    const original = await names();
    const target = (await mine()).find(s => s.fullName === 'Garcia Pons, Daniel');
    await writeOutside(page, 'students', [{ ...target, name: 'DANIEL', firstSurname: 'DE LA TORRE', secondSurname: 'PONS', fullName: 'DE LA TORRE PONS, DANIEL', updatedAt: new Date(Date.now() + 1000).toISOString() }]);
    await page.locator('aside').getByRole('button', { name: /Gestió de l'alumnat/ }).first().click();
    const warned = await until(async () => /Hi ha 1 nom en majúscules/.test(await page.getByTestId('shouting-names').innerText()));
    await page.getByRole('button', { name: 'Passar-los a minúscules' }).click();
    const preview = await page.getByTestId('tidy-names').locator('li').allInnerTexts();
    const untouched = (await names()).includes('DE LA TORRE PONS, DANIEL');
    await page.getByRole('button', { name: 'Canviar-lo' }).click();
    const changed = await until(async () => (await names()) === original.replace('Garcia Pons, Daniel', '').split(' · ').filter(Boolean).concat('de la Torre Pons, Daniel').sort().join(' · '));
    const gone = await until(async () => (await page.getByTestId('shouting-names').count()) === 0);
    await page.getByRole('button', { name: 'Desfer' }).last().click();
    const undone = await until(async () => (await names()).includes('DE LA TORRE PONS, DANIEL'));
    await page.keyboard.press('Escape');
    await writeOutside(page, 'students', [{ ...target, updatedAt: new Date(Date.now() + 5000).toISOString() }]);
    await switchTo(/6è/);
    expect(warned && preview.join() === 'de la Torre Pons, Daniel' && untouched && changed && gone && undone, JSON.stringify({ warned, preview, untouched, changed, gone, undone, names: await names() }));
  });

  await step('amb una escala pròpia, el resum de la classe compta cada nivell', async () => {
    const group = (await readAll(page, 'groups')).find(g => /6è/.test(g.name));
    const later = ms => new Date(Date.now() + ms).toISOString();
    const levels = [['A', 8, 'emerald'], ['B', 5, 'amber'], ['C', 0, 'rose']].map(([code, min, color]) =>
      ({ code, label: `Nivell ${code}`, shortLabel: code, color: `bg-${color}-50 text-${color}-800`, numericalEquivalent: min + 1, minScoreThreshold: min }));
    await writeOutside(page, 'groups', [{ ...group, customQualitativeLevels: levels, updatedAt: later(1000) }]);
    const counts = await until(async () => { const t = (await page.getByTestId('kpi-levels').innerText()).replace(/\s+/g, ' ').trim(); return /^A \d/.test(t) && t; });
    await writeOutside(page, 'groups', [{ ...group, updatedAt: later(3000) }]);
    await until(async () => /^AE/.test((await page.getByTestId('kpi-levels').innerText()).trim()));
    expect(/^A [1-9] B [1-9] C [1-9]$/.test(String(counts)), String(counts));
  });

  await step('si una vista falla, la resta de Mestral continua funcionant', async () => {
    const student = (await readAll(page, 'students')).find(s => /^Alcover/.test(s.fullName));
    expectedErrors.add('auditoria');
    await writeOutside(page, 'students', [{ ...student, observations: 'malmès' }]);
    await view('Diari');
    const shown = await page.getByTestId('area-error').innerText().catch(() => 'cap error');
    await view('^Graella');
    const back = await until(async () => (await page.locator('tbody tr').count()) >= 5);
    await writeOutside(page, 'students', [student]);
    await view('Diari');
    const fine = await until(async () => (await page.getByTestId('observations-view').count()) === 1);
    await view('^Graella');
    expectedErrors.delete('auditoria');
    expect(fine && /No s'ha pogut mostrar aquesta vista/.test(shown) && back, JSON.stringify({ shown: shown.slice(0, 80), back, fine }));
  });

  await step('mòbil: la rúbrica triada al banc es veu sencera, i res surt de la pantalla als ajustos', async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    const open = async name => {
      await page.getByRole('button', { name: /menú/i }).first().click();
      await page.locator('aside').getByRole('button', { name }).first().click();
    };
    try {
      await open(/Banc de r/);
      const list = page.getByRole('group', { name: 'Plantilles de rúbrica' });
      await list.getByRole('button', { name: /Treball Cooperatiu/ }).click();
      // (abans la rúbrica quedava en una columna de 50 px, tallada, al costat de la llista)
      const box = await page.getByRole('heading', { name: 'Treball Cooperatiu i en Equip' }).boundingBox();
      const wide = !!box && box.x >= 0 && box.x + box.width <= 390 && box.width > 150 && !(await list.isVisible());
      await page.getByRole('button', { name: 'Totes les rúbriques' }).click();
      const back = await list.isVisible();
      await page.keyboard.press('Escape');
      await open(/Ajustos de la classe/);
      const remove = await page.getByRole('button', { name: 'Eliminar aquesta classe' }).boundingBox();
      await page.keyboard.press('Escape');
      expect(wide && back && remove.x >= 0 && remove.x + remove.width <= 390, JSON.stringify({ box, wide, back, remove }));
    } finally { await page.setViewportSize({ width: 1300, height: 900 }); }
  });

  await step('sense cap classe, la Paperera s\'obre i se\'n recupera una', async () => {
    const remove = async () => {
      await page.getByTitle('Ajustos de la classe (àrees, centre, capçalera)').click();
      await page.getByRole('button', { name: 'Eliminar aquesta classe' }).click();
      await page.getByRole('button', { name: 'Eliminar la classe', exact: true }).click();
      await page.getByRole('button', { name: 'Eliminar aquesta classe' }).waitFor({ state: 'hidden' });
    };
    await remove();
    await until(async () => /5è Prova/.test(await page.getByTestId('class-switcher-title').innerText()));
    await remove();
    await page.getByRole('heading', { name: /Benvingut\/da a Mestral/ }).waitFor({ timeout: 5_000 });
    await page.locator('aside').getByRole('button', { name: /Paperera/ }).first().click();
    const trash = page.getByTestId('trash');
    await trash.getByRole('button', { name: /^Recuperar 6è/ }).click();
    await page.getByRole('button', { name: 'Anar-hi' }).click();
    const back = await until(async () => (await page.locator('tbody tr').count()) >= 5);
    expect(back, 'la classe no ha tornat');
  });
}

/** Còpia de seguretat de cap a cap: exportar, esborrar-ho tot de l'ordinador i restaurar. */
async function copies(page, step) {
  const settings = async () => {
    await page.locator('aside').getByTitle('Ajustos generals').click();
    await page.getByTestId('auto-backup').waitFor();
  };
  const accept = () => page.getByRole('button', { name: /^(D'acord|Entesos)$/ }).last().click();
  const STORES = ['groups', 'students', 'activities', 'grades', 'comment_phrases'];
  const everything = async () => {
    const out = {};
    for (const s of STORES) out[s] = (await readAll(page, s)).sort((a, b) => (a.id < b.id ? -1 : 1));
    // (amb les claus en ordre: en llegir la còpia es posen d'una altra manera)
    return JSON.stringify(out, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
  };
  const attached = () => page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('Mestral_Adjunts'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const all = db.objectStoreNames.contains('files') ? await new Promise(res => { const q = db.transaction('files').objectStore('files').getAll(); q.onsuccess = () => res(q.result); }) : [];
    db.close();
    return all.map(f => `${f.id}:${f.size}:${f.data?.byteLength ?? f.data?.size ?? 0}`).join();
  });
  let file, before, files;

  await step('còpia xifrada: exportar-la, amb un adjunt', async () => {
    const cell = page.locator('tbody tr').nth(0).locator('td').nth(1);
    await focusOn(cell.locator('[role=button]').first());
    await page.keyboard.press('Shift+F2');
    const dialog = page.getByTestId('grade-note-dialog');
    await dialog.getByTestId('attachment-input').setInputFiles([{ name: 'guia.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n' + 'x'.repeat(5000)) }]);
    await until(async () => (await dialog.getByTestId('attachment').count()) === 1);
    await dialog.getByRole('button', { name: 'Cancel·lar' }).click();
    // Una nota final ajustada i una passada al GestIB: també han d'anar i tornar
    await page.locator('tbody tr').nth(0).getByRole('button', { name: /D'on surt la nota/ }).click();
    await page.getByTestId('final-explanation').getByRole('button', { name: /^Matemàtiques/ }).click();
    await page.getByTestId('adjust-grade').getByRole('button', { name: 'AE', exact: true }).click();
    await page.getByLabel('Per què s\'ajusta').fill('Còpia de prova');
    await page.getByRole('button', { name: 'Desar la nota' }).click();
    await page.getByTestId('open-gestib-transfer').click();
    await page.getByText('Alumne 1 de 7').waitFor();
    await page.keyboard.press('Enter');
    await page.getByText('Alumne 2 de 7').waitFor();
    await page.keyboard.press('Escape');
    before = await until(async () => { const all = await everything(); return /Còpia de prova/.test(all) && /gestibMarks/.test(all) ? all : ''; });
    files = await attached();
    await settings();
    await page.getByRole('button', { name: /Exportar una còpia/ }).last().click();
    const passwords = page.locator('input[type=password]');
    await passwords.nth(0).fill('segura1');
    await passwords.nth(1).fill('segura1');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Xifrar i descarregar' }).click()]);
    file = await download.path();
    const text = readFileSync(file, 'utf8');
    expect(/^[^:]+:5009:5009$/.test(files) && !/Alcover|Fraccions/.test(text) && /encrypted\.json$/.test(download.suggestedFilename()),
      JSON.stringify({ files, name: download.suggestedFilename(), clear: /Alcover/.test(text) }));
  });

  await step('esborrar-ho tot: no queda res al navegador', async () => {
    await page.getByRole('button', { name: /Esborrar totes les dades/ }).click();
    await page.keyboard.type('ELIMINAR');
    await page.getByRole('button', { name: 'Esborrar-ho tot' }).click();
    await page.getByText('Dades esborrades').waitFor();
    const left = await page.evaluate(async () => ({ dbs: (await indexedDB.databases()).map(d => d.name).filter(n => n !== 'NotesCatilena_NativeDB').join(), keys: Object.keys(localStorage).join() }));
    const records = JSON.parse(await everything());
    await Promise.all([page.waitForEvent('load'), accept()]);
    await page.getByText('Continuar en mode local / fora de línia').waitFor();
    expect(left.dbs === '' && left.keys === '' && Object.values(records).every(l => l.length === 0), JSON.stringify({ left, records: Object.values(records).map(l => l.length) }));
  });

  await step('restaurar-la: contrasenya dolenta, cancel·lar i la bona; torna exactament el mateix', async () => {
    await page.getByText('Continuar en mode local / fora de línia').click();
    const failed = page.getByText("No s'ha pogut restaurar la còpia");
    const pick = async password => {
      await page.locator('input[type=file][accept=".json"]').last().setInputFiles(file);
      await page.getByRole('button', { name: 'Restaurar', exact: true }).click();
      await page.locator('input[type=password]').first().waitFor();
      if (password === null) { await page.keyboard.press('Escape'); return; }
      await page.locator('input[type=password]').first().fill(password);
      await page.getByRole('button', { name: 'Desxifrar i restaurar' }).click();
    };
    await settings();
    await pick('dolenta1');
    await failed.waitFor();
    await accept();
    await pick(null);
    await page.waitForTimeout(300);
    const quiet = (await failed.count()) === 0;
    await pick('segura1');
    await page.getByText('Còpia restaurada').waitFor();
    await Promise.all([page.waitForEvent('load'), accept()]);
    const same = await until(async () => (await everything()) === before, 8000);
    const rows = await until(async () => (await page.locator('tbody tr').count()) >= 5);
    const again = await attached();
    const now = await everything();
    const at = [...before].findIndex((c, i) => c !== now[i]);
    expect(quiet && same && rows && again === files, JSON.stringify({ quiet, rows, files, again, ...(same ? {} : { before: before.slice(Math.max(0, at - 80), at + 80), now: now.slice(Math.max(0, at - 80), at + 80) }) }));
  });
}

const RECORREGUTS = { teclat, formularis, vistes, classe, auditoria, copies, gestib, ajust };

/** «Passar al GestIB»: el recorregut i l'avís quan una nota que ja s'hi havia passat canvia (v1.71.0). */
async function gestib(page, step) {
  const box = page.getByRole('dialog', { name: /Passar les notes al GestIB/ });
  const count = page.getByTestId('gestib-changes');
  const alert = page.getByRole('alert').filter({ hasText: /al GestIB/ });
  /** El que s'ha desat de cada alumne, en ordre: «Alcover:AN Bernat:NA …». */
  const passed = key => page.evaluate(async key => {
    const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
    const all = await new Promise(res => { const q = db.transaction('students').objectStore('students').getAll(); q.onsuccess = () => res(q.result); });
    return all.filter(s => s.gestibMarks?.[key]).map(s => `${s.firstSurname}:${s.gestibMarks[key].mark}`).sort().join(' ');
  }, key);
  const setFirst = async (row, value) => {
    await page.locator('tbody tr').nth(row).locator('td').nth(1).locator('[role=button]').first().click();
    await page.locator('input[aria-label^="Nota numèrica"]').first().fill(value);
    await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
  };
  const ALL = 'Alcover:AN Bernat:NA Cardona:AE Darder:AS Esteva:AN Ferrer: Gomila:';
  // La classe de demostració és del trimestre d'avui (vegeu SMOKE_DATE)
  const term = await page.evaluate(async () => {
    const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
    return new Promise(res => { const q = db.transaction('activities').objectStore('activities').getAll(); q.onsuccess = () => res(q.result[0].term); });
  });
  const NAMES = { T1: '1r trimestre', T2: '2n trimestre', T3: '3r trimestre' };
  const empty = term === 'T3' ? 'T2' : 'T3';
  const [MATES, CATALA] = [`${term}|MATES`, `${term}|CATALA`];

  await step('passar al GestIB: Retorn marca i passa al següent, i es desa què s\'hi ha posat', async () => {
    await page.getByTestId('open-gestib-transfer').click();
    await box.getByText('Alumne 1 de 7').waitFor();
    // Mantenir Retorn premut no marca mitja classe
    for (let i = 0; i < 6; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await box.getByText('Alumne 2 de 7').waitFor();
    const one = await until(async () => (await passed(MATES)) === 'Alcover:AN');
    // Retorn damunt d'un botó fa el que diu el botó (abans marcava l'alumne que es veia)
    await focusOn(box.getByRole('button', { name: /^Català/ }));
    await page.keyboard.press('Enter');
    await box.getByText(/Llengua Catalana i Literatura · cap de fet/i).waitFor();
    const other = await passed(CATALA);
    await box.getByRole('button', { name: /^Mates/ }).click();
    await box.getByText('Alumne 2 de 7').waitFor();
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(30); }
    await box.getByText(/Ja has passat totes les notes de Mates/).waitFor();
    const all = await until(async () => (await passed(MATES)) === ALL);
    // «Tornar a començar» es pot desfer
    await box.getByRole('button', { name: /Tornar a començar aquesta àrea/ }).click();
    const none = await until(async () => (await passed(MATES)) === '');
    await page.getByRole('alert').getByRole('button', { name: 'Desfer' }).click();
    const back = await until(async () => (await passed(MATES)) === ALL);
    // En un trimestre sense activitats no es veu cap alumne: Retorn no en marca cap
    await box.getByRole('group', { name: 'Trimestre' }).getByRole('button', { name: NAMES[empty].slice(0, 7) }).click();
    await box.getByText(`Encara no hi ha cap activitat del ${NAMES[empty]}.`).waitFor();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const ghosts = (await passed(`${empty}|`)) + (await passed(`${empty}|MATES`));
    await page.keyboard.press('Escape');
    await box.waitFor({ state: 'hidden' });
    expect(one && other === '' && all && none && back && ghosts === '', JSON.stringify({ one, other, all, none, back, ghosts, now: await passed(MATES) }));
  });

  await step('si una nota que ja era al GestIB canvia, s\'avisa; amb «Desfer», l\'avís se\'n va', async () => {
    await page.waitForTimeout(700);
    const before = await count.count();
    await setFirst(0, '8,4'); // canvia la mitjana però no el nivell: al GestIB no s'hi ha de tocar res
    await page.waitForTimeout(1200);
    const sameLevel = (await count.count()) + (await alert.count());
    await setFirst(0, '4');
    await alert.waitFor();
    const text = await alert.innerText();
    const n = await count.innerText();
    await page.getByRole('alert').filter({ hasText: 'Nota substituïda' }).getByRole('button', { name: 'Desfer' }).click();
    const quiet = await until(async () => (await alert.count()) === 0 && (await count.count()) === 0);
    expect(before === 0 && sameLevel === 0 && /Aquesta nota ja era al GestIB/.test(text) && /Marina/.test(text) && text.includes(`Mates (${NAMES[term]}): hi ha AN i ara és AS`) && n === '1' && quiet,
      JSON.stringify({ before, sameLevel, text, n, quiet }));
  });

  await step('l\'avís du a la nota; «Ja l\'he canviada» i «Deixar-hi» la donen per bona, també en recarregar', async () => {
    await setFirst(0, '4');
    await alert.getByRole('button', { name: 'Veure-ho' }).click();
    await box.getByText(/Alcover/).first().waitFor();
    const says = await box.getByTestId('gestib-changed').innerText();
    await page.keyboard.press('Enter'); // «Ja l'he canviada»
    const changed = await until(async () => (await passed(MATES)) === ALL.replace('Alcover:AN', 'Alcover:AS'));
    await page.keyboard.press('Escape');
    await until(async () => (await count.count()) === 0);
    // L'avaluació ja està tancada: s'hi deixa la que hi ha
    await setFirst(1, '9');
    await until(async () => (await count.count()) === 1);
    // A «Per àrea» es veu quina és (amb el trimestre que s'hi va passar)
    await page.getByRole('button', { name: `${NAMES[term].slice(0, 7)}.` }).click();
    await page.locator('button[aria-haspopup="menu"]').filter({ hasText: 'Vista:' }).first().click();
    await page.getByRole('menuitemradio', { name: /Per àrea/ }).first().click();
    const inTable = await until(async () => (await page.locator('tbody tr', { hasText: 'Bernat' }).innerText()).includes('Al GestIB: NA'));
    await page.getByRole('button', { name: 'Passar al GestIB pas a pas' }).click();
    await box.getByRole('button', { name: 'Deixar-hi NA al GestIB' }).click();
    await box.getByText(/Ja has passat totes les notes de Mates/).waitFor();
    await page.keyboard.press('Escape');
    const settled = await until(async () => (await count.count()) === 0);
    await page.reload();
    await page.getByTestId('open-gestib-transfer').waitFor();
    await page.waitForTimeout(1200);
    const remembered = await passed(MATES);
    expect(/Al GestIB hi ha AN i ara és AS/.test(says) && changed && inTable && settled && (await count.count()) === 0 && remembered === ALL.replace('Alcover:AN', 'Alcover:AS'),
      JSON.stringify({ says, changed, inTable, settled, after: await count.count(), remembered }));
  });

  await step('el que ja estava «fet» abans de la v1.71 no es perd', async () => {
    await page.evaluate(async term => {
      const db = await new Promise(res => { const r = indexedDB.open('NotesCatilena_NativeDB'); r.onsuccess = () => res(r.result); });
      const all = await new Promise(res => { const q = db.transaction('students').objectStore('students').getAll(); q.onsuccess = () => res(q.result); });
      localStorage.setItem(`mestral_gestib_done_v1:${all[0].groupId}:${term}:CATALA`, JSON.stringify(all.slice(0, 3).map(s => s.id)));
    }, term);
    await page.reload();
    const adopted = await until(async () => (await passed(CATALA)).split(' ').length === 3);
    const cleaned = await until(() => page.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('mestral_gestib_done_v1'))));
    expect(adopted && cleaned, JSON.stringify({ now: await passed(CATALA), cleaned }));
  });
}

/** Ajustar la nota final d'una àrea (v1.72.0): des d'on es fa, on va i què passa si després canvia el càlcul. */
async function ajust(page, step) {
  const panel = page.getByTestId('final-explanation');
  const row = name => page.locator('tbody tr', { hasText: name });
  const final = name => row(name).getByRole('button', { name: /D'on surt la nota/ });
  const said = text => page.getByRole('alert').filter({ hasText: text });
  const view = async name => {
    await page.locator('button[aria-haspopup="menu"]').filter({ hasText: 'Vista:' }).first().click();
    await page.getByRole('menuitemradio', { name }).first().click();
  };
  const setA1 = async (name, value) => {
    await row(name).locator('td').nth(1).locator('[role=button]').first().click();
    await page.locator('input[aria-label^="Nota numèrica"]').first().fill(value);
    await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
  };
  /** Els ajustos desats: «Esteva T1|MATES=7 de 6.9». */
  const stored = async () => (await readAll(page, 'students')).flatMap(s => Object.entries(s.adjustedGrades ?? {}).map(([k, a]) => `${s.firstSurname} ${k}=${a.score} de ${a.calculated}`)).join('; ');
  const term = (await readAll(page, 'activities'))[0].term; // (el d'avui: vegeu SMOKE_DATE)

  await step('de 6,9 a AN: es veu a la graella, es desa al seu trimestre i es pot desfer', async () => {
    await setA1('Esteva', '6,8'); // Mates: 6,8 i 7 = 6,9
    await until(async () => (await row('Esteva').innerText()).includes('6,9'));
    const before = await final('Esteva').innerText();
    // Des de la mitjana global (la graella s'obre a «Tot el curs») s'entra a l'àrea
    await final('Esteva').click();
    await panel.getByRole('button', { name: /^Matemàtiques/ }).click();
    const near = await until(async () => /a 0,1 de l'AN/.test(await panel.innerText()));
    await panel.getByRole('button', { name: 'AN', exact: true }).click();
    await panel.getByLabel('Per què s\'ajusta').fill('Molta millora');
    // Clicar a fora amb un ajust a mig fer no el perd
    await page.mouse.click(5, 5);
    await panel.getByRole('button', { name: 'Desar la nota' }).click();
    await panel.waitFor({ state: 'hidden' });
    const saved = await until(async () => (await stored()) === `Esteva ${term}|MATES=7 de 6.9`);
    const marked = await until(async () => (await row('Esteva').getByTestId('adjusted-mark').count()) === 1);
    const after = await final('Esteva').innerText();
    await said('nota ajustada a 7 (AN)').getByRole('button', { name: 'Desfer' }).click();
    const undone = await until(async () => (await stored()) === '' && (await final('Esteva').innerText()) === before);
    expect(near && saved && marked && after !== before && undone, JSON.stringify({ near, saved, marked, before, after, undone, now: await stored() }));
  });

  await step('a «Per àrea»: qui és a la frontera, ajustar amb el teclat, i va al butlletí i al GestIB', async () => {
    await view(/Per àrea/);
    await page.getByTestId('near-toggle').click();
    const near = await until(async () => /a 0,1 de l'AN/.test(await row('Esteva').innerText()));
    const cell = row('Esteva').getByTestId('area-final').first();
    await focusOn(cell);
    await page.keyboard.press('Enter');
    await panel.getByRole('button', { name: 'Una altra…' }).click();
    await panel.getByLabel('Nota final ajustada').fill('7,5');
    await page.keyboard.press('Enter');
    await panel.waitFor({ state: 'hidden' });
    const inTable = await until(async () => /7,5\s+AN\s+el càlcul dona 6,9/.test(await cell.innerText()));
    const focusBack = await cell.evaluate(el => el === document.activeElement);
    await page.locator('aside').getByRole('button', { name: /Butlletins/ }).first().click();
    const report = await until(async () => /Matemàtiques\s+7,5\s*AN/.test(await page.locator('.report-sheet', { hasText: 'Esteva' }).locator('table').first().innerText()));
    await page.keyboard.press('Escape');
    // Al GestIB hi va l'ajustada, i d'allà mateix es pot canviar
    await page.getByTestId('open-gestib-transfer').click();
    const box = page.getByRole('dialog', { name: /Passar les notes al GestIB/ });
    await box.locator('ol button', { hasText: 'Esteva' }).click();
    const gestib = await box.locator('[aria-live=polite]').innerText();
    await box.getByRole('button', { name: 'Canviar l\'ajust' }).click();
    await panel.getByRole('button', { name: 'Tornar al càlcul' }).click();
    await panel.waitFor({ state: 'hidden' });
    const back = await until(async () => /6,9/.test(await box.locator('[aria-live=polite]').innerText()) && (await stored()) === '');
    await page.keyboard.press('Escape');
    await box.waitFor({ state: 'hidden' });
    expect(near && inTable && focusBack && report && /AN\s+Assoliment notable · 7,5\s+Ajustada: el càlcul dona 6,9/.test(gestib) && back,
      JSON.stringify({ near, inTable, focusBack, report, gestib, back, now: await stored() }));
  });

  await step('si després canvia el càlcul, s\'avisa; es deixa com és o es torna al càlcul, també en recarregar', async () => {
    await row('Esteva').getByTestId('area-final').first().click();
    await panel.getByRole('button', { name: 'AN', exact: true }).click();
    await panel.getByRole('button', { name: 'Desar la nota' }).click();
    await panel.waitFor({ state: 'hidden' });
    await view(/Graella/);
    await row('Esteva').getByTestId('adjusted-mark').waitFor();
    await page.waitForTimeout(700);
    await setA1('Esteva', '10'); // Mates: 8,5
    await said('el càlcul ha canviat').waitFor();
    const text = await said('el càlcul ha canviat').innerText();
    await said('el càlcul ha canviat').getByRole('button', { name: 'Revisar-la' }).click();
    const info = await panel.getByTestId('adjusted-info').innerText();
    await panel.getByRole('button', { name: 'Deixar-hi 7 (AN)' }).click();
    await panel.waitFor({ state: 'hidden' });
    const kept = await until(async () => (await stored()) === `Esteva ${term}|MATES=7 de 8.5` && (await page.locator('[data-outdated]').count()) === 0);
    await page.reload();
    const remembered = await until(async () => (await row('Esteva').getByTestId('adjusted-mark').count()) === 1, 15_000);
    await final('Esteva').click();
    await panel.getByRole('button', { name: /^Matemàtiques/ }).click();
    await panel.getByRole('button', { name: 'Tornar al càlcul' }).click();
    const clean = await until(async () => (await stored()) === '' && (await page.getByTestId('adjusted-mark').count()) === 0);
    expect(/la tens a 7 i ara el càlcul dona 8,5/.test(text) && /aleshores donava 6,9 \(AS\) i ara dona 8,5 \(AN\)/.test(info) && kept && remembered && clean,
      JSON.stringify({ text, info, kept, remembered, clean, now: await stored() }));
  });

  await step('un alumne sense cap nota: es pot posar a mà', async () => {
    await view(/Per àrea/);
    await row('Gomila').getByTestId('area-final').first().click();
    await panel.getByRole('button', { name: 'AS', exact: true }).click();
    await panel.getByRole('button', { name: 'Desar la nota' }).click();
    await panel.waitFor({ state: 'hidden' });
    const shown = await until(async () => /5,5\s+AS\s+el càlcul no en dona cap/.test(await row('Gomila').innerText()));
    expect(shown && (await stored()) === `Gomila ${term}|MATES=5.5 de null`, JSON.stringify({ shown, now: await stored(), row: await row('Gomila').innerText() }));
  });
}

const jsErrors = [];
/** Recorreguts que ara mateix fan fallar una vista a posta. */
const expectedErrors = new Set();

/** Una pestanya amb la seva base de dades, a la graella de la classe de demostració. */
async function start(browser, route) {
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  if (dayOffset) await context.addInitScript(shiftDate, dayOffset);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000); // (amb els 30 s de Playwright, un pas que falla n'aturava uns quants més)
  // SMOKE_SLOW=6 simula un ordinador 6 vegades més lent (com les màquines de GitHub)
  if (process.env.SMOKE_SLOW) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SMOKE_SLOW) || 4 });
  }
  page.on('pageerror', e => { if (!expectedErrors.has(route)) jsErrors.push(`[${route}] ${e.message}`); });
  page.on('console', msg => {
    if (msg.type() !== 'error' || expectedErrors.has(route)) return;
    const text = msg.text();
    if (!IGNORED_CONSOLE.some(re => re.test(text))) jsErrors.push(`[${route}] console: ${text}`);
  });
  const step = stepsOf(route, page);

  await step('pantalla d\'accés', async () => {
    await page.goto(URL);
    await page.getByRole('button', { name: /Inicia sessió amb Google/ }).waitFor({ timeout: 15_000 });
    expect(/Mestral/.test(await page.title()), 'el títol de la pàgina no diu Mestral');
  });

  await step('mode local i classe de demostració', async () => {
    await page.getByText('Continuar en mode local / fora de línia').click();
    await page.getByRole('button', { name: /Carregar la classe de demostració/ }).click();
    await page.locator('tbody tr').first().waitFor({ timeout: 15_000 });
    const rows = await page.locator('tbody tr').count();
    expect(rows >= 5, `la graella només té ${rows} files`);
    const headers = await page.locator('thead th').count();
    expect(headers >= 3, 'la graella no té columnes d\'activitats');
  });

  return { page, step };
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch();
  const only = process.env.SMOKE_ONLY?.split(',').map(s => s.trim()).filter(Boolean);
  const routes = Object.entries(RECORREGUTS).filter(([name]) => !only || only.includes(name));
  const jobs = Math.max(1, Number(process.env.SMOKE_JOBS) || Math.min(routes.length, os.cpus().length));
  console.log(`Prova de fum de Mestral (${routes.map(([n]) => n).join(', ')}; ${jobs} alhora)`);

  const queue = [...routes];
  let lastPage = null;
  await Promise.all(Array.from({ length: jobs }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, run] = next;
      const t = Date.now();
      const { page, step } = await start(browser, name);
      await run(page, step);
      console.log(`  · ${name}: ${Math.round((Date.now() - t) / 1000)} s`);
      if (lastPage) await page.context().close(); else lastPage = page;
    }
  }));

  // Al final, sols: aquests aturen el servidor
  const page = lastPage;
  const step = stepsOf('final', page);
  // La web caiguda (Cloudflare torna 530 quan el Mac mini no respon): qui ja
  // havia obert Mestral l'ha de poder continuar fent servir des de la còpia desada.
  await step('amb el servidor caigut, s\'obre la còpia desada', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // ara la pàgina ja la controla el service worker
    await page.waitForTimeout(800);
    // Al mateix port, un servidor que respon com Cloudflare amb el Mac mini aturat
    server.kill();
    await new Promise(r => setTimeout(r, 500));
    const down = http.createServer((_, res) => { res.writeHead(530, { 'Content-Type': 'text/plain' }); res.end('error code: 1033'); });
    await new Promise(r => down.listen(PORT, r));
    try {
      await page.reload();
      await page.waitForTimeout(1500);
      const text = await page.locator('body').innerText();
      expect(!text.includes('error code') && text.includes('Graella de notes'), `s'ha vist: ${text.slice(0, 80)}`);
    } finally {
      down.close();
    }
  });

  await step('cap error de JavaScript', async () => {
    expect(jsErrors.length === 0, jsErrors.slice(0, 5).join(' | '));
  });
} catch (err) {
  failures.push(err.message);
  console.error(err);
} finally {
  await browser?.close();
  server.kill();
}

if (failures.length > 0) {
  console.error(`\n${failures.length} comprovació(ns) han fallat.`);
  process.exit(1);
}
console.log('\nTot correcte.');
