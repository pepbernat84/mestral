/**
 * src/services/grades/parse-grade-input.ts
 *
 * El que el docent escriu en una casella de nota numèrica (lògica pura).
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: la graella, «Per activitat», el plànol, els equips i
 * «la mateixa nota a tothom» ho llegien cadascú a la seva manera. Des del plànol o d'un
 * equip es podia desar un 85 en una activitat sobre 10, i només la graella entenia NP i EX.
 */

import type { GradeValue } from '../../types/models';
import { formatNota } from '../calculations/format';
import { parseDecimal } from '../calculations/parse-number';
import { roundTo } from '../calculations/round';
import { markValue, parseMarkInput } from './grade-marks';

export type GradeInput =
  /** Casella buida: treure la nota. */
  | { kind: 'EMPTY' }
  | { kind: 'VALUE'; value: GradeValue }
  | { kind: 'INVALID'; message: string };

export function parseGradeInput(text: string, maxScore: number): GradeInput {
  const typed = text.trim();
  if (typed === '') return { kind: 'EMPTY' };
  const mark = parseMarkInput(typed);
  if (mark) return { kind: 'VALUE', value: markValue(mark) };
  const n = parseDecimal(typed);
  if (n === null) {
    return { kind: 'INVALID', message: `«${typed}» no és un nombre (o escriu NP per a no presentat, EX per a exempt).` };
  }
  if (n < 0 || n > maxScore) {
    return { kind: 'INVALID', message: `La nota ha d'estar entre 0 i ${formatNota(maxScore)}.` };
  }
  return { kind: 'VALUE', value: { type: 'NUMERIC', score: roundTo(n, 2), maxScore } };
}
