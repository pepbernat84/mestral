/**
 * tests/drive-duplicates.test.ts
 * La mateixa classe en dos fitxers de Drive (cas real: cada ordinador amb el seu).
 */
import { check } from './helpers';
import { planDuplicates, groupIdOfPayload } from '../src/services/gdrive/drive-duplicates';
import { describeSyncNotice } from '../src/services/gdrive/sync-notices';

const file = (id: string, name = 'Notes_5è_2026-2027.json', sharedWithMe = false) =>
  ({ id, name, modifiedTime: '', sharedWithMe, owners: [] });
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
check('classe compartida per un altre docent: no es toca res',
  planDuplicates('g5', 'compartit', [file('compartit', 'Notes_5è_2026-2027.json', true), file('meu')], groups({ meu: 'g5' })).skip);
check('si encara no se sap de quina classe és el fitxer apuntat, no es canvia res',
  planDuplicates('g5', 'a', [file('a'), file('0')], groups({ '0': 'g5' })).skip);
check('els fitxers que no són de classe (banc, rúbriques) no compten',
  planDuplicates('g5', 'a', [file('a'), file('0', 'Mestral_Banc_Rubriques.json')], groups({ a: 'g5', '0': 'g5' })).extraIds.length === 0);
check('groupId d\'un fitxer', groupIdOfPayload({ groupId: 'g5' }) === 'g5' && groupIdOfPayload({}) === null && groupIdOfPayload(null) === null);

check('avisos per al docent', describeSyncNotice({ kind: 'DUPLICATES_MERGED', groupId: 'g', groupName: '5è', count: 1 }).title === "2 còpies de «5è» a Drive s'han unificat"
  && /paperera/.test(describeSyncNotice({ kind: 'FILE_RECREATED', groupId: 'g', groupName: '5è' }).description));
