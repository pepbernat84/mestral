/**
 * tests/rubric-normalize.test.ts
 * Rúbriques amb textos que falten o massa llargs: es completen igual a les dues
 * bandes (local i Drive) perquè no aturin la sincronització ni facin conflictes falsos.
 */
import { check } from './helpers';
import { normalizeActivityRubric, normalizeRubricCriteria } from '../src/services/rubrics/rubric-normalize';
import { validateSyncPayload } from '../src/services/backup/backup-schema';
import { areEntitiesEqual } from '../src/services/gdrive/merge-entities';
import { Activity } from '../src/types/models';

const now = '2026-10-13T10:00:00.000Z';
const activity = (criteria: unknown[]): Activity => ({
  id: 'a1', groupId: 'g1', code: 'A1', title: 'Exposició', subject: 'CATALA', date: '2026-10-13', term: 'T1', weight: 1,
  evaluationType: 'RUBRIC', config: { rubricConfig: { criteria: criteria as any } }, createdAt: now, updatedAt: now,
} as Activity);

const ok = activity([{ id: 'c1', title: 'Fluïdesa', weight: 1, levels: [{ title: 'A', points: 4, description: 'd' }] }]);
check('una rúbrica correcta no es toca (mateix objecte)', normalizeActivityRubric(ok) === ok);

const broken = activity([{ weight: '2', levels: [{ title: null, points: 'x', description: 5 }], extra: true }]);
const fixed = normalizeActivityRubric(broken);
const c = fixed.config!.rubricConfig!.criteria[0] as any;
check('es completen els camps que falten', c.id === 'crit-1' && c.title === '' && c.weight === 2 && c.extra === true
  && JSON.stringify(c.levels[0]) === JSON.stringify({ title: '', points: 0, description: '5' }));
check('l\'original no es modifica', (broken.config!.rubricConfig!.criteria[0] as any).title === undefined);

const longTitle = normalizeRubricCriteria([{ id: 'c', title: 't'.repeat(400), weight: 500, levels: [] }]) as any[];
check('textos i números fora de límits es retallen', longTitle[0].title.length === 256 && longTitle[0].weight === 100);

// La mateixa activitat, normalitzada en local i validada en arribar de Drive, és igual
const remote = validateSyncPayload({
  version: 1, groupId: 'g1', groupName: 'G', academicYear: '2026-2027', lastSyncedAt: now, syncedBy: 'a@b.c', deviceOrigin: 'test',
  entities: { group: { id: 'g1', name: 'G', academicYear: '2026-2027', createdAt: now, updatedAt: now }, students: [], activities: [broken], grades: [] },
});
check('local i Drive queden iguals després de normalitzar (sense conflictes falsos)',
  remote.success && areEntitiesEqual(fixed, remote.data.entities.activities[0]), remote.success ? JSON.stringify(remote.data.entities.activities[0].config) : (remote as any).errors.join(' | '));
