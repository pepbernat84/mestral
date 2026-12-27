/**
 * tests/scoring-performance.test.ts
 * Notes combinades en una classe gran: mateixos resultats i ràpid.
 *
 * Abans, cada fórmula recalculava totes les altres per a cada cel·la: en una
 * classe de 28 alumnes × 80 activitats amb 5 notes combinades, posar una nota
 * bloquejava la pàgina uns segons.
 */
import { check } from './helpers';
import { GroupScorer } from '../src/services/calculations/group-scoring';
import { Activity, GradeValue } from '../src/types/models';

const act = (k: number, extra: Partial<Activity> = {}): Activity => ({
  id: `a${k}`, groupId: 'g', code: `A${k}`, title: `Act ${k}`, date: '2026-10-01', term: 'T1', weight: 1,
  subject: 'MATES', evaluationType: 'NUMERIC', createdAt: '', updatedAt: '', ...extra,
} as Activity);
const calc = (k: number, formula: string) => act(k, { evaluationType: 'CALCULATED', weight: 0, config: { calculatedConfig: { formula } } });

// Cadena de fórmules: A3 = MITJANA(A1, A2); A4 = A3 * 2; A5 = MAX(A4, A1)
{
  const acts = [act(1), act(2), calc(3, 'MITJANA(A1, A2)'), calc(4, 'A3 * 2'), calc(5, 'MAX(A4, [a1])')];
  const grades: Record<string, GradeValue> = { s1_a1: { type: 'NUMERIC', score: 4 }, s1_a2: { type: 'NUMERIC', score: 6 } };
  const sc = new GroupScorer({ adjusted: {}, activities: acts, resolveGradeValue: (s, a) => grades[`${s}_${a}`] ?? null });
  check('cadena de fórmules: valors correctes',
    sc.normalizedScore('s1', acts[2]) === 5 && sc.normalizedScore('s1', acts[3]) === 10 && sc.normalizedScore('s1', acts[4]) === 10);
  check('el resultat repetit és el mateix (desat)',
    sc.evaluateCalculated('s1', acts[4]).score === 10 && sc.evaluateCalculated('s1', acts[4]).breakdown === sc.evaluateCalculated('s1', acts[4]).breakdown);
}

// Cicle A1 → A2 → A1: error comenci per on comenci, i no queda desat malament
{
  const acts = [calc(1, 'A2 + 1'), calc(2, 'A1 + 1'), calc(3, 'A1')];
  const sc = new GroupScorer({ adjusted: {}, activities: acts, resolveGradeValue: () => null });
  const a3 = sc.evaluateCalculated('s1', acts[2]);
  const a1 = sc.evaluateCalculated('s1', acts[0]);
  const a2 = sc.evaluateCalculated('s1', acts[1]);
  check('un cicle no dona cap nota, comenci per on comenci', a1.score === null && a2.score === null && a3.score === null);
}

// Classe gran: 28 alumnes × 80 activitats, 5 notes combinades
{
  const acts: Activity[] = [];
  for (let k = 1; k <= 80; k++) acts.push(k % 16 === 0 ? calc(k, `MITJANA(A${k - 3}, A${k - 2}, A${k - 1})`) : act(k));
  const students = Array.from({ length: 28 }, (_, i) => `s${i}`);
  const value = (s: string, a: string): GradeValue => ({ type: 'NUMERIC', score: ((s.length * 7 + a.length * 3 + Number(a.slice(1))) % 10) + 0.5 });
  const t0 = Date.now();
  // Com la graella: un objecte per render, totes les cel·les, mitjanes i notes finals
  for (let render = 0; render < 5; render++) {
    const sc = new GroupScorer({ adjusted: {}, activities: acts, resolveGradeValue: value });
    for (const s of students) {
      for (const a of acts) sc.normalizedScore(s, a);
      sc.finalScore(s);
    }
    for (const a of acts) sc.columnAverage(a, students);
  }
  const ms = Date.now() - t0;
  check(`classe gran: 5 renders complets en menys d'1 s (${ms} ms)`, ms < 1000, `${ms} ms`);
}
