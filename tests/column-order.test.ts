/**
 * tests/column-order.test.ts
 * Ordre de les columnes de la graella (arrossegar i deixar anar).
 */
import { check } from './helpers';
import { sortActivityColumns, moveActivityColumn, clearActivityOrder, hasManualOrder } from '../src/services/activities/column-order';
import { planActivityCopy } from '../src/services/activities/copy-activities';
import { Activity, Group } from '../src/types/models';

const act = (id: string, code: string, date: string, extra: Partial<Activity> = {}): Activity => ({
  id, groupId: 'G', code, title: id, date, term: 'T1', weight: 1, subject: 'MATES',
  evaluationType: 'NUMERIC', createdAt: '', updatedAt: 'vell', ...extra,
} as Activity);
const ids = (list: Activity[]) => list.map(a => a.id).join();
const NOW = '2026-10-05T00:00:00Z';

// Mateix dia: per codi numèric (A2 abans que A10), no alfabètic ni per id
const sameDay = [act('x10', 'A10', '2026-10-01'), act('x2', 'A2', '2026-10-01'), act('x1', 'A1', '2026-10-02'), act('x3', 'A3', '2026-09-30')];
check('sense ordre manual: per data i, el mateix dia, per codi (A2 abans que A10)',
  ids(sortActivityColumns(sameDay)) === 'x3,x2,x10,x1');

const base = [act('a', 'A1', '2026-10-01'), act('b', 'A2', '2026-10-02'), act('c', 'A3', '2026-10-03'), act('d', 'A4', '2026-10-04')];
const all = base.map(a => a.id);

// Moure 'd' al principi
const moved = moveActivityColumn({ activities: base, visibleIds: all, activityId: 'd', targetIndex: 0, now: NOW });
const apply = (list: Activity[], changes: Activity[]) => list.map(a => changes.find(c => c.id === a.id) ?? a);
const after = apply(base, moved);
check('moure una columna al principi', ids(sortActivityColumns(after)) === 'd,a,b,c');
check('les activitats mogudes duen updatedAt nou (perquè se sincronitzin)', moved.every(a => a.updatedAt === NOW));
check("s'activa l'ordre manual", hasManualOrder(after) && !hasManualOrder(base));

// Deixar-la anar al mateix lloc no desa res
check('deixar-la al mateix lloc no canvia res',
  moveActivityColumn({ activities: base, visibleIds: all, activityId: 'b', targetIndex: 1, now: NOW }).length === 0);

// Moure només entre les visibles: 'b' i 'd' visibles (filtre), 'a' i 'c' amagades
const filtered = moveActivityColumn({ activities: base, visibleIds: ['b', 'd'], activityId: 'd', targetIndex: 0, now: NOW });
check('amb filtre, les columnes amagades es queden al seu lloc',
  ids(sortActivityColumns(apply(base, filtered))) === 'a,d,c,b');

// Una activitat nova (sense posició) va al final
const withNew = [...after, act('e', 'A5', '2026-09-01')];
check('una activitat creada després va al final', ids(sortActivityColumns(withNew)) === 'd,a,b,c,e');

// Moure la nova la integra a l'ordre manual
const movedNew = moveActivityColumn({ activities: withNew, visibleIds: ids(sortActivityColumns(withNew)).split(','), activityId: 'e', targetIndex: 1, now: NOW });
check("moure'n una de nova també funciona", ids(sortActivityColumns(apply(withNew, movedNew))) === 'd,e,a,b,c');

// Les esborrades no compten
const withDeleted = [...base, act('z', 'A9', '2026-01-01', { isDeleted: true })];
const md = moveActivityColumn({ activities: withDeleted, visibleIds: all, activityId: 'a', targetIndex: 3, now: NOW });
check('les activitats esborrades no es toquen', !md.some(a => a.id === 'z') && ids(sortActivityColumns(apply(base, md))) === 'b,c,d,a');

// Tornar a l'ordre per data
const cleared = clearActivityOrder(after, NOW);
const back = apply(after, cleared);
check("tornar a l'ordre per data treu la posició de totes", !hasManualOrder(back) && ids(sortActivityColumns(back)) === 'a,b,c,d');
check("tornar a l'ordre per data marca les activitats com a modificades", cleared.length === 4 && cleared.every(a => a.updatedAt === NOW && !('position' in a)));

// Copiar a una altra classe no s'emporta l'ordre manual de l'origen
const g = (id: string) => ({ id, name: id, academicYear: '2026-2027', createdAt: '', updatedAt: '' } as Group);
let n = 0;
const plan = planActivityCopy({ sourceGroup: g('G'), sourceActivities: after, selectedIds: ['d'], targetGroup: g('H'), targetActivities: [], now: NOW, newId: () => `n${++n}` });
check("copiar activitats no s'emporta l'ordre de l'origen", plan.toCreate.length === 1 && plan.toCreate[0].position === undefined);
