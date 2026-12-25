/**
 * src/services/gestib/gestib-transfer.ts
 *
 * Recorregut per passar les notes al GestIB a mà, alumne per alumne.
 *
 * PER QUÈ: el GestIB no importa notes (per a la majoria de docents), així que
 * cal copiar-les a mà a la pantalla d'avaluació, que va per matèria i amb
 * l'alumnat ordenat per llinatges. Copiar mirant dues pantalles fa perdre la
 * fila i equivocar-se d'alumne. Aquí es va una àrea rere l'altra, en el MATEIX
 * ordre que el GestIB, amb el nivell ben gros i una marca de «fet» que es
 * recorda (es pot aturar i continuar més tard).
 *
 * Lògica pura (l'emmagatzematge es passa com a paràmetre): es pot provar sola.
 */

import type { Student } from '../../types/models';
import type { KeyValueStorage } from '../gdrive/pending-sync';
import { roundTo } from '../calculations/round';

/** Ordre del GestIB: primer llinatge, segon llinatge, nom (com a la llista oficial). */
export function gestibOrder<T extends Pick<Student, 'firstSurname' | 'secondSurname' | 'name' | 'fullName'>>(students: T[]): T[] {
  const key = (s: T) => [s.firstSurname || s.fullName || '', s.secondSurname || '', s.name || ''];
  const collator = new Intl.Collator('ca', { sensitivity: 'base', ignorePunctuation: true });
  return [...students].sort((a, b) => {
    const ka = key(a), kb = key(b);
    for (let i = 0; i < ka.length; i++) {
      const c = collator.compare(ka[i], kb[i]);
      if (c !== 0) return c;
    }
    return 0;
  });
}

/** Nom tal com surt al GestIB: «Llinatge1 Llinatge2, Nom». */
export function gestibName(s: Pick<Student, 'firstSurname' | 'secondSurname' | 'name' | 'fullName'>): string {
  const surnames = [s.firstSurname, s.secondSurname].filter(Boolean).join(' ').trim();
  return surnames && s.name ? `${surnames}, ${s.name}` : s.fullName;
}

/** Nota arrodonida a l'enter (secundària: el GestIB demana una nota entera), a partir de la de dos decimals que es veu. */
export function roundForGestib(score: number): number {
  return roundTo(roundTo(score, 2), 0);
}

// ---------------------------------------------------------------- progrés («fet»)

const PREFIX = 'mestral_gestib_done_v1';

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

const progressKey = (groupId: string, term: string, area: string) => `${PREFIX}:${groupId}:${term}:${area}`;

export function readDone(groupId: string, term: string, area: string, storage: KeyValueStorage | null = defaultStorage()): Set<string> {
  try {
    const raw = storage?.getItem(progressKey(groupId, term, area));
    const list = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function writeDone(groupId: string, term: string, area: string, done: Set<string>, storage: KeyValueStorage | null = defaultStorage()): void {
  try {
    storage?.setItem(progressKey(groupId, term, area), JSON.stringify([...done]));
  } catch { /* sense emmagatzematge: el progrés dura mentre la finestra és oberta */ }
}

/** Marca o desmarca un alumne com a passat al GestIB. Retorna el conjunt nou. */
export function toggleDone(done: Set<string>, studentId: string, value: boolean): Set<string> {
  const next = new Set(done);
  if (value) next.add(studentId);
  else next.delete(studentId);
  return next;
}

/** El següent alumne pendent a partir de `from` (i, si no n'hi ha, des del principi). */
export function nextPending(ids: string[], done: Set<string>, from: number): number {
  for (let i = from + 1; i < ids.length; i++) if (!done.has(ids[i])) return i;
  for (let i = 0; i <= Math.min(from, ids.length - 1); i++) if (!done.has(ids[i])) return i;
  return -1;
}
