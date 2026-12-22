/**
 * src/services/gdrive/class-merge.ts
 *
 * Fusió d'una classe sencera (configuració, alumnat, activitats i notes) entre
 * aquest dispositiu i el fitxer de Drive. Lògica pura: és el cor de la
 * sincronització i es prova amb una simulació de diversos dispositius i docents
 * (tests/sync-simulation.test.ts) que comprova que tots acaben veient el mateix
 * i que cap canvi es perd sense deixar rastre.
 *
 * Abans això era dins syncGroup, barrejat amb IndexedDB i Drive, i la
 * configuració de la classe tenia regles pròpies: guanyava sencera la més recent
 * SENSE deixar constància del que es perdia (un docent canviava el plànol, un
 * altre els equips cooperatius, i un dels dos canvis desapareixia en silenci).
 * Ara la configuració es fusiona com la resta: camp per camp, i amb registre.
 */

import { Activity, BaseEntity, Grade, Group, Student } from '../../types/models';
import { dedupeGradesByCell } from './grade-dedupe';
import { entityTime, mergeEntities, remoteWins } from './merge-entities';
import { stableStringify } from './stable-json';
import { erasedStudentIds, eraseFromClass } from '../safety/erase-student';

export interface ClassState {
  group: Group;
  students: Student[];
  activities: Activity[];
  grades: Grade[];
}

/**
 * La configuració de la classe que es comparteix. Fora queden les dades que són
 * de cada dispositiu (quin fitxer fa servir, si té la còpia activada, quan ha
 * sincronitzat) i l'esborrat de la classe, que només val en el dispositiu on es fa:
 * un fitxer que digués «classe esborrada» la faria desaparèixer a tots els altres.
 */
export function sharedGroup(group: Group): Group {
  const { driveFileId, syncEnabled, lastSyncedAt, isDeleted, ...rest } = group;
  return { ...rest, isDeleted: false } as Group;
}

/** La configuració fusionada, amb les dades pròpies d'aquest dispositiu. */
export function localGroupFrom(shared: Group, device: Group): Group {
  const out: Group = { ...shared, isDeleted: device.isDeleted ?? false };
  if (device.driveFileId !== undefined) out.driveFileId = device.driveFileId;
  if (device.syncEnabled !== undefined) out.syncEnabled = device.syncEnabled;
  if (device.lastSyncedAt !== undefined) out.lastSyncedAt = device.lastSyncedAt;
  return out;
}

export type ClassEntityType = 'group' | 'student' | 'activity' | 'grade';

export interface ClassConflict {
  entityType: ClassEntityType;
  entityId: string;
  /** La versió que ha quedat. */
  kept: BaseEntity;
  /** La versió que ha perdut (sencera, per poder-la recuperar). */
  discarded: BaseEntity;
  discardedWasLocal: boolean;
  /**
   * Si la fusió ha estat camp per camp: els camps on s'ha perdut alguna cosa. La
   * resta de `discarded` no s'ha perdut (o és igual, o l'altre costat no l'havia tocat).
   */
  fields?: string[];
}

export interface ClassMergeResult {
  /** El que ha de quedar a Drive i en local (la configuració, només la part compartida). */
  state: ClassState;
  /** Notes que sobraven en una cel·la que ja en té una altra (s'esborren en local). */
  droppedGrades: Grade[];
  conflicts: ClassConflict[];
  /** Elements que han canviat en local per canvis que venien de Drive. */
  appliedRemote: number;
  /** El resultat és diferent del que hi ha a Drive: cal pujar-lo. */
  differsFromRemote: boolean;
}

const byId = <T extends { id: string }>(list: T[]) => new Map(list.map(x => [x.id, x]));

function sameList<T extends { id: string }>(a: T[], b: T[]): boolean {
  if (a.length !== b.length) return false;
  const other = byId(b);
  return a.every(x => {
    const y = other.get(x.id);
    return y !== undefined && stableStringify(x) === stableStringify(y);
  });
}

/**
 * @param local        dades d'aquest dispositiu (alumnat sense fotos)
 * @param remote       dades del fitxer de Drive (null si encara no n'hi ha)
 * @param lastSyncedAt darrera sincronització d'aquest dispositiu
 * @param base         les dades tal com van quedar en aquella sincronització (sync-base.ts), si es tenen
 */
export function mergeClass(
  localAsIs: ClassState,
  remoteAsIs: ClassState | null,
  lastSyncedAt: string | undefined,
  baseAsIs: ClassState | null
): ClassMergeResult {
  // Un alumne esborrat definitivament en qualsevol costat ho és pertot, sigui quina
  // sigui la data: es buida abans de fusionar, i així no hi ha res a comparar, ni
  // conflicte on en quedin les dades (erase-student.ts).
  const erased = erasedStudentIds(localAsIs, remoteAsIs, baseAsIs);
  const local = eraseFromClass(localAsIs, erased);
  const remote = remoteAsIs && eraseFromClass(remoteAsIs, erased);
  const base = baseAsIs && eraseFromClass(baseAsIs, erased);

  const conflicts: ClassConflict[] = [];
  let appliedRemote = 0;

  const merge = <T extends BaseEntity>(type: ClassEntityType, l: T[], r: T[], b: T[] | undefined): T[] => {
    const out = mergeEntities(type, l, r, lastSyncedAt, b ? byId(b) : null);
    appliedRemote += out.appliedRemoteCount;
    const merged = byId(out.merged);
    for (const c of out.conflicts) {
      const localLost = remoteWins(c.localItem, c.remoteItem);
      conflicts.push({
        entityType: type,
        entityId: c.entityId,
        kept: merged.get(c.entityId) ?? (localLost ? c.remoteItem : c.localItem),
        discarded: localLost ? c.localItem : c.remoteItem,
        discardedWasLocal: localLost,
        ...(c.fields ? { fields: c.fields } : {}),
      });
    }
    return out.merged;
  };

  const group = merge('group', [sharedGroup(local.group)], remote ? [sharedGroup(remote.group)] : [], base ? [sharedGroup(base.group)] : undefined)[0];
  const students = merge('student', local.students, remote?.students ?? [], base?.students);
  const activities = merge('activity', local.activities, remote?.activities ?? [], base?.activities);
  const mergedGrades = merge('grade', local.grades, remote?.grades ?? [], base?.grades);

  // Una cel·la (alumne + activitat) només pot tenir UNA nota: si dos dispositius
  // l'han creada amb identificadors diferents, es queda la més recent (la mateixa
  // a tot arreu) i l'altra va al registre de conflictes.
  const deduped = dedupeGradesByCell(mergedGrades);
  const droppedGrades = deduped.dropped;
  // Les icones i els adjunts de la que sobra passen a la que es queda: no compten per
  // a la nota i no s'han de perdre (un adjunt sense nom s'acabaria esborrant de Drive)
  const grades = droppedGrades.length === 0 ? deduped.kept : deduped.kept.map(kept => {
    let out = kept;
    for (const d of droppedGrades) {
      if (d.studentId !== kept.studentId || d.activityId !== kept.activityId || erased.has(d.studentId)) continue;
      const icons = d.icons && Object.keys(d.icons).some(k => !out.icons?.[k]) ? { ...d.icons, ...(out.icons ?? {}) } : out.icons;
      const have = new Set((out.attachments ?? []).map(a => a.id));
      const extra = (Array.isArray(d.attachments) ? d.attachments : []).filter(a => a && !have.has(a.id));
      if (icons === out.icons && extra.length === 0) continue;
      out = {
        ...out,
        ...(icons ? { icons } : {}),
        ...(extra.length > 0 ? { attachments: [...(out.attachments ?? []), ...extra] } : {}),
        // (ha de guanyar a les dues versions, igual a tots els dispositius)
        updatedAt: new Date(Math.max(entityTime(out), entityTime(d)) + 1).toISOString(),
      };
    }
    return out;
  });
  if (droppedGrades.length > 0) {
    const keptByCell = new Map(grades.map(g => [`${g.studentId}__${g.activityId}`, g]));
    const localIds = new Set(local.grades.map(g => g.id));
    for (const dropped of droppedGrades) {
      if (erased.has(dropped.studentId)) continue; // són buides
      conflicts.push({
        entityType: 'grade',
        entityId: dropped.id,
        kept: keptByCell.get(`${dropped.studentId}__${dropped.activityId}`)!,
        discarded: dropped,
        discardedWasLocal: localIds.has(dropped.id),
      });
    }
  }

  const state: ClassState = { group, students, activities, grades };
  return { state, droppedGrades, conflicts, appliedRemote, differsFromRemote: !remoteAsIs || !sameClassState(state, remoteAsIs) };
}

/** Dues versions de la classe tenen exactament el mateix (sense comptar l'ordre ni les dades de cada dispositiu)? */
export function sameClassState(a: ClassState, b: ClassState): boolean {
  return (
    stableStringify(sharedGroup(a.group)) === stableStringify(sharedGroup(b.group)) &&
    sameList(a.students, b.students) &&
    sameList(a.activities, b.activities) &&
    sameList(a.grades, b.grades)
  );
}
