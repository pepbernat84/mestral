/**
 * src/components/grading/cells/quick-level.ts
 *
 * Tecles d'accés ràpid de les cel·les qualitatives (QualitativeCell).
 */

import { QualitativeLevelOption } from '../../../types/models';

/** Tecles d'accés ràpid de l'escala oficial (lletra → codi). */
const OFFICIAL_KEYS: Record<string, string> = { E: 'AE', N: 'AN', S: 'AS', A: 'NA' };

/**
 * Nivell que correspon a una tecla: un número (per ordre de l'escala) o una
 * lletra.
 */
export function quickLevelForKey(key: string, levels: QualitativeLevelOption[]): QualitativeLevelOption | undefined {
  if (/^[1-9]$/.test(key)) return levels[parseInt(key, 10) - 1];
  if (!/^\p{L}$/u.test(key)) return undefined;
  const upper = key.toUpperCase();
  const official = OFFICIAL_KEYS[upper];
  if (official) {
    const lvl = levels.find(l => l.code === official);
    if (lvl) return lvl;
  }
  // Inicial del nom curt, només si no és ambigua
  const matches = levels.filter(l => (l.shortLabel || l.label || String(l.code)).trim().charAt(0).toUpperCase() === upper);
  return matches.length === 1 ? matches[0] : undefined;
}

const codeOf = (l: QualitativeLevelOption) => String(l.code ?? '').toUpperCase();

/**
 * Lletres escrites seguides en una cel·la qualitativa (p. ex. «A», «AE»).
 *
 * PER QUÈ: la «A» posava NA a l'instant i saltava a l'alumne següent, així que
 * qui escrivia «AE» posava un NA a un alumne i un AE al següent sense adonar-se'n.
 * Ara, si la lletra pot ser l'inici del codi d'UN ALTRE nivell (A → AE/AN/AS,
 * N → NA), s'espera la segona lletra; si no n'arriba cap, val la drecera d'una
 * lletra de sempre (A = NA, N = AN). Els números i les lletres sense dubte
 * (E = AE, S = AS) continuen sent immediats.
 *
 * Retorna el nivell (si ja es pot decidir), si cal esperar una altra lletra, i
 * què posar si no n'arriba cap.
 */
export function typedLevel(
  typed: string,
  levels: QualitativeLevelOption[]
): { level?: QualitativeLevelOption; wait: boolean; fallback?: QualitativeLevelOption } {
  const buffer = typed.toUpperCase();
  if (buffer.length >= 2) {
    const exact = levels.find(l => codeOf(l) === buffer);
    return { level: exact, wait: false };
  }
  const single = quickLevelForKey(buffer, levels);
  if (!/^\p{L}$/u.test(buffer)) return { level: single, wait: false };
  const startsOther = levels.some(l => codeOf(l).length >= 2 && codeOf(l).startsWith(buffer) && l !== single);
  if (startsOther) return { wait: true, fallback: single };
  return { level: single, wait: false };
}
