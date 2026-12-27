/**
 * scripts/a11y-audit.mjs
 *
 * Auditoria d'accessibilitat amb axe-core: recorre les pantalles i finestres de
 * Mestral amb la classe de demostració i resumeix els incompliments (WCAG 2.1 A i AA).
 *
 *   npm run build
 *   npm run a11y                 totes les variants alhora (és el que fa la CI)
 *   node scripts/a11y-audit.mjs light|dark|contrast|dark-contrast http://localhost:4401/
 *
 * «contrast» és amb «Més contrast» i la lletra molt gran (Configuració > Aspecte).
 * Surt amb error si n'hi ha cap de greu («critical» o «serious»).
 * A11Y_LIST=1 mostra tots els elements afectats.
 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

// Sense arguments: arrenca el servidor i passa totes les variants alhora, cadascuna en el seu procés
if (!process.argv[2]) {
  const PORT = 4320;
  const url = `http://localhost:${PORT}/`;
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    up = await fetch(url).then(r => r.ok, () => false);
    if (!up) await sleep(500);
  }
  if (!up) { server.kill(); console.error(`El servidor de prova no ha arrencat a ${url}`); process.exit(1); }
  const runs = await Promise.all(['light', 'dark', 'contrast', 'dark-contrast'].map(variant => new Promise(resolve => {
    const child = spawn(process.execPath, [process.argv[1], variant, url], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    child.on('close', code => resolve({ out, code }));
  })));
  server.kill();
  for (const r of runs) console.log(r.out.trimEnd());
  const ok = runs.every(r => r.code === 0);
  console.log(ok ? '\nAccessibilitat: cap incompliment greu.' : '\nAccessibilitat: hi ha incompliments greus.');
  process.exit(ok ? 0 : 1);
}

const THEME = process.argv[2];
const APP = process.argv[3] ?? 'http://localhost:4401/';
const AXE = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1300, height: 850 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
await ctx.addInitScript(t => {
  localStorage.setItem('mestral_theme', t.startsWith('dark') ? 'dark' : 'light');
  localStorage.setItem('mestral_contrast', t.endsWith('contrast') ? 'more' : 'normal');
  if (t.endsWith('contrast')) localStorage.setItem('mestral_text_size', 'xlarge');
}, THEME);
const page = await ctx.newPage();
page.setDefaultTimeout(15000);

/** regla → { impact, help, nodes: Map(selector → pantalla) } */
const found = new Map();
const failed = [];
async function audit(name) {
  await page.addScriptTag({ content: AXE }).catch(() => {});
  // Amb una finestra oberta, es mira la de més amunt: el que hi ha a sota ja s'ha mirat abans d'obrir-la
  const res = await page.evaluate(() => window.axe.run([...document.querySelectorAll('[aria-modal="true"]')].pop() ?? document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] }));
  for (const v of res.violations) {
    const entry = found.get(v.id) ?? { impact: v.impact, help: v.help, nodes: new Map() };
    for (const n of v.nodes) {
      // Les classes llargues de Tailwind fan selectors il·legibles: l'etiqueta i un tros de l'HTML
      const key = n.html.replace(/\s+/g, ' ').slice(0, 170);
      if (!entry.nodes.has(key)) entry.nodes.set(key, `${name}${n.any?.[0]?.data?.contrastRatio ? ` · contrast ${n.any[0].data.contrastRatio}` : ''}`);
    }
    found.set(v.id, entry);
  }
}
const go = async (name, fn) => {
  try { await fn(); await page.waitForTimeout(350); await audit(name); }
  catch (e) { failed.push(`${name}: ${e.message.split('\n')[0]}`); }
};
const esc = async () => { for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(120); } };
const side = re => page.locator('aside').getByRole('button', { name: re }).first().click();
const view = re => async () => { await page.locator('button[aria-haspopup="menu"]').filter({ hasText: 'Vista:' }).first().click(); await page.getByRole('menuitemradio', { name: re }).first().click(); };

await page.goto(APP);
await go('entrada', async () => {});
await page.getByText('Continuar en mode local / fora de línia').click();
await go('benvinguda', async () => {});
await page.getByText(/Carregar la classe de demostració/).first().click();
await page.locator('tbody tr').first().waitFor();
await go('graella amb avís', async () => {});
await go('graella', async () => { while (await page.getByLabel('Tancar notificació').count()) { await page.getByLabel('Tancar notificació').first().click(); await page.waitForTimeout(50); } });
await go('cel·la numèrica', async () => { await page.locator('tbody tr').nth(4).locator('td').nth(1).click(); });
await go('observació, icones i adjunts', async () => { await page.keyboard.press('Shift+F2'); });
await esc();
await go('cel·la qualitativa', async () => { await page.locator('tbody tr').nth(4).locator('td').nth(2).locator('button').first().click(); });
await esc();
await go('rúbrica', async () => { await page.locator('thead th[draggable]').nth(1).click(); await page.keyboard.press('Escape'); });
await go('estadístiques', () => page.getByTestId('column-average').first().click());
await esc();
await go('menú de la columna', () => page.locator('thead th[draggable]').first().click());
await go('icones de la columna', () => page.getByRole('button', { name: /Posar icones/ }).click());
await go('icones de la classe', () => page.getByRole('button', { name: 'Personalitzar' }).click());
await go('icona nova', () => page.getByRole('button', { name: 'Icona nova' }).click());
await esc(); await esc();
await go('editar activitat', async () => { await page.locator('thead th[draggable]').nth(1).click(); await page.getByRole('button', { name: /Editar configuració/ }).click(); });
await esc();
await go('nota combinada', async () => { await page.locator('thead th[draggable]').nth(3).click(); await page.getByRole('button', { name: /Editar configuració/ }).click(); });
await esc();
await go('activitat nova', () => side(/Nova activitat/));
await esc();
await go('fitxa de l\'alumne', () => page.locator('tbody tr').nth(1).getByRole('button', { name: /^Fitxa de/ }).click());
await esc();
await go('alumnes que necessiten atenció', () => page.getByText(/necessita atenció/).first().click());
await esc();
await go('d\'on surt la nota', () => page.getByRole('button', { name: /D'on surt la nota/ }).first().click());
await go('ajustar la nota d\'una àrea', async () => {
  await page.getByTestId('final-explanation').getByRole('button', { name: /^Matemàtiques/ }).click();
  await page.getByTestId('adjust-grade').getByRole('button', { name: 'AS', exact: true }).click();
});
await page.getByRole('button', { name: 'Desar la nota' }).click();
await go('una nota ajustada', async () => { await page.getByTestId('adjusted-mark').waitFor(); });
await go('passar al GestIB', () => page.getByTestId('open-gestib-transfer').click());
await go('passar al GestIB, una àrea feta', async () => {
  for (let i = 0; i < 7; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(30); }
  await page.getByText(/Ja has passat totes les notes/).waitFor();
});
await esc();
await go('una nota passada que ha canviat', async () => {
  await page.waitForTimeout(600);
  for (const row of [0, 1]) {
    await page.locator('tbody tr').nth(row).locator('td').nth(1).locator('[role=button]').first().click();
    await page.locator('input[aria-label^="Nota numèrica"]').first().fill(row ? '9' : '2');
    await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
  }
  await page.getByTestId('gestib-changes').waitFor();
});
await go('una nota ajustada per revisar', async () => { await page.getByRole('button', { name: 'Revisar-la' }).click(); await page.getByTestId('adjusted-info').waitFor(); });
await esc();
await go('passar al GestIB, amb canvis', async () => { await page.getByTestId('open-gestib-transfer').click(); await page.getByTestId('gestib-changed').waitFor(); });
await esc();
await go('noms en majúscules', async () => {
  await side(/Importar GestIB/);
  await page.getByRole('button', { name: 'Enganxar una llista' }).click();
  await page.locator('#gestib-paste').fill('DE LA TORRE MAS, PROVA');
  await page.getByRole('button', { name: 'Llegir la llista' }).click();
  await page.getByTestId('names-tidied').waitFor();
});
await esc();
await go('passar els noms a minúscules', async () => {
  await side(/Gestió de l'alumnat/);
  await page.getByRole('button', { name: 'Nou alumne' }).click();
  await page.locator('#student-name').fill('PROVA'); await page.locator('#student-surname-1').fill('DE LA TORRE');
  await page.getByRole('button', { name: "Desar l'alumne" }).click();
  await page.getByRole('button', { name: 'Passar-los a minúscules' }).click();
  await page.getByTestId('tidy-names').waitFor();
});
await esc();
for (const [name, re] of [['plànol', /Plànol/], ['diari', /Diari d'aula/], ['assistència', /Assistència/], ['programació', /Horari i programació/], ['equips', /Equips/], ['banc de rúbriques', /Banc de r/], ['eines d\'aula', /Eines d'aula/], ['butlletins', /Butlletins/], ['alumnat', /Gestió de l'alumnat/], ['paperera', /Paperera/], ['importar GestIB', /Importar GestIB/], ['compartir estructura', /Compartir estructura/], ['importar estructura', /Importar estructura/], ['ajustos de la classe', /Ajustos de la classe/], ['sobre Mestral', /Sobre Mestral/], ['suggeriments', /Suggeriments/], ['guia', /Guia/]]) {
  await go(name, () => side(re));
  if (name === 'assistència') { await go('passar llista', () => page.getByRole('button', { name: /Passar llista/ }).first().click()); await page.keyboard.press('Escape'); }
  if (name === 'programació') {
    await go('horari', () => page.getByRole('button', { name: "Posar l'horari" }).click());
    await page.getByTestId('timetable-editor').getByRole('button', { name: 'Afegir', exact: true }).click();
    await page.getByTestId('timetable-slot').first().waitFor();
    await go('horari amb una hora', () => page.getByTestId('timetable-editor').getByRole('button', { name: /^Canviar/ }).click());
    await esc();
    await go('dies no lectius', () => page.getByRole('button', { name: 'Dies no lectius' }).click());
    await esc();
    await go('sessió', async () => { await page.getByTestId('planner-session').first().click(); await page.getByRole('button', { name: 'A mitges' }).click(); await page.getByTestId('session-dialog').getByRole('checkbox').check(); await page.getByLabel('Què queda pendent').fill('x'); });
    await page.getByTestId('session-dialog').getByRole('checkbox').uncheck(); // (si no, no queda res pendent)
    await page.getByRole('button', { name: 'Desar' }).click();
    await go('setmana', () => page.getByRole('button', { name: /ha quedat a mitges/ }).click());
  }
  if (name === 'equips') await go('equips generats', () => page.getByRole('button', { name: /Generar equips/ }).first().click());
  if (name === 'eines d\'aula') { await go('temporitzador', () => page.getByRole('tab', { name: /Temporitzador/ }).click()); await go('sonòmetre', () => page.getByRole('tab', { name: /Sonòmetre/ }).click()); }
  if (name === 'alumnat') await go('alumne nou', () => page.getByRole('button', { name: /Nou alumne/ }).click());
  await esc();
  if (name === 'eines d\'aula') await page.getByRole('button', { name: 'Tancar les eines' }).click().catch(() => {});
  if (/plànol|diari|assistència|programació|guia/.test(name)) await side(/Graella de notes/).catch(() => {});
}
await go('configuració de l\'app', () => page.locator('aside').getByTitle('Ajustos Generals').first().click());
await esc();
await go('canviador de classe', () => page.getByTestId('class-switcher-title').click());
await esc();
await go('per àrea', view(/Per àrea/));
await page.setViewportSize({ width: 390, height: 800 });
await go('mòbil: per activitat', view(/Per activitat/));
await go('mòbil: fitxa', view(/Fitxa/));
await go('mòbil: programació', view(/Horari i programació/));
await go('mòbil: menú', () => page.getByTitle('Obrir menú de navegació').click());
await browser.close();

const order = { critical: 0, serious: 1, moderate: 2, minor: 3 };
const rules = [...found.entries()].sort((a, b) => order[a[1].impact] - order[b[1].impact] || b[1].nodes.size - a[1].nodes.size);
let serious = 0;
console.log(`\nMode ${THEME}: ${rules.length} regles incomplertes`);
for (const [id, r] of rules) {
  if (order[r.impact] <= 1) serious += r.nodes.size;
  console.log(`\n[${r.impact}] ${id} — ${r.help} (${r.nodes.size} elements)`);
  for (const [html, where] of [...r.nodes].slice(0, process.env.A11Y_LIST ? 1000 : 6)) console.log(`   ${where}: ${html}`);
}
if (failed.length) console.log(`\nPantalles que no s'han pogut obrir:\n  ${failed.join('\n  ')}`);
console.log(`\n${serious} elements amb incompliments greus.`);
process.exit(serious > 0 || failed.length > 0 ? 1 : 0);
