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

import { nativeDb, SYNC_WRITE } from '../../db/native-db';
import { Group, Student, Activity, Grade } from '../../types/models';
import { DriveFileInfo, SyncPayload } from '../../types/sync';
import { GoogleDriveClient } from './client';
import { GoogleAuthService } from './auth';
import { validateSyncPayload } from '../backup/backup-schema';
import { dedupeGradesByCell } from './grade-dedupe';
import { RUBRIC_FILE_PREFIX } from '../rubrics/rubric-share-format';
import { BANK_FILE_NAME } from '../rubrics/rubric-bank-sync';
import { AREA_GRADES_FILE_PREFIX } from '../area-grades/area-grades-file';
import { isOtherMestralFile, MERGED_FILE_PREFIX, rememberSharedFile } from './drive-duplicates';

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
    if (file.name.startsWith(RUBRIC_FILE_PREFIX)) continue; // rúbriques compartides, no classes
    if (file.name.startsWith(MERGED_FILE_PREFIX)) continue; // còpies ja fusionades en una altra
    if (file.name === BANK_FILE_NAME) continue; // el banc de rúbriques
    if (file.name.startsWith(AREA_GRADES_FILE_PREFIX)) continue; // notes d'àrea per al tutor
    try {
      const raw = await GoogleDriveClient.readJsonFile<unknown>(file.id);
      const validation = validateSyncPayload(raw);
      if (!validation.success) {
        if (isOtherMestralFile(raw)) continue; // una estructura de classe, notes d'àrea…
        skipped.push({ name: file.name, reason: 'No té el format de Mestral' });
        continue;
      }
      const payload = validation.data as unknown as SyncPayload;
      if (knownGroupIds.has(payload.groupId)) {
        // Ja tenim la classe (p. ex. restaurada d'una còpia) però sense enllaç
        // al fitxer: l'enllaçam perquè la sincronització la trobi.
        const local = localGroups.find(g => g.id === payload.groupId)!;
        if (!local.driveFileId) {
          await nativeDb.update<Group>('groups', local.id, g => ({ ...g, driveFileId: file.id, syncEnabled: true }), SYNC_WRITE);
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
 * Llegeix un fitxer triat amb el selector de Drive (vegeu picker.ts) i el
 * converteix en candidat. Retorna null si no és una classe de Mestral o si ja
 * és en aquest dispositiu.
 */
export async function readDriveClassFromFile(
  fileId: string,
  fileName: string
): Promise<DriveClassCandidate | { linked: Group } | null> {
  const raw = await GoogleDriveClient.readJsonFile<unknown>(fileId);
  const validation = validateSyncPayload(raw);
  if (!validation.success) return null;
  const payload = validation.data as unknown as SyncPayload;
  const local = await nativeDb.get<Group>('groups', payload.groupId);
  if (local && !local.isDeleted) {
    // La classe ja és aquí: s'enllaça al fitxer triat (el compartit). Abans de la
    // propera sincronització, la feina d'aquí s'hi afegeix (drive-duplicates.ts)
    const linked = await nativeDb.update<Group>('groups', local.id, g => ({ ...g, driveFileId: fileId, syncEnabled: true }), SYNC_WRITE);
    // (només si és d'un altre docent: el selector ara també mostra els fitxers propis)
    const me = GoogleAuthService.getStoredUser()?.email?.toLowerCase();
    const details = await GoogleDriveClient.getFileDetails(fileId).catch(() => null);
    if (details && !details.owners.some(o => o.emailAddress?.toLowerCase() === me)) rememberSharedFile(fileId);
    return { linked };
  }
  return {
    file: { id: fileId, name: fileName, modifiedTime: payload.lastSyncedAt, sharedWithMe: true, owners: [] },
    groupId: payload.groupId,
    groupName: payload.entities.group.name || payload.groupName,
    academicYear: payload.entities.group.academicYear || payload.academicYear,
    studentCount: payload.entities.students.filter(s => !s.isDeleted).length,
    activityCount: payload.entities.activities.filter(a => !a.isDeleted).length,
    sharedBy: payload.syncedBy,
    payload,
  };
}

/**
 * Escriu la classe del fitxer a IndexedDB, enllaçada al fitxer de Drive i amb
 * la sincronització activada (el docent ja l'ha triada explícitament).
 *
 * Si la classe és a la Paperera d'aquest dispositiu, es treu d'allà tal com era i la
 * sincronització hi afegeix el que hi ha a Drive. Abans se substituïa pel fitxer: es
 * perdien les fotos (mai pugen a Drive) i el que encara no s'hi havia pujat.
 */
export async function importDriveClass(candidate: DriveClassCandidate): Promise<void> {
  const { payload, file } = candidate;
  if (await nativeDb.get<Group>('groups', payload.groupId)) {
    await nativeDb.update<Group>('groups', payload.groupId, g => ({ ...g, isDeleted: false, driveFileId: file.id, syncEnabled: true }));
    return;
  }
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

  await nativeDb.put('groups', group, SYNC_WRITE);
  await nativeDb.bulkPut('students', students, SYNC_WRITE);
  await nativeDb.bulkPut('activities', activities, SYNC_WRITE);
  await nativeDb.bulkPut('grades', grades, SYNC_WRITE);
}
