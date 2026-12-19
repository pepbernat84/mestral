/**
 * src/services/groups/recent-groups.ts
 *
 * Ordre del canviador de classe: les darreres classes obertes a dalt (un
 * especialista salta entre 5è A, 5è B i 6è A tot el matí), i després la resta,
 * del curs més nou al més antic i per nom.
 */

import type { Group } from '../../types/models';

export const RECENT_GROUPS_KEY = 'mestral_recent_groups';
const MAX_RECENT = 8;

/** Posa la classe al davant de la llista de recents. */
export function touchRecent(recent: string[], id: string, max = MAX_RECENT): string[] {
  return [id, ...recent.filter(x => x !== id)].slice(0, max);
}

/** Les classes vives, les recents primer. */
export function orderGroups<G extends Pick<Group, 'id' | 'name' | 'academicYear' | 'isDeleted'>>(groups: G[], recent: string[]): { recent: G[]; others: G[] } {
  const alive = groups.filter(g => !g.isDeleted);
  const byId = new Map(alive.map(g => [g.id, g]));
  const recentList = recent.map(id => byId.get(id)).filter((g): g is G => !!g);
  const inRecent = new Set(recentList.map(g => g.id));
  const others = alive
    .filter(g => !inRecent.has(g.id))
    .sort((a, b) => (b.academicYear ?? '').localeCompare(a.academicYear ?? '') || a.name.localeCompare(b.name, 'ca', { numeric: true }));
  return { recent: recentList, others };
}

/** Cerca sense accents ni majúscules («5e b» troba «5è B»). */
export function matchesGroup(g: Pick<Group, 'name' | 'academicYear' | 'description'>, query: string): boolean {
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('ca');
  const q = norm(query.trim());
  if (!q) return true;
  return norm(`${g.name} ${g.academicYear ?? ''} ${g.description ?? ''}`).includes(q);
}

export function readRecent(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_GROUPS_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function writeRecent(list: string[]): void {
  try { localStorage.setItem(RECENT_GROUPS_KEY, JSON.stringify(list)); } catch { /* sense emmagatzematge: només aquesta sessió */ }
}
