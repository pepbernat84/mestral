/**
 * src/services/calculations/format.ts
 *
 * Format únic de les xifres que veu el docent.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: a la mateixa fila convivien «8,5» (cel·la
 * numèrica, coma) i «9.00» (columna calculada, `toFixed`). En català el
 * separador decimal és la coma, i els zeros finals no aporten res: 9 és «9»,
 * no «9.00».
 */

import { roundTo } from './round';

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(maxDecimals: number, minDecimals: number): Intl.NumberFormat {
  const key = `${minDecimals}-${maxDecimals}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat('ca-ES', {
      minimumFractionDigits: minDecimals,
      maximumFractionDigits: maxDecimals,
    });
    formatters.set(key, f);
  }
  return f;
}

/**
 * Nota en format català: coma decimal, fins a `maxDecimals` decimals (2 per
 * defecte) i sense zeros finals innecessaris. `fixed` força tots els decimals
 * (útil en columnes on cal alinear).
 */
export function formatNota(value: number | null | undefined, maxDecimals = 2, fixed = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  // Primer s'arrodoneix igual que als càlculs: el que es veu i el que compta són el mateix nombre
  return formatter(maxDecimals, fixed ? maxDecimals : 0).format(roundTo(value, maxDecimals));
}

/**
 * Data d'una activitat en format català (dd/mm/aaaa o, curta, dd/mm). Les dates
 * es desen com a «2026-12-16»; abans la graella les mostrava així, en format
 * ISO, i el camp de data del navegador a vegades en format americà.
 */
export function formatDateCa(iso: string | null | undefined, short = false): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return short ? `${m[3]}/${m[2]}` : `${m[3]}/${m[2]}/${m[1]}`;
}
