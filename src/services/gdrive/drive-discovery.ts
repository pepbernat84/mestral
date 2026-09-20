/**
 * src/services/gdrive/drive-discovery.ts
 *
 * Troba, al Google Drive del docent, classes de Mestral que encara no són en
 * aquest dispositiu (les seves i les que li han compartit) i les importa.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: un docent que iniciava sessió en un ordinador
 * nou veia Mestral buit, i el co-tutor a qui compartien una classe no la veia
 * mai: el fitxer arribava al seu Drive però cap pantalla el llegia. La
 * sincronització només pujava/baixava les classes que ja existien localment.
 */

import { nativeDb } from '../../db/native-db';
import { Group, Student, Activity, Grade } from '../../types/models';
import { DriveFileInfo, SyncPayload } from '../../types/sync';
import { GoogleDriveClient } from './client';
import { validateSyncPayload } from '../backup/backup-schema';
import { dedupeGradesByCell } from './grade-dedupe';

export interface DriveClassCandidate {
  file: DriveFileInfo;
  groupId: string;
  groupName: string;
  academicYear: string;
  studentCount: number;
  activityCount: number;
  /** Correu de qui l'ha compartida (buit si és nostra). */
  sharedBy?: string;
  payload: SyncPayload;
}

export interface DriveDiscoveryResult {
  candidates: DriveClassCandidate[];
  /** Fitxers que no s'han pogut llegir o no són de Mestral (nom → motiu). */
  skipped: { name: string; reason: string }[];
}

/**
 * Llista les classes de Drive que no tenim en local. Llegeix cada fitxer
 * candidat (són petits) per saber-ne el nom real i comptar-ne l'alumnat.
 */
export async function findImportableDriveClasses(): Promise<DriveDiscoveryResult> {
  const appFolderId = await GoogleDriveClient.getOrCreateAppFolder();
  const files = await GoogleDriveClient.listGroupDataFiles(appFolderId);
  const localGroups = (await nativeDb.getAll<Group>('groups')).filter(g => !g.isDeleted);
  const knownFileIds = new Set(localGroups.map(g => g.driveFileId).filter(Boolean));
  const knownGroupIds = new Set(localGroups.map(g => g.id));

  const candidates: DriveClassCandidate[] = [];
  const skipped: DriveDiscoveryResult['skipped'] = [];

  for (const file of files) {
    if (knownFileIds.has(file.id)) continue;
    try {
      const raw = await GoogleDriveClient.readJsonFile<unknown>(file.id);
      const validation = validateSyncPayload(raw);
      if (!validation.success) {
        skipped.push({ name: file.name, reason: 'No té el format de Mestral' });
        continue;
      }
      const payload = validation.data as unknown as SyncPayload;
      if (knownGroupIds.has(payload.groupId)) {
        // Ja tenim la classe (p. ex. restaurada d'una còpia) però sense enllaç
        // al fitxer: l'enllaçam perquè la sincronització la trobi.
        const local = localGroups.find(g => g.id === payload.groupId)!;
        if (!local.driveFileId) {
          await nativeDb.put('groups', { ...local, driveFileId: file.id, syncEnabled: true });
        }
        continue;
      }
      candidates.push({
        file,
        groupId: payload.groupId,
        groupName: payload.entities.group.name || payload.groupName,
        academicYear: payload.entities.group.academicYear || payload.academicYear,
        studentCount: payload.entities.students.filter(s => !s.isDeleted).length,
        activityCount: payload.entities.activities.filter(a => !a.isDeleted).length,
        sharedBy: file.sharedWithMe ? file.owners[0]?.emailAddress : undefined,
        payload,
      });
    } catch (err) {
      skipped.push({ name: file.name, reason: (err as Error)?.message ?? 'No s\'ha pogut llegir' });
    }
  }

  candidates.sort((a, b) => b.file.modifiedTime.localeCompare(a.file.modifiedTime));
  return { candidates, skipped };
}

/**
 * Escriu la classe del fitxer a IndexedDB, enllaçada al fitxer de Drive i amb
 * la sincronització activada (el docent ja l'ha triada explícitament).
 */
export async function importDriveClass(candidate: DriveClassCandidate): Promise<void> {
  const { payload, file } = candidate;
  const now = new Date().toISOString();

  const group: Group = {
    ...payload.entities.group,
    driveFileId: file.id,
    syncEnabled: true,
    lastSyncedAt: payload.lastSyncedAt ?? now,
  };
  const students: Student[] = payload.entities.students;
  const activities: Activity[] = payload.entities.activities;
  const grades: Grade[] = dedupeGradesByCell(payload.entities.grades).kept;

  await nativeDb.put('groups', group);
  await nativeDb.bulkPut('students', students);
  await nativeDb.bulkPut('activities', activities);
  await nativeDb.bulkPut('grades', grades);
}
