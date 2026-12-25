/**
 * tests/auto-deploy.test.ts
 *
 * La publicació automàtica del Mac mini (scripts/mac-mini/auto-deploy.sh), amb un
 * repositori de mentida i uns `docker` i `curl` que fan el que diu cada prova.
 * El que importa: que una versió bona no quedi apuntada com a dolenta per culpa
 * d'una altra cosa (Docker aturat, sense xarxa), perquè ja no es publicaria mai.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, assert } from './helpers';

const SCRIPT = path.resolve(__dirname, '..', '..', 'scripts', 'mac-mini', 'auto-deploy.sh');
const skip = process.platform === 'win32';

interface World { dir: string; repo: string; state: string; bin: string; target: string; before: string; run: (env?: Record<string, string>) => string; head: () => string; bad: () => string }

function world(): World {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mestral-ad-'));
  const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const origin = path.join(dir, 'origin'), repo = path.join(dir, 'repo'), bin = path.join(dir, 'bin'), state = path.join(dir, 'state');
  fs.mkdirSync(path.join(origin, 'public'), { recursive: true });
  fs.mkdirSync(bin);
  git(origin, 'init', '-q', '-b', 'main');
  git(origin, 'config', 'user.email', 'prova@exemple.test'); git(origin, 'config', 'user.name', 'Prova');
  git(origin, 'config', 'commit.gpgsign', 'false');
  const release = (n: number) => {
    fs.writeFileSync(path.join(origin, 'public', 'sw.js'), `const CACHE_NAME = 'mestral-v${n}';\n`);
    fs.writeFileSync(path.join(origin, 'Caddyfile'), 'mestral.online\n');
    git(origin, 'add', '-A'); git(origin, 'commit', '-q', '-m', `v${n}`);
    return git(origin, 'rev-parse', 'HEAD');
  };
  const before = release(1);
  execFileSync('git', ['clone', '-q', origin, repo]);
  const target = release(2);
  git(origin, 'branch', 'desplegable');
  // docker: DOCKER_DOWN (no hi és), BUILD_FAILS (no construeix); «up» publica el que hi ha al projecte
  fs.writeFileSync(path.join(bin, 'docker'), `#!/bin/bash
[ "$1" = info ] && { [ -z "$DOCKER_DOWN" ]; exit $?; }
[ "$2" = build ] && { [ -z "$BUILD_FAILS" ]; exit $?; }
[ "$2" = up ] && cp public/sw.js "${dir}/served.js"
exit 0
`);
  // curl: SITE_DOWN (no respon mai), BROKEN_FROM (la versió que no va bé)
  fs.writeFileSync(path.join(bin, 'curl'), `#!/bin/bash
[ -n "$SITE_DOWN" ] && exit 7
case "$*" in
  *sw.js*) [ -n "$BROKEN" ] && grep -q "$BROKEN" "${dir}/served.js" && exit 22; cat "${dir}/served.js" ;;
esac
exit 0
`);
  fs.chmodSync(path.join(bin, 'docker'), 0o755); fs.chmodSync(path.join(bin, 'curl'), 0o755);
  fs.copyFileSync(path.join(repo, 'public', 'sw.js'), path.join(dir, 'served.js'));
  return {
    dir, repo, state, bin, target, before,
    run: (env = {}) => spawnSync('/bin/bash', [SCRIPT], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, MESTRAL_REPO: repo, MESTRAL_STATE_DIR: state, MESTRAL_URL: 'http://web.test', MESTRAL_HEALTH_TRIES: '1', MESTRAL_HEALTH_WAIT: '0', ...env },
    }).stdout,
    head: () => git(repo, 'rev-parse', 'HEAD'),
    bad: () => (fs.existsSync(path.join(state, 'versions-dolentes.txt')) ? fs.readFileSync(path.join(state, 'versions-dolentes.txt'), 'utf8').trim() : ''),
  };
}
const served = (w: World) => fs.readFileSync(path.join(w.dir, 'served.js'), 'utf8').match(/v\d+/)![0];
const scenario = (name: string, fn: (w: World) => void) => test(name, () => {
  if (skip) return;
  const w = world();
  try { fn(w); } finally { fs.rmSync(w.dir, { recursive: true, force: true }); }
});

scenario('publica la versió nova i no la torna a publicar', w => {
  assert.match(w.run(), /Publicat/);
  assert.equal(w.head(), w.target);
  assert.equal(served(w), 'v2');
  assert.match(w.run(), /Res de nou/);
});

scenario('si la versió nova no respon bé, torna a l\'anterior i l\'apunta com a dolenta', w => {
  assert.match(w.run({ BROKEN: 'v2' }), /Recuperat/);
  assert.equal(w.head(), w.before);
  assert.equal(served(w), 'v1');
  assert.equal(w.bad(), w.target);
  assert.match(w.run(), /ja va fallar/);
});

scenario('amb Docker aturat no toca res, i es torna a provar', w => {
  assert.match(w.run({ DOCKER_DOWN: '1' }), /no està en marxa/);
  assert.equal(w.head(), w.before);
  assert.equal(w.bad(), '');
  assert.match(w.run(), /Publicat/);
});

scenario('si no es pot construir, la web continua igual; tres nits seguides i es deixa estar', w => {
  assert.match(w.run({ BUILD_FAILS: '1' }), /es tornarà a provar/);
  assert.equal(w.head(), w.before);
  assert.equal(served(w), 'v1');
  assert.equal(w.bad(), '');
  w.run({ BUILD_FAILS: '1' });
  assert.match(w.run({ BUILD_FAILS: '1' }), /tres nits/);
  assert.equal(w.bad(), w.target);
});

scenario('si la web ja no responia abans, la culpa no és de la versió', w => {
  assert.match(w.run({ SITE_DOWN: '1' }), /ja no responia/);
  assert.equal(w.bad(), '');
});

scenario('una publicació tallada a mitges no atura les següents', w => {
  const lock = path.join(w.state, 'lock');
  fs.mkdirSync(lock, { recursive: true });
  assert.match(w.run(), /Ja hi ha una publicació en marxa/, 'si és recent, s\'espera');
  const old = new Date(Date.now() - 5 * 3600_000);
  fs.utimesSync(lock, old, old);
  assert.match(w.run(), /Publicat/);
  assert.equal(fs.existsSync(lock), false);
});
