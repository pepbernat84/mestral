/**
 * src/services/seating/seat-students.ts
 *
 * Asseure la classe al plànol: a l'atzar, per ordre o només els pendents (lògica pura).
 */

import type { DeskKey } from './team-placement';

type Assignments = Record<DeskKey, string>;

/** Barreja justa (Fisher-Yates). `sort(() => Math.random() - 0.5)` deixava gairebé tothom al mateix lloc. */
export function shuffled<T>(list: readonly T[], random: () => number = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Les taules de qui encara és a la classe: la d'un alumne donat de baixa queda lliure. */
export function liveAssignments(assignments: Assignments, inClass: ReadonlySet<string>): Assignments {
  return Object.fromEntries(Object.entries(assignments).filter(([, id]) => inClass.has(id)));
}

/** Asseu els alumnes, en l'ordre donat, a les taules lliures (de davant cap enrere). */
export function seatInOrder(activeDesks: readonly DeskKey[], assignments: Assignments, studentIds: readonly string[]): { assignments: Assignments; unseated: string[] } {
  const next = { ...assignments };
  const free = [...activeDesks]
    .sort((a, b) => {
      const [ra, ca] = a.split('_').map(Number), [rb, cb] = b.split('_').map(Number);
      return ra - rb || ca - cb;
    })
    .filter(d => !next[d]);
  studentIds.forEach((id, i) => { if (i < free.length) next[free[i]] = id; });
  return { assignments: next, unseated: studentIds.slice(free.length) };
}

/**
 * Canvia tothom de lloc: els alumnes, en l'ordre donat, a les mateixes taules que ara són
 * ocupades (i, si en falten, a les lliures).
 */
export function reseatAll(activeDesks: readonly DeskKey[], assignments: Assignments, studentIds: readonly string[]): { assignments: Assignments; unseated: string[] } {
  const inUse = activeDesks.filter(d => assignments[d]);
  if (inUse.length < Math.min(studentIds.length, activeDesks.length)) return seatInOrder(activeDesks, {}, studentIds);
  return seatInOrder(inUse, {}, studentIds);
}
