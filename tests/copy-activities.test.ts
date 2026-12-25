/**
 * tests/copy-activities.test.ts
 * Copiar activitats d'una classe a una altra (5è A → 5è B).
 */
import { check } from './helpers';
import { planActivityCopy, planMultiClassCopy, remapFormula, isLikelyDuplicate } from '../src/services/activities/copy-activities';
import { Activity, Group } from '../src/types/models';

const g = (id: string, extra: Partial<Group> = {}): Group => ({ id, name: id, academicYear: '2026-2027', updatedAt: '', createdAt: '', ...extra } as Group);
const act = (id: string, code: string, extra: Partial<Activity> = {}): Activity => ({
  id, groupId: 'A', code, title: id, date: '2026-10-01', term: 'T1', weight: 1, subject: 'MATES',
  evaluationType: 'NUMERIC', createdAt: '', updatedAt: '', ...extra,
} as Activity);

const sourceGroup = g('A', { customSubjects: [{ code: 'CUSTOM_ROBOT', label: 'Robòtica', shortLabel: 'Robòtica', icon: 'folder', color: '' }] });
const targetGroup = g('B');
const source = [
  act('control', 'A1'),
  act('dictat', 'A2', { subject: 'CATALA' }),
  act('mitjana', 'A3', { evaluationType: 'CALCULATED', weight: 0, config: { calculatedConfig: { formula: 'MITJANA(A1, [a2])' } } }),
  act('robot', 'A4', { subject: 'CUSTOM_ROBOT' as any }),
  act('assistencia', 'A5', { evaluationType: 'ATTENDANCE' }),
];
const target = [act('ja-hi-era', 'A1', { groupId: 'B' }), act('altra', 'A2', { groupId: 'B' })];
let n = 0;
const plan = planActivityCopy({
  sourceGroup, sourceActivities: source, selectedIds: ['mitjana', 'robot', 'assistencia'],
  targetGroup, targetActivities: target, now: '2026-10-05T00:00:00Z', newId: () => `new${++n}`,
});

const titles = plan.toCreate.map(a => a.title);
check("una nota combinada s'emporta les activitats que fa servir", titles.includes('control') && titles.includes('dictat'));
check("s'avisa de les activitats afegides per dependència", plan.addedDependencies.sort().join() === 'control,dictat');
check("l'assistència no es copia", !titles.includes('assistencia'));
check('els codis nous continuen els de la classe destí, en ordre',
  plan.toCreate.map(a => `${a.title}:${a.code}`).join() === 'control:A3,dictat:A4,mitjana:A5,robot:A6');
check('la fórmula es reescriu amb els codis nous (també [a2] en minúscula)',
  plan.toCreate.find(a => a.title === 'mitjana')?.config?.calculatedConfig?.formula === 'MITJANA(A3, [A4])');
check('ids i classe nous; cap nota ni autor copiat',
  plan.toCreate.every(a => a.groupId === 'B' && a.id.startsWith('new') && a.updatedBy === undefined));
check("l'origen no es modifica", source[2].config?.calculatedConfig?.formula === 'MITJANA(A1, [a2])' && source[0].groupId === 'A');
check('les matèries personalitzades que falten es proposen per afegir',
  plan.subjectsToAdd.map(s => s.code).join() === 'CUSTOM_ROBOT');
check("remapFormula no toca funcions ni codis que no s'han copiat", remapFormula('MAX(A1, A9) * 2', new Map([['A1', 'A7']])) === 'MAX(A7, A9) * 2');
check('detecta duplicats pel títol i el trimestre',
  isLikelyDuplicate(act(' Ja-Hi-Era ', 'A9'), target) && !isLikelyDuplicate(act('ja-hi-era', 'A9', { term: 'T2' }), target));

// Si la classe destí ja té l'activitat que fa servir una nota combinada, la
// fórmula apunta a la que ja hi ha en lloc de copiar-la i duplicar-la.
{
  const src = [
    act('control', 'A1', { title: 'Control fraccions' }),
    act('dictat', 'A2', { title: 'Dictat' }),
    act('mitjana', 'A3', { title: 'Mitjana', evaluationType: 'CALCULATED', weight: 0, config: { calculatedConfig: { formula: 'MITJANA(A1, [a2])' } } }),
  ];
  const dst = [
    act('altra', 'A1', { groupId: 'B', title: 'Altra cosa' }),
    act('control-b', 'A2', { groupId: 'B', title: ' control FRACCIONS ' }),
  ];
  let m = 0;
  const p = planActivityCopy({
    sourceGroup: g('A'), sourceActivities: src, selectedIds: ['mitjana'],
    targetGroup, targetActivities: dst, now: '2026-10-05T00:00:00Z', newId: () => `n${++m}`,
  });
  const t = p.toCreate.map(a => a.title);
  check("una dependència que ja existeix al destí no es torna a copiar", !t.includes('Control fraccions') && t.includes('Dictat') && t.includes('Mitjana'));
  check("la fórmula apunta a l'activitat que ja hi era i a la còpia nova",
    p.toCreate.find(a => a.title === 'Mitjana')?.config?.calculatedConfig?.formula === 'MITJANA(A2, [A3])');
  check("s'informa de les activitats enllaçades i de les afegides",
    p.linkedToExisting.map(l => `${l.title}:${l.code}`).join() === ' control FRACCIONS :A2' && p.addedDependencies.join() === 'Dictat');

  // Si el docent la tria explícitament, sí que es copia (és la seva decisió)
  const p2 = planActivityCopy({
    sourceGroup: g('A'), sourceActivities: src, selectedIds: ['mitjana', 'control'],
    targetGroup, targetActivities: dst, now: '2026-10-05T00:00:00Z', newId: () => `n${++m}`,
  });
  check("si el docent la marca, es copia i la fórmula fa servir la còpia",
    p2.toCreate.some(a => a.title === 'Control fraccions') && p2.linkedToExisting.length === 0 &&
    p2.toCreate.find(a => a.title === 'Mitjana')?.config?.calculatedConfig?.formula === 'MITJANA(A3, [A4])');

  // Un altre trimestre no és la mateixa activitat
  const p3 = planActivityCopy({
    sourceGroup: g('A'), sourceActivities: src, selectedIds: ['mitjana'],
    targetGroup, targetActivities: [act('control-b', 'A1', { groupId: 'B', title: 'Control fraccions', term: 'T2' })],
    now: '2026-10-05T00:00:00Z', newId: () => `n${++m}`,
  });
  check("una activitat amb el mateix nom però d'un altre trimestre no s'enllaça",
    p3.linkedToExisting.length === 0 && p3.toCreate.some(a => a.title === 'Control fraccions'));
}

// Diverses classes alhora
{
  let k = 0;
  const C = g('C');
  const plans = planMultiClassCopy({
    sourceGroup, sourceActivities: source, selectedIds: ['control', 'dictat'],
    targets: [
      { group: targetGroup, activities: [] },
      { group: C, activities: [act('ja', 'A1', { groupId: 'C', title: 'control' })] },
    ],
    skipDuplicates: true, now: '2026-10-05T00:00:00Z', newId: () => `m${++k}`,
  });
  check('a diverses classes: un pla per classe', plans.length === 2 && plans[0].plan.toCreate.length === 2);
  check('a la classe que ja la té, se salta i es diu', plans[1].plan.toCreate.length === 1 && plans[1].skipped.join() === 'control' && plans[1].plan.toCreate[0].groupId === 'C');
  check('ids diferents a cada classe', new Set(plans.flatMap((p: any) => p.plan.toCreate.map((a: any) => a.id))).size === 3);
  const all = planMultiClassCopy({
    sourceGroup, sourceActivities: source, selectedIds: ['control'],
    targets: [{ group: C, activities: [act('ja', 'A1', { groupId: 'C', title: 'control' })] }],
    skipDuplicates: false, now: '2026-10-05T00:00:00Z', newId: () => `z${++k}`,
  });
  check('sense saltar duplicades, es copia igualment', all[0].plan.toCreate.length === 1 && all[0].skipped.length === 0);
}

// Categories (exàmens, treballs…): la referència és de cada classe
{
  const cat = (id: string, name: string, area = 'MATES') => ({ id, name, percent: 50, area });
  const from = { ...sourceGroup, gradeCategories: [cat('c1', 'Exàmens'), cat('c2', 'Treballs')] } as any;
  const src = [act('e', 'A1', { categoryByArea: { MATES: 'c1' } }), act('t', 'A2', { categoryByArea: { MATES: 'c2' } }), act('x', 'A3')];
  const plan = (target: any) => { let k = 0; return planActivityCopy({ sourceGroup: from, sourceActivities: src, selectedIds: ['e', 't', 'x'], targetGroup: target, targetActivities: [], now: '2026-10-05T00:00:00Z', newId: () => `c${++k}` }).toCreate; };
  const byName = plan({ ...targetGroup, gradeCategories: [cat('z9', ' exàmens '), cat('z8', 'Actitud')] });
  check('la categoria passa a la del mateix nom i àrea de l\'altra classe', byName[0].categoryByArea?.MATES === 'z9');
  check('…i si no n\'hi ha cap d\'igual, queda sense (abans hi arribava la referència de l\'altra classe)', byName[1].categoryByArea === undefined && byName[2].categoryByArea === undefined);
  check('a una classe sense categories, cap', plan(targetGroup).every(a => a.categoryByArea === undefined));
  check('amb les mateixes categories (estructura compartida), les mateixes', plan({ ...targetGroup, gradeCategories: from.gradeCategories }).map(a => a.categoryByArea?.MATES).join() === 'c1,c2,');
}
