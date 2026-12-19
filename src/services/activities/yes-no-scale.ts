/**
 * src/services/activities/yes-no-scale.ts
 *
 * Tipus d'activitat «Sí / No / A vegades» (p. ex. «Ha fet els deures?»).
 *
 * No és un tipus nou de dades: és una activitat qualitativa amb aquests tres
 * nivells propis (qualitativeConfig.allowedLevels). Així ho entén tota l'app
 * (graella, mitjanes, butlletins, còpies, sincronització) i també les versions
 * antigues, que ja sabien llegir nivells propis per activitat.
 *
 * Per a les mitjanes: Sí = 10, A vegades = 5, No = 0 (el docent ho pot canviar
 * a l'activitat). Les noves es creen amb pes 0 (seguiment, no compten a la nota);
 * el docent hi pot posar pes si vol que comptin.
 */

import { QualitativeLevelOption } from '../../types/models';

export const YES_NO_LEVELS: QualitativeLevelOption[] = [
  { code: 'SI', label: 'Sí', shortLabel: 'Sí', color: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100', numericalEquivalent: 10, minScoreThreshold: 7.5 },
  { code: 'AV', label: 'A vegades', shortLabel: 'A vegades', color: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100', numericalEquivalent: 5, minScoreThreshold: 2.5 },
  { code: 'NO', label: 'No', shortLabel: 'No', color: 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100', numericalEquivalent: 0, minScoreThreshold: 0 },
];

export function yesNoLevels(): QualitativeLevelOption[] {
  return JSON.parse(JSON.stringify(YES_NO_LEVELS));
}

/** Una escala qualitativa és la de «Sí / No / A vegades» (pels codis). */
export function isYesNoScale(levels?: QualitativeLevelOption[]): boolean {
  if (!levels || levels.length !== YES_NO_LEVELS.length) return false;
  const codes = new Set(levels.map(l => String(l.code).toUpperCase()));
  return YES_NO_LEVELS.every(l => codes.has(l.code));
}
