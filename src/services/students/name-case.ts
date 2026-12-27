/**
 * src/services/students/name-case.ts
 *
 * El GestIB dona els noms en majúscules: «DE LA TORRE I MAS, MARIA DEL MAR» →
 * «de la Torre i Mas, Maria del Mar». Només es toca el que és tot en majúscules:
 * el que ja està escrit amb minúscules és com ho vol qui ho va escriure.
 */

import type { Student } from '../../types/models';

type NameFields = Pick<Student, 'name' | 'firstSurname' | 'secondSurname' | 'fullName'>;

const letters = (text: string | undefined) => (text?.match(/\p{L}/gu) ?? []).length;
const isShouting = (text: string | undefined): text is string => !!text && text === text.toUpperCase() && text !== text.toLowerCase();

const SURNAME_LINKS = new Set(['de', 'del', 'dels', 'da', 'das', 'do', 'dos', 'van', 'von', 'i', 'y']);
const GIVEN_LINKS = new Set(['de', 'del', 'dels']);
const ARTICLES = new Set(['el', 'els', 'la', 'las', 'les', 'lo', 'los']);

const upperFirst = (word: string) => word.replace(/\p{L}/u, l => l.toUpperCase());

/** Un mot: «GARCIA-PONS», «GIL·LA», «O'BRIEN», «MCDONALD». */
function titleWord(lower: string): string {
  return lower
    .split('-').map(part => upperFirst(part)
      .replace(/^(\P{L}*\p{L}['’])(\p{L})/u, (_, start: string, l: string) => start + l.toUpperCase())
      .replace(/^Mc(\p{L})(?=\p{L}{2})/u, (_, l: string) => `Mc${l.toUpperCase()}`))
    .join('-');
}

function properCase(text: string, kind: 'surname' | 'given'): string {
  const words = text.trim().toLowerCase().split(/\s+/);
  const links = kind === 'surname' ? SURNAME_LINKS : GIVEN_LINKS;
  return words.map((word, i) => {
    const inside = kind === 'surname' || i > 0;
    const hasNext = i < words.length - 1;
    const previous = words[i - 1];
    // («LA ROSA» i «EL KHALFI» duen l'article en majúscula; «DE LA ROSA», no)
    if (inside && hasNext && (links.has(word) || (previous === 'de' && ARTICLES.has(word)) || ((previous === 'van' || previous === 'von') && /^de[rn]?$/.test(word)))) return word;
    if (inside && (/^d['’]\p{L}/u.test(word) || (previous === 'de' && /^l['’]\p{L}/u.test(word)))) return word.slice(0, 2) + titleWord(word.slice(2));
    return titleWord(word);
  }).join(' ');
}

/** Els camps del nom sense majúscules sobreres, o null si no n'hi ha cap per canviar. */
export function withoutShouting(s: NameFields): NameFields | null {
  if (!s.name && !s.firstSurname && !s.secondSurname) {
    // Fitxes antigues, amb només «LLINATGES, NOM»
    if (!isShouting(s.fullName) || letters(s.fullName) < 3) return null;
    const [surnames, ...rest] = s.fullName.split(',');
    const fullName = rest.length > 0 ? `${properCase(surnames, 'surname')}, ${properCase(rest.join(','), 'given')}` : properCase(surnames, 'given');
    return { ...s, fullName };
  }
  // «LI» i «JM» són curts: només es toquen si la resta del nom també va en majúscules
  const parts = [s.name, s.firstSurname, s.secondSurname];
  const certain = parts.some(p => isShouting(p) && letters(p) >= 3);
  if (!certain) return null;
  const fix = <T extends string | undefined>(text: T, kind: 'surname' | 'given') => (isShouting(text) ? properCase(text, kind) : text) as T;
  const name = fix(s.name, 'given'), firstSurname = fix(s.firstSurname, 'surname'), secondSurname = fix(s.secondSurname, 'surname');
  if (name === s.name && firstSurname === s.firstSurname && secondSurname === s.secondSurname) return null;
  const surnames = [firstSurname, secondSurname].filter(Boolean).join(' ');
  return { name, firstSurname, secondSurname, fullName: surnames && name ? `${surnames}, ${name}` : surnames || name };
}

const FIELDS = ['name', 'firstSurname', 'secondSurname', 'fullName'] as const;
export const sameNameFields = (a: NameFields, b: NameFields) => FIELDS.every(k => (a[k] ?? '') === (b[k] ?? ''));
export const nameFieldsOf = (s: NameFields): NameFields => ({ name: s.name, firstSurname: s.firstSurname, secondSurname: s.secondSurname, fullName: s.fullName });
