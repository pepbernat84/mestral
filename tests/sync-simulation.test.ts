/**
 * tests/sync-simulation.test.ts
 *
 * Simulació de la sincronització d'una classe entre diversos dispositius i docents,
 * amb operacions a l'atzar (auditoria de novembre de 2026).
 *
 * Cada dispositiu edita la classe (notes, alumnat, activitats, configuració), es
 * queda sense connexió, sincronitza quan pot, i de vegades la pujada li falla a
 * mitges. La simulació fa servir el mateix nucli que l'app (class-merge.ts) i
 * comprova dues coses, en milers d'històries diferents:
 *
 *   1. CONVERGÈNCIA: quan tots han sincronitzat, tots veuen exactament el mateix,
 *      i és el que hi ha a Drive.
 *   2. CAP PÈRDUA EN SILENCI: tot canvi que no ha arribat al resultat final, o bé
 *      el va substituir algú que ja l'havia vist, o bé és al registre de
 *      conflictes d'algun dispositiu (on es pot recuperar).
 *
 * També amb els rellotges dels ordinadors mal posats (hores d'avanç o de retard).
 */
import { check } from './helpers';
import { ClassConflict, ClassState, mergeClass } from '../src/services/gdrive/class-merge';
import { entityTime } from '../src/services/gdrive/merge-entities';
import { stableStringify } from '../src/services/gdrive/stable-json';

// ---------------------------------------------------------------- atzar reproduïble
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const iso = (ms: number) => new Date(ms).toISOString();

interface Device {
  name: string;
  local: ClassState;
  lastSyncedAt?: string;
  base: ClassState | null;
  baseStamp?: string;
  /** Desviació del rellotge d'aquest ordinador (ms). */
  offset: number;
  conflicts: ClassConflict[];
}

interface Edit { entity: string; field: string; value: unknown; prev: unknown; device: string }

interface Options {
  devices: number;
  steps: number;
  /** Desviació màxima dels rellotges (ms). */
  skewMs: number;
  /** Probabilitat que un dispositiu perdi la referència de la darrera sincronització. */
  loseBase: number;
}

const START = Date.parse('2026-11-01T08:00:00.000Z');

function initialState(): ClassState {
  const at = iso(START - 86_400_000);
  const meta = { createdAt: at, updatedAt: at, isDeleted: false };
  return {
    group: { id: 'g', name: '5è', academicYear: '2026-2027', ...meta } as any,
    students: ['s1', 's2', 's3'].map(id => ({ id, groupId: 'g', name: id, firstSurname: 'X', fullName: id, notes: '', reportComment: '', ...meta })) as any,
    activities: ['a1', 'a2'].map(id => ({ id, groupId: 'g', title: id, date: '2026-10-10', term: 'T1', weight: 1, evaluationType: 'NUMERIC', ...meta })) as any,
    grades: [],
  };
}

/** Una història sencera. Retorna què ha fallat (buit si tot ha anat bé). */
function simulate(seed: number, opt: Options): { problems: string[]; edits: number; conflicts: number } {
  const rand = rng(seed);
  const pick = <T>(list: T[]): T => list[Math.floor(rand() * list.length)];
  let now = START;
  let counter = 0;
  const drive: { file: ClassState | null } = { file: null };
  const edits: Edit[] = [];

  const devices: Device[] = Array.from({ length: opt.devices }, (_, i) => ({
    name: `D${i + 1}`,
    local: initialState(),
    base: null,
    offset: Math.round((rand() * 2 - 1) * opt.skewMs),
    conflicts: [],
  }));
  const clock = (d: Device) => now + d.offset;

  /** Desar un canvi com ho fa l'app: data d'ara, però mai anterior a la versió que es canvia. */
  const stamp = (d: Device, entity: { updatedAt: string }) => { entity.updatedAt = iso(Math.max(clock(d), entityTime(entity) + 1)); };

  const editField = (d: Device, kind: 'students' | 'activities' | 'grades' | 'group', id: string, field: string) => {
    const entity: any = kind === 'group' ? d.local.group : (d.local[kind] as any[]).find(x => x.id === id);
    if (!entity) return;
    const value = field === 'weight' ? ++counter : field === 'value' ? { type: 'NUMERIC', score: ++counter } : `v${++counter}`;
    edits.push({ entity: id, field, value, prev: clone(entity[field] ?? null), device: d.name });
    entity[field] = value;
    stamp(d, entity);
  };

  const setGrade = (d: Device, legacyId: boolean) => {
    const s = pick(d.local.students).id;
    const a = pick(d.local.activities).id;
    const existing: any = d.local.grades.find(g => g.studentId === s && g.activityId === a);
    if (existing) return editField(d, 'grades', existing.id, rand() < 0.7 ? 'value' : 'feedback');
    // Les notes noves tenen un identificador per cel·la; les antigues en duien un a l'atzar
    const id = legacyId ? `legacy-${++counter}` : `${s}__${a}`;
    const value = { type: 'NUMERIC', score: ++counter };
    const at = iso(clock(d));
    d.local.grades.push({ id, groupId: 'g', studentId: s, activityId: a, value, createdAt: at, updatedAt: at, isDeleted: false } as any);
    edits.push({ entity: id, field: 'value', value, prev: null, device: d.name });
  };

  const addStudent = (d: Device) => {
    const id = `s-new-${++counter}`;
    const at = iso(clock(d));
    d.local.students.push({ id, groupId: 'g', name: id, firstSurname: 'N', fullName: id, notes: '', reportComment: '', createdAt: at, updatedAt: at, isDeleted: false } as any);
  };

  const sync = (d: Device, uploadFails: boolean) => {
    const base = d.base && d.baseStamp === d.lastSyncedAt ? d.base : null;
    const result = mergeClass(clone(d.local), drive.file ? clone(drive.file) : null, d.lastSyncedAt, base ? clone(base) : null);
    d.conflicts.push(...result.conflicts);
    d.local = clone(result.state);
    if (uploadFails) return; // el que ha baixat ja és en local, però no s'ha pujat res ni es dona per sincronitzat
    if (result.differsFromRemote) drive.file = clone(result.state);
    d.lastSyncedAt = iso(clock(d));
    d.base = clone(result.state);
    d.baseStamp = d.lastSyncedAt;
  };

  for (let step = 0; step < opt.steps; step++) {
    now += 1 + Math.floor(rand() * 4000);
    const d = pick(devices);
    const r = rand();
    if (r < 0.30) setGrade(d, rand() < 0.1);
    else if (r < 0.42) editField(d, 'students', pick(d.local.students).id, pick(['notes', 'reportComment', 'name']));
    else if (r < 0.50) editField(d, 'activities', pick(d.local.activities).id, pick(['title', 'weight', 'description']));
    else if (r < 0.56) editField(d, 'group', 'g', pick(['name', 'schoolName', 'reportHeader']));
    else if (r < 0.59) addStudent(d);
    else if (r < 0.62) { // esborrar (marcar) un alumne
      const s: any = pick(d.local.students);
      s.isDeleted = true; stamp(d, s);
    } else if (r < 0.62 + opt.loseBase) d.base = null;
    else sync(d, rand() < 0.15);
  }

  // Tothom recupera la connexió i sincronitza fins que ja no canvia res
  let stable = false;
  for (let round = 0; round < 6 && !stable; round++) {
    const before = stableStringify([drive.file, devices.map(x => x.local)]);
    for (const d of devices) { now += 1000; sync(d, false); }
    stable = stableStringify([drive.file, devices.map(x => x.local)]) === before;
  }

  const problems: string[] = [];
  if (!stable) problems.push('no s\'estabilitza: cada sincronització torna a canviar alguna cosa');
  const canonical = (s: ClassState | null) => s && stableStringify({
    group: s.group,
    students: [...s.students].sort((a, b) => a.id.localeCompare(b.id)),
    activities: [...s.activities].sort((a, b) => a.id.localeCompare(b.id)),
    grades: [...s.grades].sort((a, b) => a.id.localeCompare(b.id)),
  });
  for (const d of devices) {
    if (canonical(d.local) !== canonical(drive.file)) problems.push(`${d.name} no veu el mateix que Drive`);
  }

  // Cap pèrdua en silenci
  if (drive.file) {
    const final = new Map<string, any>([['g', drive.file.group], ...[...drive.file.students, ...drive.file.activities, ...drive.file.grades].map(e => [e.id, e] as [string, any])]);
    const same = (a: unknown, b: unknown) => stableStringify(a ?? null) === stableStringify(b ?? null);
    const logged = devices.flatMap(d => d.conflicts);
    for (const e of edits) {
      const entity = final.get(e.entity);
      if (entity && same(entity[e.field], e.value)) continue;                                          // ha arribat
      if (edits.some(x => x !== e && x.entity === e.entity && x.field === e.field && same(x.prev, e.value))) continue; // substituït per qui ja l'havia vist
      if (logged.some(c => (c.discarded as any).id === e.entity && same((c.discarded as any)[e.field], e.value))) continue; // al registre de conflictes
      // Una nota antiga que sobrava a la cel·la: és al registre amb el seu identificador
      if (logged.some(c => c.entityType === 'grade' && c.entityId === e.entity)) continue;
      problems.push(`canvi perdut en silenci: ${e.device} · ${e.entity}.${e.field}`);
    }
  }
  return { problems, edits: edits.length, conflicts: devices.reduce((n, d) => n + d.conflicts.length, 0) };
}

function campaign(name: string, seeds: number, opt: Options, onlyConvergence = false) {
  let failures = 0;
  let firstProblem = '';
  let edits = 0;
  let conflicts = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const r = simulate(seed, opt);
    edits += r.edits; conflicts += r.conflicts;
    const problems = onlyConvergence ? r.problems.filter(p => !p.startsWith('canvi perdut')) : r.problems;
    if (problems.length > 0) {
      failures++;
      if (!firstProblem) firstProblem = `llavor ${seed}: ${problems.slice(0, 3).join(' · ')}`;
    }
  }
  check(`${name} (${seeds} històries, ${edits} canvis, ${conflicts} conflictes anotats)`, failures === 0, `${failures} històries amb problemes; ${firstProblem}`);
}

const HOUR = 3_600_000;
campaign('simulació: dos dispositius, rellotges bé', 400, { devices: 2, steps: 60, skewMs: 0, loseBase: 0 });
campaign('simulació: tres dispositius, rellotges bé', 400, { devices: 3, steps: 90, skewMs: 0, loseBase: 0 });
campaign('simulació: quatre dispositius amb rellotges fins a 3 hores mal posats', 400, { devices: 4, steps: 120, skewMs: 3 * HOUR, loseBase: 0 });
campaign('simulació: rellotges fins a 2 dies mal posats', 200, { devices: 3, steps: 90, skewMs: 48 * HOUR, loseBase: 0 });
// Sense la referència de la darrera sincronització (dispositiu nou, dades del navegador
// netejades a mitges): no es pot saber qui ha canviat què, però tots han d'acabar igual
campaign('simulació: perdent la referència de la darrera sincronització, tots acaben igual', 300, { devices: 3, steps: 90, skewMs: 3 * HOUR, loseBase: 0.05 }, true);
