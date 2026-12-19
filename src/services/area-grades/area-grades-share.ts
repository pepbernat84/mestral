/**
 * src/services/area-grades/area-grades-share.ts
 *
 * Enviar i rebre les notes d'àrea (vegeu area-grades-file.ts), com
 * l'estructura de classe: per Google Drive (es desa a la carpeta de Mestral
 * de qui envia i es dona permís de lectura al correu del tutor) o com a fitxer.
 */

import { GoogleDriveClient } from '../gdrive/client';
import { GoogleAuthService } from '../gdrive/auth';
import { isValidEmail } from '../rubrics/rubric-share-format';
import { saveTextFile } from '../native/platform';
import { AreaGradesFile, areaGradesFileName, parseAreaGradesFile } from './area-grades-file';

export async function shareAreaGrades(file: AreaGradesFile, email: string): Promise<string> {
  if (!isValidEmail(email)) throw new Error('El correu no és vàlid.');
  const me = GoogleAuthService.getStoredUser()?.email ?? '';
  if (me && me.toLowerCase() === email.trim().toLowerCase()) {
    throw new Error('És el teu propi correu: posa el del tutor o la tutora.');
  }
  const folderId = await GoogleDriveClient.getOrCreateAppFolder();
  const fileId = await GoogleDriveClient.writeJsonFile(areaGradesFileName(file), { ...file, sharedBy: me }, folderId);
  await GoogleDriveClient.shareFileWithUser(fileId, email.trim(), 'reader', true);
  return fileId;
}

function parseOrExplain(raw: unknown): AreaGradesFile {
  const parsed = parseAreaGradesFile(raw);
  if (parsed) return parsed;
  const kind = (raw as { kind?: string } | null)?.kind;
  throw new Error(
    kind === 'CLASS_STRUCTURE' ? 'És una estructura de classe: importa-la des d\'«Importar estructura».'
      : kind === 'RUBRIC' ? 'És una rúbrica: importa-la des del Banc de rúbriques.'
      : 'Aquest fitxer no són notes d\'àrea de Mestral.'
  );
}

export async function readSharedAreaGrades(fileId: string): Promise<AreaGradesFile> {
  return parseOrExplain(await GoogleDriveClient.readJsonFile<unknown>(fileId));
}

export async function readAreaGradesFromFile(file: File): Promise<AreaGradesFile> {
  if (file.size > 5 * 1024 * 1024) throw new Error('El fitxer és massa gran per ser notes d\'àrea.');
  let raw: unknown;
  try { raw = JSON.parse(await file.text()); } catch { throw new Error('El fitxer no és un JSON vàlid.'); }
  return parseOrExplain(raw);
}

export async function downloadAreaGrades(file: AreaGradesFile): Promise<void> {
  await saveTextFile(JSON.stringify(file, null, 2), areaGradesFileName(file), 'application/json');
}
