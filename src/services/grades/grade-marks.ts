/**
 * src/services/grades/grade-marks.ts
 *
 * «NP» (no presentat) i «Exempt» en una cel·la de nota (lògica pura).
 *
 *  - NP compta com un 0 a la mitjana: l'alumne havia de fer l'activitat i no l'ha fet.
 *  - Exempt no compta: l'alumne no l'havia de fer (adaptació, malaltia llarga…), i la
 *    mitjana es fa amb la resta. Una cel·la buida tampoc compta, però és una nota
 *    que FALTA: per això les fórmules avisen d'una buida i no d'una exempta.
 *
 * COM ES GUARDEN (important per a la sincronització): amb els tipus de nota que ja
 * existien i una marca afegida, perquè un co-tutor amb una versió anterior de
 * Mestral pugui continuar llegint el fitxer de Drive (un tipus nou el faria
 * il·legible per a ell) i, a més, compti el mateix:
 *  - NP     = nota numèrica 0 amb `mark: 'NP'`      → una versió antiga hi veu un 0.
 *  - Exempt = nivell «EXEMPT» amb `mark: 'EXEMPT'`  → una versió antiga no el compta.
 */

import type { GradeValue, NumericGradeValue, QualitativeGradeValue } from '../../types/models';

export type GradeMark = 'NP' | 'EXEMPT';

export const NP_LABEL = 'NP';
export const EXEMPT_LABEL = 'Exempt';

export function npValue(): NumericGradeValue {
  return { type: 'NUMERIC', score: 0, mark: 'NP' };
}

export function exemptValue(): QualitativeGradeValue {
  return { type: 'QUALITATIVE', level: 'EXEMPT', label: 'Exempt', mark: 'EXEMPT' };
}

export function markValue(mark: GradeMark): GradeValue {
  return mark === 'NP' ? npValue() : exemptValue();
}

/** La marca d'una nota, si en té. */
export function gradeMark(value: GradeValue | null | undefined): GradeMark | null {
  const mark = (value as { mark?: unknown } | null | undefined)?.mark;
  if (mark === 'NP' || mark === 'EXEMPT') return mark;
  // Un nivell «EXEMPT» sense marca (p. ex. escrit per una eina externa) també ho és
  if (value?.type === 'QUALITATIVE' && String(value.level).toUpperCase() === 'EXEMPT') return 'EXEMPT';
  return null;
}

/** Text curt per a una cel·la, l'exportació o el butlletí. */
export function markLabel(mark: GradeMark): string {
  return mark === 'NP' ? NP_LABEL : EXEMPT_LABEL;
}

/** Explicació per al títol (passant el ratolí). */
export function markHint(mark: GradeMark): string {
  return mark === 'NP'
    ? 'No presentat: compta com un 0 a la mitjana'
    : 'Exempt: no compta a la mitjana (es fa amb la resta d\'activitats)';
}

/**
 * El que ha escrit el docent a la cel·la és una marca? «NP», «N.P.», «np» → NP;
 * «EX», «EXE», «EXEMPT», «EXEMPTA», «EXEMPCIÓ» → Exempt.
 */
export function parseMarkInput(text: string): GradeMark | null {
  const t = text.trim().toUpperCase().replace(/[.\s]/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (t === 'NP') return 'NP';
  if (t === 'EX' || t === 'EXE' || t === 'EXEMPT' || t === 'EXEMPTA' || t === 'EXEMPCIO') return 'EXEMPT';
  return null;
}
