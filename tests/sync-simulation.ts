/**
 * tests/sync-simulation.ts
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
 * Les campanyes són a sync-simulation.test.ts i erase-simulation.test.ts (dos
 * fitxers perquè s'executin alhora).
 *
 * També amb els rellotges dels ordinadors mal posats (hores d'avanç o de retard).
 */
import { check } from './helpers';
import { ClassConflict, ClassState, mergeClass } from '../src/services/gdrive/class-merge';
import { entityTime } from '../src/services/gdrive/merge-entities';
import { stableStringify } from '../src/services/gdrive/stable-json';
import { eraseFromClass } from '../src/services/safety/erase-student';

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
  /** També reunions amb famílies i observacions per trimestre (col·leccions dins l'alumne). */
  nested?: boolean;
  /** Tots els dispositius ja havien sincronitzat una vegada (tenen la referència). */
  startSynced?: boolean;
  /** Fusió que fa servir el darrer dispositiu (per provar-hi una versió antiga). */
  oldMerge?: typeof mergeClass;
  /** Probabilitat (per pas) de posar o treure una icona o un adjunt en una cel·la. */
  cellExtras?: number;
  /** Proporció d'operacions que escriuen a l'horari o a la programació. */
  planner?: number;
  /** Probabilitat (per pas) d'esborrar definitivament un alumne. */
  erase?: number;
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
  const meetings: { student: string; id: string }[] = [];
  const erased = new Set<string>();
  /** Icones i adjunts posats i que ningú no ha tret: han de ser al final. */
  const planned: string[] = [];
  const extras = new Map<string, { grade: string; cell: string; kind: 'icons' | 'attachments' }>();
  /** De quin alumne és cada nota (les antigues no ho diuen a l'identificador). */
  const studentOf = new Map<string, string>();

  const devices: Device[] = Array.from({ length: opt.devices }, (_, i) => ({
    name: `D${i + 1}`,
    local: initialState(),
    base: null,
    offset: Math.round((rand() * 2 - 1) * opt.skewMs),
    conflicts: [],
  }));
  if (opt.startSynced) {
    drive.file = initialState();
    for (const d of devices) { d.base = initialState(); d.lastSyncedAt = d.baseStamp = iso(START - 3_600_000); }
  }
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
    studentOf.set(id, s);
    d.local.grades.push({ id, groupId: 'g', studentId: s, activityId: a, value, createdAt: at, updatedAt: at, isDeleted: false } as any);
    edits.push({ entity: id, field: 'value', value, prev: null, device: d.name });
  };

  /** Una reunió nova amb la família, o l'observació d'un trimestre (cap dels dos trepitja els altres). */
  const editNested = (d: Device) => {
    const s: any = pick(d.local.students);
    if (rand() < 0.5) {
      const id = `m${++counter}`;
      s.familyMeetings = [...(s.familyMeetings ?? []), { id, date: '2026-11-05', summary: id }];
      meetings.push({ student: s.id, id });
    } else {
      s.reportComments = { ...(s.reportComments ?? {}), [pick(['T1', 'T2', 'T3'])]: `obs${++counter}` };
    }
    stamp(d, s);
  };

  /** Una icona o un adjunt en una cel·la, com ho fa l'app (la cel·la pot no tenir nota). */
  const editCellExtras = (d: Device) => {
    const st = pick(d.local.students).id;
    const a = pick(d.local.activities).id;
    let g: any = d.local.grades.find(x => x.studentId === st && x.activityId === a);
    if (!g) {
      const at = iso(clock(d));
      g = { id: `${st}__${a}`, groupId: 'g', studentId: st, activityId: a, value: null, createdAt: at, updatedAt: at, isDeleted: false };
      studentOf.set(g.id, st);
      d.local.grades.push(g);
    }
    const kind = rand() < 0.5 ? 'icons' : 'attachments';
    const have: string[] = kind === 'icons' ? Object.keys(g.icons ?? {}) : (g.attachments ?? []).map((x: any) => x.id);
    if (have.length > 0 && rand() < 0.35) {
      const gone = pick(have);
      extras.delete(gone);
      if (kind === 'icons') { const { [gone]: _, ...rest } = g.icons; if (Object.keys(rest).length) g.icons = rest; else delete g.icons; }
      else { const rest = g.attachments.filter((x: any) => x.id !== gone); if (rest.length) g.attachments = rest; else delete g.attachments; }
    } else {
      const id = `x${++counter}`;
      extras.set(id, { grade: g.id, cell: `${st}__${a}`, kind });
      if (kind === 'icons') g.icons = { ...(g.icons ?? {}), [id]: true };
      else g.attachments = [...(g.attachments ?? []), { id, name: id, mime: 'application/pdf', size: 1, addedAt: iso(clock(d)) }];
    }
    stamp(d, g);
  };

  /** Escriure en una sessió buida de la programació, o afegir una hora a l'horari. */
  const editPlanner = (d: Device) => {
    const g: any = d.local.group;
    const id = `p${++counter}`;
    planned.push(id);
    if (rand() < 0.7) g.sessionPlans = { ...(g.sessionPlans ?? {}), [`2026-10-10|${id}`]: { text: id, start: '09:00', end: '10:00' } };
    else g.timetable = [...(g.timetable ?? []), { id, day: 1, start: '09:00', end: '10:00' }];
    stamp(d, g);
  };

  const addStudent = (d: Device) => {
    const id = `s-new-${++counter}`;
    const at = iso(clock(d));
    d.local.students.push({ id, groupId: 'g', name: id, firstSurname: 'N', fullName: id, notes: '', reportComment: '', createdAt: at, updatedAt: at, isDeleted: false } as any);
  };

  /** «Esborrar definitivament», com ho fa l'app (erase-student-service.ts). */
  const eraseStudent = (d: Device) => {
    const id = pick(d.local.students).id;
    erased.add(id);
    const ids = new Set([id]);
    d.local = eraseFromClass(d.local, ids, iso(clock(d)));
    if (d.base) d.base = eraseFromClass(d.base, ids);
    d.conflicts = d.conflicts.filter(c => c.entityId !== id && (c.discarded as any).studentId !== id);
  };

  const sync = (d: Device, uploadFails: boolean) => {
    const base = d.base && d.baseStamp === d.lastSyncedAt ? d.base : null;
    const isOld = !!opt.oldMerge && d === devices[devices.length - 1];
    const result = (isOld ? opt.oldMerge! : mergeClass)(clone(d.local), drive.file ? clone(drive.file) : null, d.lastSyncedAt, base ? clone(base) : null);
    d.conflicts.push(...result.conflicts);
    d.local = clone(result.state);
    if (uploadFails) {
      // El que ha baixat ja és en local, però no s'ha pujat res ni es dona per
      // sincronitzat. Com fa l'app (pas 5b de syncGroup): la referència passa a ser
      // el que s'ha llegit de Drive, que és on local i Drive coincideixen ara.
      if (drive.file && base) { d.base = clone(drive.file); d.baseStamp = d.lastSyncedAt; }
      return;
    }
    if (result.differsFromRemote) drive.file = clone(result.state);
    d.lastSyncedAt = iso(clock(d));
    d.base = clone(result.state);
    d.baseStamp = d.lastSyncedAt;
  };

  for (let step = 0; step < opt.steps; step++) {
    now += 1 + Math.floor(rand() * 4000);
    const d = pick(devices);
    if (opt.erase && rand() < opt.erase) { eraseStudent(opt.oldMerge ? devices[0] : d); continue; }
    const r = rand();
    if (opt.planner && rand() < opt.planner) { editPlanner(d); continue; }
    if (opt.cellExtras && rand() < opt.cellExtras) { editCellExtras(d); continue; }
    if (opt.nested && r < 0.25) editNested(d);
    else if (r < 0.30) setGrade(d, rand() < 0.1);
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
      if (erased.has(e.entity) || erased.has(studentOf.get(e.entity) ?? '')) continue; // s'havia de perdre
      const entity = final.get(e.entity);
      if (entity && same(entity[e.field], e.value)) continue;                                          // ha arribat
      if (edits.some(x => x !== e && x.entity === e.entity && x.field === e.field && same(x.prev, e.value))) continue; // substituït per qui ja l'havia vist
      if (logged.some(c => (c.discarded as any).id === e.entity && same((c.discarded as any)[e.field], e.value))) continue; // al registre de conflictes
      // Una nota antiga que sobrava a la cel·la: és al registre amb el seu identificador
      if (logged.some(c => c.entityType === 'grade' && c.entityId === e.entity)) continue;
      problems.push(`canvi perdut en silenci: ${e.device} · ${e.entity}.${e.field}`);
    }
  }
  // Cap reunió apuntada desapareix: ningú n'esborra, i dues d'apuntades alhora s'han de sumar
  if (drive.file && meetings.length > 0) {
    for (const m of meetings) {
      if (erased.has(m.student)) continue;
      const student: any = drive.file.students.find(x => x.id === m.student);
      if (!student?.familyMeetings?.some((x: any) => x.id === m.id)) problems.push(`reunió perduda: ${m.student} · ${m.id}`);
    }
  }
  // Cap icona ni adjunt posat (i no tret per ningú) es perd
  if (drive.file) {
    for (const [id, x] of extras) {
      if (erased.has(studentOf.get(x.grade) ?? '')) continue;
      // (per cel·la: una nota duplicada pot haver quedat amb l'identificador de l'altra)
      const g = drive.file.grades.find((y: any) => `${y.studentId}__${y.activityId}` === x.cell);
      const there = x.kind === 'icons' ? !!(g as any)?.icons?.[id] : !!(g as any)?.attachments?.some((y: any) => y.id === id);
      if (there) continue;
      // (o és al registre de conflictes d'algun dispositiu, on es pot recuperar)
      const has = (e: any) => (x.kind === 'icons' ? !!e?.icons?.[id] : !!e?.attachments?.some((y: any) => y.id === id));
      const logged = devices.flatMap(d => d.conflicts).find(c => has(c.discarded));
      problems.push(`${logged ? 'canvi perdut (anotat)' : 'PERDUT EN SILENCI'}: ${x.kind} ${x.grade} · ${id}${logged ? ` [${logged.fields?.join() ?? 'sencera'}]` : ''}`);
    }
  }
  // Cap sessió escrita ni hora de l'horari es perd
  for (const id of planned) {
    const g: any = drive.file?.group;
    if (!g?.sessionPlans?.[`2026-10-10|${id}`] && !g?.timetable?.some((s: any) => s.id === id)) problems.push(`PERDUT EN SILENCI: programació ${id}`);
  }
  // Un alumne esborrat definitivament no torna, el toqui qui el toqui i quan el toqui
  for (const [name, s] of [['Drive', drive.file], ...devices.map(d => [d.name, d.local])] as [string, ClassState | null][]) {
    for (const x of s?.students ?? []) {
      if (!erased.has(x.id)) continue;
      const { id, groupId, createdAt, updatedAt, ...rest } = x as any;
      if (stableStringify(rest) !== stableStringify({ name: 'Alumne', firstSurname: 'esborrat', fullName: 'Alumne esborrat', isDeleted: true, erased: true })) problems.push(`${name}: ${id} encara té dades`);
    }
    for (const g of s?.grades ?? []) {
      if (erased.has(g.studentId) && (g.value !== null || g.feedback !== undefined || !g.isDeleted)) problems.push(`${name}: queda una nota de ${g.studentId}`);
    }
  }
  return { problems, edits: edits.length, conflicts: devices.reduce((n, d) => n + d.conflicts.length, 0) };
}

export function campaign(name: string, seeds: number, opt: Options, onlyConvergence = false) {
  let failures = 0;
  let firstProblem = '';
  let edits = 0;
  let conflicts = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const r = simulate(seed, opt);
    edits += r.edits; conflicts += r.conflicts;
    const problems = onlyConvergence ? r.problems.filter(p => !p.startsWith('canvi perdut') && !p.startsWith('PERDUT')) : r.problems;
    if (problems.length > 0) {
      failures++;
      if (!firstProblem) firstProblem = `llavor ${seed}: ${problems.slice(0, 3).join(' · ')}`;
    }
  }
  check(`${name} (${seeds} històries, ${edits} canvis, ${conflicts} conflictes anotats)`, failures === 0, `${failures} històries amb problemes; ${firstProblem}`);
}

export const HOUR = 3_600_000;
