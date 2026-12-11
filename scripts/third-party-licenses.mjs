/**
 * scripts/third-party-licenses.mjs
 *
 * Genera public/llicencies-tercers.txt: la llicència de cada llibreria que va
 * dins de Mestral (les dependències de producció i les seves, recursivament).
 *
 * Mestral és AGPL-3.0, però inclou codi d'altres projectes lliures (React, Zod,
 * pdf.js, la font Inter…) amb les seves llicències (MIT, Apache-2.0, MPL-2.0,
 * OFL-1.1…), que demanen que el seu avís de copyright acompanyi el programa.
 * S'executa a cada compilació (prebuild), així que sempre està al dia.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'public', 'llicencies-tercers.txt');
const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

function findPackageDir(name, fromDir) {
  let dir = fromDir;
  while (true) {
    const candidate = path.join(dir, 'node_modules', name, 'package.json');
    if (fs.existsSync(candidate)) return path.dirname(candidate);
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

const seen = new Map();
function visit(name, fromDir) {
  const dir = findPackageDir(name, fromDir);
  if (!dir || seen.has(dir)) return;
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  seen.set(dir, pkg);
  for (const dep of Object.keys(pkg.dependencies ?? {})) visit(dep, dir);
}
for (const dep of Object.keys(rootPkg.dependencies ?? {})) visit(dep, ROOT);

const licenseFiles = dir => fs.readdirSync(dir)
  .filter(f => /^(licen[cs]e|copying|notice)(\.|$|-)/i.test(f) && fs.statSync(path.join(dir, f)).isFile())
  .sort();

const entries = [...seen.entries()]
  .map(([dir, pkg]) => ({ dir, pkg, license: typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? (pkg.licenses ?? []).map(l => l.type).join(' OR ') ?? '?' }))
  .sort((a, b) => a.pkg.name.localeCompare(b.pkg.name));

const lines = [
  'Mestral · Quadern docent',
  `Copyright (C) 2026 Josep Bernat Sánchez Moner`,
  '',
  'Mestral és programari lliure sota la llicència GNU Affero General Public License,',
  'versió 3 o (a la vostra elecció) qualsevol versió posterior (AGPL-3.0-or-later).',
  'Text complet: https://www.gnu.org/licenses/agpl-3.0.html',
  '',
  'Mestral inclou les llibreries lliures següents, cadascuna amb la seva llicència.',
  '',
  ...entries.map(e => `  - ${e.pkg.name} ${e.pkg.version} — ${e.license}`),
  '',
];
for (const e of entries) {
  lines.push('='.repeat(78), `${e.pkg.name} ${e.pkg.version} — ${e.license}`, e.pkg.homepage ? `${e.pkg.homepage}` : '', '='.repeat(78), '');
  const files = licenseFiles(e.dir);
  if (files.length === 0) lines.push(`(Sense fitxer de llicència al paquet: ${e.license}.)`, '');
  for (const f of files) lines.push(fs.readFileSync(path.join(e.dir, f), 'utf8').replace(/\r\n/g, '\n').trimEnd(), '');
}
fs.writeFileSync(OUT, lines.join('\n'));
console.log(`[llicències] ${entries.length} llibreries → ${path.relative(ROOT, OUT)}`);
