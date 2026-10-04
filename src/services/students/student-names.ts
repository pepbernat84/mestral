/**
 * src/services/students/student-names.ts
 *
 * Com es mostra el nom de l'alumnat i en quin ordre, segons els ajustos de la
 * classe (Group.studentNameFormat i Group.studentSortBy).
 *
 *   SURNAME_FIRST (per defecte): «Ferrer Vidal, Aina»  — com al GestIB
 *   NAME_FIRST:                  «Aina Ferrer Vidal»
 *
 * L'ordre (per llinatges o per nom) és independent del format.
 */

import { Group, Student } from '../../types/models';

export type StudentNameFormat = 'SURNAME_FIRST' | 'NAME_FIRST';
export type StudentSortBy = 'SURNAME' | 'NAME';

interface NameParts {
  name: string;
  surnames: string;
}

/** Nom i llinatges, dels camps propis o, si no hi són, de «Llinatges, Nom». */
export function studentNameParts(student: Pick<Student, 'name' | 'firstSurname' | 'secondSurname' | 'fullName'>): NameParts {
  const surnames = [student.firstSurname, student.secondSurname].map(s => (s ?? '').trim()).filter(Boolean).join(' ');
  const name = (student.name ?? '').trim();
  if (name && surnames) return { name, surnames };
  const full = (student.fullName ?? '').trim();
  const comma = full.indexOf(',');
  if (comma !== -1) return { surnames: full.slice(0, comma).trim(), name: full.slice(comma + 1).trim() };
  return { name: name || full, surnames };
}

export function formatStudentName(student: Student, format: StudentNameFormat = 'SURNAME_FIRST'): string {
  const { name, surnames } = studentNameParts(student);
  if (!name || !surnames) return student.fullName || name || surnames;
  return format === 'NAME_FIRST' ? `${name} ${surnames}` : `${surnames}, ${name}`;
}

export function compareStudents(sortBy: StudentSortBy = 'SURNAME') {
  const cmp = (a: string, b: string) => a.localeCompare(b, 'ca', { sensitivity: 'base' });
  return (a: Student, b: Student): number => {
    const pa = studentNameParts(a);
    const pb = studentNameParts(b);
    const primary = sortBy === 'NAME' ? cmp(pa.name, pb.name) : cmp(pa.surnames, pb.surnames);
    if (primary !== 0) return primary;
    const secondary = sortBy === 'NAME' ? cmp(pa.surnames, pb.surnames) : cmp(pa.name, pb.name);
    return secondary || a.id.localeCompare(b.id);
  };
}

/** Funcions de nom i d'ordre per a una classe (amb els valors per defecte si no s'han triat). */
export function studentNamingFor(group?: Pick<Group, 'studentNameFormat' | 'studentSortBy'> | null) {
  const format: StudentNameFormat = group?.studentNameFormat === 'NAME_FIRST' ? 'NAME_FIRST' : 'SURNAME_FIRST';
  const sortBy: StudentSortBy = group?.studentSortBy === 'NAME' ? 'NAME' : 'SURNAME';
  const compare = compareStudents(sortBy);
  return {
    format,
    sortBy,
    display: (s: Student) => formatStudentName(s, format),
    compare,
    sort: <T extends Student>(list: T[]) => [...list].sort(compare),
  };
}
