/**
 * src/services/calculations/term-area.ts
 *
 * Trimestre i àrea: la clau amb què es desen, a la fitxa de l'alumne, les coses que són
 * d'una avaluació i no de tot el curs (el que s'ha posat al GestIB, la nota ajustada).
 */

/** Un trimestre o tot el curs (l'avaluació final). */
export type Term = 'ALL' | 'T1' | 'T2' | 'T3';

export const TERMS: readonly Term[] = ['T1', 'T2', 'T3', 'ALL'];

export const TERM_LABEL: Record<Term, string> = { ALL: 'tot el curs', T1: '1r trimestre', T2: '2n trimestre', T3: '3r trimestre' };

/** «T1|MATES». */
export const termAreaKey = (term: Term, area: string): string => `${term}|${area}`;

export function splitTermArea(key: string): { term: Term; area: string } {
  const cut = key.indexOf('|');
  return { term: key.slice(0, cut) as Term, area: key.slice(cut + 1) };
}
