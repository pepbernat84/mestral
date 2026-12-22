/**
 * src/services/planner/planner-service.ts
 *
 * Desa l'horari i les sessions. Sempre damunt de la classe tal com és ara a la base de
 * dades, i d'una en una: dos desats seguits no es trepitgen.
 */

import { nativeDb } from '../../db/native-db';
import type { Group } from '../../types/models';

let queue: Promise<unknown> = Promise.resolve();

export function updatePlanner(groupId: string, change: (group: Group) => Partial<Pick<Group, 'timetable' | 'daysOff' | 'sessionPlans'>>, userEmail?: string): Promise<void> {
  const run = queue.then(async () => {
    const latest = await nativeDb.get<Group>('groups', groupId);
    if (!latest) throw new Error('Aquesta classe ja no hi és.');
    await nativeDb.put('groups', { ...latest, ...change(latest), updatedAt: new Date().toISOString(), ...(userEmail ? { updatedBy: userEmail } : {}) });
  });
  queue = run.catch(() => {});
  return run;
}
