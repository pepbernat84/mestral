/**
 * tests/grade-categories.test.ts — nota per categories amb percentatge, per àrea.
 */
import { check } from './helpers';
import { activeCategories, areasWithCategories, categoriesForArea, combineByCategory, describeBreakdown, percentTotal } from '../src/services/calculations/grade-categories';
import { GroupScorer } from '../src/services/calculations/group-scoring';
import { npValue, exemptValue } from '../src/services/grades/grade-marks';
import { buildGridCsv } from '../src/services/export/grid-export';

const meta = { createdAt: '', updatedAt: '', isDeleted: false };
// Matemàtiques: exàmens 60 / treballs 30 / actitud 10 · Educació Física: pràctica 70 / teoria 30
const CATS = [
  { id: 'm-ex', name: 'Exàmens', percent: 60, area: 'MATES' },
  { id: 'm-tr', name: 'Treballs', percent: 30, area: 'MATES' },
  { id: 'm-ac', name: 'Actitud', percent: 10, area: 'MATES' },
  { id: 'ef-pr', name: 'Pràctica', percent: 70, area: 'EF' },
  { id: 'ef-te', name: 'Teoria', percent: 30, area: 'EF' },
];
const act = (id: string, subject: string, categoryByArea?: Record<string, string>, weight = 1, extra: object = {}) =>
  ({ id, groupId: 'g', code: id.toUpperCase(), title: id, date: '', term: 'T1', weight, subject, evaluationType: 'NUMERIC', categoryByArea, ...meta, ...extra }) as any;
const scorerFor = (acts: any[], values: Record<string, number | any>, categories: any = CATS) => new GroupScorer({
  adjusted: {},
  group: { id: 'g', name: '5è', academicYear: '2026-2027', gradeCategories: categories, ...meta } as any,
  activities: acts,
  resolveGradeValue: (_s, a) => { const v = values[a]; return v === undefined ? undefined : typeof v === 'number' ? { type: 'NUMERIC', score: v } : v; },
});
const near = (a: number | null | undefined, b: number) => a !== null && a !== undefined && Math.abs(a - b) < 1e-9;

// --- una àrea amb categories
{
  const acts = [act('e1', 'MATES', { MATES: 'm-ex' }), act('e2', 'MATES', { MATES: 'm-ex' }, 2), act('t1', 'MATES', { MATES: 'm-tr' }), act('a1', 'MATES', { MATES: 'm-ac' })];
  const s = scorerFor(acts, { e1: 6, e2: 9, t1: 7, a1: 10 });
  // exàmens (6 + 9·2)/3 = 8 · treballs 7 · actitud 10 → 0,6·8 + 0,3·7 + 0,1·10 = 7,9
  check('nota de l\'àrea = suma de cada categoria pel seu percentatge, amb el pes de cada activitat dins la categoria', near(s.areaScore('s', acts, 'MATES')?.score, 7.9), String(s.areaScore('s', acts, 'MATES')?.score));
  const b = s.categoryBreakdown('s', acts, 'MATES')!;
  check('el desglossament dona la nota de cada categoria', near(b.parts[0].score, 8) && near(b.parts[1].score, 7) && near(b.parts[2].score, 10) && b.missing.length === 0 && b.uncategorized === 0);
}
{
  const acts = [act('e1', 'MATES', { MATES: 'm-ex' }), act('t1', 'MATES', { MATES: 'm-tr' }), act('a1', 'MATES', { MATES: 'm-ac' })];
  const b = scorerFor(acts, { e1: 8, t1: 5 }).categoryBreakdown('s', acts, 'MATES')!;
  check('una categoria encara sense notes: el seu percentatge es reparteix entre la resta', near(b.score, 7) && b.missing.map(m => m.id).join() === 'm-ac' && Math.abs(b.parts[0].effectivePercent - 6000 / 90) < 1e-9 && b.parts[2].effectivePercent === 0);
  check('...i ho diu', describeBreakdown(b, n => String(n)).includes('Encara no hi ha notes de Actitud'));
}
{
  // Sense categoria, amb una categoria d'una ALTRA àrea, o amb una que ja no existeix: no compta
  const acts = [act('e1', 'MATES', { MATES: 'm-ex' }), act('x1', 'MATES'), act('x2', 'MATES', { MATES: 'ef-pr' }), act('x3', 'MATES', { MATES: 'esborrada' })];
  const b = scorerFor(acts, { e1: 8, x1: 2, x2: 3, x3: 1 }).categoryBreakdown('s', acts, 'MATES')!;
  check('una activitat sense categoria de l\'àrea no compta, i es compta per avisar-ne', near(b.score, 8) && b.uncategorized === 3);
}
{
  const acts = [act('e1', 'MATES', { MATES: 'm-ex' }), act('e2', 'MATES', { MATES: 'm-ex' }), act('c1', 'MATES', { MATES: 'm-ex' }, 0)];
  check('NP compta 0 dins la seva categoria; Exempt no hi compta',
    near(scorerFor(acts, { e1: 8, e2: npValue() }).areaScore('s', acts, 'MATES')?.score, 4) && near(scorerFor(acts, { e1: 8, e2: exemptValue() }).areaScore('s', acts, 'MATES')?.score, 8));
  check('una activitat amb pes 0 (columna auxiliar) no hi compta', near(scorerFor(acts, { e1: 8, e2: 6, c1: 0 }).areaScore('s', acts, 'MATES')?.score, 7));
}

// --- cada àrea amb les seves
{
  const acts = [
    act('m1', 'MATES', { MATES: 'm-ex' }), act('m2', 'MATES', { MATES: 'm-tr' }),
    act('f1', 'EF', { EF: 'ef-pr' }), act('f2', 'EF', { EF: 'ef-te' }),
    act('c1', 'CATALA'), act('c2', 'CATALA', undefined, 3),
  ];
  const s = scorerFor(acts, { m1: 10, m2: 5, f1: 9, f2: 4, c1: 4, c2: 8 });
  const mates = (10 * 60 + 5 * 30) / 90, ef = 9 * 0.7 + 4 * 0.3, catala = (4 + 8 * 3) / 4;
  check('cada àrea fa servir els seus percentatges', near(s.areaScore('s', acts, 'MATES')?.score, mates) && near(s.areaScore('s', acts, 'EF')?.score, ef));
  check('una àrea sense categories calcula com sempre (mitjana ponderada)', near(s.areaScore('s', acts, 'CATALA')?.score, catala) && s.categoryBreakdown('s', acts, 'CATALA') === null);
  check('la nota global, amb categories, és la mitjana de les notes de cada àrea', near(s.finalScore('s', acts)?.score, (mates + ef + catala) / 3), String(s.finalScore('s', acts)?.score));
}
{
  // Un projecte que compta a Matemàtiques (com a treball) i a Educació Física (com a pràctica)
  const acts = [act('p1', 'MATES', { MATES: 'm-tr', EF: 'ef-pr' }, 1, { subjects: ['MATES', 'EF'] }), act('m1', 'MATES', { MATES: 'm-ex' }), act('f2', 'EF', { EF: 'ef-te' })];
  const s = scorerFor(acts, { p1: 8, m1: 6, f2: 5 });
  check('una activitat de dues àrees té una categoria a cada una',
    near(s.areaScore('s', acts, 'MATES')?.score, (6 * 60 + 8 * 30) / 90) && near(s.areaScore('s', acts, 'EF')?.score, 8 * 0.7 + 5 * 0.3));
}

// --- sense categories, la nota és la de sempre
{
  const acts = [act('e1', 'MATES', { MATES: 'm-ex' }), act('t1', 'CATALA', undefined, 3)];
  const s = scorerFor(acts, { e1: 4, t1: 8 }, null);
  check('una classe sense categories calcula com sempre (mitjana ponderada global)', near(s.finalScore('s', acts)?.score, 7) && !s.usesCategories() && s.categoryBreakdown('s', acts, 'MATES') === null);
}
check('sense cap nota, no hi ha nota', scorerFor([act('e1', 'MATES', { MATES: 'm-ex' })], {}).finalScore('s', [act('e1', 'MATES', { MATES: 'm-ex' })]) === null);

// --- dades estranyes (p. ex. d'un fitxer de Drive manipulat) no trenquen res
check('categories invàlides, repetides o sense àrea s\'ignoren', activeCategories({ gradeCategories: [
  { id: 'a', name: 'A', percent: 50, area: 'MATES' }, { id: 'a', name: 'Repetida', percent: 20, area: 'MATES' }, { id: '', name: 'Sense id', percent: 10, area: 'MATES' },
  { id: 'b', name: 'Zero', percent: 0, area: 'MATES' }, { id: 'c', name: '', percent: '30' as any, area: 'MATES' }, { id: 'd', name: 'Sense àrea', percent: 20 }, null as any,
] } as any).map(c => `${c.id}:${c.name}:${c.percent}`).join() === 'a:A:50,c:Sense nom:30');
check('una classe sense el camp no en té', activeCategories({} as any).length === 0 && activeCategories(null).length === 0);
check('suma de percentatges per àrea i àrees amb categories', percentTotal(categoriesForArea(CATS, 'MATES')) === 100 && percentTotal(categoriesForArea(CATS, 'EF')) === 100 && areasWithCategories(CATS).join() === 'MATES,EF');
check('combinar una llista buida dona null', combineByCategory(categoriesForArea(CATS, 'MATES'), []).score === null);

// --- exportació: una columna per categoria (mirant una àrea)
{
  const acts = [act('e1', 'MATES', { MATES: 'm-ex' }), act('t1', 'MATES', { MATES: 'm-tr' }), act('a1', 'MATES', { MATES: 'm-ac' })];
  const s = scorerFor(acts, { e1: 8, t1: 5 });
  const csv = buildGridCsv({
    students: [{ id: 's', groupId: 'g', name: 'A', firstSurname: 'B', fullName: 'B, A', ...meta } as any],
    activities: acts, scorer: s, resolveGradeValue: () => undefined, codeOf: a => a.code, areas: [], withLevels: false,
    finalScore: id => s.areaScore(id, acts, 'MATES'), categories: categoriesForArea(CATS, 'MATES'), categoryBreakdown: id => s.categoryBreakdown(id, acts, 'MATES'),
  });
  const [header, row] = csv.replace(/^﻿/, '').split('\r\n');
  check('l\'exportació porta una columna per categoria de l\'àrea i la nota per categories',
    header.includes('Exàmens (60 %);Treballs (30 %);Actitud (10 %);Nota final') && row.endsWith(';8;5;;7'), `${header} | ${row}`);
}

// --- explicació de la nota final (panell «D'on surt la nota»)
{
  const acts = [
    act('e1', 'MATES', { MATES: 'm-ex' }), act('e2', 'MATES', { MATES: 'm-ex' }, 2), act('t1', 'MATES', { MATES: 'm-tr' }),
    act('a1', 'MATES', { MATES: 'm-ac' }), act('x1', 'MATES'), act('f1', 'EF', { EF: 'ef-pr' }), act('f2', 'EF', { EF: 'ef-te' }),
  ];
  const s = scorerFor(acts, { e1: 6, e2: npValue(), t1: 7, a1: exemptValue(), x1: 4, f1: 9, f2: 5 });
  const one = s.explain('s', acts, ['MATES']);
  check('explicació d\'una àrea amb categories: mateixa nota que la graella',
    one.kind === 'categories' && near(one.score, s.areaScore('s', acts, 'MATES')!.score));
  if (one.kind === 'categories') {
    const ex = one.categories.find(c => c.category.id === 'm-ex')!;
    check('...amb cada activitat i com hi compta (NP, exempt, sense categoria)',
      ex.activities.map(r => r.status).join() === 'counts,np'
      && one.categories.find(c => c.category.id === 'm-ac')!.activities[0].status === 'exempt'
      && one.uncategorized.length === 1 && one.uncategorized[0].status === 'uncategorized');
  }
  const all = s.explain('s', acts, []);
  check('explicació global d\'una classe amb categories: mitjana de les àrees, com la graella',
    all.kind === 'areas' && all.areas.length === 2 && near(all.score, s.finalScore('s', acts)!.score));
}
{
  const acts = [act('n1', 'MATES', undefined, 2), act('n2', 'MATES'), act('n3', 'MATES', undefined, 0), act('n4', 'MATES')];
  const s = scorerFor(acts, { n1: 8, n2: 5, n3: 10 }, []);
  const e = s.explain('s', acts, []);
  check('explicació sense categories: mitjana ponderada i activitats sense nota o amb pes 0',
    e.kind === 'weighted' && near(e.score, 7) && e.activities.map(r => r.status).join() === 'counts,counts,zero-weight,ungraded');
}

// --- proposta de categoria per a les activitats que ja hi havia
import { suggestCategory } from '../src/services/calculations/grade-categories';
{
  const mates = categoriesForArea(CATS as any, 'MATES');
  const cat = (title: string) => suggestCategory({ title, evaluationType: 'NUMERIC' } as any, mates)?.name ?? '-';
  check('es proposa la categoria pel títol de l\'activitat',
    cat('Control de fraccions') === 'Exàmens' && cat('Examen tema 3') === 'Exàmens' && cat('Projecte de l\'hort') === 'Treballs'
    && cat('Problemes de geometria') === 'Treballs' && cat('Participació a classe') === 'Actitud',
    ['Control de fraccions', 'Examen tema 3', 'Projecte de l\'hort', 'Problemes de geometria', 'Participació a classe'].map(cat).join());
  check('sense coincidència clara, no s\'endevina', cat('Sortida al museu') === '-');
  check('amb una sola categoria a l\'àrea, aquesta', suggestCategory({ title: 'Qualsevol cosa' } as any, [mates[0]])?.id === 'm-ex');
  check('el nom de la categoria al títol mana («Lectura»)',
    suggestCategory({ title: 'Lectura en veu alta' } as any, [{ id: 'l', name: 'Lectura', percent: 50, area: 'X' }, { id: 'e', name: 'Exàmens', percent: 50, area: 'X' }])?.id === 'l');
}
