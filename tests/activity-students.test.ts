/**
 * tests/activity-students.test.ts — activitats només per a alguns alumnes.
 */
import { check } from './helpers';
import { appliesTo, describePartial, isPartial, normalizeStudentIds, studentsFor } from '../src/services/activities/activity-students';
import { GroupScorer } from '../src/services/calculations/group-scoring';
import { planActivityCopy } from '../src/services/activities/copy-activities';

const meta = { createdAt: '', updatedAt: '', isDeleted: false };
const act = (id: string, code: string, extra: object = {}) =>
  ({ id, groupId: 'g', code, title: id, date: '2026-10-01', term: 'T1', weight: 1, subject: 'MATES', evaluationType: 'NUMERIC', ...meta, ...extra }) as any;

check('sense llista, la fa tothom', appliesTo({}, 'x') && appliesTo({ studentIds: [] }, 'x') && !isPartial({ studentIds: [] }));
check('amb llista, només els de la llista', appliesTo({ studentIds: ['a'] }, 'a') && !appliesTo({ studentIds: ['a'] }, 'b'));
check('filtrar alumnes', studentsFor({ studentIds: ['b'] }, [{ id: 'a' }, { id: 'b' }]).map(s => s.id).join() === 'b');
check('desar: tots = tota la classe (sense llista)', normalizeStudentIds(['a', 'b'], ['a', 'b']) === undefined);
check('desar: sense duplicats ni alumnes d\'una altra classe', normalizeStudentIds(['a', 'a', 'z'], ['a', 'b'])!.join() === 'a');
check('text', describePartial({ studentIds: ['a', 'b', 'z'] }, ['a', 'b', 'c']) === 'Només 2 alumnes' && describePartial({}) === null);

// Recuperació només per als suspesos: examen A1, recuperació A2 (només «s1»), nota de l'àrea MAX(A1; A2)
const acts = [
  act('ex', 'A1'),
  act('rec', 'A2', { studentIds: ['s1'] }),
  act('nota', 'A3', { evaluationType: 'CALCULATED', weight: 0, isAreaGrade: true, config: { calculatedConfig: { formula: 'MAX(A1; A2)' } } }),
];
const grades: Record<string, number> = { 's1_ex': 3, 's1_rec': 6, 's2_ex': 8, 's2_rec': 2 /* nota antiga que ja no compta */ };
const scorer = new GroupScorer({
  adjusted: {},
  activities: acts,
  resolveGradeValue: (st, a) => (grades[`${st}_${a}`] === undefined ? undefined : { type: 'NUMERIC', score: grades[`${st}_${a}`] } as any),
});
const r1 = scorer.evaluateCalculated('s1', acts[2]);
const r2 = scorer.evaluateCalculated('s2', acts[2]);
check('el suspès: MAX(examen, recuperació)', r1.score === 6 && !r1.missing);
check('l\'aprovat no fa la recuperació: no hi falta cap nota', r2.score === 8 && !r2.missing, JSON.stringify(r2));
check('una nota a qui no la fa no compta', scorer.normalizedScore('s2', acts[1]) === null);
check('nota de l\'àrea de cadascú', scorer.areaScore('s1', acts, 'MATES')?.score === 6 && scorer.areaScore('s2', acts, 'MATES')?.score === 8);
const ex = scorer.explain('s2', acts.slice(0, 2), []);
check('l\'explicació diu «no la fa»', ex.kind === 'weighted' && ex.activities.find(a => a.activity.id === 'rec')?.status === 'not-assigned');
check('mitjana de la columna: només els que la fan', scorer.columnAverage(acts[1], ['s1', 's2']) === 6);

// Copiar-la a una altra classe: allà la fan tots
const plan = planActivityCopy({
  sourceGroup: { id: 'g', name: 'A', ...meta } as any, sourceActivities: acts, selectedIds: ['rec'],
  targetGroup: { id: 'h', name: 'B', ...meta } as any, targetActivities: [], now: 'now', newId: () => 'new',
});
check('en copiar-la, la llista d\'alumnes no viatja', plan.toCreate[0].studentIds === undefined);
