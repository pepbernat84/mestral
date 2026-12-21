/**
 * src/services/safety/trash.ts
 *
 * Paperera: res no s'esborra de debò (activitats, alumnes i classes queden
 * marcats amb isDeleted i conserven les notes; la sincronització ho necessita).
 * Abans només es podia desfer durant uns segons; ara es pot recuperar sempre.
 * L'excepció són els alumnes esborrats definitivament (erase-student.ts): no hi surten.
 */

import type { Activity, Group, Student } from '../../types/models';

export type TrashKind = 'activity' | 'student' | 'group';

export interface TrashItem {
  kind: TrashKind;
  id: string;
  label: string;
  /** Quan es va esborrar (darrera modificació). */
  deletedAt: string;
  detail?: string;
}

const term = (t?: string) => ({ T1: '1r trim.', T2: '2n trim.', T3: '3r trim.' } as Record<string, string>)[t ?? ''] ?? '';

/** El que hi ha a la paperera, el més recent primer. Les llistes d'assistència no hi surten. */
export function trashItems(options: { activities?: Activity[]; students?: Student[]; groups?: Group[] }): TrashItem[] {
  const out: TrashItem[] = [];
  for (const a of options.activities ?? []) {
    if (!a.isDeleted || a.evaluationType === 'ATTENDANCE') continue;
    out.push({ kind: 'activity', id: a.id, label: a.title, deletedAt: a.updatedAt, detail: [a.code, term(a.term)].filter(Boolean).join(' · ') });
  }
  for (const s of options.students ?? []) {
    if (!s.isDeleted || s.erased) continue;
    out.push({ kind: 'student', id: s.id, label: s.fullName || `${s.firstSurname}, ${s.name}`, deletedAt: s.updatedAt, detail: s.gestibId });
  }
  for (const g of options.groups ?? []) {
    if (!g.isDeleted) continue;
    out.push({ kind: 'group', id: g.id, label: g.name, deletedAt: g.updatedAt, detail: g.academicYear });
  }
  return out.sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
}

/** L'entitat recuperada (amb data nova perquè la sincronització la prefereixi a l'esborrada). */
export function restored<T extends { isDeleted?: boolean; updatedAt: string }>(entity: T, now: string): T {
  return { ...entity, isDeleted: false, updatedAt: now };
}
