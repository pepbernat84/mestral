/**
 * tests/sync.test.ts
 * Fusió de canvis amb Google Drive, política de privadesa de la sincronització
 * i persistència de la sessió de Google.
 */

import { check, test, assert } from './helpers';
import { mergeEntities } from '../src/services/gdrive/merge-entities';
import { withoutAvatar, isCloudSyncEnabled } from '../src/services/gdrive/sync-policy';
import { dedupeGradesByCell, gradeCellKey } from '../src/services/gdrive/grade-dedupe';
import { readRemoteForSync } from '../src/services/gdrive/remote-read';
import { DriveFileNotFoundError } from '../src/services/gdrive/drive-errors';
import { Grade, Group, Student } from '../src/types/models';

const lastSync = '2026-03-01T10:00:00.000Z';
const grade = (updatedAt: string, score: number): Grade => ({
  id: 'gr1', groupId: 'g1', studentId: 's1', activityId: 'a1',
  value: { type: 'NUMERIC', score, maxScore: 10 },
  createdAt: lastSync, updatedAt,
});

// ==========================================
// Conflictes: abans guanyava SEMPRE la còpia remota
// ==========================================
// Si el docent acabava de posar una nota i el co-tutor n'havia posat una
// d'anterior, la del docent es perdia igualment i en silenci.

const localNewer = mergeEntities('grade',
  [grade('2026-03-01T12:00:00.000Z', 9)],
  [grade('2026-03-01T11:00:00.000Z', 4)], lastSync);

check("l'edició local més recent es conserva",
  (localNewer.merged[0].value as any).score === 9);
check('i tot i així es reporta com a conflicte', localNewer.conflicts.length === 1);
check('el conflicte guarda la versió descartada per poder-la restaurar',
  (localNewer.conflicts[0].remoteItem.value as any).score === 4);

const remoteNewer = mergeEntities('grade',
  [grade('2026-03-01T11:00:00.000Z', 9)],
  [grade('2026-03-01T12:00:00.000Z', 4)], lastSync);
check("l'edició remota més recent guanya", (remoteNewer.merged[0].value as any).score === 4);
check('i la local queda al conflicte', (remoteNewer.conflicts[0].localItem.value as any).score === 9);

const onlyLocal = mergeEntities('grade',
  [grade('2026-03-01T12:00:00.000Z', 9)],
  [grade('2026-02-01T09:00:00.000Z', 4)], lastSync);
check('editar només en local no genera cap conflicte', onlyLocal.conflicts.length === 0);
check('i es conserva la nota local', (onlyLocal.merged[0].value as any).score === 9);

check('mateix contingut amb marques de temps diferents no és conflicte',
  mergeEntities('grade',
    [grade('2026-03-01T12:00:00.000Z', 7)],
    [grade('2026-03-01T11:30:00.000Z', 7)], lastSync).conflicts.length === 0);

// ==========================================
// Les fotos de l'alumnat no surten mai del dispositiu
// ==========================================

const student = (extra: Partial<Student> = {}): Student => ({
  id: 's1', groupId: 'g1', name: 'Marina', firstSurname: 'Alcover',
  fullName: 'Alcover Pons, Marina', createdAt: lastSync, updatedAt: lastSync, ...extra,
});

const withPhoto = student({ avatarUrl: 'data:image/png;base64,AAAA' });
const stripped = withoutAvatar(withPhoto);

check('la foto s\'elimina del que es puja', stripped.avatarUrl === undefined);
check("la clau desapareix del tot, no queda com a undefined", !('avatarUrl' in stripped));
check('el JSON que puja no conté cap rastre de la imatge',
  !JSON.stringify(stripped).includes('data:image'));
check("l'objecte original no es modifica", withPhoto.avatarUrl === 'data:image/png;base64,AAAA');

// Despullar la foto ha de ser simètric: si no, cada sincronització veuria totes
// les fitxes d'alumne com a diferents i generaria una allau de conflictes falsos.
check('local-amb-foto (despullat) i remot-sense-foto no generen conflicte',
  mergeEntities('student', [withoutAvatar(withPhoto)], [student()],
    '2026-02-01T00:00:00.000Z').conflicts.length === 0);
check('(control) sense despullar-la sí que n\'hi hauria',
  mergeEntities('student', [withPhoto], [student({ updatedAt: '2026-03-01T12:30:00.000Z' })],
    '2026-02-01T00:00:00.000Z').conflicts.length === 1);

// ==========================================
// La pujada al núvol és opt-in per grup
// ==========================================

const group = (extra: Partial<Group> = {}): Group =>
  ({ id: 'g1', name: '6è A', academicYear: '2025-2026', createdAt: lastSync, updatedAt: lastSync, ...extra });

check('un grup nou sense autoritzar NO puja res', isCloudSyncEnabled(group()) === false);
check('un grup que ja tenia fitxer a Drive segueix pujant',
  isCloudSyncEnabled(group({ driveFileId: 'abc123' })) === true);
check('una autorització explícita activa la pujada',
  isCloudSyncEnabled(group({ syncEnabled: true })) === true);
check('desactivar-ho explícitament mana per damunt del driveFileId',
  isCloudSyncEnabled(group({ syncEnabled: false, driveFileId: 'abc123' })) === false);

// ==========================================
// Una cel·la, una nota: notes duplicades creades a dos dispositius
// ==========================================
// Cada dispositiu creava la nota amb un UUID propi. Dos co-tutors omplint la
// mateixa cel·la buida abans de sincronitzar feien que la fusió dugués dos
// registres per a la mateixa cel·la, l'índex únic `student_activity` avortés
// la transacció i la sincronització del grup fallés a cada intent.

const cellGrade = (id: string, updatedAt: string, score: number, cell = { studentId: 's1', activityId: 'a1' }): Grade => ({
  id, groupId: 'g1', ...cell,
  value: { type: 'NUMERIC', score, maxScore: 10 },
  createdAt: lastSync, updatedAt,
});

const dup = dedupeGradesByCell([
  cellGrade('uuid-dispositiu-A', '2026-03-01T11:00:00.000Z', 6),
  cellGrade('uuid-dispositiu-B', '2026-03-01T12:00:00.000Z', 8),
  cellGrade('altra-cella', '2026-03-01T12:00:00.000Z', 5, { studentId: 's2', activityId: 'a1' }),
]);
check('dues notes a la mateixa cel·la queden reduïdes a una', dup.kept.length === 2);
check('es conserva la més recent', dup.kept.some(g => g.id === 'uuid-dispositiu-B'));
check("l'altra s'assenyala per esborrar-la del magatzem local",
  dup.dropped.length === 1 && dup.dropped[0].id === 'uuid-dispositiu-A');
check('les cel·les diferents no es toquen', dup.kept.some(g => g.id === 'altra-cella'));

// Determinisme: els dos dispositius han d'arribar exactament a la mateixa nota,
// independentment de l'ordre en què els arribin les llistes.
const tieA = dedupeGradesByCell([
  cellGrade('id-b', '2026-03-01T12:00:00.000Z', 6),
  cellGrade('id-a', '2026-03-01T12:00:00.000Z', 8),
]);
const tieB = dedupeGradesByCell([
  cellGrade('id-a', '2026-03-01T12:00:00.000Z', 8),
  cellGrade('id-b', '2026-03-01T12:00:00.000Z', 6),
]);
check("en cas d'empat el resultat no depèn de l'ordre d'entrada",
  tieA.kept[0].id === 'id-a' && tieB.kept[0].id === 'id-a');

check('una llista sense duplicats surt intacta',
  dedupeGradesByCell([cellGrade('x', lastSync, 7)]).dropped.length === 0);

// Les notes noves neixen amb un id determinista per cel·la: dos dispositius que
// creen la mateixa nota generen la MATEIXA entitat i el motor aplica LWW normal.
check("l'id de cel·la és el mateix a tots els dispositius",
  gradeCellKey('s1', 'a1') === gradeCellKey('s1', 'a1') && gradeCellKey('s1', 'a1') !== gradeCellKey('s1', 'a2'));

// ==========================================
// Lectura del fitxer remot: si no es pot llegir, NO s'escriu
// ==========================================
// Abans, qualsevol error de lectura (quota, 5xx, xarxa) es prenia per "no hi ha
// fitxer": es fusionava només amb el local i es feia PATCH sobre el fitxer
// existent, trepitjant els canvis del co-tutor que només eren al núvol.

test('sense driveFileId no es llegeix res i es crearà un fitxer nou', async () => {
  let reads = 0;
  const out = await readRemoteForSync<string>(undefined, async () => { reads++; return 'x'; });
  assert.equal(reads, 0);
  assert.deepEqual(out, { payload: null, driveFileId: undefined });
});

test('amb el fitxer llegible es fusiona amb el contingut remot', async () => {
  const out = await readRemoteForSync('file-1', async id => `contingut de ${id}`);
  assert.deepEqual(out, { payload: 'contingut de file-1', driveFileId: 'file-1' });
});

test('un 404 explícit de Drive autoritza crear un fitxer nou', async () => {
  const out = await readRemoteForSync('file-1', async id => { throw new DriveFileNotFoundError(id); });
  assert.deepEqual(out, { payload: null, driveFileId: undefined });
});

test('qualsevol altre error de lectura avorta la sincronització sencera', async () => {
  for (const failure of [
    new Error('Failed to download file from Google Drive: 429 Too Many Requests'),
    new Error('Failed to download file from Google Drive: 503 Service Unavailable'),
    new TypeError('Failed to fetch'),
  ]) {
    await assert.rejects(
      () => readRemoteForSync('file-1', async () => { throw failure; }),
      (err: Error) =>
        err.message.includes("no s'hi ha desat res") && err.message.includes(failure.message),
      `hauria d'avortar amb: ${failure.message}`
    );
  }
});
