/**
 * scripts/info-captures.mjs
 *
 * Refà les captures de la pàgina d'informació (public/img/info-*.png) amb la classe
 * de demostració, perquè mostrin l'app tal com és ara.
 *
 *   npm run build && npx vite preview --port 4401 &
 *   node scripts/info-captures.mjs [http://localhost:4401/] [carpeta de sortida]
 *
 * Després convé reduir-ne el pes (p. ex. `convert x.png -colors 256 x.png`).
 */
import { chromium } from 'playwright';

const APP = process.argv[2] ?? 'http://localhost:4401/';
const OUT = process.argv[3] ?? 'public/img';
const browser = await chromium.launch();

async function open(viewport, deviceScaleFactor = 1) {
  const page = await (await browser.newContext({ viewport, deviceScaleFactor, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage();
  await page.goto(APP);
  await page.getByText('Continuar en mode local / fora de línia').click();
  await page.getByText(/Carregar la classe de demostració/).first().click();
  await page.locator('tbody tr').first().waitFor();
  // Sense avisos flotants a la foto
  await page.addStyleTag({ content: '[role="status"],[aria-live="polite"].fixed,.toast-region{display:none!important}' });
  await page.waitForTimeout(7000);
  return page;
}
const reports = async page => {
  await page.locator('aside').getByRole('button', { name: /Butlletins/ }).first().click();
  await page.locator('.report-sheet').first().waitFor();
  await page.waitForTimeout(400);
};

// 1. La graella, a l'ordinador
let page = await open({ width: 1440, height: 860 });
await page.screenshot({ path: `${OUT}/info-graella.png` });

// 2. El butlletí, a l'ordinador (la finestra sencera)
await page.setViewportSize({ width: 1056, height: 861 });
await reports(page);
await page.locator('.print-report > div').first().screenshot({ path: `${OUT}/info-butlleti.png` });
await page.context().close();

// 3. La fitxa d'un alumne, al mòbil
page = await open({ width: 390, height: 780 }, 2);
await page.locator('button[aria-haspopup="menu"]').filter({ hasText: 'Vista:' }).first().click();
await page.getByRole('menuitemradio', { name: /Fitxa/ }).first().click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/info-mobil-notes.png` });

// 4. El butlletí, al mòbil (el full, retallat)
await page.getByTitle('Obrir menú de navegació').click();
await reports(page);
// (prou alt perquè el tros del full que es retalla sigui tot dins la finestra, i el ratolí fora)
await page.setViewportSize({ width: 390, height: 1300 });
await page.mouse.move(0, 0);
await page.waitForTimeout(300);
const sheet = await page.locator('.report-sheet').first().boundingBox();
await page.screenshot({ path: `${OUT}/info-mobil-butlleti.png`, clip: { x: sheet.x, y: sheet.y, width: Math.min(310, sheet.width), height: 680 } });

await browser.close();
console.log('Captures desades a', OUT);
