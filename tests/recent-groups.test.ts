/**
 * tests/recent-groups.test.ts — ordre del canviador de classe.
 */
import { check } from './helpers';
import { matchesGroup, orderGroups, touchRecent } from '../src/services/groups/recent-groups';

const g = (id: string, name: string, academicYear = '2026-2027', isDeleted = false) => ({ id, name, academicYear, isDeleted });
check('la darrera oberta va al davant, sense repetir', touchRecent(['a', 'b', 'c'], 'c').join() === 'c,a,b');
check('se\'n recorden com a molt 8', touchRecent(['1', '2', '3', '4', '5', '6', '7', '8'], '9').length === 8);
const groups = [g('a', '5è A'), g('b', '5è B'), g('c', '6è A'), g('old', '4t A', '2025-2026'), g('del', 'Esborrada', '2026-2027', true), g('d', '10è')];
const o = orderGroups(groups, ['c', 'zzz', 'a', 'del']);
check('recents primer (sense les que ja no hi són ni les esborrades)', o.recent.map(x => x.id).join() === 'c,a');
check('la resta: curs més nou primer i per nom (5è abans de 10è)', o.others.map(x => x.id).join() === 'b,d,old', o.others.map(x => x.id).join());
check('cerca sense accents', matchesGroup(g('b', '5è B'), '5e b') && !matchesGroup(g('b', '5è B'), '6è') && matchesGroup(g('old', '4t A', '2025-2026'), '2025'));
