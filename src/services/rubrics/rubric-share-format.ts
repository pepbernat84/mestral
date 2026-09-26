/**
 * src/services/rubrics/rubric-share-format.ts
 *
 * Format del fitxer de rúbrica compartida, sense dependències de Drive ni
 * d'autenticació (perquè les proves el puguin importar).
 */

import { RubricTemplate } from '../../types/models';
import { rubricTemplateSchema } from '../backup/backup-schema';

export const RUBRIC_FILE_PREFIX = 'Rubrica_';

export interface SharedRubricFile {
  app: 'Mestral';
  kind: 'RUBRIC';
  version: 1;
  sharedBy: string;
  sharedAt: string;
  template: RubricTemplate;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

export function rubricFileName(title: string): string {
  const safe = title.replace(/[^a-zA-Z0-9àèéíòóúÀÈÉÍÒÓÚçÇ·_-]+/g, '_').slice(0, 80);
  return `${RUBRIC_FILE_PREFIX}${safe}.json`;
}

/** Valida el contingut d'un fitxer de rúbrica compartida. */
export function parseSharedRubric(raw: unknown): RubricTemplate | null {
  const r = raw as Partial<SharedRubricFile> | null;
  if (!r || r.app !== 'Mestral' || r.kind !== 'RUBRIC' || !r.template) return null;
  const parsed = rubricTemplateSchema.safeParse(r.template);
  return parsed.success ? (parsed.data as unknown as RubricTemplate) : null;
}

