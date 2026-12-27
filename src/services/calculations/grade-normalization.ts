/**
 * src/services/calculations/grade-normalization.ts
 *
 * Conversió de qualsevol tipus de nota a una puntuació 0-10 comparable, que és
 * la base de les mitjanes, els butlletins, les fórmules i els equips cooperatius.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 * La conversió estava escrita a mà tres vegades (graella, butlletins i grups
 * cooperatius), amb els valors del barem qualitatiu fixats dins un `switch`:
 *
 *     case 'AE': return 9.5; ... default: return null;
 *
 * Això volia dir que qualsevol nivell qualitatiu que no fos exactament
 * AE/AN/AS/NA valia `null` i **desapareixia en silenci** de les mitjanes i de la
 * nota final, tot i que l'activitat el mostrava correctament a la graella. A la
 * versió dels grups cooperatius era encara pitjor: la cadena de ternaris acabava
 * amb un `: 3.5` implícit, de manera que un nivell desconegut es comptava com a
 * "No Assolit" en repartir els equips.
 *
 * A sobre, el camp `numericalEquivalent` de QualitativeLevelOption existia al
 * model i no el llegia ningú.
 */

import { gradeMark } from '../grades/grade-marks';
import { clean, reaches } from './round';
import {
  Activity,
  GradeValue,
  QualitativeLevelOption,
  DEFAULT_QUALITATIVE_LEVELS,
} from '../../types/models';

/** Extrems del barem en escala 0-10. Amb 4 nivells reprodueixen 9,5 / 7,5 / 5,5 / 3,5. */
const SCALE_TOP = 9.5;
const SCALE_BOTTOM = 3.5;

/**
 * Puntuació 0-10 d'un nivell qualitatiu.
 *
 * Ordre de resolució:
 *  1. El `numericalEquivalent` que hagi definit l'escala pròpia de l'activitat.
 *  2. El `numericalEquivalent` del barem oficial (cobreix AE/AN/AS/NA encara que
 *     l'escala de l'activitat en sigui una còpia sense equivalents numèrics).
 *  3. La posició dins l'escala de la mateixa activitat, interpolant entre 9,5 i 3,5.
 *     Amb l'escala estàndard de 4 nivells dona exactament els valors de sempre.
 *  4. null, només si no hi ha ni escala ni codi conegut.
 */
export function qualitativeLevelScore(
  level: string,
  allowedLevels?: QualitativeLevelOption[]
): number | null {
  if (!level) return null;

  const scale = allowedLevels && allowedLevels.length > 0 ? allowedLevels : undefined;

  // 1. Equivalent numèric explícit de l'escala de l'activitat
  const own = scale?.find(l => l.code === level);
  if (own && typeof own.numericalEquivalent === 'number') {
    return own.numericalEquivalent;
  }
  if (own && typeof own.minScoreThreshold === 'number') {
    return own.minScoreThreshold;
  }

  // 2. Equivalent numèric del barem qualitatiu per defecte
  const official = DEFAULT_QUALITATIVE_LEVELS.find(l => l.code === level);
  if (official && typeof official.numericalEquivalent === 'number') {
    return official.numericalEquivalent;
  }

  // 3. Posició dins l'escala de l'activitat (de millor a pitjor)
  if (scale && own) {
    const index = scale.indexOf(own);
    if (scale.length === 1) return SCALE_TOP;
    const step = (SCALE_TOP - SCALE_BOTTOM) / (scale.length - 1);
    return SCALE_TOP - index * step;
  }

  // 4. Nivell desconegut i sense escala: no ens l'inventam.
  return null;
}

/** Els nivells, del més alt al més baix, cadascun amb el seu llindar (el declarat o, si no en té, el que li toca). */
export function levelsByThreshold(allowedLevels?: QualitativeLevelOption[]): (QualitativeLevelOption & { minScoreThreshold: number })[] {
  const scale = allowedLevels && allowedLevels.length > 0 ? allowedLevels : DEFAULT_QUALITATIVE_LEVELS;
  return scale.map((lvl, idx) => {
    let threshold = lvl.minScoreThreshold;
    if (typeof threshold !== 'number') {
      const off = DEFAULT_QUALITATIVE_LEVELS.find(d => d.code === lvl.code);
      if (off && typeof off.minScoreThreshold === 'number') {
        threshold = off.minScoreThreshold;
      } else if (typeof lvl.numericalEquivalent === 'number') {
        threshold = Math.max(0, lvl.numericalEquivalent - 0.5);
      } else {
        threshold = scale.length <= 1 ? 0 : 10 - (idx + 1) * (10 / scale.length);
      }
    }
    return { ...lvl, minScoreThreshold: threshold };
  }).sort((a, b) => b.minScoreThreshold - a.minScoreThreshold);
}

/**
 * Converteix una puntuació numèrica 0-10 (com una nota final o columna calculada)
 * a la seva categoria qualitativa corresponent segons els llindars configurats.
 */
export function scoreToQualitativeLevel(
  score: number,
  allowedLevels?: QualitativeLevelOption[]
): QualitativeLevelOption {
  const levels = levelsByThreshold(allowedLevels);
  // Si la nota és inferior a tots els llindars, el més baix (p. ex. NA)
  return levels.find(l => reaches(score, l.minScoreThreshold)) ?? levels[levels.length - 1];
}

const GRADED_TYPES = ['NUMERIC', 'QUALITATIVE', 'RUBRIC'];

/**
 * La nota és del tipus que té ara l'activitat (o és NP o exempta, que valen per a tots)?
 * Si se n'ha canviat el tipus sense convertir les notes, les velles es conserven però no
 * surten a la graella i, per tant, no han de comptar: el que es veu és el que compta.
 */
export function gradeFitsActivity(value: GradeValue | null | undefined, activity: Pick<Activity, 'evaluationType'> | undefined): boolean {
  if (!value || !activity || gradeMark(value)) return true;
  return !(GRADED_TYPES.includes(activity.evaluationType) && GRADED_TYPES.includes(value.type) && activity.evaluationType !== value.type);
}

/**
 * Converteix qualsevol nota a la seva puntuació 0-10 comparable.
 * `activity` és opcional però recomanable: és el que permet respectar les escales
 * qualitatives personalitzades i el `maxScore` configurat de les numèriques.
 */
export function normalizeGradeScore(
  value: GradeValue | null | undefined,
  activity?: Activity
): number | null {
  if (!value) return null;
  // NP compta com un 0 i Exempt no compta (grade-marks.ts), sigui quin sigui el tipus de l'activitat
  const mark = gradeMark(value);
  if (mark === 'NP') return 0;
  if (mark === 'EXEMPT') return null;
  if (!gradeFitsActivity(value, activity)) return null;

  switch (value.type) {
    case 'NUMERIC': {
      if (value.score === undefined || value.score === null) return null;
      // L'escala és la de l'activitat (la que es veu al costat de la nota: «8/20»), no la que
      // tenia quan es va posar. I mai més d'un 10, encara que n'hi hagi quedat alguna per damunt.
      const maxScore = activity?.config?.numericConfig?.maxScore || value.maxScore || 10;
      return clean(Math.min(10, Math.max(0, (value.score / maxScore) * 10)));
    }

    case 'RUBRIC':
      // Exacte a partir dels punts: el percentatge desat va arrodonit a l'enter
      // (25/30 = 83 %) i feia sortir un 8,3 en lloc d'un 8,33.
      if (typeof value.totalScore === 'number' && typeof value.maxTotalScore === 'number' && value.maxTotalScore > 0) {
        return clean((value.totalScore / value.maxTotalScore) * 10);
      }
      return value.percentage !== undefined ? value.percentage / 10 : null;

    case 'QUALITATIVE':
      return qualitativeLevelScore(
        value.level,
        activity?.config?.qualitativeConfig?.allowedLevels
      );

    case 'CALCULATED':
      return value.score !== undefined ? value.score : null;

    default:
      return null;
  }
}
