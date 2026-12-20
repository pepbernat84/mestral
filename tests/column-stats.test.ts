/**
 * tests/column-stats.test.ts — estadístiques d'una columna.
 */
import { check } from './helpers';
import { binOf, columnStats, median } from '../src/services/calculations/column-stats';

check('mediana senar i parella', median([3, 1, 2]) === 2 && median([1, 2, 3, 4]) === 2.5 && median([]) === null);
check('trams: el 10 va al darrer, el 4,99 al del 4', binOf(10) === 9 && binOf(4.99) === 4 && binOf(5) === 5 && binOf(0) === 0);
const s = columnStats([
  { id: 'a', score: 8.5 }, { id: 'b', score: 4.5 }, { id: 'c', score: 5 }, { id: 'd', score: 10 },
  { id: 'e', score: null }, { id: 'f', score: 0, mark: 'NP' }, { id: 'g', score: null, mark: 'EXEMPT' },
]);
check('recompte: amb nota (NP inclòs), sense, exempts', s.total === 7 && s.graded === 5 && s.np === 1 && s.exempt === 1);
check('aprovats i suspesos (un 5 aprova; el NP suspèn)', s.passed === 3 && s.failed === 2);
check('mitjana, mediana, mínim i màxim', Math.abs(s.mean! - 5.6) < 1e-9 && s.median === 5 && s.min === 0 && s.max === 10);
check('histograma amb els alumnes de cada tram', s.bins[8].join() === 'a' && s.bins[4].join() === 'b' && s.bins[9].join() === 'd' && s.bins[0].join() === 'f');
check('sense notes', (() => { const e = columnStats([{ id: 'x', score: null }]); return e.mean === null && e.median === null && e.graded === 0; })());
