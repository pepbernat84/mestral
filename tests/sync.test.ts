/**
 * tests/sync.test.ts
 * Fusió de canvis amb Google Drive, política de privadesa de la sincronització
 * i persistència de la sessió de Google.
 */

import { check } from './helpers';
import { mergeEntities } from '../src/services/gdrive/merge-entities';
import { withoutAvatar, isCloudSyncEnabled } from '../src/services/gdrive/sync-policy';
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
