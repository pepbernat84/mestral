/**
 * tests/picker.test.ts — alumne a l'atzar i rellotge.
 */
import { check } from './helpers';
import { eligibleIds, formatClock, pickNext } from '../src/services/classroom/picker';

check('sense els exclosos ni els absents', eligibleIds(['a', 'b', 'c', 'd'], new Set(['b']), new Set(['d'])).join() === 'a,c');

// Una volta sencera sense repetir
const eligible = ['a', 'b', 'c'];
let picked: string[] = [];
const seen: string[] = [];
for (let i = 0; i < 3; i++) {
  const r = pickNext(eligible, picked, () => 0.5);
  seen.push(r.id!);
  picked = r.picked;
}
check('no repeteix fins que han sortit tots', new Set(seen).size === 3);
const next = pickNext(eligible, picked, () => 0);
check('acabada la volta en comença una altra, sense repetir el darrer', next.restarted && next.id !== seen[2] && next.picked.length === 1);
check('un sol alumne: sempre ell', pickNext(['a'], ['a']).id === 'a');
check('ningú: res', pickNext([], []).id === null);
check('si un que ja havia sortit ara és absent, no compta', pickNext(['a', 'b'], ['c', 'a'], () => 0).id === 'b');

check('rellotge', formatClock(125000) === '02:05' && formatClock(3725000) === '1:02:05' && formatClock(0) === '00:00');
check('el compte enrere arrodoneix amunt (0,4 s → 00:01)', formatClock(400) === '00:01' && formatClock(400, false) === '00:00');
