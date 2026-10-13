/**
 * src/services/gdrive/merge-entities.ts
 *
 * Fusió LWW (Last-Write-Wins) de dues llistes d'entitats: la local i la del núvol.
 *
 * Viu separat de synchronizer.ts perquè és lògica pura, sense IndexedDB, Google
 * Drive ni sessió: així es pot provar de manera aïllada, que és exactament el que
 * cal per a la part més delicada de tota l'aplicació (decidir quina nota es queda).
 */

import { BaseEntity } from '../../types/models';
import { SyncConflict } from '../../types/sync';

/** JSON amb les claus ordenades: l'esquema de validació reordena les claus del que arriba de Drive. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(k => [k, (v as Record<string, unknown>)[k]]))
      : v
  );
}

/** Compara dues entitats ignorant `updatedAt` i l'ordre de les claus, per no inventar conflictes inexistents. */
export function areEntitiesEqual(a: any, b: any): boolean {
  const omit = (obj: any) => {
    const { updatedAt, ...rest } = obj;
    return rest;
  };
  return stableStringify(omit(a)) === stableStringify(omit(b));
}

export interface MergeOutcome<T> {
  merged: T[];
  appliedRemoteCount: number;
  conflicts: SyncConflict<T>[];
}

export function mergeEntities<T extends BaseEntity>(
  entityType: 'group' | 'student' | 'activity' | 'grade',
  localList: T[],
  remoteList: T[],
  lastSyncedAt?: string
): MergeOutcome<T> {
  const localMap = new Map<string, T>(localList.map(item => [item.id, item]));
  const remoteMap = new Map<string, T>(remoteList.map(item => [item.id, item]));
  const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);

  const merged: T[] = [];
  let appliedRemoteCount = 0;
  const conflicts: SyncConflict<T>[] = [];

  for (const id of allIds) {
    const local = localMap.get(id);
    const remote = remoteMap.get(id);

    if (local && !remote) {
      // Remote deleted or local newly created
      merged.push(local);
    } else if (!local && remote) {
      // Local deleted or remote newly created
      merged.push(remote);
      appliedRemoteCount++;
    } else if (local && remote) {
      const localTime = new Date(local.updatedAt).getTime();
      const remoteTime = new Date(remote.updatedAt).getTime();
      const lastSyncTime = lastSyncedAt ? new Date(lastSyncedAt).getTime() : 0;

      // Check for deep equality to prevent false conflicts
      const isEqual = areEntitiesEqual(local, remote);

      if (!isEqual && localTime > lastSyncTime && remoteTime > lastSyncTime) {
        // Conflicte real: totes dues versions s'han editat des de la darrera sincronització.
        //
        // Abans es conservava SEMPRE la remota, així que una edició local més recent
        // es perdia en silenci. Ara s'aplica el mateix criteri que a la resta del motor
        // (guanya la marca de temps més nova), que a més és simètric: els dos
        // dispositius arriben al mateix resultat. La versió que perd no s'esborra:
        // syncGroup l'apunta al registre de conflictes perquè es pugui restaurar.
        conflicts.push({
          entityType,
          entityId: id,
          localItem: local,
          remoteItem: remote,
          localUpdatedAt: local.updatedAt,
          remoteUpdatedAt: remote.updatedAt,
        });

        if (remoteTime > localTime) {
          merged.push(remote);
          appliedRemoteCount++;
        } else {
          merged.push(local);
        }
      } else {
        // Standard LWW
        if (remoteTime > localTime) {
          merged.push(remote);
          appliedRemoteCount++;
        } else {
          merged.push(local);
        }
      }
    }
  }

  return { merged, appliedRemoteCount, conflicts };
}
