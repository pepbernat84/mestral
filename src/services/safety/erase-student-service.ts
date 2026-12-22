/**
 * src/services/safety/erase-student-service.ts
 *
 * Esborra definitivament un alumne d'aquest dispositiu: la fitxa, les notes i
 * l'assistència, i també les còpies automàtiques, la referència de la
 * sincronització i el registre de conflictes. A Drive i als altres dispositius hi
 * arriba amb la sincronització (les regles són a erase-student.ts i class-merge.ts).
 */

import { eraseStudentAttachments } from '../attachments/attachment-service';
import { announceDbChange, nativeDb } from '../../db/native-db';
import type { Activity, Grade, Group, Student } from '../../types/models';
import { removeStudentsFromConflicts } from '../gdrive/conflict-log';
import { eraseFromSyncBase } from '../gdrive/sync-base';
import { withClassLock } from '../gdrive/sync-lock';
import { eraseFromSnapshots } from './class-snapshots';
import { eraseFromClass } from './erase-student';

/** Treu els alumnes de tot el que aquest navegador guarda a part del quadern. Si res falla, llança. */
export async function eraseLocalTraces(groupId: string, ids: ReadonlySet<string>): Promise<void> {
  if (ids.size === 0) return;
  // Els adjunts, primer: la llista és a la fitxa i a les notes que es buidaran
  await eraseStudentAttachments(groupId, ids);
  removeStudentsFromConflicts(groupId, ids);
  await eraseFromSyncBase(groupId, ids);
  await eraseFromSnapshots(groupId, ids);
}

export function eraseStudentForever(groupId: string, studentId: string): Promise<void> {
  const ids = new Set([studentId]);
  // Amb el pany de la classe: una sincronització a mitges tornaria a desar-ne còpies
  return withClassLock(groupId, async () => {
    const student = await nativeDb.get<Student>('students', studentId);
    if (!student || student.groupId !== groupId) throw new Error('Aquest alumne ja no hi és.');
    // Primer les còpies: si això falla, l'alumne continua a la Paperera i es pot tornar a provar
    await eraseLocalTraces(groupId, ids);

    const db = await nativeDb.getDb();
    await new Promise<void>((resolve, reject) => {
      // Llegir i escriure en una sola transacció: o s'esborra tot o res
      const tx = db.transaction(['groups', 'students', 'grades'], 'readwrite');
      const now = new Date().toISOString();
      const groupReq = tx.objectStore('groups').get(groupId);
      const studentReq = tx.objectStore('students').get(studentId);
      const gradesReq = tx.objectStore('grades').index('groupId').getAll(groupId);
      gradesReq.onsuccess = () => {
        const group = groupReq.result as Group;
        const before = {
          group,
          students: [studentReq.result as Student],
          activities: [] as Activity[],
          grades: (gradesReq.result as Grade[]).filter(g => g.studentId === studentId),
        };
        const after = eraseFromClass(before, ids, now);
        if (after.group !== group) tx.objectStore('groups').put(after.group);
        after.students.forEach(s => tx.objectStore('students').put(s));
        after.grades.forEach(g => tx.objectStore('grades').put(g));
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('No s\'ha pogut esborrar: no s\'ha canviat res.'));
    });
    // Una còpia automàtica feta just mentrestant encara el podia dur
    await eraseLocalTraces(groupId, ids);
    for (const store of ['groups', 'students', 'grades']) announceDbChange({ store, groupIds: [groupId], origin: 'user' });
  });
}

/** Altres classes d'aquest dispositiu on sembla que hi ha el mateix alumne (allà no s'esborra). */
export async function otherClassesWithStudent(student: Student): Promise<string[]> {
  const norm = (t?: string) => (t ?? '').trim().toLowerCase();
  const [students, groups] = await Promise.all([nativeDb.getAll<Student>('students'), nativeDb.getAll<Group>('groups')]);
  const same = (s: Student) =>
    s.groupId !== student.groupId && !s.erased &&
    ((!!student.gestibId && norm(s.gestibId) === norm(student.gestibId)) || (!!norm(student.fullName) && norm(s.fullName) === norm(student.fullName)));
  const ids = new Set(students.filter(same).map(s => s.groupId));
  return groups.filter(g => ids.has(g.id)).map(g => `${g.name}${g.isDeleted ? ' (a la Paperera)' : ''}`);
}
