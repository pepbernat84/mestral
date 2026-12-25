/**
 * src/services/grades/level-tones.ts
 *
 * Color de barra i de text d'un nivell, a partir del que té a l'escala de la classe.
 * (Les classes han d'anar escrites senceres: Tailwind només inclou les que troba al codi.)
 */

import type { QualitativeLevelOption } from '../../types/models';

export interface LevelTone { bar: string; text: string }

const TONES: Record<string, LevelTone> = {
  emerald: { bar: 'bg-emerald-500', text: 'text-emerald-700' },
  green: { bar: 'bg-green-500', text: 'text-green-700' },
  teal: { bar: 'bg-teal-500', text: 'text-teal-700' },
  sky: { bar: 'bg-sky-500', text: 'text-sky-700' },
  blue: { bar: 'bg-blue-500', text: 'text-blue-700' },
  indigo: { bar: 'bg-indigo-500', text: 'text-indigo-700' },
  purple: { bar: 'bg-purple-500', text: 'text-purple-700' },
  amber: { bar: 'bg-[#fbbf24]', text: 'text-amber-700' },
  yellow: { bar: 'bg-yellow-400', text: 'text-yellow-800' },
  orange: { bar: 'bg-orange-500', text: 'text-orange-700' },
  rose: { bar: 'bg-rose-500', text: 'text-rose-700' },
  pink: { bar: 'bg-pink-500', text: 'text-pink-700' },
  slate: { bar: 'bg-slate-400', text: 'text-slate-700' },
};

export function levelTone(level: Pick<QualitativeLevelOption, 'color'>): LevelTone {
  const family = /(?:^|\bbg-)([a-z]+)(?=-\d|\s|$)/.exec(level.color ?? '')?.[1] ?? '';
  return TONES[family] ?? TONES.slate;
}

/** Quants alumnes hi ha a cada nivell de l'escala (els de fora, a l'últim: és on cauen els que no arriben a cap llindar). */
export function countByLevel(levels: QualitativeLevelOption[], codes: string[]): Map<string, number> {
  const counts = new Map(levels.map(l => [l.code, 0]));
  const last = levels[levels.length - 1]?.code;
  for (const code of codes) {
    const key = counts.has(code) ? code : last;
    if (key !== undefined) counts.set(key, counts.get(key)! + 1);
  }
  return counts;
}
