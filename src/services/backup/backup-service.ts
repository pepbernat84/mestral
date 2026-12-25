/**
 * src/services/backup/backup-service.ts
 *
 * Secure Local Backup and Restore Service
 * - AES-GCM 256-bit encryption (via Web Crypto API — zero extra dependencies)
 * - Zod schema validation on restore (prevents data injection / XSS)
 * - RGPD-compliant: student photos and personal data are encrypted at rest in exports
 */

import { fileInfos, getFile, putFile } from '../attachments/attachment-store';
import { BackupFile, MAX_BACKUP_BYTES, readBackupFiles, toBase64 } from '../attachments/attachments';
import { showNotice } from '../../components/common/ConfirmDialog';
import { announceDbChange, groupIdsOf, nativeDb } from '../../db/native-db';
import { Group, Student, Activity, Grade, RubricTemplate, CommentPhrase } from '../../types/models';
import { encryptBackup, decryptBackup, isEncryptedEnvelope } from '../crypto/backup-crypto';
import { UnreadableItem, validateBackupPayload } from './backup-schema';
import { BackupData, planBackupRestore } from './restore-plan';
import { takeSnapshot } from '../safety/class-snapshots';
import { requestPassword } from '../../components/common/PasswordDialog';

import { APP_VERSION } from '../../version';
import { saveTextFile } from '../native/platform';
import { todayISO } from '../students/observations';

/**
 * Mida màxima d'un fitxer de còpia. Amb 20 MB d'adjunts i les fotos de l'alumnat, el fitxer
 * xifrat passa de 60 MB: el límit d'abans (50) no deixava restaurar una còpia feta aquí mateix.
 */
const MAX_BACKUP_FILE = 200 * 1024 * 1024;

/** Totes les dades del quadern d'aquest dispositiu, tal com van a la còpia. */
export async function collectBackupPayload() {
  const [groups, students, activities, grades, rubricTemplates, commentPhrases] = await Promise.all([
    nativeDb.getAll<Group>('groups'),
    nativeDb.getAll<Student>('students'),
    nativeDb.getAll<Activity>('activities'),
    nativeDb.getAll<Grade>('grades'),
    nativeDb.getAll<RubricTemplate>('rubric_templates').catch(() => [] as RubricTemplate[]),
    nativeDb.getAll<CommentPhrase>('comment_phrases').catch(() => [] as CommentPhrase[]),
  ]);
  return {
    version:    APP_VERSION,
    exportedAt: new Date().toISOString(),
    app:        'Mestral' as const,
    data: { groups, students, activities, grades, rubric_templates: rubricTemplates, comment_phrases: commentPhrases },
  };
}

/** Còpia sense xifrar, per a la pantalla d'error: allà no es pot demanar cap contrasenya. Es restaura com les altres. */
export async function downloadPlainBackup(): Promise<void> {
  await saveTextFile(JSON.stringify(await collectBackupPayload()), `Mestral_Backup_${todayISO()}_sense_xifrar.json`, 'application/json');
}

/** Els adjunts que són en aquest dispositiu, els més nous primer, fins al que cap a la còpia. */
async function collectAttachments(): Promise<{ files: BackupFile[]; left: number }> {
  // (primer només les fitxes: llegir-los tots de cop podia omplir la memòria del navegador)
  const all = (await fileInfos().catch(() => [])).filter(f => f.hasData && !f.orphanSince).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const files: BackupFile[] = [];
  let total = 0;
  for (const f of all) {
    if (total + f.size > MAX_BACKUP_BYTES) continue;
    const data = (await getFile(f.id))?.data;
    if (!data) continue;
    total += f.size;
    files.push({ id: f.id, groupId: f.groupId, studentId: f.studentId, mime: f.mime, size: f.size, createdAt: f.createdAt, base64: toBase64(data) });
  }
  return { files, left: all.length - files.length };
}

/** Només els que falten: els d'aquí no es toquen, ni tornen els dels alumnes esborrats definitivament. */
async function restoreAttachments(raw: unknown): Promise<void> {
  const erased = new Set((await nativeDb.getAll<Student>('students')).filter(s => s.erased).map(s => s.id));
  for (const f of readBackupFiles(raw, erased)) {
    if (!(await getFile(f.id))) await putFile(f);
  }
}

export interface RestoreResult {
  groupsCount: number;
  studentsCount: number;
  /** Elements que ja eren a l'ordinador i han canviat. */
  replaced: number;
  /** Elements que no hi eren. */
  added: number;
  /** Classes d'aquest ordinador que han canviat (se n'ha fet una còpia abans). */
  touchedGroups: number;
  /** Elements de la còpia que no s'han pogut llegir: la resta s'ha restaurat. */
  unreadable?: UnreadableItem[];
}

/** El que no s'ha pogut llegir d'una còpia, en paraules. */
function describeUnreadable(items: UnreadableItem[]): string {
  const NAMES: Record<string, [string, string]> = {
    groups: ['1 classe', 'classes'], students: ['1 alumne', 'alumnes'], activities: ['1 activitat', 'activitats'], grades: ['1 nota', 'notes'],
    rubric_templates: ['1 rúbrica', 'rúbriques'], comment_phrases: ['1 frase', 'frases'],
  };
  const parts = Object.entries(NAMES).flatMap(([store, [one, many]]) => {
    const list = items.filter(i => i.store === store);
    if (list.length === 0) return [];
    const names = store === 'grades' ? '' : ` (${list.slice(0, 3).map(i => `«${i.name}»`).join(', ')}${list.length > 3 ? '…' : ''})`;
    return [`${list.length === 1 ? one : `${list.length} ${many}`}${names}`];
  });
  return `Atenció: la còpia té dades que no s'han pogut llegir i han quedat fora: ${parts.join(', ')}. Conserva el fitxer.`;
}

/** El que es demana confirmar abans de restaurar (igual a tots els llocs des d'on es pot fer). */
export const RESTORE_CONFIRM = {
  title: 'Restaurar aquesta còpia de seguretat?',
  message:
    'Les dades de la còpia es combinaran amb les que ja hi ha en aquest ordinador. Si una nota existeix als dos llocs, mana la de la còpia.\n\n' +
    'Les classes que es desen a Google Drive també quedaran com a la còpia, per a tots els docents que les comparteixen. ' +
    'Abans es fa una còpia de cada classe, per si cal tornar enrere («Ajustos de la classe» → «Seguretat i sincronització»).',
  confirmLabel: 'Restaurar',
};

/** Resum per al docent del que ha fet una restauració. */
export function restoreSummary(res: RestoreResult): string {
  const missing = res.unreadable?.length ? ` ${describeUnreadable(res.unreadable)}` : '';
  if (res.replaced === 0 && res.added === 0) return `L'ordinador ja tenia tot el que hi ha a la còpia: no ha calgut canviar res.${missing}`;
  const parts = [`${res.groupsCount} grups i ${res.studentsCount} alumnes a la còpia.`];
  if (res.touchedGroups > 0) {
    parts.push(
      `${res.touchedGroups === 1 ? 'Ha canviat 1 classe' : `Han canviat ${res.touchedGroups} classes`} que ja tenies: se n'ha desat una còpia d'abans a «Ajustos de la classe» → «Seguretat i sincronització».`
    );
  }
  return parts.join(' ') + missing;
}

const BACKUP_STORES = ['groups', 'students', 'activities', 'grades', 'rubric_templates', 'comment_phrases'] as const;

/**
 * Escriu una còpia de seguretat ja validada (què s'escriu: restore-plan.ts).
 * Abans fa una còpia «abans de recuperar» de cada classe d'aquest ordinador que
 * canviarà, i ho escriu tot en UNA transacció: o es restaura tot o no es toca res.
 */
export async function applyBackup(backup: BackupData): Promise<Pick<RestoreResult, 'replaced' | 'added' | 'touchedGroups'>> {
  const [groups, students, activities, grades, rubric_templates, comment_phrases] = await Promise.all([
    nativeDb.getAll<Group>('groups'),
    nativeDb.getAll<Student>('students'),
    nativeDb.getAll<Activity>('activities'),
    nativeDb.getAll<Grade>('grades'),
    nativeDb.getAll<RubricTemplate>('rubric_templates').catch(() => [] as RubricTemplate[]),
    nativeDb.getAll<CommentPhrase>('comment_phrases').catch(() => [] as CommentPhrase[]),
  ]);
  const plan = planBackupRestore(
    { groups, students, activities, grades, rubric_templates, comment_phrases },
    { ...backup, rubric_templates: backup.rubric_templates ?? [], comment_phrases: backup.comment_phrases ?? [] },
    new Date().toISOString()
  );

  // Xarxa de seguretat: es pot tornar enrere des de «Seguretat i sincronització»
  for (const groupId of plan.touchedLocalGroupIds) {
    try { await takeSnapshot(groupId, 'BEFORE_RESTORE'); }
    catch (err) { console.warn('[BackupService] No s\'ha pogut fer la còpia prèvia de la classe:', (err as Error)?.message); }
  }

  await nativeDb.transaction([...BACKUP_STORES], 'readwrite', tx => {
    for (const name of BACKUP_STORES) {
      const store = tx.objectStore(name);
      for (const item of plan.writes[name] as unknown[]) store.put(item);
    }
    return () => undefined;
  });

  // Avisar com qualsevol canvi del docent: les classes que es desen a Drive s'hi pujaran
  if (typeof window !== 'undefined') {
    for (const name of BACKUP_STORES) {
      const items = plan.writes[name] as unknown[];
      if (items.length === 0) continue;
      announceDbChange({ store: name, groupIds: groupIdsOf(name, items), origin: 'user' });
    }
  }
  return { replaced: plan.replaced, added: plan.added, touchedGroups: plan.touchedLocalGroupIds.length };
}

// ==========================================
// INTERNAL HELPERS
// ==========================================

export const MIN_PASSWORD_LENGTH = 6;

// ==========================================
// PUBLIC SERVICE
// ==========================================

export class BackupService {
  /**
   * Exports the full local database as an AES-GCM encrypted JSON file.
   * The user is asked to provide an encryption password.
   * Student photos, grades, and all personal data are encrypted before leaving the browser.
   */
  /** Retorna false si el docent cancel·la (no s'ha descarregat res). */
  static async exportBackup(): Promise<boolean> {
    const password = await requestPassword({
      title: 'Còpia de seguretat xifrada',
      message:
        'Tria una contrasenya per xifrar la còpia. Les dades de l\'alumnat (noms, notes, fotos) ' +
        'quedaran xifrades dins el fitxer.\n\n' +
        `Mínim ${MIN_PASSWORD_LENGTH} caràcters. Guarda-la bé: sense ella no es pot restaurar la còpia.`,
      confirmLabel: 'Xifrar i descarregar',
      minLength: MIN_PASSWORD_LENGTH,
      confirmTwice: true,
    });
    if (!password) return false; // User cancelled

    try {
      // 1. Collect all data
      const payload = await collectBackupPayload();
      const { files, left } = await collectAttachments();
      if (files.length > 0) Object.assign(payload.data, { attachments: files });
      if (left > 0) {
        await showNotice({
          title: 'Hi ha adjunts que no caben a la còpia',
          message: `La còpia pot dur 20 MB de fotos i PDF: hi van els més nous i se'n queden fora ${left}. Les notes i la resta de dades hi són totes. ` +
            'Si la classe es desa a Google Drive, els adjunts també són allà.',
          tone: 'warning',
        });
      }

      // 2. Encrypt the JSON payload
      const envelope = await encryptBackup(JSON.stringify(payload), password, APP_VERSION);
      const envelopeJson = JSON.stringify(envelope, null, 2);

      // 3. Descarregar (web) o compartir/desar a Fitxers (app d'iPhone/iPad)
      const fileName = `Mestral_Backup_${todayISO()}.encrypted.json`;
      await saveTextFile(envelopeJson, fileName, 'application/json');

      console.info('[BackupService] Encrypted backup exported successfully.');
      return true;
    } catch (err: any) {
      throw new Error('Error en exportar la còpia de seguretat: ' + (err?.message ?? String(err)));
    }
  }

  /**
   * Restores data from an encrypted or legacy (plaintext) backup file.
   * - Encrypted files: prompts for password, decrypts, then validates schema.
   * - Legacy plaintext files: validates schema only (no decryption needed).
   * - Malformed or tampered files are rejected with a user-friendly error.
   * - Null si el docent cancel·la el diàleg de la contrasenya (no és cap error).
   */
  static async restoreBackupFromFile(file: File): Promise<RestoreResult | null> {
    if (file.size > MAX_BACKUP_FILE) throw new Error('El fitxer és massa gran (màxim 200 MB): no sembla una còpia de Mestral.');
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onerror = () => reject(new Error('Error en llegir el fitxer de còpia de seguretat.'));

      reader.onload = async (event) => {
        try {
          const rawText = event.target?.result as string;

          if (!rawText || rawText.trim().length === 0) {
            throw new Error('El fitxer sembla estar buit.');
          }

          let parsed: unknown;
          try {
            parsed = JSON.parse(rawText);
          } catch {
            throw new Error('El fitxer no és un JSON vàlid. Comprova que no ha estat corromput.');
          }

          // ---- ENCRYPTED BACKUP ----
          let plaintextJson: string;

          if (isEncryptedEnvelope(parsed)) {
            const password = await requestPassword({
              title: 'Restaurar còpia xifrada',
              message: 'Introdueix la contrasenya amb què vas xifrar aquesta còpia.',
              confirmLabel: 'Desxifrar i restaurar',
            });
            if (!password) {
              resolve(null);
              return;
            }
            // Will throw with a user-friendly message if password is wrong
            plaintextJson = await decryptBackup(parsed, password);
            parsed = JSON.parse(plaintextJson);
          }

          // ---- SCHEMA VALIDATION (encrypted or legacy) ----
          const validation = validateBackupPayload(parsed);

          if (!validation.success) {
            const errorList = validation.errors.slice(0, 5).join('\n • ');
            throw new Error(
              `El fitxer de còpia de seguretat té un format invàlid o ha estat alterat:\n\n • ${errorList}`
            );
          }

          const { data, skipped } = validation;

          // ---- IMPORT INTO INDEXEDDB ----
          const result = await applyBackup(data.data as unknown as BackupData);
          await restoreAttachments((parsed as { data?: { attachments?: unknown } }).data?.attachments);

          console.info(
            `[BackupService] Restore successful: ${data.data.groups.length} groups, ${data.data.students.length} students.`
          );

          resolve({
            groupsCount:   data.data.groups.length,
            studentsCount: data.data.students.length,
            ...result,
            ...(skipped.length > 0 ? { unreadable: skipped } : {}),
          });
        } catch (err: any) {
          reject(err);
        }
      };

      reader.readAsText(file);
    });
  }
}
