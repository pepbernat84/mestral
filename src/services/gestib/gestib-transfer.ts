/**
 * src/services/gestib/gestib-transfer.ts
 *
 * Recorregut per passar les notes al GestIB a mà, alumne per alumne.
 *
 * PER QUÈ: el GestIB no importa notes (per a la majoria de docents), així que
 * cal copiar-les a mà a la pantalla d'avaluació, que va per matèria i amb
 * l'alumnat ordenat per llinatges. Copiar mirant dues pantalles fa perdre la
 * fila i equivocar-se d'alumne. Aquí es va una àrea rere l'altra, en el MATEIX
 * ordre que el GestIB, amb el nivell ben gros i una marca de «fet» que es
 * recorda (es pot aturar i continuar més tard).
 *
 * De cada nota passada se'n guarda el que s'hi va posar (Student.gestibMarks), no només
 * que està «feta»: si després canvia (un examen corregit, una activitat afegida), el
 * GestIB continua amb la vella i ningú no se n'adonava fins que ho deia la família. Es
 * desa amb la classe, i no en aquest navegador: la nota es pot haver passat a l'escola i
 * canviar-se des de casa.
 */

import { getGroupQualitativeLevels, getGroupSubjects, showsQualitativeLevels, type GestibMark, type Group, type Student, type SubjectOption } from '../../types/models';
import type { FinalScore, Term, TermScorers } from '../calculations/group-scoring';
import { roundTo } from '../calculations/round';

/** Ordre del GestIB: primer llinatge, segon llinatge, nom (com a la llista oficial). */
export function gestibOrder<T extends Pick<Student, 'firstSurname' | 'secondSurname' | 'name' | 'fullName'>>(students: T[]): T[] {
  const key = (s: T) => [s.firstSurname || s.fullName || '', s.secondSurname || '', s.name || ''];
  const collator = new Intl.Collator('ca', { sensitivity: 'base', ignorePunctuation: true });
  return [...students].sort((a, b) => {
    const ka = key(a), kb = key(b);
    for (let i = 0; i < ka.length; i++) {
      const c = collator.compare(ka[i], kb[i]);
      if (c !== 0) return c;
    }
    return 0;
  });
}

/** Nom tal com surt al GestIB: «Llinatge1 Llinatge2, Nom». */
export function gestibName(s: Pick<Student, 'firstSurname' | 'secondSurname' | 'name' | 'fullName'>): string {
  const surnames = [s.firstSurname, s.secondSurname].filter(Boolean).join(' ').trim();
  return surnames && s.name ? `${surnames}, ${s.name}` : s.fullName;
}

/** Nota arrodonida a l'enter (secundària: el GestIB demana una nota entera), a partir de la de dos decimals que es veu. */
export function roundForGestib(score: number): number {
  return roundTo(roundTo(score, 2), 0);
}

export const TERMS: readonly Term[] = ['T1', 'T2', 'T3', 'ALL'];

/** PENDING: encara no s'hi ha posat. DONE: hi és i no ha canviat. CHANGED: al GestIB n'hi ha una altra. */
export type TransferStatus = 'PENDING' | 'DONE' | 'CHANGED';

/** Una nota que ja s'havia passat i ara hi hauria de ser d'una altra manera. */
export interface GestibChange {
  studentId: string;
  term: Term;
  area: string;
  /** El que hi ha al GestIB ('' = sense nota). */
  passed: string;
  /** El que hi tocaria ara. */
  now: string;
}

export const passedKey = (term: Term, area: string): string => `${term}|${area}`;

const splitKey = (key: string): { term: Term; area: string } => {
  const cut = key.indexOf('|');
  return { term: key.slice(0, cut) as Term, area: key.slice(cut + 1) };
};

/** Compara el que hi ha al GestIB amb el que hi tocaria segons les notes d'ara. */
export class GestibTransfer {
  /** Codis dels nivells de la classe; null si fa servir notes numèriques. */
  private readonly levels: ReadonlySet<string> | null;
  private readonly subjectList: SubjectOption[];
  /** Notes ja calculades (es demanen moltes vegades i cada canvi de notes en fa un de nou). */
  private readonly grades = new Map<string, FinalScore | null>();

  constructor(group: Group, private readonly scores: TermScorers) {
    this.levels = showsQualitativeLevels(group) ? new Set(getGroupQualitativeLevels(group).map(l => l.code)) : null;
    this.subjectList = getGroupSubjects(group);
  }

  /** La nota de l'àrea, la mateixa de la graella i de «Per àrea» (null si no en té). */
  grade(studentId: string, term: Term, area: string): FinalScore | null {
    const key = `${passedKey(term, area)}|${studentId}`;
    let grade = this.grades.get(key);
    if (grade === undefined) {
      const { scorer, activities } = this.scores(term);
      grade = scorer.areaScore(studentId, activities, area);
      this.grades.set(key, grade);
    }
    return grade;
  }

  areaName(area: string): string {
    return this.subjectList.find(s => s.code === area)?.shortLabel ?? area;
  }

  /** El que s'ha d'escriure al GestIB: el nivell o, si la classe no en fa servir, la nota entera ('' si no en té). */
  mark(studentId: string, term: Term, area: string): string {
    const grade = this.grade(studentId, term, area);
    if (!grade) return '';
    return this.levels && grade.levelCode ? grade.levelCode : String(roundForGestib(grade.score));
  }

  /**
   * Només compta el que s'escriu al GestIB: si la mitjana passa de 7,25 a 7,31 i el nivell
   * és el mateix, allà no hi ha res a tocar i no s'ha d'avisar de res.
   */
  status(student: Pick<Student, 'id' | 'gestibMarks'>, term: Term, area: string): TransferStatus {
    const passed = student.gestibMarks?.[passedKey(term, area)];
    if (!passed) return 'PENDING';
    const now = this.mark(student.id, term, area);
    if (now === passed.mark || now === passed.keptFor) return 'DONE';
    // Si la classe ha canviat d'escala (de nivells a nombres, o uns altres nivells), no es poden comparar
    const comparable = passed.mark === '' || (this.levels ? this.levels.has(passed.mark) : /^\d+$/.test(passed.mark));
    return comparable ? 'CHANGED' : 'DONE';
  }

  /** Àrees d'un període: les que tenen activitats o nota i les que ja s'hi havien passat. */
  subjects(students: Pick<Student, 'gestibMarks'>[], term: Term): SubjectOption[] {
    const { scorer, activities } = this.scores(term);
    const areas = new Set(scorer.areasWithGrades(activities));
    for (const s of students) {
      for (const key of Object.keys(s.gestibMarks ?? {})) if (splitKey(key).term === term) areas.add(splitKey(key).area);
    }
    return this.subjectList.filter(s => areas.has(s.code));
  }

  /** Tot el que s'ha de canviar al GestIB, per trimestre i àrea. */
  changes(students: Pick<Student, 'id' | 'gestibMarks'>[]): GestibChange[] {
    const order = new Map<string, number>(this.subjectList.map((s, i) => [s.code, i]));
    const out: GestibChange[] = [];
    for (const student of students) {
      for (const [key, passed] of Object.entries(student.gestibMarks ?? {})) {
        const { term, area } = splitKey(key);
        if (!TERMS.includes(term) || !order.has(area)) continue; // (una àrea pròpia que s'ha tret de la classe)
        if (this.status(student, term, area) !== 'CHANGED') continue;
        out.push({ studentId: student.id, term, area, passed: passed.mark, now: this.mark(student.id, term, area) });
      }
    }
    return out.sort((a, b) => TERMS.indexOf(a.term) - TERMS.indexOf(b.term) || order.get(a.area)! - order.get(b.area)!);
  }

  /** Trimestres que ja tenen alguna nota. */
  gradedTerms(students: Pick<Student, 'id'>[]): Term[] {
    return TERMS.filter(term => {
      if (term === 'ALL') return false;
      const { scorer, activities } = this.scores(term);
      return scorer.receivedAreas().length > 0 || activities.some(a => students.some(s => scorer.normalizedScore(s.id, a) !== null));
    });
  }
}

/** La fitxa amb el que s'ha posat al GestIB (`null`: encara no s'hi ha posat res). */
export function withPassed(student: Student, key: string, passed: GestibMark | null): Student {
  const { gestibMarks, ...rest } = student;
  const { [key]: _before, ...others } = gestibMarks ?? {};
  const marks = passed ? { ...others, [key]: passed } : others;
  return Object.keys(marks).length > 0 ? { ...rest, gestibMarks: marks } : rest;
}

/** Per on començar: primer el que ha canviat, després el que falta (-1: tot està fet). */
export function firstToDo(statuses: TransferStatus[]): number {
  const changed = statuses.indexOf('CHANGED');
  return changed >= 0 ? changed : statuses.indexOf('PENDING');
}

/** El següent que s'ha de mirar després de `from`, tornant al principi si cal (-1: no en queda cap altre). */
export function nextToDo(statuses: TransferStatus[], from: number): number {
  const after = statuses.findIndex((s, i) => i > from && s !== 'DONE');
  return after >= 0 ? after : statuses.findIndex((s, i) => i < from && s !== 'DONE');
}

/** Canvis d'un trimestre i una àrea on fins ara tot estava al dia: els que mereixen un avís. */
export function newChanges(before: GestibChange[], after: GestibChange[]): GestibChange[] {
  const known = new Set(before.map(c => passedKey(c.term, c.area)));
  return after.filter(c => !known.has(passedKey(c.term, c.area)));
}

/** «hi ha AN i ara és AS». */
export function describeChange({ passed, now }: Pick<GestibChange, 'passed' | 'now'>): string {
  if (passed === '') return `hi és sense nota i ara és ${now}`;
  return now === '' ? `hi ha ${passed} i ara no té nota` : `hi ha ${passed} i ara és ${now}`;
}

// ---------------------------------------------------------------- progrés d'abans de la v1.71

/**
 * Fins a la v1.70 només es recordava QUI estava fet, i només en aquell navegador
 * («mestral_gestib_done_v1:classe:trimestre:àrea» → identificadors). No se sap què s'hi va
 * posar: es dona per bo el que hi ha ara i, a partir d'aquí, ja es veuran els canvis.
 */
const OLD_PREFIX = 'mestral_gestib_done_v1:';

export interface OldProgress { storageKey: string; term: Term; area: string; ids: string[] }

export function oldProgress(groupId: string, storage: Pick<Storage, 'length' | 'key' | 'getItem'>): OldProgress[] {
  const out: OldProgress[] = [];
  const prefix = `${OLD_PREFIX}${groupId}:`;
  for (let i = 0; i < storage.length; i++) {
    const storageKey = storage.key(i);
    if (!storageKey?.startsWith(prefix)) continue;
    const [term, ...area] = storageKey.slice(prefix.length).split(':');
    let ids: unknown = null;
    try { ids = JSON.parse(storage.getItem(storageKey) ?? ''); } catch { /* il·legible: com si no hi hagués res */ }
    out.push({ storageKey, term: term as Term, area: area.join(':'), ids: Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [] });
  }
  return out;
}

/** El que en surt per a cada alumne. */
export function marksFromOldProgress(progress: OldProgress[], transfer: GestibTransfer, students: Pick<Student, 'id'>[]): Map<string, Record<string, GestibMark>> {
  const live = new Set(students.map(s => s.id));
  // «Tot el curs» quan només hi havia notes d'un trimestre era, en realitat, l'avaluació d'aquell
  // trimestre: si no, la primera nota del trimestre següent ja faria saltar tots els avisos.
  const graded = transfer.gradedTerms(students);
  const out = new Map<string, Record<string, GestibMark>>();
  for (const p of progress) {
    const term = p.term === 'ALL' && graded.length === 1 ? graded[0] : p.term;
    if (!TERMS.includes(term) || !p.area) continue;
    for (const id of p.ids) {
      if (live.has(id)) out.set(id, { ...out.get(id), [passedKey(term, p.area)]: { mark: transfer.mark(id, term, p.area) } });
    }
  }
  return out;
}
