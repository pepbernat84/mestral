/**
 * src/services/forms/apply-edits.ts
 *
 * Desar un formulari sense trepitjar el que ha canviat mentre era obert.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: «Editar l'activitat», «Ajustos de la classe» i la
 * fitxa d'un alumne tornaven a escriure tots els camps tal com eren en obrir-se. Si
 * mentrestant el co-tutor (o una altra pestanya) n'havia canviat un altre, en desar es
 * desfeia el seu canvi sense que ningú se n'assabentés.
 *
 * Es compara el que diu el formulari en desar amb el que deia en obrir-se, i a la versió
 * d'ara només s'hi posen els camps que el docent ha tocat.
 */

import { stableStringify } from '../gdrive/stable-json';

const same = (a: unknown, b: unknown): boolean =>
  a === b || (a === undefined || b === undefined ? false : stableStringify(a) === stableStringify(b));

/**
 * @param latest l'element tal com és ara a la base de dades
 * @param opened el que el formulari hauria desat sense tocar res (just en obrir-se)
 * @param edited el que el formulari desa ara
 */
export function applyEdits<T extends object>(latest: T, opened: T, edited: T): T {
  const out = { ...latest } as Record<string, unknown>;
  const before = opened as Record<string, unknown>;
  const after = edited as Record<string, unknown>;
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (key === 'updatedAt' || same(before[key], after[key])) continue;
    if (after[key] === undefined) delete out[key];
    else out[key] = after[key];
  }
  return out as T;
}
