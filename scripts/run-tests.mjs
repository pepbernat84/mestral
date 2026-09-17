/**
 * scripts/run-tests.mjs
 *
 * Executa la suite de proves. Sense dependències: fa servir el compilador de
 * TypeScript que ja hi ha al projecte i l'executor de proves integrat de Node
 * (`node --test`, estable des de Node 20).
 *
 *   npm test
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT_DIR = '.tests-build';

const run = (...args) =>
  execFileSync(process.execPath, args, { stdio: 'inherit' });

console.log('1. Compilant les proves...');
run('node_modules/typescript/bin/tsc', '-p', 'tsconfig.test.json');

// El package.json de l'arrel declara "type": "module", així que Node tractaria
// els .js generats com a mòduls ESM. Les proves es compilen a CommonJS, i aquest
// marcador ho aclareix només per a aquest directori.
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(`${OUT_DIR}/package.json`, JSON.stringify({ type: 'commonjs' }, null, 2) + '\n');

console.log('2. Executant les proves...');
run('--test', `${OUT_DIR}/tests/**/*.test.js`);
