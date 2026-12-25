/**
 * src/services/grades/convert-grades.ts
 *
 * Què passa amb les notes que ja hi ha quan es canvia el tipus o l'escala d'una activitat.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: en passar una activitat de «sobre 10» a «sobre 20», un 8
 * es veia com a «8/20» però continuava comptant com un 8. I en passar-la de número a
 * nivells, les caselles semblaven buides però les notes velles encara feien mitjana. Ara,
 * abans de desar, es diu quantes notes hi ha i el docent tria: passar-les al sistema nou o
 * deixar-les (services/calculations/grade-normalization.ts només compta el que es veu).
 */

import type { Activity, EvaluationType, Grade, GradeValue, QualitativeLevelOption } from '../../types/models';
import { DEFAULT_QUALITATIVE_LEVELS } from '../../types/models';
import { normalizeGradeScore, scoreToQualitativeLevel } from '../calculations/grade-normalization';
import { formatNota } from '../calculations/format';
import { roundTo } from '../calculations/round';
import { gradeMark } from './grade-marks';

export interface GradeConversion {
  /**
   * SCALE: canvia el màxim · TYPE: canvia el tipus i es poden passar · LEVELS: s'han canviat
   * els codis dels nivells · HIDDEN: canvia a un tipus que no es pot deduir (rúbrica, fórmula).
   */
  kind: 'SCALE' | 'TYPE' | 'LEVELS' | 'HIDDEN';
  /** Notes afectades (sense NP ni exempts, que valen per a tots els tipus). */
  gradeIds: string[];
  /** Es poden passar al sistema nou. */
  canConvert: boolean;
  /** Es poden deixar amb el mateix número (canvi d'escala, i cap nota passa del màxim nou). */
  canKeepNumber: boolean;
  /** Un exemple real: «8 de 10 → 16 de 20», «8,5 → AN». */
  convertExample?: string;
  keepExample?: string;
  convert: (value: GradeValue) => GradeValue;
  keepNumber: (value: GradeValue) => GradeValue;
}

const maxOf = (a: Activity) => a.config?.numericConfig?.maxScore || 10;
const levelsOf = (a: Activity): QualitativeLevelOption[] => {
  const own = a.config?.qualitativeConfig?.allowedLevels;
  return own && own.length > 0 ? own : DEFAULT_QUALITATIVE_LEVELS;
};
const GRADED: EvaluationType[] = ['NUMERIC', 'QUALITATIVE', 'RUBRIC'];
const same = (v: GradeValue) => v;

export function planGradeConversion(before: Activity, after: Activity, grades: Grade[]): GradeConversion | null {
  if (!GRADED.includes(before.evaluationType)) return null;
  // Les que ara es veuen: del tipus de l'activitat i sense marca
  const shown = grades.filter(g => !g.isDeleted && g.activityId === before.id && g.value && !gradeMark(g.value) && g.value.type === before.evaluationType);
  if (shown.length === 0) return null;
  const gradeIds = shown.map(g => g.id);
  const values = shown.map(g => g.value as GradeValue);

  if (before.evaluationType === after.evaluationType) {
    if (after.evaluationType === 'NUMERIC') {
      const from = maxOf(before), to = maxOf(after);
      if (from === to) return null;
      const score = (v: GradeValue) => (v.type === 'NUMERIC' ? v.score : 0);
      const convert = (v: GradeValue): GradeValue => (v.type === 'NUMERIC' ? { ...v, score: roundTo((v.score / from) * to, 2), maxScore: to } : v);
      const sample = values.find(v => score(v) > 0) ?? values[0];
      return {
        kind: 'SCALE', gradeIds, canConvert: true,
        canKeepNumber: values.every(v => score(v) <= to),
        convertExample: `${formatNota(score(sample))} de ${formatNota(from)} → ${formatNota(score(convert(sample)))} de ${formatNota(to)}`,
        keepExample: `${formatNota(score(sample))} de ${formatNota(from)} → ${formatNota(score(sample))} de ${formatNota(to)}`,
        convert,
        keepNumber: v => (v.type === 'NUMERIC' ? { ...v, maxScore: to } : v),
      };
    }
    if (after.evaluationType === 'QUALITATIVE') {
      const oldLevels = levelsOf(before), newLevels = levelsOf(after);
      const known = new Set(newLevels.map(l => l.code));
      const lost = shown.filter(g => g.value?.type === 'QUALITATIVE' && !known.has(g.value.level));
      if (lost.length === 0) return null;
      const oldCodes = new Set(oldLevels.map(l => l.code));
      const convert = (v: GradeValue): GradeValue => {
        if (v.type !== 'QUALITATIVE' || known.has(v.level)) return v;
        // El nivell que ara és al mateix lloc, si és nou (s'ha canviat el codi); si no, el que toca per puntuació
        const at = oldLevels.findIndex(l => l.code === v.level);
        const renamed = at >= 0 && newLevels.length === oldLevels.length && !oldCodes.has(newLevels[at].code) ? newLevels[at] : undefined;
        const next = renamed ?? scoreToQualitativeLevel(normalizeGradeScore(v, before) ?? 0, newLevels);
        return { ...v, level: next.code, label: next.label };
      };
      const sample = lost[0].value as GradeValue & { level: string };
      return {
        kind: 'LEVELS', gradeIds: lost.map(g => g.id), canConvert: true, canKeepNumber: false,
        convertExample: `${sample.level} → ${(convert(sample) as { level: string }).level}`,
        convert, keepNumber: same,
      };
    }
    return null;
  }

  if (after.evaluationType === 'NUMERIC' || after.evaluationType === 'QUALITATIVE') {
    const levels = levelsOf(after), max = maxOf(after);
    const convert = (v: GradeValue): GradeValue => {
      const score = normalizeGradeScore(v, before);
      if (score === null) return v;
      if (after.evaluationType === 'NUMERIC') return { type: 'NUMERIC', score: roundTo((score / 10) * max, 2), maxScore: max };
      const level = scoreToQualitativeLevel(score, levels);
      return { type: 'QUALITATIVE', level: level.code, label: level.label };
    };
    const describe = (v: GradeValue): string =>
      v.type === 'QUALITATIVE' ? String(v.level) : v.type === 'NUMERIC' ? formatNota(v.score) : formatNota(normalizeGradeScore(v, before));
    return { kind: 'TYPE', gradeIds, canConvert: true, canKeepNumber: false, convertExample: `${describe(values[0])} → ${describe(convert(values[0]))}`, convert, keepNumber: same };
  }
  return { kind: 'HIDDEN', gradeIds, canConvert: false, canKeepNumber: false, convert: same, keepNumber: same };
}
