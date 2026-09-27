/**
 * src/services/activities/column-order.ts
 *
 * Ordre de les columnes de la graella.
 *
 * Per defecte les activitats van per data i, dins el mateix dia, per codi
 * (A1, A2… A10: numèric, no alfabètic). Quan el docent mou una columna,
 * totes les activitats de la classe reben `position` i a partir d'aquí mana
 * aquest ordre. Les activitats creades després (sense `position`) van al
 * final, per data.
 *
 * Moure columnes no toca cap fórmula: les fórmules fan servir el codi estable
 * de cada activitat, no la posició (vegeu activity-codes.ts).
 */

import { Activity } from '../../types/models';

const codeNumber = (a: Activity): number => {
  const m = /^A(\d+)$/i.exec(a.code ?? '');
  return m ? parseInt(m[1], 10) : Number.MAX_SAFE_INTEGER;
};

const hasPosition = (a: Activity): boolean => typeof a.position === 'number' && Number.isFinite(a.position);

/** Comparador de columnes: posició triada pel docent; si no n'hi ha, data i codi. */
export function compareActivityColumns(a: Activity, b: Activity): number {
  const pa = hasPosition(a), pb = hasPosition(b);
  if (pa && pb) return a.position! - b.position! || a.id.localeCompare(b.id);
  if (pa !== pb) return pa ? -1 : 1;
  return a.date.localeCompare(b.date) || codeNumber(a) - codeNumber(b) || a.id.localeCompare(b.id);
}

export function sortActivityColumns<T extends Activity>(activities: T[]): T[] {
  return [...activities].sort(compareActivityColumns);
}

/** Hi ha algun ordre manual (per mostrar «Tornar a l'ordre per data»). */
export function hasManualOrder(activities: Activity[]): boolean {
  return activities.some(a => !a.isDeleted && hasPosition(a));
}

/**
 * Mou una columna entre les visibles i retorna les activitats que canvien
 * (ja amb `position` i `updatedAt` nous) per desar-les.
 *
 * Les columnes amagades pel filtre (un altre trimestre o una altra àrea) no es
 * mouen: només es reordenen entre elles les visibles, dins els mateixos llocs.
 *
 * @param targetIndex posició final de la columna dins la llista de visibles.
 */
export function moveActivityColumn(options: {
  activities: Activity[];
  visibleIds: string[];
  activityId: string;
  targetIndex: number;
  now: string;
}): Activity[] {
  const { activities, visibleIds, activityId, now } = options;
  const all = sortActivityColumns(activities.filter(a => !a.isDeleted));
  const visibleSet = new Set(visibleIds);
  const visible = all.filter(a => visibleSet.has(a.id));
  const from = visible.findIndex(a => a.id === activityId);
  if (from < 0) return [];
  const to = Math.max(0, Math.min(options.targetIndex, visible.length - 1));

  const reordered = [...visible];
  const [moved] = reordered.splice(from, 1);
  reordered.splice(to, 0, moved);

  // Les visibles ocupen els mateixos llocs que abans, en l'ordre nou
  let k = 0;
  const finalOrder = all.map(a => (visibleSet.has(a.id) ? reordered[k++] : a));

  // Deixar-la anar al mateix lloc no ha de desar res (ni fixar l'ordre per data)
  if (finalOrder.every((a, i) => a.id === all[i].id)) return [];

  const changed: Activity[] = [];
  finalOrder.forEach((a, i) => {
    if (a.position !== i) changed.push({ ...a, position: i, updatedAt: now });
  });
  return changed;
}

/** Treu l'ordre manual: totes tornen a anar per data i codi. */
export function clearActivityOrder(activities: Activity[], now: string): Activity[] {
  return activities
    .filter(a => hasPosition(a))
    .map(a => {
      const { position: _drop, ...rest } = a;
      return { ...rest, updatedAt: now } as Activity;
    });
}
