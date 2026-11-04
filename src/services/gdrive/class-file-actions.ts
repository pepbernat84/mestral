/**
 * src/services/gdrive/class-file-actions.ts
 *
 * Accions del panell «Seguretat i sincronització» sobre el fitxer de Drive d'una
 * classe: començar-ne un de nou quan l'original ha desaparegut, i recuperar una
 * versió anterior de l'historial de Drive.
 *
 * PER QUÈ: Mestral ja no crea mai pel seu compte un fitxer nou per a una classe
 * que ja en tenia (vegeu synchronizer.ts): ho decideix el docent, aquí. I Drive
 * guarda versions anteriors del fitxer (una per dia es marca per guardar-la
 * sempre), que són una segona xarxa de seguretat a més de les còpies d'aquí.
 */

import { nativeDb } from '../../db/native-db';
import { Group } from '../../types/models';
import { validateSyncPayload } from '../backup/backup-schema';
import { restoreClassData } from '../safety/class-snapshots';
import { countLive } from '../safety/snapshot-plan';
import { DriveRevision, GoogleDriveClient } from './client';
import { autoSync } from './auto-sync-instance';

/**
 * La classe deixa d'apuntar al fitxer que no es troba i en la propera
 * sincronització se'n crea un de nou amb les dades d'aquest dispositiu.
 */
export async function startNewDriveFile(groupId: string): Promise<void> {
  const group = await nativeDb.get<Group>('groups', groupId);
  if (!group) throw new Error('No s\'ha trobat la classe.');
  // Només si Drive confirma que el fitxer d'abans no hi és (404). Si la consulta
  // falla per un altre motiu (sessió, permís de Drive), crear-ne un de nou
  // separaria la classe en dues còpies: getFileDetails llança l'error i s'atura.
  if (group.driveFileId && (await GoogleDriveClient.getFileDetails(group.driveFileId)) !== null) {
    throw new Error('El fitxer d\'aquesta classe encara és a Google Drive: no cal crear-ne cap de nou. Torna a comprovar l\'estat.');
  }
  const { driveFileId: _old, ...rest } = group;
  // Escriptura del docent (no de la sincronització): marca la classe per pujar-la
  await nativeDb.put<Group>('groups', rest as Group);
  await autoSync.syncNow();
}

export interface ClassVersion extends DriveRevision {
  fileId: string;
}

/** Versions anteriors del fitxer de la classe a Drive, de la més nova a la més antiga. */
export async function listClassVersions(groupId: string): Promise<ClassVersion[]> {
  const group = await nativeDb.get<Group>('groups', groupId);
  if (!group?.driveFileId) return [];
  const fileId = group.driveFileId;
  return (await GoogleDriveClient.listRevisions(fileId)).map(r => ({ ...r, fileId }));
}

/** Quants alumnes, activitats i notes té una versió (per ensenyar-ho abans de recuperar-la). */
export async function describeClassVersion(groupId: string, v: ClassVersion) {
  const validation = validateSyncPayload(await GoogleDriveClient.readRevision<unknown>(v.fileId, v.id));
  if (!validation.success) throw new Error('Aquesta versió no té el format de Mestral.');
  if (validation.data.groupId !== groupId) throw new Error('Aquesta versió és d\'una altra classe.');
  const e = validation.data.entities as any;
  return { data: { group: e.group, students: e.students, activities: e.activities, grades: e.grades }, counts: countLive(e) };
}

/** Torna la classe a com era en aquesta versió de Drive (abans es fa una còpia de com és ara). */
export async function restoreClassVersion(groupId: string, v: ClassVersion): Promise<void> {
  const { data } = await describeClassVersion(groupId, v);
  await restoreClassData(groupId, data);
}
