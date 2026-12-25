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

/**
 * Trimestre d'una data: setembre-desembre T1, gener-març T2, abril-agost T3.
 *
 * L'assistència i les activitats noves el calculaven cadascuna a la seva manera (l'abril
 * era T2 o T3 segons la pantalla, i el gener encara T1). El docent sempre el pot canviar.
 */
export function termForDate(date: Date | string = new Date()): 'T1' | 'T2' | 'T3' {
  const month = typeof date === 'string' ? Number(date.slice(5, 7)) - 1 : date.getMonth();
  if (month >= FIRST_MONTH_OF_COURSE) return 'T1';
  return month <= 2 ? 'T2' : 'T3';
}

export function currentAcademicYear(today: Date = new Date()): string {
  const year = today.getFullYear();
  const startYear = today.getMonth() >= FIRST_MONTH_OF_COURSE ? year : year - 1;
  return `${startYear}-${startYear + 1}`;
}
