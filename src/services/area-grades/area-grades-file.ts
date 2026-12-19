/**
 * src/services/area-grades/area-grades-file.ts
 *
 * «Enviar les notes d'àrea al tutor»: l'especialista (anglès, música, EF…)
 * té la seva pròpia classe a Mestral i, per a la junta, el tutor necessita la
 * nota de l'àrea de cada alumne. En lloc d'obrir-li tota la classe, li envia
 * un fitxer petit amb només això: alumne → nota de l'àrea (i el nivell).
 *
 * El tutor el rep a la seva classe: els alumnes s'aparellen pel codi del
 * GestIB o pel nom, i les notes es desen a Group.receivedAreaGrades. A partir
 * d'aquí, la nota d'aquella àrea és la de l'especialista (GroupScorer).
 */

import { z } from 'zod';
import type { Group, ReceivedAreaGrades, Student } from '../../types/models';

export type TermKey = 'ALL' | 'T1' | 'T2' | 'T3';

export interface AreaGradesFile {
  kind: 'AREA_GRADES';
  version: 1;
  sourceGroupName: string;
  academicYear?: string;
  term: TermKey;
  /** Qui les envia (el nom que escriu el docent). */
  teacherName: string;
  sharedBy?: string;
  createdAt: string;
  areas: { code: string; label: string }[];
  students: {
    fullName: string;
    name?: string;
    firstSurname?: string;
    secondSurname?: string;
    gestibId?: string;
    grades: Record<string, { score: number; level?: string }>;
  }[];
}

const fileSchema = z.object({
  kind: z.literal('AREA_GRADES'),
  version: z.literal(1),
  sourceGroupName: z.string().max(200),
  academicYear: z.string().max(40).optional(),
  term: z.enum(['ALL', 'T1', 'T2', 'T3']),
  teacherName: z.string().max(200),
  sharedBy: z.string().max(320).optional(),
  createdAt: z.string().max(40),
  areas: z.array(z.object({ code: z.string().max(80), label: z.string().max(200) })).max(50),
  students: z.array(z.object({
    fullName: z.string().max(300),
    name: z.string().max(200).optional(),
    firstSurname: z.string().max(200).optional(),
    secondSurname: z.string().max(200).optional(),
    gestibId: z.string().max(80).optional(),
    grades: z.record(z.string().max(80), z.object({ score: z.number().min(0).max(10), level: z.string().max(20).optional() })),
  })).max(2000),
});

export function parseAreaGradesFile(raw: unknown): AreaGradesFile | null {
  const parsed = fileSchema.safeParse(raw);
  return parsed.success ? (parsed.data as AreaGradesFile) : null;
}

export const TERM_LABEL: Record<TermKey, string> = { ALL: 'tot el curs', T1: '1r trimestre', T2: '2n trimestre', T3: '3r trimestre' };

export function areaGradesFileName(file: Pick<AreaGradesFile, 'sourceGroupName' | 'term' | 'areas'>): string {
  const clean = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  const areas = file.areas.map(a => a.label.split(/\s+/)[0]).join('-');
  return `Notes_${clean(areas)}_${clean(file.sourceGroupName)}_${clean(TERM_LABEL[file.term])}.json`;
}

/** El fitxer a partir de la nota de cada àrea (la que veu l'especialista a «Per àrea»). */
export function buildAreaGradesFile(options: {
  group: Pick<Group, 'name' | 'academicYear'>;
  students: Student[];
  areas: { code: string; label: string }[];
  term: TermKey;
  teacherName: string;
  areaScore: (studentId: string, area: string) => { score: number; levelCode?: string } | null;
  now: string;
}): AreaGradesFile {
  const { group, students, areas, term, teacherName, areaScore, now } = options;
  return {
    kind: 'AREA_GRADES',
    version: 1,
    sourceGroupName: group.name,
    academicYear: group.academicYear,
    term,
    teacherName: teacherName.trim(),
    createdAt: now,
    areas,
    students: students.map(s => {
      const grades: AreaGradesFile['students'][number]['grades'] = {};
      for (const a of areas) {
        const sc = areaScore(s.id, a.code);
        if (sc) grades[a.code] = { score: Math.round(sc.score * 100) / 100, ...(sc.levelCode ? { level: sc.levelCode } : {}) };
      }
      return {
        fullName: s.fullName,
        name: s.name,
        firstSurname: s.firstSurname,
        ...(s.secondSurname ? { secondSurname: s.secondSurname } : {}),
        ...(s.gestibId ? { gestibId: s.gestibId } : {}),
        grades,
      };
    }),
  };
}

const norm = (s: string | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('ca').replace(/[^a-z0-9]+/g, ' ').trim();

/** Aparella els alumnes del fitxer amb els de la classe: codi GestIB, nom complet, o nom + primer llinatge. */
export function matchStudents(file: AreaGradesFile, students: Student[]): { matched: { index: number; student: Student }[]; unmatched: AreaGradesFile['students'] } {
  const used = new Set<string>();
  const matched: { index: number; student: Student }[] = [];
  const unmatched: AreaGradesFile['students'] = [];
  file.students.forEach((fs, index) => {
    const free = students.filter(s => !used.has(s.id));
    const found =
      (fs.gestibId && free.find(s => s.gestibId && s.gestibId.trim() === fs.gestibId!.trim())) ||
      free.find(s => norm(s.fullName) === norm(fs.fullName)) ||
      (fs.name && fs.firstSurname ? free.find(s => norm(s.name) === norm(fs.name) && norm(s.firstSurname) === norm(fs.firstSurname)) : undefined);
    if (found) {
      used.add(found.id);
      matched.push({ index, student: found });
    } else {
      unmatched.push(fs);
    }
  });
  return { matched, unmatched };
}

/** Les notes rebudes, una entrada per àrea (substitueix la mateixa àrea i període). */
export function receivedFromFile(file: AreaGradesFile, matched: { index: number; student: Student }[], now: string): ReceivedAreaGrades[] {
  return file.areas.map(area => {
    const grades: ReceivedAreaGrades['grades'] = {};
    for (const { index, student } of matched) {
      const g = file.students[index].grades[area.code];
      if (g) grades[student.id] = g;
    }
    return {
      id: `${area.code}|${file.term}`,
      area: area.code,
      areaLabel: area.label,
      term: file.term,
      teacherName: file.teacherName,
      ...(file.sharedBy ? { sharedBy: file.sharedBy } : {}),
      sourceGroupName: file.sourceGroupName,
      receivedAt: now,
      grades,
    };
  });
}

export function mergeReceived(existing: ReceivedAreaGrades[] | undefined, incoming: ReceivedAreaGrades[]): ReceivedAreaGrades[] {
  const ids = new Set(incoming.map(r => r.id));
  return [...(existing ?? []).filter(r => !ids.has(r.id)), ...incoming];
}

const TERM_ORDER: TermKey[] = ['T3', 'T2', 'T1'];

/** Les notes rebudes d'una àrea per al període que es mira (tot el curs: la de tot el curs o la del darrer trimestre). */
export function receivedEntry(list: ReceivedAreaGrades[] | undefined, area: string, term: TermKey): ReceivedAreaGrades | undefined {
  const forArea = (list ?? []).filter(r => r.area === area);
  if (term !== 'ALL') return forArea.find(r => r.term === term);
  return forArea.find(r => r.term === 'ALL') ?? TERM_ORDER.map(t => forArea.find(r => r.term === t)).find(Boolean);
}
