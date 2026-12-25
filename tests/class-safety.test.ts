/**
 * tests/class-safety.test.ts
 * Fase 1 del blindatge: còpies automàtiques de cada classe, senyal de vida dels
 * docents al fitxer de Drive i còpies fusionades que no s'esborren mai.
 */
import { check } from './helpers';
import {
  planRestore, snapshotsToPrune, snapshotId, countLive, localDay, ClassData,
} from '../src/services/safety/snapshot-plan';
import { mergePresence, silentCotutors, describeDevice, getDeviceId } from '../src/services/gdrive/device-presence';
import { planDuplicates, mergedFileName, isClassFileName } from '../src/services/gdrive/drive-duplicates';

const T0 = '2026-10-01T08:00:00.000Z';
const NOW = '2026-10-25T10:00:00.000Z';
const base = { createdAt: T0, updatedAt: T0, isDeleted: false };
const group = { id: 'g', name: '5è', academicYear: '2026-2027', ...base, driveFileId: 'f-ara', syncEnabled: true } as any;
const st = (id: string, extra = {}) => ({ id, groupId: 'g', name: id, fullName: id, ...base, ...extra }) as any;
const act = (id: string, extra = {}) => ({ id, groupId: 'g', code: id, title: id, ...base, ...extra }) as any;
const gr = (id: string, s: string, a: string, score: number, extra = {}) =>
  ({ id, groupId: 'g', studentId: s, activityId: a, value: { type: 'NUMERIC', score }, ...base, ...extra }) as any;

// ---------------- recuperar una còpia ----------------
{
  const snap: ClassData = {
    group: { ...group, name: '5è A', driveFileId: 'f-vell' },
    students: [st('s1'), st('s2')],
    activities: [act('a1')],
    grades: [gr('g1', 's1', 'a1', 7), gr('g2', 's2', 'a1', 5)],
  };
  const current: ClassData = {
    group,
    students: [st('s1'), st('s2'), st('s3')],                       // s3: nou després de la còpia
    activities: [act('a1', { title: 'Canviat' }), act('a2')],       // a1 reanomenada, a2 nova
    grades: [
      gr('g1', 's1', 'a1', 7),                                       // igual
      gr('gX', 's2', 'a1', 9),                                       // mateixa cel·la, un altre id i valor
      gr('g3', 's3', 'a2', 4),                                       // nova
    ],
  };
  const p = planRestore(current, snap, NOW);
  check('recuperar: la classe recupera el nom però conserva el fitxer de Drive d\'ara',
    p.group.name === '5è A' && p.group.driveFileId === 'f-ara' && p.group.updatedAt === NOW);
  check('recuperar: el que no ha canviat no s\'escriu', !p.students.some(s => s.id === 's1') && !p.grades.some(g => g.id === 'g1'));
  check('recuperar: el que s\'ha creat després es marca com a esborrat (no s\'elimina)',
    p.students.some(s => s.id === 's3' && s.isDeleted) && p.activities.some(a => a.id === 'a2' && a.isDeleted) && p.grades.some(g => g.id === 'g3' && g.isDeleted));
  check('recuperar: el que s\'ha canviat torna al valor de la còpia, amb data d\'ara (guanya a la sincronització)',
    p.activities.some(a => a.id === 'a1' && a.title === 'a1' && a.updatedAt === NOW));
  const cell = p.grades.filter(g => g.studentId === 's2' && g.activityId === 'a1');
  check('recuperar: una cel·la amb una altra nota rep el valor de la còpia sense duplicar-la',
    cell.length === 1 && cell[0].id === 'gX' && (cell[0].value as any).score === 5);
}
{
  const p = planRestore(
    { group, students: [st('s1', { isDeleted: true, updatedAt: NOW })], activities: [], grades: [] },
    { group, students: [st('s1')], activities: [], grades: [] },
    NOW
  );
  check('recuperar: un alumne esborrat després de la còpia torna', p.students.some(s => s.id === 's1' && !s.isDeleted));
}
{
  const gestibMarks = { 'T1|MATES': { mark: 'AN' } };
  const p = planRestore(
    { group, students: [st('s1', { gestibMarks }), st('s2', { gestibMarks, notes: 'nou' })], activities: [], grades: [] },
    { group, students: [st('s1'), st('s2', { gestibMarks: { 'T1|MATES': { mark: 'NA' } }, notes: 'vell' })], activities: [], grades: [] },
    NOW
  );
  const s2 = p.students.find(s => s.id === 's2') as any;
  check('recuperar: el que s\'ha passat al GestIB després de la còpia es continua sabent', !p.students.some(s => s.id === 's1') && s2.notes === 'vell' && s2.gestibMarks['T1|MATES'].mark === 'AN');
}

// ---------------- quines còpies es guarden ----------------
{
  type Item = { id: string; groupId: string; kind: 'DAILY' | 'BEFORE_SYNC'; takenAt: string };
  const list: Item[] = Array.from({ length: 35 }, (_, i) => ({ id: `d${i}`, groupId: 'g', kind: 'DAILY' as Item['kind'], takenAt: `2026-09-${String(i % 30 + 1).padStart(2, '0')}T0${i < 30 ? 7 : 8}:00:00Z` }))
    .concat(Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, groupId: 'g', kind: 'BEFORE_SYNC' as const, takenAt: `2026-10-0${(i % 9) + 1}T1${i % 10}:00:00Z` })))
    .concat([{ id: 'altra', groupId: 'h', kind: 'DAILY' as const, takenAt: '2020-01-01T00:00:00Z' }]);
  const pruned = snapshotsToPrune(list);
  check('es guarden 30 còpies diàries i 10 «abans de sincronitzar» per classe',
    pruned.filter(id => id.startsWith('d')).length === 5 && pruned.filter(id => id.startsWith('s')).length === 2 && !pruned.includes('altra'));
}
{
  const at = new Date(2026, 9, 25, 9, 15);
  check('una còpia diària per dia i una «abans de sincronitzar» per hora',
    snapshotId('g', 'DAILY', at) === 'g__DAILY__2026-10-25' && snapshotId('g', 'BEFORE_SYNC', at) === 'g__BEFORE_SYNC__2026-10-25T09'
    && localDay(at) === '2026-10-25');
  check('els comptes no inclouen el que està esborrat',
    countLive({ group, students: [st('a'), st('b', { isDeleted: true })], activities: [], grades: [] }).students === 1);
}

// ---------------- senyal de vida ----------------
{
  const me = { email: 'tutora@centre.cat', label: 'Web · Chrome · Mac', lastSyncedAt: NOW };
  const merged = mergePresence(
    [{ d1: { email: 'cotutora@centre.cat', label: 'Web', lastSyncedAt: '2026-10-20T10:00:00.000Z' } },
     { d1: { email: 'cotutora@centre.cat', label: 'Web', lastSyncedAt: '2026-10-22T10:00:00.000Z' }, vell: { email: 'x@centre.cat', label: 'Web', lastSyncedAt: '2025-01-01T00:00:00.000Z' } }],
    'jo', me, new Date(NOW));
  check('el registre de qui hi desa ajunta les còpies, s\'hi afegeix aquest dispositiu i oblida els molt antics',
    merged.jo?.email === me.email && merged.d1?.lastSyncedAt === '2026-10-22T10:00:00.000Z' && !merged.vell);

  const perms = [
    { emailAddress: 'tutora@centre.cat', role: 'owner' },
    { emailAddress: 'Cotutora@centre.cat', displayName: 'Co-tutora', role: 'writer' },
    { emailAddress: 'lectora@centre.cat', role: 'reader' },
  ];
  const old = '2026-10-01T00:00:00.000Z';
  check('avís: la co-tutora amb accés fa més de 10 dies que no hi desa',
    silentCotutors(perms, { d1: { email: 'cotutora@centre.cat', label: 'Web', lastSyncedAt: '2026-10-05T00:00:00.000Z' } }, old, 'tutora@centre.cat', new Date(NOW))
      .map(p => p.name).join() === 'Co-tutora');
  check('...i també si no hi ha desat mai', silentCotutors(perms, {}, old, 'tutora@centre.cat', new Date(NOW)).length === 1);
  check('...però no si hi ha desat fa poc', silentCotutors(perms, { d1: { email: 'cotutora@centre.cat', label: 'Web', lastSyncedAt: '2026-10-24T00:00:00.000Z' } }, old, 'tutora@centre.cat', new Date(NOW)).length === 0);
  check('...ni els primers dies després d\'actualitzar (encara no se sap qui hi desa)',
    silentCotutors(perms, {}, '2026-10-20T00:00:00.000Z', 'tutora@centre.cat', new Date(NOW)).length === 0);

  check('descripció del dispositiu',
    describeDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0 Safari/537.36', false) === 'Web · Chrome · Mac'
    && describeDevice('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Edg/130.0', true) === 'App instal·lada · Windows');
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  check('l\'identificador del dispositiu és estable', getDeviceId(storage) === getDeviceId(storage));
}

// ---------------- les còpies fusionades no s'esborren ----------------
{
  check('una còpia fusionada es reanomena (una sola vegada)',
    mergedFileName('Notes_5è_2026-2027.json', '2026-10-25') === 'Fusionada_2026-10-25_Notes_5è_2026-2027.json'
    && mergedFileName('Fusionada_2026-10-25_Notes_5è_2026-2027.json', '2026-11-01') === 'Fusionada_2026-10-25_Notes_5è_2026-2027.json'
    && isClassFileName('Fusionada_2026-10-25_Notes_5è.json') && !isClassFileName('Mestral_Banc_Rubriques.json'));
  const file = (id: string, name: string) => ({ id, name, modifiedTime: '', sharedWithMe: false, owners: [] });
  const groups = new Map([['bo', 'g'], ['fus', 'g']]);
  const p = planDuplicates('g', 'fus', [file('bo', 'Notes_5è.json'), file('fus', 'Fusionada_2026-10-25_Notes_5è.json')], groups);
  check('un dispositiu que apunta a una còpia ja fusionada torna al fitxer bo i hi afegeix el que hi hagi desat',
    p.canonicalId === 'bo' && p.extraIds.join() === 'fus');
  const q = planDuplicates('g', 'bo', [file('bo', 'Notes_5è.json'), file('fus', 'Fusionada_2026-10-25_Notes_5è.json')], groups);
  check('les còpies ja fusionades no es tornen a fusionar', q.canonicalId === 'bo' && q.extraIds.length === 0);
}

// ---------------- fase 2: comprovació després de desar i missatges ----------------
import { createHash } from 'node:crypto';
import { md5Hex } from '../src/services/gdrive/md5';
import { explainSyncError } from '../src/services/gdrive/sync-errors';
{
  const samples = ['', 'a', 'Notes_5è_A «Exposició» · l·l ç', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), JSON.stringify({ a: 'é'.repeat(5000) }, null, 2)];
  check('MD5 igual que el de Drive (comparat amb el de Node, també amb accents i mides límit)',
    samples.every(t => md5Hex(new TextEncoder().encode(t)) === createHash('md5').update(Buffer.from(t, 'utf8')).digest('hex')));
}
check('missatge: fitxer de la classe no trobat (no se\'n crea cap de nou)',
  explainSyncError(new Error("No s'ha trobat a Google Drive el fitxer de «5è». No s'ha creat cap fitxer nou")).kind === 'FILE_MISSING'
  && /Crear un fitxer nou a Drive/.test(explainSyncError(new Error("No s'ha trobat a Google Drive el fitxer de «5è».")).hint));
check('missatge: Drive no ha desat bé',
  explainSyncError(new Error("Google Drive no ha desat exactament el que s'hi ha enviat (la comprovació després de desar no coincideix).")).kind === 'VERIFY_FAILED');
check('missatge: fitxer compartit inaccessible',
  explainSyncError(new Error('No es pot obrir a Google Drive el fitxer compartit de «5è»')).action === 'PICK_CLASS_FILE');

check('missatge: falta el permís de Google Drive (casella sense marcar)',
  (() => { const e = explainSyncError(new Error('Failed to query Google Drive: 403 — insufficientPermissions · Request had insufficient authentication scopes.')); return e.kind === 'DRIVE_PERMISSION_MISSING' && e.needsLogin; })());
check('missatge: un 401 sense text també és sessió caducada', explainSyncError(new Error('Failed to query Google Drive: 401')).kind === 'SESSION_EXPIRED');
