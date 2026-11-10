/**
 * src/services/gdrive/class-validation.ts
 *
 * Dues comprovacions de la sincronització d'una classe (lògica pura):
 *
 *  1. ABANS DE PUJAR: el que aquest dispositiu vol escriure a Drive ha de passar
 *     el mateix esquema amb què es llegeix. Si no, el fitxer quedaria il·legible
 *     per a tots els dispositius i docents de la classe («format que Mestral no
 *     reconeix») i ja no es podria sincronitzar: una dada estranya d'un sol
 *     ordinador ho aturava tot. Ara no es puja i es diu quina dada és.
 *     Es comprova el JSON tal com arribarà a Drive (un NaN hi arriba com a null).
 *     Les dades surten normalitzades igual que les que es llegeixen de Drive,
 *     perquè la fusió no hi vegi diferències que no existeixen.
 *
 *  2. EN LLEGIR: el fitxer ha de ser d'AQUESTA classe, i tot el que hi ha dins
 *     també. Un enllaç equivocat a un altre fitxer barrejaria dues classes.
 */

import { Activity, Grade, Group, Student } from '../../types/models';
import { SyncPayload } from '../../types/sync';
import { validateSyncPayload } from '../backup/backup-schema';

export interface ClassEntities {
  group: Group;
  students: Student[];
  activities: Activity[];
  grades: Grade[];
}

export type LocalClassCheck =
  | ({ ok: true } & ClassEntities)
  | { ok: false; message: string };

const FIELD_NAMES: Record<string, string> = {
  title: 'títol', name: 'nom', fullName: 'nom complet', academicYear: 'curs acadèmic', weight: 'pes', date: 'data',
  term: 'trimestre', evaluationType: 'tipus d\'avaluació', value: 'valor de la nota', feedback: 'comentari',
  updatedAt: 'data de modificació', notes: 'diari d\'aula', config: 'configuració', description: 'descripció',
};

/** «[entities → activities → 3 → title] motiu» → «l'activitat «Control»: títol (motiu)». */
function describeIssue(issue: string, e: ClassEntities): string {
  const m = issue.match(/^\[entities → (group|students|activities|grades)(?: → (\d+))?(?: → ([^\]]*))?\]\s*(.*)$/);
  if (!m) return issue;
  const [, kind, indexText, rest, reason] = m;
  const index = indexText !== undefined ? Number(indexText) : -1;
  const field = (rest ?? '').split(' → ')[0];
  const fieldName = FIELD_NAMES[field] ?? field;
  let what: string;
  if (kind === 'group') {
    what = 'la configuració de la classe';
  } else if (kind === 'students') {
    what = `l'alumne «${e.students[index]?.fullName ?? '?'}»`;
  } else if (kind === 'activities') {
    what = `l'activitat «${e.activities[index]?.title ?? '?'}»`;
  } else {
    const g = e.grades[index];
    const student = e.students.find(s => s.id === g?.studentId)?.fullName ?? '?';
    const activity = e.activities.find(a => a.id === g?.activityId)?.title ?? '?';
    what = `la nota de «${student}» a «${activity}»`;
  }
  return `${what}: ${fieldName || 'dada'} (${reason})`;
}

/**
 * Comprova i normalitza les dades locals d'una classe abans de fusionar-les i
 * pujar-les. `students` ja ha de venir sense fotos (no pugen mai a Drive).
 */
export function checkLocalClass(e: ClassEntities): LocalClassCheck {
  const probe = {
    version: 1,
    groupId: e.group.id,
    groupName: e.group.name ?? '',
    academicYear: e.group.academicYear ?? '',
    lastSyncedAt: '2000-01-01T00:00:00.000Z',
    syncedBy: '',
    deviceOrigin: '',
    entities: e,
  };
  let asJson: unknown;
  try {
    asJson = JSON.parse(JSON.stringify(probe));
  } catch (err) {
    return { ok: false, message: `les dades no es poden convertir a text (${(err as Error)?.message ?? err})` };
  }
  const validation = validateSyncPayload(asJson);
  if (!validation.success) {
    return { ok: false, message: validation.errors.slice(0, 3).map(i => describeIssue(i, e)).join(' · ') };
  }
  const out = validation.data.entities as unknown as ClassEntities;
  return { ok: true, group: out.group, students: out.students, activities: out.activities, grades: out.grades };
}

/** El fitxer llegit de Drive és d'aquesta classe, i tot el que conté també? Retorna el motiu si no. */
export function foreignClassReason(payload: SyncPayload, groupId: string): string | null {
  if (payload.groupId !== groupId || payload.entities.group?.id !== groupId) {
    return `el fitxer és de la classe «${payload.entities.group?.name ?? payload.groupName ?? '?'}», no d'aquesta`;
  }
  const strangers =
    payload.entities.students.filter(s => s.groupId !== groupId).length +
    payload.entities.activities.filter(a => a.groupId !== groupId).length +
    payload.entities.grades.filter(g => g.groupId !== groupId).length;
  return strangers > 0 ? `conté ${strangers} element(s) d'una altra classe` : null;
}
