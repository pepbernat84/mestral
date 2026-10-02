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
