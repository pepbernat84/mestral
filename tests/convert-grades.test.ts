/**
 * tests/convert-grades.test.ts — les notes que ja hi ha en canviar el tipus o l'escala d'una
 * activitat (convert-grades.ts), i quines compten (gradeFitsActivity).
 */
import { check } from './helpers';
import { planGradeConversion } from '../src/services/grades/convert-grades';
import { gradeFitsActivity, normalizeGradeScore } from '../src/services/calculations/grade-normalization';
import { exemptValue, npValue } from '../src/services/grades/grade-marks';
import { yesNoLevels } from '../src/services/activities/yes-no-scale';
import { DEFAULT_QUALITATIVE_LEVELS } from '../src/types/models';

const meta = { createdAt: '', updatedAt: '', isDeleted: false };
const act = (evaluationType: string, config: object = {}, extra: object = {}) =>
  ({ id: 'a', groupId: 'g', title: 'A', date: '2026-10-01', term: 'T1', weight: 1, evaluationType, config, ...meta, ...extra }) as any;
const numeric = (max: number) => act('NUMERIC', { numericConfig: { minScore: 0, maxScore: max, step: 0.1 } });
const quali = (levels: any[] = DEFAULT_QUALITATIVE_LEVELS) => act('QUALITATIVE', { qualitativeConfig: { allowedLevels: levels } });
const grade = (id: string, value: any, extra: object = {}) => ({ id, studentId: id, activityId: 'a', groupId: 'g', value, ...meta, ...extra }) as any;
const n = (score: number, maxScore = 10): any => ({ type: 'NUMERIC', score, maxScore });
const q = (level: string): any => ({ type: 'QUALITATIVE', level });
const rubric = (totalScore: number, maxTotalScore: number): any => ({ type: 'RUBRIC', criteria: {}, totalScore, maxTotalScore, percentage: Math.round((totalScore / maxTotalScore) * 100) });

// ---- Quina nota compta
check('un 8 sobre 10, amb l\'activitat ara sobre 20, és un 8/20: val 4 (i no 8)', normalizeGradeScore(n(8), numeric(20)) === 4);
check('mai més d\'un 10 ni menys de 0', normalizeGradeScore(n(85), numeric(10)) === 10 && normalizeGradeScore(n(-3), numeric(10)) === 0);
check('sense activitat, l\'escala de la mateixa nota', normalizeGradeScore(n(15, 20)) === 7.5);
check('una nota d\'un altre tipus no compta (no es veu)', normalizeGradeScore(n(8), quali()) === null && normalizeGradeScore(q('AE'), numeric(10)) === null && normalizeGradeScore(rubric(8, 16), numeric(10)) === null);
check('NP i exempt valen per a tots els tipus', normalizeGradeScore(npValue(), quali()) === 0 && gradeFitsActivity(exemptValue(), numeric(10)) && gradeFitsActivity(npValue(), act('RUBRIC')));
check('assistència i columnes calculades, sense canvis', gradeFitsActivity({ type: 'ATTENDANCE', status: 'ABSENT' } as any, act('ATTENDANCE')) && gradeFitsActivity(n(5), undefined));

// ---- Canvi de màxim
{
  const grades = [grade('1', n(8)), grade('2', n(5.5)), grade('3', npValue()), grade('4', exemptValue()), grade('5', null), grade('6', n(3), { isDeleted: true }), grade('7', q('AE'))];
  const plan = planGradeConversion(numeric(10), numeric(20), grades)!;
  check('de 10 a 20: només les notes que es veuen (ni NP, ni exemptes, ni esborrades, ni d\'un altre tipus)', plan.kind === 'SCALE' && plan.gradeIds.join() === '1,2');
  check('l\'exemple diu què passarà', plan.convertExample === '8 de 10 → 16 de 20' && plan.keepExample === '8 de 10 → 8 de 20');
  check('passar a la nova escala conserva el que val', JSON.stringify(plan.convert(n(5.5))) === JSON.stringify(n(11, 20)) && normalizeGradeScore(plan.convert(n(5.5)), numeric(20)) === 5.5);
  check('deixar el número canvia el que val', plan.canKeepNumber && normalizeGradeScore(plan.keepNumber(n(8)), numeric(20)) === 4);
  const down = planGradeConversion(numeric(20), numeric(10), [grade('1', n(15, 20)), grade('2', n(9, 20))])!;
  check('de 20 a 10 amb un 15 posat: el número no es pot deixar', !down.canKeepNumber && (down.convert(n(15, 20)) as any).score === 7.5);
  check('sense canvi de màxim, o sense notes, no es pregunta res', planGradeConversion(numeric(10), numeric(10), grades) === null && planGradeConversion(numeric(10), numeric(20), []) === null);
}

// ---- Canvi de tipus
{
  const plan = planGradeConversion(numeric(10), quali(), [grade('1', n(8.5)), grade('2', n(4.99)), grade('3', n(5))])!;
  check('de número a nivells, pels llindars', plan.kind === 'TYPE' && [8.5, 4.99, 5, 9].map(x => (plan.convert(n(x)) as any).level).join() === 'AN,NA,AS,AE' && plan.convertExample === '8,5 → AN');
  const back = planGradeConversion(quali(), numeric(20), [grade('1', q('AE')), grade('2', q('NA'))])!;
  check('de nivells a número, pel valor de cada nivell i la nova escala', (back.convert(q('AE')) as any).score === 19 && (back.convert(q('NA')) as any).maxScore === 20 && back.convertExample === 'AE → 19');
  const fromRubric = planGradeConversion(act('RUBRIC'), numeric(10), [grade('1', rubric(12, 16))])!;
  check('una rúbrica es pot passar a número', fromRubric.canConvert && (fromRubric.convert(rubric(12, 16)) as any).score === 7.5);
  const toRubric = planGradeConversion(numeric(10), act('RUBRIC'), [grade('1', n(8))])!;
  check('a rúbrica o a fórmula no: es guarden sense comptar', toRubric.kind === 'HIDDEN' && !toRubric.canConvert && planGradeConversion(numeric(10), act('CALCULATED'), [grade('1', n(8))])!.kind === 'HIDDEN');
  check('una columna calculada no té notes per passar', planGradeConversion(act('CALCULATED'), numeric(10), [grade('1', n(8))]) === null);
}

// ---- Canvi de nivells
{
  const renamed = DEFAULT_QUALITATIVE_LEVELS.map((l, i) => (i === 0 ? { ...l, code: 'EX', shortLabel: 'EX' } : l));
  const plan = planGradeConversion(quali(), quali(renamed), [grade('1', q('AE')), grade('2', q('AN'))])!;
  check('un codi canviat (AE → EX): només les que el feien servir, i al mateix lloc', plan.kind === 'LEVELS' && plan.gradeIds.join() === '1' && (plan.convert(q('AE')) as any).level === 'EX' && plan.convertExample === 'AE → EX');
  const swapped = [DEFAULT_QUALITATIVE_LEVELS[1], DEFAULT_QUALITATIVE_LEVELS[0], DEFAULT_QUALITATIVE_LEVELS[2], DEFAULT_QUALITATIVE_LEVELS[3]];
  check('canviar l\'ordre no toca cap nota', planGradeConversion(quali(), quali(swapped), [grade('1', q('AE'))]) === null);
  const yes = planGradeConversion(quali(), quali(yesNoLevels()), [grade('1', q('AE')), grade('2', q('AS')), grade('3', q('NA'))])!;
  check('a «Sí / No / A vegades», pel que valen', ['AE', 'AS', 'NA'].map(l => (yes.convert(q(l)) as any).level).join() === 'SI,AV,AV');
  const three = DEFAULT_QUALITATIVE_LEVELS.slice(0, 3);
  const removed = planGradeConversion(quali(), quali(three), [grade('1', q('NA'))])!;
  check('un nivell tret: a l\'escala que queda, el més proper', (removed.convert(q('NA')) as any).level === 'AS');
}
