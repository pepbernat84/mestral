/**
 * src/services/backup/restore-plan.ts
 *
 * Què cal escriure per restaurar una còpia de seguretat (lògica pura).
 *
 * La còpia es COMBINA amb el que hi ha a l'ordinador i, on tots dos tenen el
 * mateix element amb contingut diferent, mana la còpia. Fins a l'auditoria de
 * novembre de 2026 s'escrivia la còpia tal qual damunt de les dades, i això tenia
 * quatre problemes en classes que es desen a Drive:
 *
 *  1. Les dades restaurades duien la data antiga de la còpia: a la propera
 *     sincronització perdien contra el fitxer de Drive i la restauració es
 *     desfeia tota sola, sense cap avís. Ara el que canvia duu la data d'ara
 *     (i mai anterior al que substitueix): la còpia guanya i arriba a Drive.
 *  2. La classe passava a apuntar al fitxer de Drive que tenia quan es va fer la
 *     còpia (potser un fitxer vell, o d'un altre compte) i a donar per bona una
 *     «darrera sincronització» que no era d'aquest ordinador. Ara, si la classe
 *     ja hi és, com es connecta amb Drive no es toca.
 *  3. Una nota que ja hi havia a la mateixa cel·la amb un altre identificador
 *     s'esborrava de veritat, i podia tornar des de Drive. Ara la nota de la
 *     còpia s'escriu damunt de la que hi ha, amb el mateix identificador.
 *  4. Es feia en sis escriptures separades: si en fallava una, la còpia quedava
 *     restaurada a mitges. Ara és una de sola (backup-service.ts).
 *
 * I (desembre de 2026) una còpia no fa perdre mai res del que s'ha fet després:
 *  - de les col·leccions (observacions, entrevistes, comentaris, adjunts, icones,
 *    sessions, equips…) hi queden els elements de totes dues bandes. Abans la còpia
 *    substituïa la llista sencera i se n'anaven els apunts posteriors;
 *  - el que a la còpia encara no hi era (un plànol, el codi d'una columna, una nota
 *    en una cel·la que aleshores era buida) es queda com és ara;
 *  - el que a la còpia era a la paperera i ara no, no hi torna.
 */

import { Activity, CommentPhrase, Grade, Group, RubricTemplate, Student } from '../../types/models';
import { COLLECTION_FIELDS, unionCollection } from '../gdrive/merge-entities';
import { stableStringify } from '../gdrive/stable-json';
import { eraseFromClass, eraseFromGroup, erasedStudentIds } from '../safety/erase-student';

export interface BackupData {
  groups: Group[];
  students: Student[];
  activities: Activity[];
  grades: Grade[];
  rubric_templates: RubricTemplate[];
  comment_phrases: CommentPhrase[];
}

export interface BackupRestorePlan {
  /** El que s'ha d'escriure a cada magatzem (només el que és nou o canvia). */
  writes: BackupData;
  /** Classes que ja eren a l'ordinador i canvien: se'n fa una còpia abans. */
  touchedLocalGroupIds: string[];
  /** Elements que ja hi eren i canvien de contingut. */
  replaced: number;
  /** Elements que no hi eren. */
  added: number;
}

const timeOf = (x: { updatedAt?: string } | undefined): number => {
  const t = x?.updatedAt ? Date.parse(x.updatedAt) : NaN;
  return Number.isFinite(t) ? t : 0;
};

const sameContent = (a: object, b: object): boolean => {
  const strip = ({ updatedAt, ...rest }: any) => rest;
  return stableStringify(strip(a)) === stableStringify(strip(b));
};

/** La data d'un element restaurat: ara, i sempre posterior a la del que substitueix. */
const stampOver = (now: string, existing: { updatedAt?: string }): string => {
  const t = Math.max(Date.parse(now), timeOf(existing) + 1);
  return new Date(t).toISOString();
};

const cellOf = (g: Grade) => `${g.studentId}__${g.activityId}`;

type EntityType = 'student' | 'group' | 'activity' | 'grade';

/** Dades que, si la còpia no en duu, es queden com són ara (no és que s'hagin buidat: no hi eren). */
const KEEP_IF_ABSENT: Record<EntityType, readonly string[]> = {
  student: ['avatarUrl', 'notes', 'reportComment', 'support', 'email', 'gestibId'],
  group: ['seatingChart', 'schoolLogo', 'schoolName', 'reportHeader', 'customQualitativeLevels'],
  activity: ['code', 'description', 'categoryByArea'],
  grade: ['value', 'feedback'],
};

const isBlank = (v: unknown) => v === undefined || v === null || v === '';

/** L'element de la còpia, amb el que s'hi ha afegit després. */
function combine<T extends object>(type: EntityType, current: T, incoming: T): T {
  const cur = current as Record<string, unknown>;
  const out = { ...incoming } as Record<string, unknown>;
  for (const key of COLLECTION_FIELDS[type] ?? []) {
    // (l'horari és una sola cosa: barrejar-ne dos donaria hores encavalcades)
    const value = key === 'timetable' ? (Array.isArray(out[key]) && out[key].length > 0 ? out[key] : cur[key]) : unionCollection(cur[key], out[key]);
    if (value !== undefined) out[key] = value;
  }
  for (const key of KEEP_IF_ABSENT[type]) if (isBlank(out[key]) && !isBlank(cur[key])) out[key] = cur[key];
  // El que hi ha al GestIB no torna enrere perquè aquí es restauri una còpia: mana el que se sap ara
  if (cur.gestibMarks) out.gestibMarks = { ...(out.gestibMarks as object | undefined), ...cur.gestibMarks };
  return out as T;
}

/** Les àrees pròpies i les categories que fan servir les activitats posteriors a la còpia no es poden perdre. */
function combineGroup(current: Group, incoming: Group): Group {
  const out = combine('group', current, incoming);
  const byCode = new Set((out.customSubjects ?? []).map(s => s.code));
  const subjects = (current.customSubjects ?? []).filter(s => !byCode.has(s.code));
  if (subjects.length > 0) out.customSubjects = [...(out.customSubjects ?? []), ...subjects];
  // Els percentatges d'una àrea fan 100 % entre ells: per àrees senceres
  const areas = new Set((out.gradeCategories ?? []).map(c => c.area));
  const categories = (current.gradeCategories ?? []).filter(c => !areas.has(c.area));
  if (categories.length > 0) out.gradeCategories = [...(out.gradeCategories ?? []), ...categories];
  return out;
}

/** A la còpia era a la paperera i ara no: es queda com és (tret dels alumnes esborrats definitivament). */
const wasInTrash = (incoming: { isDeleted?: boolean; erased?: boolean }, current: { isDeleted?: boolean }) =>
  !!incoming.isDeleted && !incoming.erased && !current.isDeleted;

export function planBackupRestore(local: BackupData, saved: BackupData, now: string): BackupRestorePlan {
  // Els alumnes esborrats definitivament en aquest ordinador no tornen des d'una còpia
  const erased = erasedStudentIds(local, saved);
  const blank = eraseFromClass({ group: {} as Group, students: saved.students, activities: [], grades: saved.grades }, erased);
  const backup: BackupData = erased.size === 0 ? saved : {
    ...saved, students: blank.students, grades: blank.grades, groups: saved.groups.map(g => eraseFromGroup(g, erased)),
  };
  const writes: BackupData = { groups: [], students: [], activities: [], grades: [], rubric_templates: [], comment_phrases: [] };
  const touched = new Set<string>();
  let replaced = 0;
  let added = 0;

  const localGroups = new Map(local.groups.map(g => [g.id, g]));
  const touch = (groupId: string | undefined) => { if (groupId && localGroups.has(groupId)) touched.add(groupId); };

  // Classes
  for (const incoming of backup.groups) {
    const current = localGroups.get(incoming.id);
    if (!current) { writes.groups.push(incoming); added++; continue; }
    // Com es connecta amb Drive és d'aquest ordinador, no de la còpia
    const { driveFileId, syncEnabled, lastSyncedAt, ...shared } = incoming;
    if (wasInTrash(incoming, current)) continue;
    const merged: Group = combineGroup(current, shared as Group);
    if (current.driveFileId !== undefined) merged.driveFileId = current.driveFileId;
    if (current.syncEnabled !== undefined) merged.syncEnabled = current.syncEnabled;
    if (current.lastSyncedAt !== undefined) merged.lastSyncedAt = current.lastSyncedAt;
    if (sameContent(merged, current)) continue;
    writes.groups.push({ ...merged, updatedAt: stampOver(now, current) });
    touched.add(incoming.id);
    replaced++;
  }

  // Elements amb identificador (alumnat, activitats, rúbriques, frases)
  const plain = <T extends { id: string; updatedAt?: string; groupId?: string; isDeleted?: boolean; erased?: boolean }>(cur: T[], inc: T[], type?: EntityType): T[] => {
    const curById = new Map(cur.map(x => [x.id, x]));
    const out: T[] = [];
    for (const raw of inc) {
      const current = curById.get(raw.id);
      if (!current) { out.push(raw); added++; touch(raw.groupId); continue; }
      if (wasInTrash(raw, current)) continue;
      const incoming = type && !raw.erased ? combine(type, current, raw) : raw;
      if (sameContent(incoming, current)) continue;
      out.push({ ...incoming, updatedAt: stampOver(now, current) });
      touch(current.groupId); touch(incoming.groupId);
      replaced++;
    }
    return out;
  };

  writes.students = plain(local.students, backup.students, 'student');
  writes.activities = plain(local.activities, backup.activities, 'activity');
  writes.rubric_templates = plain(local.rubric_templates as any[], backup.rubric_templates as any[]) as RubricTemplate[];
  writes.comment_phrases = plain(local.comment_phrases as any[], backup.comment_phrases as any[]) as CommentPhrase[];

  // Notes: van per cel·la (alumne + activitat), que només en pot tenir una
  const curById = new Map(local.grades.map(g => [g.id, g]));
  const curByCell = new Map(local.grades.map(g => [cellOf(g), g]));
  const seenCells = new Set<string>();
  for (const incoming of backup.grades) {
    const cell = cellOf(incoming);
    if (seenCells.has(cell)) continue; // una còpia antiga amb dues notes a la mateixa cel·la: la primera
    seenCells.add(cell);
    const inCell = curByCell.get(cell);
    const sameId = curById.get(incoming.id);
    if (!inCell) {
      if (sameId) {
        // Mateix identificador en una altra cel·la: no hauria de passar; es deixa el que hi ha
        continue;
      }
      writes.grades.push(incoming); added++; touch(incoming.groupId);
      continue;
    }
    if (wasInTrash(incoming, inCell)) continue;
    const combined = erased.has(incoming.studentId) || inCell.isDeleted ? incoming : combine('grade', inCell, incoming);
    const target: Grade = inCell.id === incoming.id ? combined : { ...combined, id: inCell.id, createdAt: inCell.createdAt };
    if (sameContent(target, inCell)) continue;
    writes.grades.push({ ...target, updatedAt: stampOver(now, inCell) });
    touch(inCell.groupId);
    replaced++;
  }

  return { writes, touchedLocalGroupIds: [...touched], replaced, added };
}
