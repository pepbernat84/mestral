/**
 * src/services/rubrics/rubric-levels.ts
 *
 * Rúbriques en blanc i nombre de nivells (columnes).
 *
 * - Una activitat nova de tipus rúbrica comença EN BLANC: abans sortia una
 *   rúbrica d'exemple de tres criteris i el docent l'havia d'esborrar sencera.
 * - El docent tria quants nivells té la rúbrica (3, 4, 5…). Els punts van de
 *   N (el millor) a 1, com a les rúbriques del banc.
 */

import { RubricCriterionConfig } from '../../types/models';

export const MIN_RUBRIC_LEVELS = 2;
export const MAX_RUBRIC_LEVELS = 6;
export const DEFAULT_RUBRIC_LEVELS = 4;

const newId = () => 'crit-' + Math.random().toString(36).substring(2, 9);

/** Punts per defecte d'una rúbrica de n nivells: n, n-1, … 1. */
const defaultPoints = (n: number) => Array.from({ length: n }, (_, i) => n - i);

export function blankCriterion(levelCount = DEFAULT_RUBRIC_LEVELS): RubricCriterionConfig {
  return {
    id: newId(),
    title: '',
    weight: 1,
    levels: defaultPoints(levelCount).map(points => ({ title: '', points, description: '' })),
  };
}

export function blankRubric(levelCount = DEFAULT_RUBRIC_LEVELS): RubricCriterionConfig[] {
  return [blankCriterion(levelCount)];
}

/** Nivells de la rúbrica (el del criteri que en té més). */
export function rubricLevelCount(criteria: RubricCriterionConfig[]): number {
  const n = Math.max(0, ...criteria.map(c => c.levels.length));
  return n > 0 ? n : DEFAULT_RUBRIC_LEVELS;
}

/** El docent hi ha escrit alguna cosa (per demanar confirmació abans d'esborrar). */
export function rubricHasContent(criteria: RubricCriterionConfig[]): boolean {
  return criteria.some(c => c.title.trim() !== '' || c.levels.some(l => l.title.trim() !== '' || l.description.trim() !== ''));
}

/** Passar a n nivells faria perdre text dels nivells que sobren. */
export function levelsToDropHaveContent(criteria: RubricCriterionConfig[], n: number): boolean {
  return criteria.some(c => c.levels.slice(n).some(l => l.title.trim() !== '' || l.description.trim() !== ''));
}

/**
 * Canvia el nombre de nivells de tots els criteris. Es conserven els textos
 * dels nivells que hi continuen (per posició: el primer és el millor).
 * Si els punts eren els de sempre (n … 1) es tornen a numerar; si el docent
 * els havia canviat, es respecten i els nivells nous continuen per sota.
 */
export function resizeRubricLevels(criteria: RubricCriterionConfig[], n: number): RubricCriterionConfig[] {
  const size = Math.max(MIN_RUBRIC_LEVELS, Math.min(MAX_RUBRIC_LEVELS, Math.round(n)));
  return criteria.map(c => {
    const oldPoints = c.levels.map(l => l.points);
    const wasDefault = oldPoints.length > 0 && oldPoints.every((p, i) => p === oldPoints.length - i);
    const kept = c.levels.slice(0, size);
    const levels = [...kept];
    while (levels.length < size) {
      const last = levels[levels.length - 1]?.points ?? size;
      levels.push({ title: '', points: Math.max(0, last - 1), description: '' });
    }
    const renumbered = wasDefault || c.levels.length === 0
      ? levels.map((l, i) => ({ ...l, points: size - i }))
      : levels;
    return { ...c, levels: renumbered };
  });
}
