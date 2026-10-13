/**
 * src/components/rubrics/offer-save-to-bank.ts
 *
 * Després de crear o editar una activitat amb una rúbrica feta a mà: si no és
 * al banc, es pregunta si s'hi vol desar (abans calia recordar el botó
 * «Desar al banc» de l'editor, i moltes rúbriques es perdien d'una tasca a l'altra).
 */

import { requestText } from '../common/ConfirmDialog';
import { nativeDb } from '../../db/native-db';
import { RubricCriterionConfig, RubricTemplate } from '../../types/models';
import { DEFAULT_RUBRIC_TEMPLATES } from '../../services/rubrics/default-templates';
import { fillUntitledCriteria, isRubricInBank, rubricHasContent } from '../../services/rubrics/rubric-levels';

export async function offerSaveRubricToBank(criteria: RubricCriterionConfig[], suggestedName: string): Promise<void> {
  if (!rubricHasContent(criteria)) return;
  const custom = (await nativeDb.getAll<RubricTemplate>('rubric_templates')).filter(t => !t.isDeleted);
  if (isRubricInBank(criteria, [...DEFAULT_RUBRIC_TEMPLATES, ...custom])) return;
  const name = await requestText({
    title: 'Desar la rúbrica també al banc?',
    message:
      'Així la podràs fer servir en altres activitats amb «Carregar des del Banc». ' +
      'Si fas servir Google Drive, el banc és el mateix a tots els teus ordinadors.',
    defaultValue: suggestedName,
    placeholder: 'Nom de la rúbrica',
    confirmLabel: 'Desar al banc',
    cancelLabel: 'Ara no',
  });
  if (!name || !name.trim()) return;
  const now = new Date().toISOString();
  await nativeDb.put('rubric_templates', {
    id: 'tmpl-user-' + Math.random().toString(36).substring(2, 9),
    title: name.trim().slice(0, 256),
    category: 'PERSONAL',
    description: 'Plantilla personal desada pel mestre/a',
    isDefault: false,
    criteria: JSON.parse(JSON.stringify(fillUntitledCriteria(criteria))),
    createdAt: now,
    updatedAt: now,
    isDeleted: false,
  } as RubricTemplate);
}
