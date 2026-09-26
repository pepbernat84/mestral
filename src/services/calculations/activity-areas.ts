/**
 * src/services/calculations/activity-areas.ts
 *
 * Àrees d'una activitat i el pes que hi té.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: un projecte pot ser de Català i de
 * Matemàtiques alhora. Totes les vistes que filtren o calculen per àrea
 * (graella, «Per àrea», butlletí, fitxa de l'alumne) han de fer servir aquestes
 * funcions en lloc de llegir `activity.subject`, que només és l'àrea principal.
 *
 * Regles:
 *  - L'activitat compta sencera a cada àrea on és, amb el pes d'aquella àrea.
 *  - A la mitjana global (totes les àrees juntes) compta UNA sola vegada, amb
 *    el pes general: si no, un projecte de dues àrees pesaria el doble.
 */

import { Activity } from '../../types/models';

export const NO_AREA = 'ALTRES';

/** Àrees on compta l'activitat (mai buit). */
export function activityAreas(activity: Pick<Activity, 'subject' | 'subjects'>): string[] {
  const list = (activity.subjects ?? []).filter(Boolean);
  if (list.length > 0) return Array.from(new Set(list));
  return [activity.subject ?? NO_AREA];
}

export function isInArea(activity: Pick<Activity, 'subject' | 'subjects'>, area: string): boolean {
  return activityAreas(activity).includes(area);
}

export function isInAnyArea(activity: Pick<Activity, 'subject' | 'subjects'>, areas: string[]): boolean {
  if (areas.length === 0) return true;
  const own = activityAreas(activity);
  return areas.some(a => own.includes(a));
}

/** Pes general de l'activitat (el que es fa servir a la mitjana global). */
export function baseWeight(activity: Pick<Activity, 'weight'>): number {
  return activity.weight !== undefined && activity.weight !== null ? activity.weight : 1;
}

/** Pes de l'activitat dins d'una àrea concreta. */
export function areaWeight(activity: Pick<Activity, 'weight' | 'subjectWeights'>, area: string): number {
  const w = activity.subjectWeights?.[area];
  return typeof w === 'number' && w >= 0 ? w : baseWeight(activity);
}

/** Normalitza les àrees i pesos abans de desar una activitat. */
export function withAreas<T extends Partial<Activity>>(
  activity: T,
  areas: string[],
  weights: Record<string, number>
): T {
  const clean = Array.from(new Set(areas.filter(Boolean)));
  if (clean.length <= 1) {
    const { subjects, subjectWeights, ...rest } = activity as any;
    return { ...rest, subject: clean[0] ?? activity.subject } as T;
  }
  const subjectWeights: Record<string, number> = {};
  for (const a of clean) {
    const w = weights[a];
    if (typeof w === 'number' && w >= 0 && w !== baseWeight(activity as Activity)) subjectWeights[a] = w;
  }
  return {
    ...activity,
    subject: clean[0],
    subjects: clean,
    ...(Object.keys(subjectWeights).length > 0 ? { subjectWeights } : { subjectWeights: undefined }),
  } as T;
}
