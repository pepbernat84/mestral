/**
 * scripts/copy-pdfjs.mjs
 *
 * Copia pdf.js (lector de PDF de Mozilla) a public/vendor/pdfjs perquè es
 * publiqui com a fitxers a part. Només es carrega quan el docent importa les
 * fotos del GestIB: si anés dins l'HTML (vite-plugin-singlefile), la pàgina
 * pesaria el doble per a tothom.
 *
 * S'executa sol abans de `npm run build` i `npm run dev` (prebuild/predev).
 */

import { mkdirSync, copyFileSync, readFileSync } from 'node:fs';

const SRC = 'node_modules/pdfjs-dist';
const OUT = 'public/vendor/pdfjs';
mkdirSync(OUT, { recursive: true });
// Versió «legacy»: la normal fa servir JavaScript tan nou que els iPad i
// navegadors de fa pocs anys no el tenen.
// Es publiquen amb extensió .js: és el mateix mòdul, però .mjs no el reconeixen
// tots els servidors (nginx antic) ni la vista web de l'app d'iOS, i sense el
// tipus JavaScript el navegador no el carrega.
const FILES = {
  'legacy/build/pdf.min.mjs': 'pdf.min.js',
  'legacy/build/pdf.worker.min.mjs': 'pdf.worker.min.js',
  LICENSE: 'LICENSE',
};
for (const [from, to] of Object.entries(FILES)) {
  copyFileSync(`${SRC}/${from}`, `${OUT}/${to}`);
}
const { version } = JSON.parse(readFileSync(`${SRC}/package.json`, 'utf8'));
console.log(`pdf.js ${version} copiat a ${OUT}`);
