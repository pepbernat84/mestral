/**
 * src/services/calculations/round.ts
 *
 * Arrodonir notes com es fa a mà.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: els ordinadors guarden els decimals en binari i
 * hi deixen un soroll minúscul. La mitjana de 2,3 · 6,1 · 6,6 és 5 just, però en
 * surt 4,999999999999999: a pantalla es veia «5» i, en canvi, el nivell era NA, la
 * nota sortia en vermell i l'alumne a «necessita atenció». Passava en una de cada
 * cent mitjanes exactes de 5, 7 o 9.
 *
 * Regla de tota l'app: **el que es veu és el que compta**. Un nivell, un aprovat o
 * un avís es decideixen amb la nota de dos decimals que té el docent davant.
 */

/** Treu el soroll binari (4,999999999999999 → 5) sense tocar cap decimal de veritat. */
export function clean(n: number): number {
  if (!Number.isFinite(n)) return n;
  return Math.round(n * 1e9) / 1e9;
}

/** Arrodoneix amb els decimals indicats (8,345 → 8,35, i no 8,34 pel soroll binari). */
export function roundTo(n: number, decimals = 2): number {
  if (!Number.isFinite(n)) return n;
  const f = 10 ** Math.max(0, Math.min(9, decimals));
  return Math.round(clean(n * f)) / f;
}

/** La nota, tal com es veu (dos decimals), arriba al llindar? Un «5» a pantalla sempre aprova. */
export function reaches(score: number, threshold: number): boolean {
  return roundTo(score, 2) >= threshold;
}

/** Nota mínima per aprovar (sobre 10). */
export const PASS_MARK = 5;

export const isPass = (score: number): boolean => reaches(score, PASS_MARK);
