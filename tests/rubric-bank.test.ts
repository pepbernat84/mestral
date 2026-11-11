/**
 * tests/rubric-bank.test.ts
 * Banc de rúbriques a Drive: el mateix banc a tots els ordinadors del docent.
 */
import { check } from './helpers';
import {
  mergeRubricBank, parseRubricBankFile, buildRubricBankFile,
  markBankPending, bankPendingSeq, clearBankPendingIfUnchanged, parseBankPhrases,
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
  const file = buildRubricBankFile([tpl('a', '2026-10-01T10:00:00Z'), { ...tpl('b', '2026-10-01T10:00:00Z'), title: 123 } as any]);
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

// Frases del banc de comentaris: van al mateix fitxer i es fusionen igual
{
  const phrase = (id: string, updatedAt: string, extra = {}) => ({ id, text: `Frase ${id}`, createdAt: '2026-10-01T00:00:00.000Z', updatedAt, ...extra });
  const file = buildRubricBankFile([], new Date('2026-10-22T00:00:00Z'), [phrase('p1', '2026-10-10T00:00:00Z'), { id: 'p2', text: 5, updatedAt: '2026-10-10T00:00:00Z' } as any]);
  const parsed = parseBankPhrases(JSON.parse(JSON.stringify(file)));
  check('les frases van al fitxer del banc (una de malmesa no fa perdre les altres)', parsed.length === 1 && parsed[0].id === 'p1');
  check('un fitxer antic, sense frases, no en dona cap', parseBankPhrases({ app: 'Mestral', kind: 'RUBRIC_BANK', version: 1, templates: [] }).length === 0);
  const r = mergeRubricBank([phrase('p1', '2026-10-12T00:00:00Z', { text: 'Nova' })], parsed, true);
  check('la frase editada aquí guanya i es puja', r.needsUpload && r.merged[0].text === 'Nova');
}

// Auditoria de novembre de 2026: amb la mateixa data i contingut diferent, val la versió de Drive
{
  const at = '2026-11-01T10:00:00.000Z';
  const a = { id: 'r1', name: 'Versió A', updatedAt: at } as any;
  const b = { id: 'r1', name: 'Versió B', updatedAt: at } as any;
  const one = mergeRubricBank([a], [b], true);   // un ordinador té A; a Drive hi ha B
  const two = mergeRubricBank([b], [b], true);   // l'altre ja té B
  check('banc: en un empat de data val la versió de Drive (tots els ordinadors acaben igual)',
    one.merged[0].name === 'Versió B' && two.merged[0].name === 'Versió B' && one.toWriteLocally.length === 1 && !one.needsUpload);
  check('banc: el mateix contingut no es torna a pujar ni a escriure', !two.needsUpload && two.toWriteLocally.length === 0);
}
