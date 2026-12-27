/**
 * tests/area-grade.test.ts — una nota combinada marcada com a «nota de l'àrea».
 */
import { check } from './helpers';
import { GroupScorer } from '../src/services/calculations/group-scoring';

const meta = { createdAt: '', updatedAt: '', isDeleted: false };
const act = (id: string, code: string, subject: string, extra: object = {}) =>
  ({ id, groupId: 'g', code, title: id, date: '2026-10-01', term: 'T1', weight: 1, subject, evaluationType: 'NUMERIC', ...meta, ...extra }) as any;
const calc = (id: string, code: string, subject: string, formula: string, isAreaGrade = true, extra: object = {}) =>
  act(id, code, subject, { evaluationType: 'CALCULATED', weight: 0, isAreaGrade, config: { calculatedConfig: { formula } }, ...extra });
const scorerFor = (acts: any[], values: Record<string, number>, group: object = {}) => new GroupScorer({
  adjusted: {},
  group: { id: 'g', name: '4t ESO', academicYear: '2026-2027', ...meta, ...group } as any,
  activities: acts,
  resolveGradeValue: (_s, a) => (values[a] === undefined ? undefined : { type: 'NUMERIC', score: values[a] } as any),
});
const near = (a: number | null | undefined, b: number) => a !== null && a !== undefined && Math.abs(a - b) < 1e-9;

// Examen (3), treball (8), recuperació (6): la mitjana seria 5,67; la nota de l'àrea és MAX(examen, recuperació) = 6
const mates = [act('ex', 'A1', 'MATES'), act('tr', 'A2', 'MATES'), act('rec', 'A3', 'MATES'), calc('nota', 'A4', 'MATES', 'MAX(A1; A3)')];
const values = { ex: 3, tr: 8, rec: 6 };
const s = scorerFor(mates, values);
check('la fórmula marcada és la nota de l\'àrea (i no la mitjana)', near(s.areaScore('st', mates, 'MATES')?.score, 6), String(s.areaScore('st', mates, 'MATES')?.score));
const unmarked = [...mates.slice(0, 3), calc('nota', 'A4', 'MATES', 'MAX(A1; A3)', false)];
check('sense la marca, la mitjana de sempre', near(scorerFor(unmarked, values).areaScore('st', unmarked, 'MATES')?.score, (3 + 8 + 6) / 3));

// Mentre la fórmula no dona nota, la mitjana
const sEmpty = scorerFor([act('tr', 'A2', 'MATES'), calc('nota', 'A4', 'MATES', 'MAX(A1; A3)')], { tr: 8 });
check('si la fórmula encara no dona nota, es fa la mitjana', near(sEmpty.areaScore('st', [act('tr', 'A2', 'MATES'), calc('nota', 'A4', 'MATES', 'MAX(A1; A3)')], 'MATES')?.score, 8));

// Només a la seva àrea; la nota global és la mitjana de les àrees
const all = [...mates, act('cat', 'A5', 'CATALA')];
const s2 = scorerFor(all, { ...values, cat: 9 });
check('a una altra àrea no hi fa res', near(s2.areaScore('st', all, 'CATALA')?.score, 9));
check('nota global = mitjana de les àrees (6 i 9)', near(s2.finalScore('st', all)?.score, 7.5), String(s2.finalScore('st', all)?.score));
check('la classe fa servir la mitjana d\'àrees', s2.usesAreaMean(all) && !scorerFor([act('cat', 'A5', 'CATALA')], {}).usesAreaMean());

// Si la fórmula és d'un altre trimestre i no es mira, no compta
const t1 = mates.filter(a => a.id !== 'nota');
check('fora del període que es mira no mana', near(s.areaScore('st', t1, 'MATES')?.score, (3 + 8 + 6) / 3));

// Dues marcades: la de data més recent
const two = [...mates, calc('final', 'A6', 'MATES', 'A2', true, { date: '2026-12-20' })];
check('dues notes d\'àrea: compta la més recent', near(scorerFor(two, values).areaScore('st', two, 'MATES')?.score, 8));

// Amb categories, també mana la fórmula
const withCats = scorerFor(mates, values, { gradeCategories: [{ id: 'c', name: 'Exàmens', percent: 100, area: 'MATES' }] });
check('també en una classe amb categories', near(withCats.areaScore('st', mates, 'MATES')?.score, 6));

// Explicació
const e = s.explain('st', mates, ['MATES']);
check('l\'explicació diu que és la fórmula', e.kind === 'formula' && e.code === 'A4' && near(e.score, 6));
