/**
 * src/services/gdrive/merge-entities.ts
 *
 * Fusió LWW (Last-Write-Wins) de dues llistes d'entitats: la local i la del núvol.
 *
 * Viu separat de synchronizer.ts perquè és lògica pura, sense IndexedDB, Google
 * Drive ni sessió: així es pot provar de manera aïllada, que és exactament el que
 * cal per a la part més delicada de tota l'aplicació (decidir quina nota es queda).
 *
 * Tres garanties (auditoria de novembre de 2026):
 *
 *  1. SIMETRIA. Dos dispositius que fusionen les mateixes dues versions arriben
 *     SEMPRE al mateix resultat. Abans, amb la mateixa data de modificació (o una
 *     data il·legible) i contingut diferent, cadascú es quedava la seva i ja no
 *     convergien mai. Ara l'empat es desfà pel contingut, igual a tot arreu.
 *
 *  2. CAMP PER CAMP. Si dos docents han canviat la mateixa entitat des de la
 *     darrera sincronització però camps diferents (un escriu el diari d'un alumne
 *     i l'altre l'observació del butlletí), es conserven tots dos canvis. Abans
 *     guanyava l'entitat sencera més recent i l'altre canvi anava al registre de
 *     conflictes. Cal la versió de la darrera sincronització (`baseById`,
 *     sync-base.ts); sense ella es fa com abans.
 *
 *  3. RES ES PERD EN SILENCI. Quan dos canvis toquen el mateix camp, guanya el més
 *     recent i l'altre queda a `conflicts` perquè syncGroup l'apunti al registre.
 */

import { BaseEntity } from '../../types/models';
import { SyncConflict } from '../../types/sync';
import { stableStringify } from './stable-json';

/** Compara dues entitats ignorant `updatedAt` i l'ordre de les claus, per no inventar conflictes inexistents. */
export function areEntitiesEqual(a: any, b: any): boolean {
  const omit = (obj: any) => {
    const { updatedAt, ...rest } = obj;
    return rest;
  };
  return stableStringify(omit(a)) === stableStringify(omit(b));
}

/** Data de modificació en mil·lisegons (0 si falta o no es pot llegir). */
export function entityTime(e: { updatedAt?: string } | undefined | null): number {
  const t = e?.updatedAt ? Date.parse(e.updatedAt) : NaN;
  return Number.isFinite(t) ? t : 0;
}

/**
 * La versió remota guanya a la local? Per data; amb la mateixa data, pel
 * contingut (criteri arbitrari però igual a tots els dispositius).
 */
export function remoteWins<T extends { updatedAt?: string }>(local: T, remote: T): boolean {
  const lt = entityTime(local);
  const rt = entityTime(remote);
  if (rt !== lt) return rt > lt;
  return stableStringify(remote) > stableStringify(local);
}

/** Camps que no es fusionen un per un (identitat i marques de temps). */
const META_FIELDS = new Set(['id', 'createdAt', 'updatedAt', 'updatedBy']);

const sameValue = (a: unknown, b: unknown) => stableStringify(a) === stableStringify(b);

export interface FieldMerge<T> {
  entity: T;
  /** Els dos costats han canviat un mateix camp amb valors diferents (un s'ha perdut). */
  overlap: boolean;
}

/**
 * Fusió camp per camp de dues versions que parteixen de `base` (la de la darrera
 * sincronització). Cada camp es queda el valor de qui l'ha canviat; si l'han
 * canviat tots dos, el de la versió guanyadora.
 */
export function mergeFields<T extends BaseEntity>(base: T, local: T, remote: T): FieldMerge<T> {
  const remoteIsWinner = remoteWins(local, remote);
  const winner = remoteIsWinner ? remote : local;
  const b = base as unknown as Record<string, unknown>;
  const l = local as unknown as Record<string, unknown>;
  const r = remote as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...(winner as unknown as Record<string, unknown>) };
  let overlap = false;
  for (const key of new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)])) {
    if (META_FIELDS.has(key)) continue;
    const localChanged = !sameValue(l[key], b[key]);
    const remoteChanged = !sameValue(r[key], b[key]);
    let value: unknown;
    if (localChanged && remoteChanged) {
      if (!sameValue(l[key], r[key])) overlap = true;
      value = remoteIsWinner ? r[key] : l[key];
    } else if (localChanged) {
      value = l[key];
    } else {
      value = r[key];
    }
    if (value === undefined) delete out[key];
    else out[key] = value;
  }
  const merged = out as unknown as T;
  // Si el resultat no és cap de les dues versions tal qual, ha de guanyar-les a
  // totes dues a tot arreu: porta una data un mil·lisegon posterior a la més nova
  // (la mateixa a tots els dispositius que facin aquesta fusió).
  if (!areEntitiesEqual(merged, winner)) {
    merged.updatedAt = new Date(Math.max(entityTime(local), entityTime(remote)) + 1).toISOString();
  }
  return { entity: merged, overlap };
}

export interface MergeOutcome<T> {
  merged: T[];
  appliedRemoteCount: number;
  conflicts: SyncConflict<T>[];
}

/**
 * @param lastSyncedAt darrera sincronització d'aquest dispositiu (per saber si els dos costats han canviat)
 * @param baseById     les entitats tal com eren en aquella sincronització (opcional: fusió camp per camp)
 */
export function mergeEntities<T extends BaseEntity>(
  entityType: 'group' | 'student' | 'activity' | 'grade',
  localList: T[],
  remoteList: T[],
  lastSyncedAt?: string,
  baseById?: Map<string, T> | null
): MergeOutcome<T> {
  const localMap = new Map<string, T>(localList.map(item => [item.id, item]));
  const remoteMap = new Map<string, T>(remoteList.map(item => [item.id, item]));
  const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);
  const lastSyncTime = entityTime({ updatedAt: lastSyncedAt });

  const merged: T[] = [];
  let appliedRemoteCount = 0;
  const conflicts: SyncConflict<T>[] = [];

  for (const id of allIds) {
    const local = localMap.get(id);
    const remote = remoteMap.get(id);

    if (local && !remote) {
      // Nou en local (les entitats no s'esborren mai de veritat: es marquen)
      merged.push(local);
      continue;
    }
    if (!local && remote) {
      merged.push(remote);
      appliedRemoteCount++;
      continue;
    }
    if (!local || !remote) continue;

    if (areEntitiesEqual(local, remote)) {
      // Mateix contingut: només pot canviar la data (es queda la més nova)
      if (entityTime(remote) > entityTime(local)) {
        merged.push(remote);
        appliedRemoteCount++;
      } else {
        merged.push(local);
      }
      continue;
    }

    const base = baseById?.get(id);
    if (base) {
      // Es té la versió de la darrera sincronització: se sap QUI ha canviat l'entitat
      // mirant el contingut, sense fiar-se dels rellotges (un ordinador amb l'hora
      // endarrerida perdia els seus canvis; un amb l'hora avançada guanyava sempre).
      const localChanged = !areEntitiesEqual(local, base);
      const remoteChanged = !areEntitiesEqual(remote, base);
      if (!localChanged) {
        // Només ha canviat a Drive
        merged.push(remote);
        appliedRemoteCount++;
      } else if (!remoteChanged) {
        // Només ha canviat aquí. Ha de guanyar també als dispositius que no tenen
        // aquesta referència: si la data local és més antiga, s'avança.
        merged.push(entityTime(local) > entityTime(remote) ? local : { ...local, updatedAt: new Date(entityTime(remote) + 1).toISOString() });
      } else {
        // Tots dos costats l'han canviat: camp per camp
        const { entity, overlap } = mergeFields(base, local, remote);
        merged.push(entity);
        if (!areEntitiesEqual(entity, local)) appliedRemoteCount++;
        if (overlap) {
          conflicts.push({ entityType, entityId: id, localItem: local, remoteItem: remote, localUpdatedAt: local.updatedAt, remoteUpdatedAt: remote.updatedAt });
        }
      }
      continue;
    }

    // Sense versió de partida d'aquesta entitat. Si es té la referència de la
    // darrera sincronització i l'entitat no hi era, l'han creada tots dos costats
    // pel seu compte (p. ex. la mateixa cel·la buida omplerta en dos ordinadors, un
    // d'ells sense connexió): és un conflicte encara que les dates no ho semblin.
    // Sense referència, només es pot mirar les dates.
    const bothChanged = baseById
      ? true
      : entityTime(local) > lastSyncTime && entityTime(remote) > lastSyncTime;
    if (bothChanged) {
      // Conflicte sense versió de partida: guanya la més recent i l'altra queda
      // al registre de conflictes (syncGroup), on es pot recuperar.
      conflicts.push({ entityType, entityId: id, localItem: local, remoteItem: remote, localUpdatedAt: local.updatedAt, remoteUpdatedAt: remote.updatedAt });
    }
    if (remoteWins(local, remote)) {
      merged.push(remote);
      appliedRemoteCount++;
    } else {
      merged.push(local);
    }
  }

  return { merged, appliedRemoteCount, conflicts };
}
