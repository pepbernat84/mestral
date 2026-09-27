/**
 * scripts/ios-version.mjs
 *
 * Posa a l'app d'iOS la mateixa versió que la web (package.json) i un número
 * de compilació nou (data i hora), que App Store Connect exigeix que sempre creixi.
 *
 *   npm run ios   (ja el crida)
 */

import { readFileSync, writeFileSync } from 'node:fs';

const PBXPROJ = 'ios/App/App.xcodeproj/project.pbxproj';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const now = new Date();
const pad = n => String(n).padStart(2, '0');
// AAAAMMDDHHmm: sempre creix i cap dins els límits d'App Store Connect
const build = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}`;

let project = readFileSync(PBXPROJ, 'utf8');
project = project
  .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`)
  .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${build};`);
writeFileSync(PBXPROJ, project);
console.log(`App d'iOS: versió ${version} (compilació ${build})`);
