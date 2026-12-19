/**
 * src/services/students/student-support.ts
 *
 * Alumnat NESE (necessitats específiques de suport educatiu): el perfil (NEE,
 * dificultats d'aprenentatge, TDAH, altes capacitats…) i les àrees amb ACS
 * (adaptació curricular significativa) o PI (pla individualitzat).
 *
 * És una dada sensible i d'ús intern: es veu a la graella, la fitxa i el
 * diari, però no surt al butlletí ni a les exportacions.
 */

import type { Student, StudentSupport } from '../../types/models';

export const SUPPORT_PROFILES: { code: string; short: string; label: string }[] = [
  { code: 'NEE', short: 'NEE', label: 'Necessitats educatives especials' },
  { code: 'DEA', short: 'DEA', label: 'Dificultats específiques d\'aprenentatge' },
  { code: 'TDAH', short: 'TDAH', label: 'TDAH' },
  { code: 'AC', short: 'AC', label: 'Altes capacitats' },
  { code: 'IT', short: 'IT', label: 'Incorporació tardana' },
  { code: 'CP', short: 'CP', label: 'Condicions personals o d\'història escolar' },
];

export function profileLabel(code: string): string {
  return SUPPORT_PROFILES.find(p => p.code === code)?.short ?? code;
}

/** L'alumne té alguna marca de suport (perfil, ACS o PI). */
export function isNese(student: Pick<Student, 'support'>): boolean {
  const s = student.support;
  return !!s && ((s.profiles?.length ?? 0) > 0 || (s.acsAreas?.length ?? 0) > 0 || (s.piAreas?.length ?? 0) > 0);
}

export function hasAcs(student: Pick<Student, 'support'>, area: string): boolean {
  return !!student.support?.acsAreas?.includes(area);
}

export function hasPi(student: Pick<Student, 'support'>, area: string): boolean {
  return !!student.support?.piAreas?.includes(area);
}

/** «NEE · ACS: Mates, Català · PI: Anglès». */
export function describeSupport(student: Pick<Student, 'support'>, areaLabel: (code: string) => string = c => c): string {
  const s = student.support;
  if (!s || !isNese(student)) return '';
  const parts: string[] = [];
  if (s.profiles?.length) parts.push(s.profiles.map(profileLabel).join(', '));
  if (s.acsAreas?.length) parts.push(`ACS: ${s.acsAreas.map(areaLabel).join(', ')}`);
  if (s.piAreas?.length) parts.push(`PI: ${s.piAreas.map(areaLabel).join(', ')}`);
  return parts.join(' · ');
}

/** Text curt per a la marca de la graella: «ACS», «PI» o el primer perfil. */
export function supportBadge(student: Pick<Student, 'support'>): string | null {
  const s = student.support;
  if (!s || !isNese(student)) return null;
  if (s.acsAreas?.length) return 'ACS';
  if (s.piAreas?.length) return 'PI';
  return profileLabel(s.profiles![0]);
}

/** Desa sense llistes buides ni duplicats; res marcat → undefined (sense camp). */
export function normalizeSupport(s: StudentSupport): StudentSupport | undefined {
  const clean = (l?: string[]) => (l && l.length ? [...new Set(l)] : undefined);
  const out: StudentSupport = {
    ...(clean(s.profiles) ? { profiles: clean(s.profiles) } : {}),
    ...(clean(s.acsAreas) ? { acsAreas: clean(s.acsAreas) } : {}),
    ...(clean(s.piAreas) ? { piAreas: clean(s.piAreas) } : {}),
    ...(s.note?.trim() ? { note: s.note.trim() } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}
