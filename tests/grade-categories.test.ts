/**
 * tests/grade-categories.test.ts — nota final per categories amb percentatge.
 */
import { check } from './helpers';
import { activeCategories, combineByCategory, describeBreakdown, percentTotal } from '../src/services/calculations/grade-categories';
import { GroupScorer } from '../src/services/calculations/group-scoring';
import { npValue, exemptValue } from '../src/services/grades/grade-marks';

const meta = { createdAt: '', updatedAt: '', isDeleted: false };
const CATS = [{ id: 'ex', name: 'Exàmens', percent: 60 }, { id: 'tr', name: 'Treballs', percent: 30 }, { id: 'ac', name: 'Actitud', percent: 10 }];
const act = (id: string, category: string | undefined, weight = 1, subject = 'MATES') =>
  ({ id, groupId: 'g', code: id.toUpperCase(), title: id, date: '', term: 'T1', weight, subject, evaluationType: 'NUMERIC', category, ...meta }) as any;
const scorerFor = (acts: any[], values: Record<string, number | any>, categories: any = CATS) => new GroupScorer({
  group: { id: 'g', name: '5è', academicYear: '2026-2027', gradeCategories: categories, ...meta } as any,
  activities: acts,
  resolveGradeValue: (s, a) => { const v = values[a]; return v === undefined ? undefined : typeof v === 'number' ? { type: 'NUMERIC', score: v } : v; },
});
const near = (a: number | null | undefined, b: number) => a !== null && a !== undefined && Math.abs(a - b) < 1e-9;

// --- el càlcul
{
  const acts = [act('e1', 'ex'), act('e2', 'ex', 2), act('t1', 'tr'), act('a1', 'ac')];
  const s = scorerFor(acts, { e1: 6, e2: 9, t1: 7, a1: 10 });
  // exàmens: (6 + 9·2)/3 = 8 · treballs 7 · actitud 10 → 0,6·8 + 0,3·7 + 0,1·10 = 7,9
  check('nota final = suma de cada categoria pel seu percentatge, amb el pes de cada activitat dins la categoria', near(s.finalScore('s', acts)?.score, 7.9), String(s.finalScore('s', acts)?.score));
  const b = s.categoryBreakdown('s', acts)!;
  check('el desglossament dona la nota de cada categoria', near(b.parts[0].score, 8) && near(b.parts[1].score, 7) && near(b.parts[2].score, 10) && b.missing.length === 0 && b.uncategorized === 0);
}
{
  const acts = [act('e1', 'ex'), act('t1', 'tr'), act('a1', 'ac')];
  const s = scorerFor(acts, { e1: 8, t1: 5 });
  // sense actitud: 60 i 30 es reparteixen el 100 → (0,6·8 + 0,3·5)/0,9 = 7
  const b = s.categoryBreakdown('s', acts)!;
  check('una categoria encara sense notes: el seu percentatge es reparteix entre la resta', near(b.score, 7) && b.missing.map(m => m.id).join() === 'ac' && Math.abs(b.parts[0].effectivePercent - 6000 / 90) < 1e-9 && b.parts[2].effectivePercent === 0);
  check('...i ho diu', describeBreakdown(b, n => String(n)).includes('Encara no hi ha notes de Actitud'));
}
{
  const acts = [act('e1', 'ex'), act('x1', undefined), act('x2', 'esborrada')];
  const s = scorerFor(acts, { e1: 8, x1: 2, x2: 3 });
  const b = s.categoryBreakdown('s', acts)!;
  check('una activitat sense categoria (o amb una que ja no hi és) no compta, i es compta per avisar-ne', near(b.score, 8) && b.uncategorized === 2);
}
{
  const acts = [act('e1', 'ex'), act('e2', 'ex'), act('c1', 'ex', 0)];
  check('NP compta 0 dins la seva categoria; Exempt no hi compta', near(scorerFor(acts, { e1: 8, e2: npValue() }).finalScore('s', acts)?.score, 4) && near(scorerFor(acts, { e1: 8, e2: exemptValue() }).finalScore('s', acts)?.score, 8));
  check('una activitat amb pes 0 (columna auxiliar) no hi compta', near(scorerFor(acts, { e1: 8, e2: 6, c1: 0 }).finalScore('s', acts)?.score, 7));
}
{
  const acts = [act('e1', 'ex')];
  check('sense cap nota, no hi ha nota final', scorerFor(acts, {}).finalScore('s', acts) === null);
}

// --- per àrea: les mateixes categories amb les activitats de l'àrea
{
  const acts = [act('m1', 'ex', 1, 'MATES'), act('m2', 'tr', 1, 'MATES'), act('c1', 'ex', 1, 'CATALA')];
  const s = scorerFor(acts, { m1: 10, m2: 5, c1: 2 });
  check('la nota d\'una àrea també va per categories', near(s.areaScore('s', acts, 'MATES')?.score, (10 * 60 + 5 * 30) / 90) && near(s.areaScore('s', acts, 'CATALA')?.score, 2));
}

// --- sense categories, la nota és la de sempre
{
  const acts = [act('e1', 'ex'), act('t1', 'tr', 3)];
  const s = scorerFor(acts, { e1: 4, t1: 8 }, null);
  check('una classe sense categories calcula com sempre (mitjana ponderada)', near(s.finalScore('s', acts)?.score, 7) && !s.usesCategories() && s.categoryBreakdown('s', acts) === null);
}

// --- dades estranyes (p. ex. d'un fitxer de Drive manipulat) no trenquen res
check('categories invàlides o repetides s\'ignoren', activeCategories({ gradeCategories: [
  { id: 'a', name: 'A', percent: 50 }, { id: 'a', name: 'Repetida', percent: 20 }, { id: '', name: 'Sense id', percent: 10 },
  { id: 'b', name: 'Zero', percent: 0 }, { id: 'c', name: '', percent: '30' as any }, null as any,
] } as any).map(c => `${c.id}:${c.name}:${c.percent}`).join() === 'a:A:50,c:Sense nom:30');
check('una classe sense el camp no en té', activeCategories({} as any).length === 0 && activeCategories(null).length === 0);
check('suma de percentatges', percentTotal(CATS) === 100);
check('combinar una llista buida dona null', combineByCategory(CATS, []).score === null);

// --- exportació: una columna per categoria
import { buildGridCsv } from '../src/services/export/grid-export';
{
  const acts = [act('e1', 'ex'), act('t1', 'tr'), act('a1', 'ac')];
  const s = scorerFor(acts, { e1: 8, t1: 5 });
  const csv = buildGridCsv({
    students: [{ id: 's', groupId: 'g', name: 'A', firstSurname: 'B', fullName: 'B, A', ...meta } as any],
    activities: acts, scorer: s, resolveGradeValue: () => undefined, codeOf: a => a.code, areas: [], withLevels: false,
    finalScore: id => s.finalScore(id, acts), categories: CATS, categoryBreakdown: id => s.categoryBreakdown(id, acts),
  });
  const [header, row] = csv.replace(/^﻿/, '').split('\r\n');
  check('l\'exportació porta una columna per categoria i la nota final per categories',
    header.includes('Exàmens (60 %);Treballs (30 %);Actitud (10 %);Nota final') && row.endsWith(';8;5;;7'), `${header} | ${row}`);
}
