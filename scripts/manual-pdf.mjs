/**
 * scripts/manual-pdf.mjs
 *
 * Genera public/Manual_Instruccions_Mestral.pdf a partir de la versió web del
 * manual (public/manual-docent-mestral.html). El manual s'edita NOMÉS a l'HTML;
 * després:
 *
 *   node scripts/manual-pdf.mjs
 *
 * Avisa si alguna pàgina ja no cap en un full A4 (el text s'ha allargat massa).
 */
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { statSync } from 'node:fs';

const SOURCE = resolve('public/manual-docent-mestral.html');
const TARGET = resolve('public/Manual_Instruccions_Mestral.pdf');

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(SOURCE).href);
  await page.emulateMedia({ media: 'print' });
  // Cada «page-container» ha de cabre en un full (A4 menys els marges de @page: 267 mm)
  const tooTall = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;height:267mm;visibility:hidden';
    document.body.appendChild(probe);
    const max = probe.getBoundingClientRect().height;
    probe.remove();
    return [...document.querySelectorAll('.page-container')]
      .map((el, i) => ({ page: i + 1, over: Math.round(el.getBoundingClientRect().height - max) }))
      .filter(x => x.over > 1);
  });
  const sheets = await page.locator('.page-container').count();
  await page.pdf({ path: TARGET, format: 'A4', printBackground: true, preferCSSPageSize: true });
  console.log(`Manual: ${sheets} pàgines, ${Math.round(statSync(TARGET).size / 1024)} KB → ${TARGET}`);
  if (tooTall.length > 0) {
    console.error(`ATENCIÓ: no caben en un full: ${tooTall.map(x => `pàgina ${x.page} (+${x.over}px)`).join(', ')}`);
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
