/**
 * tests/gestib-transfer.test.ts
 * Recorregut per passar les notes al GestIB alumne per alumne.
 */
import { check } from './helpers';
import { gestibOrder, gestibName, roundForGestib, readDone, writeDone, toggleDone, nextPending } from '../src/services/gestib/gestib-transfer';

const st = (id: string, name: string, firstSurname: string, secondSurname?: string) =>
  ({ id, name, firstSurname, secondSurname, fullName: `${firstSurname} ${secondSurname ?? ''}, ${name}` });
const list = [st('a', 'Biel', 'Àlvarez', 'Pons'), st('b', 'Aina', 'Alcover', 'Roig'), st('c', 'Pau', 'Ollers'), st('d', 'Joan', 'Alcover', 'Pizà'), st('e', 'Marta', "d'Abadal")];
check('ordre del GestIB: per llinatges (els accents no compten; «d\'Abadal» va a la D)',
  gestibOrder(list).map(s => s.id).join() === 'd,b,a,e,c', gestibOrder(list).map(s => s.id).join());
check('nom com al GestIB', gestibName(st('x', 'Aina', 'Alcover', 'Roig')) === 'Alcover Roig, Aina' && gestibName(st('y', 'Pau', 'Ollers')) === 'Ollers, Pau');
check('nota entera per a secundària', roundForGestib(6.5) === 7 && roundForGestib(6.49) === 6 && roundForGestib(4.5) === 5);

const data = new Map<string, string>();
const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
writeDone('g1', 'T1', 'MATES', toggleDone(new Set(), 'a', true), storage);
check('el progrés es recorda per classe, trimestre i àrea',
  readDone('g1', 'T1', 'MATES', storage).has('a') && readDone('g1', 'T1', 'CATALA', storage).size === 0 && readDone('g1', 'T2', 'MATES', storage).size === 0);
check('desmarcar', !toggleDone(new Set(['a']), 'a', false).has('a'));
const ids = ['a', 'b', 'c', 'd'];
check('el següent pendent salta els fets i torna a començar', nextPending(ids, new Set(['b']), 0) === 2 && nextPending(ids, new Set(['c', 'd']), 2) === 0 && nextPending(ids, new Set(ids), 1) === -1);
