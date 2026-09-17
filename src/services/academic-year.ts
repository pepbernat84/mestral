/**
 * src/services/academic-year.ts
 *
 * Curs acadèmic vigent, calculat a partir de la data.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 * El curs estava escrit a mà ('2025-2026') a la configuració per defecte, al
 * diàleg de grup nou i a la demo. Cada setembre, tots els grups nous naixien
 * amb el curs anterior i el fitxer de Drive es deia `Notes_6A_<curs vell>.json`.
 *
 * A les Illes Balears el curs comença el setembre: de setembre a desembre el
 * curs és «any-(any+1)»; de gener a agost, «(any-1)-any».
 */

const FIRST_MONTH_OF_COURSE = 8; // setembre (mesos de 0 a 11)

export function currentAcademicYear(today: Date = new Date()): string {
  const year = today.getFullYear();
  const startYear = today.getMonth() >= FIRST_MONTH_OF_COURSE ? year : year - 1;
  return `${startYear}-${startYear + 1}`;
}
