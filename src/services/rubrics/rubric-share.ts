/**
 * src/services/rubrics/rubric-share.ts
 *
 * Compartir una rúbrica del banc amb un altre docent a través de Google Drive.
 *
 * Qui comparteix: es desa la rúbrica com a fitxer «Rubrica_….json» a la carpeta
 * de Mestral del seu Drive i es dona permís de lectura al correu del company
 * (Google li envia un correu). Si la torna a compartir, s'actualitza el mateix
 * fitxer amb la versió actual.
 *
 * Qui rep: la importa al seu banc triant-la amb el selector de Drive (vegeu
 * picker.ts per què cal el selector i no una llista automàtica).
 */

import { nativeDb } from '../../db/native-db';
import { RubricTemplate } from '../../types/models';
import { GoogleDriveClient } from '../gdrive/client';
import { GoogleAuthService } from '../gdrive/auth';
import { SharedRubricFile, isValidEmail, parseSharedRubric, rubricFileName } from './rubric-share-format';

export { RUBRIC_FILE_PREFIX, isValidEmail } from './rubric-share-format';

/**
 * Comparteix la rúbrica amb un correu. Retorna l'id del fitxer de Drive.
 */
export async function shareRubric(template: RubricTemplate, email: string): Promise<string> {
  if (!isValidEmail(email)) throw new Error('El correu no és vàlid.');
  const me = GoogleAuthService.getStoredUser()?.email ?? '';
  if (me && me.toLowerCase() === email.trim().toLowerCase()) {
    throw new Error('No cal compartir-la amb tu mateix: ja és al teu banc.');
  }

  const payload: SharedRubricFile = {
    app: 'Mestral',
    kind: 'RUBRIC',
    version: 1,
    sharedBy: me,
    sharedAt: new Date().toISOString(),
    template: { ...template, isDefault: false },
  };

  const folderId = await GoogleDriveClient.getOrCreateAppFolder();
  const existing = template.driveFileId;
  let fileId: string;
  try {
    fileId = await GoogleDriveClient.writeJsonFile(rubricFileName(template.title), payload, folderId, existing);
  } catch {
    // El fitxer anterior s'ha esborrat de Drive: en creem un de nou.
    fileId = await GoogleDriveClient.writeJsonFile(rubricFileName(template.title), payload, folderId);
  }

  // Les rúbriques oficials (isDefault) no es desen a IndexedDB: no hi guardem l'enllaç.
  if (!template.isDefault) {
    await nativeDb.update<RubricTemplate>('rubric_templates', template.id, latest => ({ ...latest, driveFileId: fileId }));
  }

  await GoogleDriveClient.shareFileWithUser(fileId, email.trim(), 'reader', true);
  return fileId;
}

/**
 * Importa al banc la rúbrica d'un fitxer compartit. Si ja s'havia importat
 * (mateix fitxer d'origen), l'actualitza en lloc de duplicar-la.
 */
export async function importSharedRubric(fileId: string): Promise<RubricTemplate> {
  const raw = await GoogleDriveClient.readJsonFile<unknown>(fileId);
  const template = parseSharedRubric(raw);
  if (!template) throw new Error('Aquest fitxer no és una rúbrica de Mestral.');
  const sharedBy = (raw as SharedRubricFile).sharedBy;

  const all = await nativeDb.getAll<RubricTemplate>('rubric_templates');
  const previous = all.find(t => t.importedFromFileId === fileId && !t.isDeleted);
  const now = new Date().toISOString();

  const imported: RubricTemplate = {
    ...template,
    id: previous?.id ?? `tmpl-shared-${Math.random().toString(36).slice(2, 10)}`,
    isDefault: false,
    driveFileId: undefined,
    importedFromFileId: fileId,
    description: sharedBy
      ? `${template.description ? template.description + ' · ' : ''}Compartida per ${sharedBy}`
      : template.description,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    isDeleted: false,
  };
  await nativeDb.put('rubric_templates', imported);
  return imported;
}
