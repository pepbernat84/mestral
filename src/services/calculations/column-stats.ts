/**
 * src/services/calculations/column-stats.ts
 *
 * Estadístiques d'una columna (una activitat): quants en tenen nota, mitjana,
 * mediana, mínim i màxim, aprovats i suspesos i la distribució de les notes
 * (histograma de 0 a 10 per trams d'un punt). Lògica pura.
 */

import { PASS_MARK, clean, isPass, roundTo } from './round';

export { PASS_MARK };

export interface ColumnStats {
  /** Alumnes que fan l'activitat. */
  total: number;
  /** Amb nota (NP inclòs, que compta com un 0). */
  graded: number;
  np: number;
  exempt: number;
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  passed: number;
  failed: number;
  /** 10 trams: [0,1), [1,2) … [9,10]. Cada un, els ids dels alumnes. */
  bins: string[][];
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Tram d'una nota 0-10, tal com es veu (el 10 va al darrer tram). */
export function binOf(score: number): number {
  return Math.min(9, Math.max(0, Math.floor(roundTo(score, 2))));
}

export function columnStats(
  students: { id: string; score: number | null; mark?: 'NP' | 'EXEMPT' | null }[]
): ColumnStats {
  const bins: string[][] = Array.from({ length: 10 }, () => []);
  const scores: number[] = [];
  let np = 0;
  let exempt = 0;
  for (const s of students) {
    if (s.mark === 'EXEMPT') { exempt++; continue; }
    if (s.mark === 'NP') np++;
    if (s.score === null || !Number.isFinite(s.score)) continue;
    scores.push(s.score);
    bins[binOf(s.score)].push(s.id);
  }
  const passed = scores.filter(isPass).length;
  return {
    total: students.length,
    graded: scores.length,
    np,
    exempt,
    mean: scores.length ? clean(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    median: median(scores),
    min: scores.length ? Math.min(...scores) : null,
    max: scores.length ? Math.max(...scores) : null,
    passed,
    failed: scores.length - passed,
    bins,
  };
}

export const binLabel = (i: number) => (i === 9 ? '9–10' : `${i}–${i + 1}`);
