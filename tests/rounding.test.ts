/**
 * tests/rounding.test.ts — arrodonir com es fa a mà (services/calculations/round.ts).
 *
 * Abans, la mitjana de 2,3 · 6,1 · 6,6 (un 5 just) sortia 4,999999999999999: es veia
 * «5», però el nivell era NA, en vermell i a «necessita atenció».
 */
import { check } from './helpers';
import { clean, isPass, reaches, roundTo } from '../src/services/calculations/round';
import { GroupScorer } from '../src/services/calculations/group-scoring';
import { scoreToQualitativeLevel } from '../src/services/calculations/grade-normalization';
import { studentRisks } from '../src/services/students/student-risk';
import { columnStats } from '../src/services/calculations/column-stats';
import { formatNota } from '../src/services/calculations/format';
import { csvNumber } from '../src/services/export/grid-export';
import { roundForGestib } from '../src/services/gestib/gestib-transfer';
import { buildAreaGradesFile } from '../src/services/area-grades/area-grades-file';
import { evaluateFormula, validateFormula } from '../src/services/calculations/formula-evaluator';

const meta = { createdAt: '', updatedAt: '', isDeleted: false };
const act = (id: string, weight = 1, extra: object = {}) =>
  ({ id, groupId: 'g', code: id.toUpperCase(), title: id, date: '2026-10-01', term: 'T1', weight, subject: 'MATES', evaluationType: 'NUMERIC', ...meta, ...extra }) as any;
const scorer = (acts: any[], values: Record<string, number>, gradingMode = 'QUALITATIVE') => new GroupScorer({
  adjusted: {},
  group: { id: 'g', name: '5è', academicYear: '2026-2027', gradingMode, ...meta } as any,
  activities: acts,
  resolveGradeValue: (_s, a) => (a in values ? { type: 'NUMERIC', score: values[a] } : undefined),
});

check('clean treu el soroll binari i res més', clean(4.999999999999999) === 5 && clean(0.1 + 0.2) === 0.3 && clean(4.99) === 4.99 && clean(8.333333333333334) === 8.333333333 && Number.isNaN(clean(NaN)));
check('roundTo arrodoneix com a mà (8,345 → 8,35 · 1,005 → 1,01)', roundTo(8.345) === 8.35 && roundTo(1.005) === 1.01 && roundTo(2.675) === 2.68 && roundTo(7.5, 0) === 8 && roundTo(6.25, 1) === 6.3);
check('el que es veu és el que compta: 4,995 es veu «5» i aprova; 4,994 es veu «4,99» i no', isPass(4.995) && !isPass(4.994) && reaches(6.996, 7) && !reaches(6.99, 7));

// Totes les mitjanes de tres notes (amb un decimal) que fan 5, 7 o 9 exactes
{
  const acts = [act('a1'), act('a2'), act('a3')];
  const want: Record<number, string> = { 5: 'AS', 7: 'AN', 9: 'AE' };
  let total = 0;
  const wrong: string[] = [];
  for (const target of [5, 7, 9]) {
    for (let x = 0; x <= 100; x += 1) for (let y = x; y <= 100; y += 1) {
      const z = target * 30 - x - y;
      if (z < y || z > 100) continue;
      total++;
      const f = scorer(acts, { a1: x / 10, a2: y / 10, a3: z / 10 }).finalScore('s')!;
      if (f.score !== target || f.levelCode !== want[target]) wrong.push(`${x / 10} ${y / 10} ${z / 10} → ${f.score} ${f.levelCode}`);
    }
  }
  check(`les ${total} mitjanes exactes de 5, 7 i 9 donen el nivell bo`, total > 1500 && wrong.length === 0, wrong.slice(0, 5).join(' | '));
}
// Amb pesos i en una classe numèrica
{
  let wrong = 0, total = 0;
  for (let x = 0; x <= 100; x += 5) for (let y = 0; y <= 100; y += 5) {
    if (x * 4 + y * 6 !== 500) continue;
    total++;
    const f = scorer([act('a1', 0.4), act('a2', 0.6)], { a1: x / 10, a2: y / 10 }, 'NUMERIC').finalScore('s')!;
    if (f.score !== 5 || f.color.includes('rose')) wrong++;
  }
  check('amb pesos 0,4 i 0,6, un 5 just no surt en vermell', total > 3 && wrong === 0, `${wrong} de ${total}`);
}
// La mateixa regla a tot arreu
check('un 4,996 (es veu «5») no fa saltar l\'avís de l\'alumne; un 4,99 sí',
  studentRisks([{ area: 'MATES', label: 'Mates', score: 4.996 }], null).length === 0 && studentRisks([{ area: 'MATES', label: 'Mates', score: 4.99 }], null).length === 1);
{
  const s = columnStats([{ id: 'a', score: 4.999999999999999 }, { id: 'b', score: 4.98 }, { id: 'c', score: 7 }]);
  check('estadístiques: el 5 just és aprovat i va al tram del 5', s.passed === 2 && s.failed === 1 && s.bins[5].join() === 'a' && s.bins[4].join() === 'b');
}
check('nivell d\'una nota amb soroll', scoreToQualitativeLevel(6.999999999999999).code === 'AN' && scoreToQualitativeLevel(8.994).code === 'AN' && scoreToQualitativeLevel(8.995).code === 'AE');
check('pantalla, full de càlcul, GestIB i notes al tutor arrodoneixen igual',
  formatNota(8.345) === '8,35' && csvNumber(8.345) === '8,35' && formatNota(1.005) === '1,01' && roundForGestib(4.496) === 5 && roundForGestib(4.49) === 4
  && buildAreaGradesFile({ group: { name: 'X', academicYear: '' }, students: [{ id: 's', fullName: 'A' } as any], areas: [{ code: 'M', label: 'M' }], term: 'T1', teacherName: '', areaScore: () => ({ score: 8.345 }), now: '' }).students[0].grades.M.score === 8.35);

// --- Fórmules
const v = { A1: 4, A2: 7 };
const val = (f: string, vars: Record<string, number | null> = v, dec = 2) => evaluateFormula(f, vars, dec).value;
check('comparacions: SI(A1 >= 5; A1; A2), l\'exemple de l\'ajuda (abans donava error)', val('SI(A1 >= 5; A1; A2)') === 7 && val('SI(A1 >= 5, A1, A2)') === 7 && val('SI(A2>=5;A2;A1)') === 7 && val('SI(A1<5;5;A1)') === 5);
check('totes les comparacions', val('SI(A1<A2;1;0)') === 1 && val('SI(A1<=4;1;0)') === 1 && val('SI(A1>4;1;0)') === 0 && val('SI(A1=4;1;0)') === 1 && val('SI(A1<>4;1;0)') === 0 && val('SI(A1!=A2;1;0)') === 1 && val('SI(A1 ≥ 4;1;0)') === 1);
check('comparar es fa amb la nota que es veu', val('SI(A1>=5;1;0)', { A1: 4.999999999999999 }) === 1 && val('SI(A1>=5;1;0)', { A1: 4.99 }) === 0);
check('sense la nota, la condició no es pot saber', val('SI(A1>=5;A1;A2)', { A1: null, A2: 7 }) === null);
check('coma decimal fora de les funcions', val('A1*0,4+A2*0,6') === 5.8 && val('(A1 * 0,4) + ((A2 + A2)/2 * 0,6)') === 5.8 && val('12,5% * A1') === 0.5);
check('coma decimal dins d\'una funció, si els valors se separen amb punt i coma', val('MITJANA(A1*0,5; A2)') === 4.5 && val('MAX(4,5; A1)') === 4.5);
check('sense punt i coma, la coma continua separant (les fórmules d\'abans no canvien)', val('MITJANA(A1, A2)') === 5.5 && val('MITJANA(A1,A2)') === 5.5 && val('ARRODONIR(A1/3,1)') === 1.3 && val('SI(A1,5,3)') === 5);
check('i s\'avisa quan pot ser un decimal', !!validateFormula('MITJANA(A1*0,4, A2)', ['A1', 'A2']).warning && !validateFormula('MITJANA(A1, A2)', ['A1', 'A2']).warning && !validateFormula('A1*0,4+A2*0,6', ['A1', 'A2']).warning);
check('dins d\'uns parèntesis que no són d\'una funció, la coma és decimal', val('MITJANA((A1*0,5), A2)') === 4.5);
check('un nombre mal escrit no es dona per bo', !validateFormula('A1*1.2.3', ['A1']).isValid && !validateFormula('MITJANA()', []).isValid && !validateFormula('SI(A1)', ['A1']).isValid);
check('la prova de la fórmula no inventa divisions per zero', validateFormula('10/(A1-A2)', ['A1', 'A2']).isValid && !validateFormula('A1/0', ['A1']).isValid);
check('el desglossament no ensenya soroll binari', evaluateFormula('33,3% * A1', { A1: 10 }).breakdown === '0,333 * 10 = 3,33');
check('una fórmula arrodoneix com la resta', val('A1*1', { A1: 8.345 }) === 8.35 && val('ARRODONIR(A1;1)', { A1: 6.25 }) === 6.3);
