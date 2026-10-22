/**
 * src/services/backup/backup-service.ts
 *
 * Secure Local Backup and Restore Service
 * - AES-GCM 256-bit encryption (via Web Crypto API — zero extra dependencies)
 * - Zod schema validation on restore (prevents data injection / XSS)
 * - RGPD-compliant: student photos and personal data are encrypted at rest in exports
 */

import { nativeDb } from '../../db/native-db';
import { Group, Student, Activity, Grade, RubricTemplate, CommentPhrase } from '../../types/models';
import { encryptBackup, decryptBackup, isEncryptedEnvelope } from '../crypto/backup-crypto';
import { validateBackupPayload } from './backup-schema';
import { gradeCellKey } from '../gdrive/grade-dedupe';
import { requestPassword } from '../../components/common/PasswordDialog';

import { APP_VERSION } from '../../version';
import { saveTextFile } from '../native/platform';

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

// ==========================================
// INTERNAL HELPERS
// ==========================================

function formatDateForFileName() {
  return new Date().toISOString().split('T')[0];
}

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

      // 2. Encrypt the JSON payload
      const envelope = await encryptBackup(JSON.stringify(payload), password, APP_VERSION);
      const envelopeJson = JSON.stringify(envelope, null, 2);

      // 3. Descarregar (web) o compartir/desar a Fitxers (app d'iPhone/iPad)
      const fileName = `Mestral_Backup_${formatDateForFileName()}.encrypted.json`;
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
   */
  static async restoreBackupFromFile(file: File): Promise<{ groupsCount: number; studentsCount: number }> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onerror = () => reject(new Error('Error en llegir el fitxer de còpia de seguretat.'));

      reader.onload = async (event) => {
        try {
          const rawText = event.target?.result as string;

          if (!rawText || rawText.trim().length === 0) {
            throw new Error('El fitxer sembla estar buit.');
          }

          // Reject suspiciously large files (>50MB) to prevent memory exhaustion
          if (rawText.length > 50 * 1024 * 1024) {
            throw new Error('El fitxer és massa gran (màxim 50MB). Pot ser un fitxer incorrecte.');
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
              throw new Error('Restauració cancel·lada per l\'usuari.');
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

          const { data } = validation;

          // ---- IMPORT INTO INDEXEDDB ----
          // Si aquest dispositiu ja té una nota a la mateixa cel·la amb un id
          // diferent (posada abans de restaurar), l'índex únic `student_activity`
          // avortaria la transacció i la còpia quedaria restaurada a mitges.
          // La còpia mana: retiram primer la nota local que hi xoca.
          const incomingCells = new Map(
            data.data.grades.map(g => [gradeCellKey(g.studentId, g.activityId), g.id])
          );
          const existingGrades = await nativeDb.getAll<Grade>('grades');
          for (const existing of existingGrades) {
            const incomingId = incomingCells.get(gradeCellKey(existing.studentId, existing.activityId));
            if (incomingId !== undefined && incomingId !== existing.id) {
              await nativeDb.delete('grades', existing.id);
            }
          }

          await Promise.all([
            nativeDb.bulkPut('groups',           data.data.groups),
            nativeDb.bulkPut('students',          data.data.students),
            nativeDb.bulkPut('activities',        data.data.activities),
            nativeDb.bulkPut('grades',            data.data.grades),
            nativeDb.bulkPut('rubric_templates',  data.data.rubric_templates ?? []),
            nativeDb.bulkPut('comment_phrases',   data.data.comment_phrases ?? []),
          ]);

          console.info(
            `[BackupService] Restore successful: ${data.data.groups.length} groups, ${data.data.students.length} students.`
          );

          resolve({
            groupsCount:   data.data.groups.length,
            studentsCount: data.data.students.length,
          });
        } catch (err: any) {
          reject(err);
        }
      };

      reader.readAsText(file);
    });
  }
}
