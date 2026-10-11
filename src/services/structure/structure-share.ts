/**
 * src/services/structure/structure-share.ts
 *
 * Enviar i rebre l'estructura d'una classe (vegeu class-structure.ts):
 *  - per Google Drive, com les rúbriques: es desa «Estructura_….json» a la
 *    carpeta de Mestral de qui comparteix i es dona permís de lectura al
 *    correu del company (Google li envia un correu); qui la rep la tria amb el
 *    selector de Drive;
 *  - o com a fitxer descarregat (mode local, comptes bloquejats, correu…).
 *
 * Desar-la a una classe (nova o existent) és a ImportStructureModal.
 */

import { GoogleDriveClient } from '../gdrive/client';
import { GoogleAuthService } from '../gdrive/auth';
import { isValidEmail } from '../rubrics/rubric-share-format';
import { saveTextFile } from '../native/platform';
import { ClassStructureFile, parseClassStructure, structureFileName } from './class-structure';

/** Comparteix l'estructura amb un correu. Retorna l'id del fitxer de Drive. */
export async function shareStructure(file: ClassStructureFile, email: string): Promise<string> {
  if (!isValidEmail(email)) throw new Error('El correu no és vàlid.');
  const me = GoogleAuthService.getStoredUser()?.email ?? '';
  if (me && me.toLowerCase() === email.trim().toLowerCase()) {
    throw new Error('Per fer-la servir tu mateix, fes servir «Copiar activitats» o descarrega el fitxer.');
  }
  const folderId = await GoogleDriveClient.getOrCreateAppFolder();
  // Un fitxer nou cada vegada: si es comparteix amb dues persones, cadascuna
  // rep la versió del moment (i ningú en perd l'accés si se'n torna a enviar).
  const fileId = await GoogleDriveClient.writeJsonFile(structureFileName(file.sourceName), { ...file, sharedBy: me }, folderId);
  await GoogleDriveClient.shareFileWithUser(fileId, email.trim(), 'reader', true);
  return fileId;
}

/** Llegeix una estructura compartida per Drive. */
export async function readSharedStructure(fileId: string): Promise<ClassStructureFile> {
  const raw = await GoogleDriveClient.readJsonFile<unknown>(fileId);
  const file = parseClassStructure(raw);
  if (!file) throw new Error('Aquest fitxer no és una estructura de classe de Mestral.');
  return file;
}

/** Llegeix una estructura d'un fitxer triat al dispositiu. */
export async function readStructureFromFile(file: File): Promise<ClassStructureFile> {
  if (file.size > 5 * 1024 * 1024) throw new Error('El fitxer és massa gran per ser una estructura de classe.');
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error('El fitxer no és un JSON vàlid.');
  }
  const parsed = parseClassStructure(raw);
  if (!parsed) {
    const kind = (raw as { kind?: string } | null)?.kind;
    throw new Error(
      kind === 'RUBRIC'
        ? 'És una rúbrica: importa-la des del Banc de rúbriques.'
        : 'Aquest fitxer no és una estructura de classe de Mestral (les còpies de seguretat es restauren des de Configuració).'
    );
  }
  return parsed;
}

/** Descarrega l'estructura com a fitxer (o el full de compartir a l'app d'iOS). */
export async function downloadStructure(file: ClassStructureFile): Promise<void> {
  await saveTextFile(JSON.stringify(file, null, 2), structureFileName(file.sourceName), 'application/json');
}
