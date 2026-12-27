/**
 * src/services/students/student-entries.ts
 *
 * Posar o treure una entrada dels registres per «trimestre|àrea» de la fitxa d'un alumne.
 */

import type { Student } from '../../types/models';

type EntryField = 'gestibMarks' | 'adjustedGrades';

/** La fitxa amb l'entrada posada (o treta, amb `null`). Quan no en queda cap, el camp desapareix. */
export function withEntry<K extends EntryField>(student: Student, field: K, key: string, value: NonNullable<Student[K]>[string] | null): Student {
  const { [field]: current, ...rest } = student;
  const { [key]: _before, ...others } = (current ?? {}) as Record<string, unknown>;
  const entries = value === null ? others : { ...others, [key]: value };
  return (Object.keys(entries).length > 0 ? { ...rest, [field]: entries } : rest) as Student;
}
