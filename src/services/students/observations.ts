/**
 * src/services/students/observations.ts
 *
 * Registre d'observacions de l'alumne: cada observació té data, etiqueta, autor
 * i text, i es llegeixen en ordre cronològic. Substitueix el quadre de text
 * únic (Student.notes), que es conserva tal qual: les versions anteriors de
 * Mestral el continuen fent servir, i el docent el pot passar al registre.
 *
 * Es desa a Student.observations (una llista amb id per element), així la
 * sincronització fusiona les observacions que dos co-tutors apunten alhora
 * (vegeu COLLECTION_FIELDS a merge-entities.ts).
 */

import type { Student, StudentObservation, ObservationTag } from '../../types/models';

export const OBSERVATION_TEXT_MAX = 2000;

export const OBSERVATION_TAGS: { code: ObservationTag; label: string; color: string }[] = [
  { code: 'POSITIVE', label: 'Positiva', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { code: 'WORK', label: 'Feina i deures', color: 'bg-sky-50 text-sky-800 border-sky-200' },
  { code: 'LEARNING', label: 'Aprenentatge', color: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  { code: 'BEHAVIOUR', label: 'Comportament', color: 'bg-rose-50 text-rose-800 border-rose-200' },
  { code: 'WELLBEING', label: 'Benestar', color: 'bg-amber-50 text-amber-900 border-amber-200' },
  { code: 'OTHER', label: 'Altres', color: 'bg-slate-100 text-slate-700 border-slate-300' },
];

/** Etiqueta coneguda; una de desconeguda (d'una versió més nova) es mostra com «Altres». */
export function observationTag(code: string | undefined) {
  return OBSERVATION_TAGS.find(t => t.code === code) ?? OBSERVATION_TAGS[OBSERVATION_TAGS.length - 1];
}

const newId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `obs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

export const todayISO = (now = new Date()) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
};

export function createObservation(
  input: { date: string; tag: ObservationTag; text: string },
  author?: string,
  now = new Date()
): StudentObservation {
  return {
    id: newId(),
    date: input.date,
    tag: input.tag,
    text: input.text.trim().slice(0, OBSERVATION_TEXT_MAX),
    ...(author ? { author } : {}),
    createdAt: now.toISOString(),
  };
}

/** De la més nova a la més antiga (mateix dia: la darrera escrita primer). */
export function sortObservations<T extends Pick<StudentObservation, 'date' | 'createdAt'>>(list: T[]): T[] {
  return [...list].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

/** Observacions vives de l'alumne, ordenades. */
export function observationsOf(student: Pick<Student, 'observations'>): StudentObservation[] {
  return sortObservations((student.observations ?? []).filter(o => o && !o.isDeleted && o.text));
}

/** Afegeix o substitueix (mateix id) una observació. */
export function upsertObservation(list: StudentObservation[] | undefined, obs: StudentObservation): StudentObservation[] {
  const rest = (list ?? []).filter(o => o.id !== obs.id);
  return [...rest, obs];
}

/** Esborra una observació (s'elimina de la llista; la sincronització ho entén com un canvi). */
export function removeObservation(list: StudentObservation[] | undefined, id: string): StudentObservation[] {
  return (list ?? []).filter(o => o.id !== id);
}

export interface ObservationFilter {
  studentId?: string;
  tag?: ObservationTag;
  text?: string;
  from?: string;
  to?: string;
}

/** Totes les observacions d'una classe, amb el seu alumne, filtrades i en ordre cronològic invers. */
export function classObservations<S extends Pick<Student, 'id' | 'observations'>>(
  students: S[],
  filter: ObservationFilter = {}
): { student: S; observation: StudentObservation }[] {
  const needle = filter.text?.trim().toLocaleLowerCase('ca');
  const out: { student: S; observation: StudentObservation; date: string; createdAt: string }[] = [];
  for (const student of students) {
    if (filter.studentId && student.id !== filter.studentId) continue;
    for (const observation of observationsOf(student)) {
      if (filter.tag && observationTag(observation.tag).code !== filter.tag) continue;
      if (filter.from && observation.date < filter.from) continue;
      if (filter.to && observation.date > filter.to) continue;
      if (needle && !observation.text.toLocaleLowerCase('ca').includes(needle)) continue;
      out.push({ student, observation, date: observation.date, createdAt: observation.createdAt });
    }
  }
  return sortObservations(out).map(({ student, observation }) => ({ student, observation }));
}

/** Qui l'ha escrita, en curt: «Tu» o la part del correu abans de l'@. */
export function authorLabel(author: string | undefined, me?: string): string | null {
  if (!author) return null;
  if (me && author.toLowerCase() === me.toLowerCase()) return 'Tu';
  return author.split('@')[0];
}
