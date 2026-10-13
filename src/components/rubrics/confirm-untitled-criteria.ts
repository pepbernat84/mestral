/**
 * src/components/rubrics/confirm-untitled-criteria.ts
 *
 * En desar una activitat amb rúbrica: si algun criteri no té títol, s'avisa.
 * Un criteri en blanc surt buit a la graella i als butlletins (i, abans de la
 * v1.21.1, aturava la sincronització de tota la classe).
 */

import { requestConfirm } from '../common/ConfirmDialog';
import { RubricCriterionConfig } from '../../types/models';
import { criteriaListLabel, fillUntitledCriteria, untitledCriteria } from '../../services/rubrics/rubric-levels';

/**
 * Els criteris a desar (amb «Criteri N» als que no tenen títol), o null si el
 * docent prefereix tornar enrere i posar-los-hi títol.
 */
export async function confirmUntitledCriteria(criteria: RubricCriterionConfig[]): Promise<RubricCriterionConfig[] | null> {
  const missing = untitledCriteria(criteria);
  if (missing.length === 0) return criteria;
  const which = criteriaListLabel(missing);
  const ok = await requestConfirm({
    title: missing.length === 1 ? 'Hi ha un criteri sense títol' : 'Hi ha criteris sense títol',
    message:
      `A la rúbrica, ${which} ${missing.length === 1 ? 'no té' : 'no tenen'} títol. ` +
      `Si la deses així, ${missing.length === 1 ? 'es dirà' : 'es diran'} ${missing.map(n => `«Criteri ${n}»`).join(', ')} ` +
      'a la graella i als butlletins.',
    confirmLabel: 'Desar igualment',
    cancelLabel: 'Posar-hi títol',
  });
  return ok ? fillUntitledCriteria(criteria) : null;
}
