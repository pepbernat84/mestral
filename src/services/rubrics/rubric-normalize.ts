/**
 * src/services/rubrics/rubric-normalize.ts
 *
 * Posa en forma els criteris d'una rúbrica abans de validar-los o comparar-los.
 *
 * PER QUÈ: un sol criteri sense títol (dades d'una versió antiga, un fitxer
 * importat, un títol esborrat a l'editor) feia que el fitxer sencer de la
 * classe a Drive es rebutgés com a «format que no reconeixem» i la classe
 * deixava de sincronitzar-se. Un text que falta o és massa llarg no ha
 * d'aturar res: es completa o es retalla aquí, i de la mateixa manera a les
 * dues bandes (dades locals i de Drive) perquè la fusió no hi vegi diferències.
 *
 * Lògica pura, sense dependències.
 */

import type { Activity, RubricCriterionConfig, RubricLevelConfig } from '../../types/models';

export const RUBRIC_LIMITS = {
  criterionTitle: 256,
  criterionDescription: 2000,
  levelTitle: 128,
  levelDescription: 2000,
};

const asText = (v: unknown, max: number): string => {
  const s = typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
  return s.length > max ? s.slice(0, max) : s;
};
const asNumber = (v: unknown, fallback: number): number => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
};

function normalizeLevel(raw: unknown): RubricLevelConfig {
  const { title, points, description, ...rest } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  // Mateix ordre de claus que l'esquema: la fusió compara amb JSON.stringify
  return {
    title: asText(title, RUBRIC_LIMITS.levelTitle),
    points: Math.min(1000, Math.max(0, asNumber(points, 0))),
    description: asText(description, RUBRIC_LIMITS.levelDescription),
    ...rest,
  } as RubricLevelConfig;
}

function normalizeCriterion(raw: unknown, index: number): RubricCriterionConfig {
  const { id, title, description, weight, levels, ...rest } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  // Mateix ordre de claus que l'esquema: la fusió compara amb JSON.stringify
  return {
    id: typeof id === 'string' && id ? id : `crit-${index + 1}`,
    title: asText(title, RUBRIC_LIMITS.criterionTitle),
    ...(description === undefined || description === null ? {} : { description: asText(description, RUBRIC_LIMITS.criterionDescription) }),
    weight: Math.min(100, Math.max(0, asNumber(weight, 1))),
    levels: Array.isArray(levels) ? levels.map(normalizeLevel) : [],
    ...rest,
  } as unknown as RubricCriterionConfig;
}

/** Criteris d'una rúbrica, amb tots els camps presents i del tipus correcte. */
export function normalizeRubricCriteria(criteria: unknown): unknown {
  return Array.isArray(criteria) ? criteria.map(normalizeCriterion) : criteria;
}

/**
 * La mateixa activitat amb la rúbrica normalitzada. Si no hi ha res a canviar,
 * retorna el mateix objecte (així no es reescriu res sense necessitat).
 */
export function normalizeActivityRubric<T extends Activity>(activity: T): T {
  const criteria = activity.config?.rubricConfig?.criteria;
  if (!Array.isArray(criteria)) return activity;
  const normalized = normalizeRubricCriteria(criteria) as RubricCriterionConfig[];
  if (JSON.stringify(normalized) === JSON.stringify(criteria)) return activity;
  return {
    ...activity,
    config: { ...activity.config, rubricConfig: { ...activity.config!.rubricConfig, criteria: normalized } },
  };
}
