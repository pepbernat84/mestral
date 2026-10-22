/**
 * src/services/rubrics/rubric-bank-drive.ts
 *
 * La part de rubric-bank-sync.ts que toca Drive i IndexedDB.
 */

import { nativeDb, SYNC_WRITE } from '../../db/native-db';
import type { CommentPhrase, Group, RubricTemplate } from '../../types/models';
import { GoogleDriveClient, DriveFileNotFoundError } from '../gdrive/client';
import { GoogleAuthService } from '../gdrive/auth';
import { isCloudSyncEnabled } from '../gdrive/sync-policy';
import { setSyncAccount, syncAccountOf } from '../gdrive/pending-sync';
import {
  BANK_ACCOUNT_KEY,
  BANK_FILE_NAME,
  bankPendingSeq,
  buildRubricBankFile,
  clearBankPendingIfUnchanged,
  mergeRubricBank,
  parseBankPhrases,
  parseRubricBankFile,
} from './rubric-bank-sync';

/** Fitxer del banc d'aquest compte (es recorda mentre l'app és oberta). */
let cachedFile: { account: string; fileId: string } | null = null;

async function findBankFiles(folderId: string): Promise<string[]> {
  const files = await GoogleDriveClient.listGroupDataFiles(folderId);
  return files
    .filter(f => f.name === BANK_FILE_NAME && !f.sharedWithMe)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(f => f.id);
}

async function readBank(fileId: string): Promise<{ templates: RubricTemplate[]; phrases: CommentPhrase[] } | 'missing'> {
  try {
    const raw = await GoogleDriveClient.readJsonFile<unknown>(fileId);
    const parsed = parseRubricBankFile(raw);
    if (!parsed) throw new Error('El fitxer del banc de rúbriques a Drive no té el format de Mestral.');
    return { templates: parsed, phrases: parseBankPhrases(raw) };
  } catch (err) {
    if (err instanceof DriveFileNotFoundError) return 'missing';
    throw err;
  }
}

/**
 * Sincronitza el banc amb Drive. Retorna `false` si no s'ha fet (cap classe a
 * Drive, o el banc és d'un altre compte en aquest ordinador).
 */
export async function syncRubricBankWithDrive(): Promise<boolean> {
  const groups = await nativeDb.getAll<Group>('groups');
  if (!groups.some(g => !g.isDeleted && isCloudSyncEnabled(g))) return false;
  const account = GoogleAuthService.getStoredUser()?.email?.toLowerCase() ?? '';
  const owner = syncAccountOf(BANK_ACCOUNT_KEY);
  if (account && owner && owner !== account) return false;

  const seq = bankPendingSeq();
  const folderId = await GoogleDriveClient.getOrCreateAppFolder();

  for (let attempt = 1; ; attempt++) {
    // El fitxer (o fitxers, si dos ordinadors el van crear alhora: es fusionen)
    let fileIds = cachedFile?.account === account ? [cachedFile.fileId] : await findBankFiles(folderId);
    // La versió, ABANS de llegir: si canvia abans d'escriure, algú hi ha escrit entremig
    const versionAtRead = fileIds[0] ? await GoogleDriveClient.getFileVersion(fileIds[0]) : null;
    let remote: RubricTemplate[] = [];
    let remotePhrases: CommentPhrase[] = [];
    let firstContent: { templates: RubricTemplate[]; phrases: CommentPhrase[] } | null = null;
    const present: string[] = [];
    for (const id of fileIds) {
      const r = await readBank(id);
      if (r === 'missing') continue;
      present.push(id);
      if (firstContent === null) firstContent = r;
      remote = mergeRubricBank(remote, r.templates, true).merged;
      remotePhrases = mergeRubricBank(remotePhrases, r.phrases, true).merged;
    }
    if (present.length === 0 && cachedFile) {
      cachedFile = null; // esborrat o canviat: es torna a buscar
      fileIds = await findBankFiles(folderId);
      if (fileIds.length > 0 && attempt < 3) continue;
    }
    const fileId = present[0] ?? null;
    // Fitxers duplicats: el principal ha de quedar amb tot
    const duplicatesNeedMerge = present.length > 1 && (
      mergeRubricBank(remote, firstContent?.templates ?? [], true).needsUpload ||
      mergeRubricBank(remotePhrases, firstContent?.phrases ?? [], true).needsUpload
    );

    const local = await nativeDb.getAll<RubricTemplate>('rubric_templates');
    const localPhrases = await nativeDb.getAll<CommentPhrase>('comment_phrases');
    const result = mergeRubricBank(local, remote, fileId !== null);
    const phraseResult = mergeRubricBank(localPhrases, remotePhrases, fileId !== null);
    if (result.needsUpload || phraseResult.needsUpload || duplicatesNeedMerge) {
      // Algú hi ha escrit mentre fusionàvem: es torna a llegir (com les classes)
      if (fileId && fileId === fileIds[0] && attempt < 3 && (await GoogleDriveClient.getFileVersion(fileId)) !== versionAtRead) continue;
      const written = await GoogleDriveClient.writeJsonFile(BANK_FILE_NAME, buildRubricBankFile(result.merged, new Date(), phraseResult.merged), folderId, fileId ?? undefined);
      cachedFile = { account, fileId: written };
    } else if (fileId) {
      cachedFile = { account, fileId };
    }
    if (result.toWriteLocally.length > 0) {
      // Sense trepitjar una rúbrica que el docent hagi canviat mentrestant
      await nativeDb.bulkPutIfUnchanged(
        'rubric_templates',
        result.toWriteLocally,
        new Map(local.map(t => [t.id, t.updatedAt])),
        SYNC_WRITE
      );
    }
    if (phraseResult.toWriteLocally.length > 0) {
      await nativeDb.bulkPutIfUnchanged(
        'comment_phrases',
        phraseResult.toWriteLocally,
        new Map(localPhrases.map(p => [p.id, p.updatedAt])),
        SYNC_WRITE
      );
    }
    break;
  }
  clearBankPendingIfUnchanged(seq);
  if (account) setSyncAccount(BANK_ACCOUNT_KEY, account);
  return true;
}
