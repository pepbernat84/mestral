/**
 * scripts/smoke-test.mjs
 *
 * Prova de fum: obre l'app compilada (dist/) en un Chromium de veritat i hi fa
 * un recorregut curt, com un docent nou. Falla si hi ha cap error de
 * JavaScript, si una vista no es pinta o si falta alguna cosa bàsica.
 *
 * No toca cap servei extern: mode local i la classe de demostració (alumnes
 * inventats). La fa servir GitHub Actions (.github/workflows/ci.yml).
 *
 *   npm run build && npm run smoke
 */

import http from 'node:http';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4319;
const URL = `http://localhost:${PORT}/`;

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
const step = async (name, fn) => {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures.push(`${name}: ${err.message.split('\n')[0]}`);
    if (process.env.SMOKE_DEBUG) {
      console.log(err.message.split('\n').slice(0, 6).join('\n'));
      await globalThis.__smokePage?.screenshot({ path: `${process.env.SMOKE_DEBUG}/fallada-${name.replace(/[^a-z0-9]+/gi, '_')}.png` }).catch(() => {});
    }
    console.log(`  ✗ ${name}\n      ${err.message.split('\n')[0]}`);
    // A GitHub Actions surt com a avís al resum (es veu sense obrir el registre)
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=Prova de fum::${name}: ${err.message.split('\n')[0]}`);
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

let browser;
try {
  await waitForServer();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  globalThis.__smokePage = page;
  // SMOKE_SLOW=6 simula un ordinador 6 vegades més lent (com les màquines de GitHub)
  if (process.env.SMOKE_SLOW) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SMOKE_SLOW) || 4 });
  }
  const jsErrors = [];
  page.on('pageerror', e => jsErrors.push(e.message));
  page.on('console', msg => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (!IGNORED_CONSOLE.some(re => re.test(text))) jsErrors.push(`console: ${text}`);
  });

  console.log('Prova de fum de Mestral');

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

  await step('menú d\'una columna', async () => {
    await page.locator('thead th[draggable]').first().click();
    await page.getByRole('button', { name: /Editar configuració/ }).waitFor({ timeout: 5_000 });
    await page.getByRole('button', { name: 'Tancar', exact: true }).click();
  });

  // Errors trobats pel panell de docents (v1.24.0): que no tornin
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

  await step('la puntuació màxima no passa a l\'activitat següent', async () => {
    await page.getByText('Nova activitat', { exact: true }).click();
    await page.getByPlaceholder('Ex: Control de Fraccions').fill('Projecte sobre 20');
    const max = page.locator('input[type=number][max="100"]');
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
    await weight.fill('0.25');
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

  await step('passar al GestIB pas a pas', async () => {
    // Des del botó de la barra de la graella (abans calia saber que era a Vista → Per àrea)
    await page.getByTestId('open-gestib-transfer').click();
    await page.getByText(/Alumne 1 de \d+/).waitFor();
    await page.keyboard.press('Enter');
    const moved = await until(async () => (await page.getByText(/Alumne 2 de \d+/).count()) > 0);
    // Deixar-ho com estava (el progrés es desa)
    await page.getByRole('button', { name: /Tornar a començar aquesta àrea/ }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Vista:/ }).filter({ visible: true }).first().click();
    await page.getByText('Graella', { exact: true }).first().click();
    expect(moved, 'Retorn no ha passat a l\'alumne següent');
  });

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

  await step('guia', async () => {
    await page.locator('aside').getByRole('button', { name: /Guia/ }).first().click();
    await page.getByText(/Co-tutories i Treball Compartit/).first().waitFor({ timeout: 5_000 });
  });

  // La web caiguda (Cloudflare torna 530 quan el Mac mini no respon): qui ja
  // havia obert Mestral l'ha de poder continuar fent servir des de la còpia desada.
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
