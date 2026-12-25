/**
 * src/services/gdrive/conflict-log.ts
 *
 * Registre local dels conflictes de sincronització.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 * Quan dos docents editaven la mateixa nota des de la darrera sincronització,
 * el motor es quedava sempre la versió remota, escrivia el resultat a IndexedDB
 * i la vora de l'app només deia "N conflicte(s) resolts". La nota que el mestre
 * acabava de posar desapareixia sense deixar rastre ni manera de recuperar-la.
 *
 * Ara la versió que perd no s'esborra: queda aquí, amb el nom de l'alumne i de
 * l'activitat, perquè el docent pugui revisar-la i restaurar-la si vol.
 *
 * NOTA DE PRIVADESA: aquest registre conté noms i notes, igual que la resta de
 * dades locals. `purgeAllLocalData()` el buida amb la resta del localStorage.
 */

import type { Group } from '../../types/models';
import { eraseFromGroup } from '../safety/erase-student';

const STORAGE_KEY = 'mestral_sync_conflicts';
const MAX_ENTRIES = 50;

export type ConflictEntityType = 'group' | 'student' | 'activity' | 'grade';

export interface ConflictLogEntry {
  id: string;
  groupId: string;
  entityType: ConflictEntityType;
  entityId: string;
  /** Text llegible: "Alcover Pons, Marina · Control Fraccions" */
  entityName: string;
  /** Resum de la versió que s'ha conservat, p. ex. "8,5" */
  keptSummary: string;
  /** Resum de la versió que s'ha descartat */
  discardedSummary: string;
  keptUpdatedAt: string;
  discardedUpdatedAt: string;
  /** true si la versió descartada era l'edició feta en aquest dispositiu */
  discardedWasLocal: boolean;
  /** Qui va fer l'edició que ha guanyat (correu), si se sap */
  keptBy?: string;
  /** L'entitat descartada sencera, per poder-la tornar a aplicar */
  discardedItem: unknown;
  /**
   * Camps on s'ha perdut alguna cosa (fusió camp per camp). En recuperar, només
   * es tornen a posar aquests: la resta de l'element es deixa com és ara.
   */
  fields?: string[];
  detectedAt: string;
  resolved: boolean;
}

export const CONFLICTS_CHANGED_EVENT = 'mestral-sync-conflicts-change';

function readAll(): ConflictLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * El navegador només dona uns 5 MB a tot el localStorage. Si el registre no hi cap,
 * se'n van primer els conflictes ja revisats i després els més antics. (Abans no
 * s'escrivia res: els conflictes nous es perdien en silenci fins que se'n buidava el registre.)
 */
export function fitEntries(entries: ConflictLogEntry[], tryWrite: (list: ConflictLogEntry[]) => boolean): ConflictLogEntry[] | null {
  let list = entries.slice(0, MAX_ENTRIES);
  if (tryWrite(list)) return list;
  list = list.filter(e => !e.resolved);
  while (list.length > 0) {
    if (tryWrite(list)) return list;
    list = list.slice(0, list.length > 4 ? Math.ceil(list.length / 2) : list.length - 1);
  }
  return null;
}

function writeAll(entries: ConflictLogEntry[]): void {
  if (typeof window === 'undefined') return;
  const written = fitEntries(entries, list => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); return true; } catch { return false; }
  });
  // (emmagatzematge bloquejat: el conflicte ja s'ha resolt, no ha de fer caure la sincronització)
  if (written) window.dispatchEvent(new CustomEvent(CONFLICTS_CHANGED_EVENT));
}

/** Afegeix conflictes nous al principi del registre, sense duplicar-ne cap. */
export function appendConflicts(entries: Omit<ConflictLogEntry, 'id' | 'resolved'>[]): void {
  if (entries.length === 0) return;
  const existing = readAll();

  const fresh: ConflictLogEntry[] = entries
    // Un mateix conflicte pot tornar a aparèixer si encara no s'ha resolt: no el repetim.
    .filter(e => !existing.some(
      x => !x.resolved &&
        x.entityId === e.entityId &&
        x.discardedUpdatedAt === e.discardedUpdatedAt
    ))
    .map(e => ({
      ...e,
      id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      resolved: false,
    }));

  if (fresh.length === 0) return;
  writeAll([...fresh, ...existing]);
}

export function getConflicts(groupId?: string): ConflictLogEntry[] {
  const all = readAll();
  return groupId ? all.filter(e => e.groupId === groupId) : all;
}

export function getUnresolvedConflicts(groupId?: string): ConflictLogEntry[] {
  return getConflicts(groupId).filter(e => !e.resolved);
}

export function markConflictResolved(entryId: string): void {
  writeAll(readAll().map(e => (e.id === entryId ? { ...e, resolved: true } : e)));
}

/** Alumnes esborrats definitivament: fora les seves versions descartades i les de les seves notes. */
export function removeStudentsFromConflicts(groupId: string, ids: ReadonlySet<string>): void {
  const all = readAll();
  const kept = all
    .filter(e => {
      if (e.groupId !== groupId) return true;
      if (e.entityType === 'student') return !ids.has(e.entityId);
      if (e.entityType === 'grade') return !ids.has((e.discardedItem as { studentId?: string } | null)?.studentId ?? '');
      return true;
    })
    .map(e => {
      if (e.groupId !== groupId || e.entityType !== 'group' || !e.discardedItem) return e;
      const clean = eraseFromGroup(e.discardedItem as Group, ids);
      return clean === e.discardedItem ? e : { ...e, discardedItem: clean };
    });
  if (kept.length !== all.length || kept.some((e, i) => e !== all[i])) writeAll(kept);
}

export function clearResolvedConflicts(): void {
  writeAll(readAll().filter(e => !e.resolved));
}

export function clearAllConflicts(): void {
  writeAll([]);
}
