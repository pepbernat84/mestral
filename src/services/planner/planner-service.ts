/**
 * src/services/planner/planner-service.ts
 *
 * Desa l'horari i les sessions, sempre damunt de la classe tal com és ara a la base de
 * dades: dos desats seguits (o un canvi del co-tutor) no es trepitgen.
 */

import { nativeDb } from '../../db/native-db';
import type { Group } from '../../types/models';

export async function updatePlanner(groupId: string, change: (group: Group) => Partial<Pick<Group, 'timetable' | 'daysOff' | 'sessionPlans'>>, userEmail?: string): Promise<void> {
  await nativeDb.update<Group>('groups', groupId, g => ({ ...g, ...change(g), ...(userEmail ? { updatedBy: userEmail } : {}) }));
}
