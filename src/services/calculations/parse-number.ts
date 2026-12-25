/**
 * src/services/calculations/parse-number.ts
 *
 * Llegir un nombre tal com l'escriu un docent.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: cada pantalla ho feia amb `parseFloat`, que agafa el
 * principi del text i calla la resta: «8'5» (com s'escriu a mà) era un 8, «7.5.3» un 7,5
 * i «6-7» un 6, sense cap avís. I els camps `type="number"`, amb el navegador en anglès,
 * es menjaven la coma: «7,5» es convertia en 75.
 */

/** «8,5», «8.5» i «8'5» → 8.5. Qualsevol altra cosa que no sigui un nombre sencer → null. */
export function parseDecimal(text: string): number | null {
  const t = text.trim().replace(/[,'’´`]/, '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** El mateix nombre per a un camp de text: amb coma i sense zeros sobrants. */
export function numberText(n: number | null | undefined): string {
  return typeof n === 'number' && Number.isFinite(n) ? String(n).replace('.', ',') : '';
}
