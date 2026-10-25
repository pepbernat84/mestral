/**
 * tests/drive-duplicates.test.ts
 * La mateixa classe en dos fitxers de Drive (cas real: cada ordinador amb el seu).
 */
import { check } from './helpers';
import {
  planDuplicates, groupIdOfPayload, trashedSharedToRestore, readSharedFileIds, rememberSharedFile,
} from '../src/services/gdrive/drive-duplicates';
import { describeSyncNotice } from '../src/services/gdrive/sync-notices';

const file = (id: string, name = 'Notes_5è_2026-2027.json', sharedWithMe = false, shared = sharedWithMe) =>
  ({ id, name, modifiedTime: '', sharedWithMe, shared, owners: [] });
const sharedOwn = (id: string) => file(id, 'Notes_5è_2026-2027.json', false, true);
const groups = (o: Record<string, string>) => new Map(Object.entries(o));

{
  const p = planDuplicates('g5', '17bul', [file('17bul'), file('1Lyjt'), file('19Xfq', 'Notes_6è_2026-2027.json')], groups({ '17bul': 'g5', '1Lyjt': 'g5', '19Xfq': 'g6' }));
  check('dos fitxers de la mateixa classe: es tria el mateix a tots els ordinadors i l\'altre és duplicat',
    p.canonicalId === '17bul' && p.extraIds.join() === '1Lyjt' && !p.skip);
  const fromOther = planDuplicates('g5', '1Lyjt', [file('1Lyjt'), file('17bul')], groups({ '17bul': 'g5', '1Lyjt': 'g5' }));
  check('...i des de l\'altre ordinador surt la mateixa tria', fromOther.canonicalId === '17bul' && fromOther.extraIds.join() === '1Lyjt');
}
check('un fitxer amb el mateix nom però d\'una altra classe no es toca',
  planDuplicates('g5', 'a', [file('a'), file('b')], groups({ a: 'g5', b: 'altra' })).extraIds.length === 0);
check('es reconeix encara que el nom sigui diferent (classe reanomenada)',
  planDuplicates('g5', 'a', [file('a'), file('0', 'Notes_5è_A_2026-2027.json')], groups({ a: 'g5', '0': 'g5' })).canonicalId === '0');
check('si el fitxer apuntat ja no existeix, s\'adopta el que hi hagi de la classe',
  planDuplicates('g5', 'esborrat', [file('x')], groups({ x: 'g5' })).canonicalId === 'x');
check('classe sense cap fitxer: se\'n crearà un', planDuplicates('g5', undefined, [], groups({})).canonicalId === undefined);
check('classe compartida per un altre docent: es queda amb el seu fitxer i no en toca cap altre',
  (() => {
    const p = planDuplicates('g5', 'compartit', [file('compartit', 'Notes_5è_2026-2027.json', true), file('meu')], groups({ meu: 'g6' }));
    return p.canonicalId === 'compartit' && p.extraIds.length === 0 && !p.skip;
  })());

// ---- Co-tutoria (cas real, octubre de 2026) ----
{
  // La tutora: dues còpies seves; la compartida té l'identificador «gran»
  const p = planDuplicates('g5', '17bul', [file('17bul'), sharedOwn('1Zcomp')], groups({ '17bul': 'g5', '1Zcomp': 'g5' }));
  check('entre còpies pròpies guanya la compartida amb altres docents (encara que tingui l\'identificador gran)',
    p.canonicalId === '1Zcomp' && p.extraIds.join() === '17bul');
  const two = planDuplicates('g5', 'a', [sharedOwn('a'), sharedOwn('b'), file('0')], groups({ a: 'g5', b: 'g5', '0': 'g5' }));
  check('una còpia compartida no va mai a la paperera (només es fusiona)',
    two.canonicalId === 'a' && two.extraIds.join() === '0' && two.mergeOnlyIds.join() === 'b');
}
{
  // La co-tutora: el seu dispositiu va crear una còpia pròpia; el fitxer compartit hi és
  const p = planDuplicates('g5', 'propi', [file('propi'), file('compartit', 'Notes_5è_2026-2027.json', true)], groups({ propi: 'g5', compartit: 'g5' }));
  check('la co-tutora amb una còpia pròpia torna al fitxer compartit i hi afegeix la seva feina',
    p.canonicalId === 'compartit' && p.extraIds.join() === 'propi' && !p.skip);
  const q = planDuplicates('g5', 'compartit', [file('compartit', 'Notes_5è_2026-2027.json', true), file('propi')], groups({ propi: 'g5' }));
  check('...i si ja hi apunta, la còpia pròpia s\'hi fusiona igualment', q.canonicalId === 'compartit' && q.extraIds.join() === 'propi');
}
{
  const trashed = [sharedOwn('comp'), file('vell')];
  check('la còpia compartida que és a la paperera es recupera',
    trashedSharedToRestore('g5', [file('17bul')], trashed, groups({ '17bul': 'g5', comp: 'g5', vell: 'g5' })) === 'comp');
  check('...però no si ja n\'hi ha una de compartida fora de la paperera',
    trashedSharedToRestore('g5', [sharedOwn('x')], trashed, groups({ x: 'g5', comp: 'g5' })) === undefined);
  check('...ni si és d\'una altra classe o no està compartida',
    trashedSharedToRestore('g5', [], trashed, groups({ comp: 'g6', vell: 'g5' })) === undefined);
}
{
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  rememberSharedFile('comp', storage); rememberSharedFile('comp', storage);
  check('es recorden els fitxers compartits amb mi', readSharedFileIds(storage).has('comp') && readSharedFileIds(storage).size === 1);
}
check('si encara no se sap de quina classe és el fitxer apuntat, no es canvia res',
  planDuplicates('g5', 'a', [file('a'), file('0')], groups({ '0': 'g5' })).skip);
check('els fitxers que no són de classe (banc, rúbriques) no compten',
  planDuplicates('g5', 'a', [file('a'), file('0', 'Mestral_Banc_Rubriques.json')], groups({ a: 'g5', '0': 'g5' })).extraIds.length === 0);
check('groupId d\'un fitxer', groupIdOfPayload({ groupId: 'g5' }) === 'g5' && groupIdOfPayload({}) === null && groupIdOfPayload(null) === null);

check('avisos per al docent', describeSyncNotice({ kind: 'DUPLICATES_MERGED', groupId: 'g', groupName: '5è', count: 1 }).title === "2 còpies de «5è» a Drive s'han unificat"
  && /paperera/.test(describeSyncNotice({ kind: 'FILE_RECREATED', groupId: 'g', groupName: '5è' }).description)
  && /recuperat/.test(describeSyncNotice({ kind: 'SHARED_FILE_RESTORED', groupId: 'g', groupName: '5è' }).title)
  && /compartit/.test(describeSyncNotice({ kind: 'SHARED_FILE_REJOINED', groupId: 'g', groupName: '5è' }).title));
