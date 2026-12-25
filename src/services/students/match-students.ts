/**
 * src/services/students/match-students.ts
 *
 * Aparellar una llista d'alumnes que ve de fora (GestIB, un especialista) amb els de
 * la classe. Per passades, de la més segura a la que menys: abans es mirava alumne per
 * alumne i el primer de la llista es podia quedar, pel nom, un alumne que n'era un altre
 * de més avall pel codi (dos germans o dos homònims rebien les notes canviades).
 *
 *   1. Codi del GestIB.
 *   2. Llinatges i nom iguals (sense mirar majúscules, accents ni signes).
 *   3. El mateix nom i, dels llinatges, a una de les dues bandes n'hi falta un
 *      («Alcover, Marina» i «Alcover Pons, Marina»). Només si no hi ha cap dubte.
 */

export interface NamedStudent {
  gestibId?: string;
  fullName: string;
  name?: string;
  firstSurname?: string;
  secondSurname?: string;
}

export const normalizeName = (s: string | undefined): string =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const codeOf = (s: NamedStudent) => (s.gestibId ?? '').trim().toUpperCase();

function partsOf(s: NamedStudent): { surnames: string; name: string } {
  const surnames = normalizeName([s.firstSurname, s.secondSurname].filter(Boolean).join(' '));
  const name = normalizeName(s.name);
  if (surnames && name) return { surnames, name };
  const [left, ...rest] = (s.fullName ?? '').split(',');
  return rest.length > 0 ? { surnames: normalizeName(left), name: normalizeName(rest.join(' ')) } : { surnames, name: name || normalizeName(s.fullName) };
}

const startsWithWords = (long: string, short: string) => short !== '' && long.startsWith(`${short} `);

/**
 * L'alumne de la classe de cada un de la llista (o null). Cada alumne només pot ser d'un.
 * Amb `pairHomonyms`, els que tenen exactament el mateix nom s'aparellen per ordre; si no,
 * es deixen sense aparellar (amb notes, val més demanar-ho que endevinar-ho).
 */
export function matchStudentList<S extends NamedStudent & { id: string }>(list: NamedStudent[], students: S[], pairHomonyms = false): (S | null)[] {
  const out: (S | null)[] = list.map(() => null);
  const used = new Set<string>();
  const take = (i: number, s: S) => { out[i] = s; used.add(s.id); };

  list.forEach((item, i) => {
    const code = codeOf(item);
    const found = code ? students.find(s => !used.has(s.id) && codeOf(s) === code) : undefined;
    if (found) take(i, found);
  });

  const listParts = list.map(partsOf);
  const classParts = new Map(students.map(s => [s.id, partsOf(s)]));
  /** Aparella els que només tenen un candidat, i que aquest només ho sigui d'ells. */
  const pass = (same: (a: { surnames: string; name: string }, b: { surnames: string; name: string }) => boolean, inOrder: boolean) => {
    const pending = list.map((_, i) => i).filter(i => !out[i]);
    const candidates = new Map(pending.map(i => [i, students.filter(s => !used.has(s.id) && same(listParts[i], classParts.get(s.id)!))]));
    for (const i of pending) {
      const free = candidates.get(i)!.filter(s => !used.has(s.id));
      if (free.length === 0) continue;
      const rivals = pending.filter(j => j !== i && candidates.get(j)!.some(s => s.id === free[0].id));
      if (inOrder || (candidates.get(i)!.length === 1 && rivals.length === 0)) take(i, free[0]);
    }
  };
  pass((a, b) => a.name !== '' && a.name === b.name && a.surnames === b.surnames, pairHomonyms);
  pass((a, b) => a.name !== '' && a.name === b.name && (startsWithWords(a.surnames, b.surnames) || startsWithWords(b.surnames, a.surnames)), false);
  return out;
}
