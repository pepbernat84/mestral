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
import { pickSharedFiles } from './picker';
import { readDriveClassFromFile } from './drive-discovery';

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

export type PickClassFileOutcome =
  /** S'ha triat el fitxer d'aquesta classe: queda enllaçada i es sincronitza ara. */
  | { status: 'LINKED' }
  | { status: 'CANCELLED' }
  /** El fitxer triat és d'una altra classe, o no és de Mestral. */
  | { status: 'WRONG_FILE'; detail: string };

/**
 * «Triar el fitxer ara»: obre el selector de Google (fitxers compartits i propis)
 * perquè aquest compte doni accés a Mestral al fitxer de la classe. Google només
 * deixa obrir un fitxer que Mestral no ha creat amb aquest compte si el docent el
 * tria aquí; abans calia anar a «Classes al Drive» per fer-ho.
 */
export async function pickClassFileFor(groupId: string): Promise<PickClassFileOutcome> {
  const group = await nativeDb.get<Group>('groups', groupId);
  if (!group) throw new Error('No s\'ha trobat la classe.');
  const picked = await pickSharedFiles(`Tria el fitxer «Notes_…» de «${group.name}»`, { includeMine: true });
  if (picked.length === 0) return { status: 'CANCELLED' };
  const others: string[] = [];
  for (const f of picked) {
    const result = await readDriveClassFromFile(f.id, f.name);
    if (result && 'linked' in result && result.linked.id === groupId) {
      await autoSync.syncNow();
      return { status: 'LINKED' };
    }
    others.push(result && 'linked' in result ? `«${result.linked.name}»` : result ? `«${result.groupName}»` : `«${f.name}» (no és de Mestral)`);
  }
  return { status: 'WRONG_FILE', detail: `El fitxer triat és d'una altra classe: ${others.join(', ')}.` };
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
