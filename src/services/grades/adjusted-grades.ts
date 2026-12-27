/**
 * src/services/grades/adjusted-grades.ts
 *
 * Nota final d'una àrea decidida pel docent, en lloc de la que surt del càlcul.
 *
 * PER QUÈ: la nota final era sempre la calculada. Si un alumne tenia un 6,9 i el docent
 * creia que li corresponia un AN, l'única manera era tocar-li la nota d'una activitat, que
 * llavors ja no deia la veritat. L'ajust es desa a la fitxa de l'alumne, per trimestre i
 * àrea, amb la nota que donava el càlcul: no es perd mai i, si després canvia, es diu.
 */

import type { AdjustedGrade, QualitativeLevelOption, Student } from '../../types/models';
import { formatNota } from '../calculations/format';
import { levelsByThreshold } from '../calculations/grade-normalization';
import { reaches, roundTo } from '../calculations/round';

/** Alumne → «trimestre|àrea» → nota ajustada. */
export type AdjustedGrades = Record<string, Record<string, AdjustedGrade>>;

/** Els ajustos de la classe. Un que no s'entén no compta: es torna a veure la nota calculada. */
export function adjustedGradesOf(students: Pick<Student, 'id' | 'adjustedGrades'>[]): AdjustedGrades {
  const out: AdjustedGrades = {};
  for (const s of students) {
    const good = Object.entries(s.adjustedGrades ?? {}).filter(([, x]) => typeof x?.score === 'number' && x.score >= 0 && x.score <= 10);
    if (good.length > 0) out[s.id] = Object.fromEntries(good);
  }
  return out;
}

/**
 * La nota que deixa un alumne en un nivell movent-la tan poc com es pot: de 6,9 a AN, un 7;
 * de 7,2 a AS, un 6,9. Sense nota calculada, la que val aquell nivell (AN, un 7,5).
 */
export function scoreForLevel(levels: QualitativeLevelOption[], code: string, calculated: number | null): number {
  const scale = levelsByThreshold(levels);
  const i = scale.findIndex(l => l.code === code);
  if (i < 0) return calculated ?? 0;
  const from = scale[i].minScoreThreshold;
  const upTo = i > 0 ? scale[i - 1].minScoreThreshold : Infinity;
  if (calculated === null) {
    const own = scale[i].numericalEquivalent;
    return typeof own === 'number' && own >= from && own < upTo ? own : from;
  }
  if (!reaches(calculated, from)) return from;
  if (reaches(calculated, upTo)) return Math.max(from, roundTo(upTo - 0.1, 2));
  return roundTo(calculated, 2);
}

/** Fins a quantes dècimes del nivell següent es considera que una nota és a la frontera. */
const NEAR = 0.2;

export interface NearNext { gap: number; target: string }

/** Què li falta a una nota per arribar al nivell següent (sense nivells, a l'enter següent), si és ben a prop. */
export function nearNext(score: number, levels: QualitativeLevelOption[] | null): NearNext | null {
  const shown = roundTo(score, 2);
  const steps = levels
    // (el més baix no és «el següent» de ningú)
    ? levelsByThreshold(levels).slice(0, -1).map(l => ({ at: l.minScoreThreshold, target: l.code }))
    : Array.from({ length: 10 }, (_, i) => ({ at: i + 0.5, target: String(i + 1) }));
  const next = steps.filter(s => s.at > shown).sort((a, b) => a.at - b.at)[0];
  const gap = next ? roundTo(next.at - shown, 2) : Infinity;
  return gap <= NEAR ? { gap, target: next.target } : null;
}

/** «a 0,1 de l'AN», «a 0,05 del 7». */
export const describeNear = ({ gap, target }: NearNext): string =>
  `a ${formatNota(gap, 2)} ${/^([aeiouh]|1$)/i.test(target) ? 'de l\'' : 'del '}${target}`;

/**
 * El càlcul ha canviat prou, des que es va ajustar, perquè el docent s'ho torni a mirar: ja
 * donaria un altre nivell (o un altre enter), o ja arriba a la nota ajustada, que en lloc de
 * pujar-la ara la baixaria. `mark` diu el nivell o l'enter d'una nota.
 */
export function isOutdated(adjusted: AdjustedGrade, calculated: number | null, mark: (score: number) => string): boolean {
  const then = typeof adjusted.calculated === 'number' ? adjusted.calculated : null;
  if (then === null || calculated === null) return then !== calculated;
  if (roundTo(then, 2) === roundTo(calculated, 2)) return false;
  return mark(then) !== mark(calculated) || Math.sign(adjusted.score - then) !== Math.sign(roundTo(adjusted.score - calculated, 2));
}
