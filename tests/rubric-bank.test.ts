/**
 * tests/rubric-bank.test.ts
 * Banc de rúbriques a Drive: el mateix banc a tots els ordinadors del docent.
 */
import { check } from './helpers';
import {
  mergeRubricBank, parseRubricBankFile, buildRubricBankFile,
  markBankPending, bankPendingSeq, clearBankPendingIfUnchanged,
} from '../src/services/rubrics/rubric-bank-sync';
import { isRubricInBank } from '../src/services/rubrics/rubric-levels';
import { RubricTemplate } from '../src/types/models';

const tpl = (id: string, updatedAt: string, extra: Partial<RubricTemplate> = {}): RubricTemplate => ({
  id, title: id.toUpperCase(), category: 'PERSONAL', isDefault: false,
  criteria: [{ id: 'c1', title: 'Criteri', weight: 1, levels: [{ title: 'A', points: 2, description: 'x' }, { title: 'B', points: 1, description: 'y' }] }],
  createdAt: '2026-10-01T00:00:00.000Z', updatedAt, isDeleted: false, ...extra,
} as RubricTemplate);
const ids = (ts: RubricTemplate[]) => ts.map(t => t.id).join();

{
  const r = mergeRubricBank([tpl('a', '2026-10-01T10:00:00Z')], [], false);
  check('primera vegada: el banc d\'aquest ordinador es puja', r.needsUpload && ids(r.merged) === 'a' && r.toWriteLocally.length === 0);
}
check('sense banc ni fitxer, no es crea res', !mergeRubricBank([], [], false).needsUpload);
{
  const r = mergeRubricBank([tpl('a', '2026-10-01T10:00:00Z')], [tpl('a', '2026-10-01T10:00:00Z'), tpl('b', '2026-10-02T10:00:00Z')], true);
  check('una rúbrica desada a l\'altre ordinador arriba aquí', ids(r.toWriteLocally) === 'b' && !r.needsUpload && ids(r.merged) === 'a,b');
}
{
  const local = tpl('a', '2026-10-03T10:00:00Z', { title: 'Nou nom' });
  const r = mergeRubricBank([local], [tpl('a', '2026-10-01T10:00:00Z')], true);
  check('guanya el canvi més recent (aquí)', r.needsUpload && r.merged[0].title === 'Nou nom' && r.toWriteLocally.length === 0);
}
{
  const r = mergeRubricBank([tpl('a', '2026-10-01T10:00:00Z')], [tpl('a', '2026-10-05T10:00:00Z', { isDeleted: true })], true);
  check('esborrar-la a l\'altre ordinador també l\'esborra aquí', r.toWriteLocally[0]?.isDeleted === true && !r.needsUpload);
}
check('les rúbriques model de Mestral no es pugen',
  !mergeRubricBank([tpl('m', '2026-10-01T10:00:00Z', { isDefault: true })], [], true).needsUpload);

{
  const file = buildRubricBankFile([tpl('a', '2026-10-01T10:00:00Z'), { ...tpl('b', '2026-10-01T10:00:00Z'), title: '' } as any]);
  const parsed = parseRubricBankFile(JSON.parse(JSON.stringify(file)));
  check('una rúbrica malmesa al fitxer no fa perdre les altres', parsed !== null && ids(parsed) === 'a');
  check('un fitxer que no és el banc es rebutja', parseRubricBankFile({ app: 'Mestral', kind: 'RUBRIC' }) === null);
}

{
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
  markBankPending(storage);
  const seq = bankPendingSeq(storage);
  markBankPending(storage); // un canvi mentre es pujava
  clearBankPendingIfUnchanged(seq, storage);
  const stillPending = bankPendingSeq(storage) > 0;
  clearBankPendingIfUnchanged(bankPendingSeq(storage), storage);
  check('un canvi fet mentre es pujava el banc no es perd', stillPending && bankPendingSeq(storage) === 0);
}

{
  const bank = [tpl('a', '2026-10-01T10:00:00Z')];
  const same = JSON.parse(JSON.stringify(bank[0].criteria));
  same[0].id = 'altre-id';
  const changed = JSON.parse(JSON.stringify(same));
  changed[0].levels[0].description = 'diferent';
  check('una rúbrica carregada del banc (sense tocar) ja hi és; si es canvia, no',
    isRubricInBank(same, bank) && !isRubricInBank(changed, bank));
}
