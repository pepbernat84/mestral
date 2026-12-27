/**
 * tests/activity-areas.test.ts
 * Activitats que compten a més d'una àrea (p. ex. un projecte de Català i Mates).
 */
import { check } from './helpers';
import { GroupScorer } from '../src/services/calculations/group-scoring';
import { activityAreas, areaWeight, isInAnyArea, withAreas } from '../src/services/calculations/activity-areas';
import { Activity, GradeValue } from '../src/types/models';

const act = (id: string, extra: Partial<Activity>): Activity => ({
  id, groupId: 'g', title: id, date: '2026-10-01', term: 'T1', weight: 1,
  evaluationType: 'NUMERIC', config: { numericConfig: { minScore: 0, maxScore: 10, step: 0.25 } },
  createdAt: '', updatedAt: '', ...extra,
} as Activity);

const dictat   = act('dictat',   { subject: 'CATALA' });
const problemes = act('problemes', { subject: 'MATES' });
const projecte = act('projecte', { subject: 'CATALA', subjects: ['CATALA', 'MATES'] as any, weight: 1, subjectWeights: { CATALA: 2 } });
const activities = [dictat, problemes, projecte];

const notes: Record<string, number> = { dictat: 4, problemes: 8, projecte: 10 };
const scorer = new GroupScorer({
  adjusted: {},
  activities,
  resolveGradeValue: (_s, a) => (a in notes ? ({ type: 'NUMERIC', score: notes[a] } as GradeValue) : null),
});

check("una activitat d'una sola àrea segueix com abans", activityAreas(dictat).join() === 'CATALA');
check('un projecte de dues àrees hi és a totes dues', activityAreas(projecte).join() === 'CATALA,MATES');
check('activitat antiga sense àrea → ALTRES', activityAreas(act('x', {})).join() === 'ALTRES');
check('pes propi per àrea i, si no n\'hi ha, el general',
  areaWeight(projecte, 'CATALA') === 2 && areaWeight(projecte, 'MATES') === 1);

// Català: dictat 4 (pes 1) + projecte 10 (pes 2) → (4 + 20) / 3 = 8
const cat = scorer.areaScore('s', activities, 'CATALA');
check('Català compta el projecte amb el seu pes (2)', cat !== null && Math.abs(cat.score - 8) < 1e-9);
// Mates: problemes 8 (pes 1) + projecte 10 (pes 1) → 9
const mat = scorer.areaScore('s', activities, 'MATES');
check('Matemàtiques compta el projecte amb el pes general (1)', mat !== null && Math.abs(mat.score - 9) < 1e-9);
// Mitjana de les dues àrees: (8 + 9) / 2 = 8,5
const both = scorer.combinedAreasScore('s', activities, ['CATALA', 'MATES']);
check('la mitjana de dues àrees és la mitjana de les dues notes', both !== null && Math.abs(both.score - 8.5) < 1e-9);
// Global: cada activitat una vegada, pes general → (4 + 8 + 10) / 3
const global = scorer.finalScore('s', activities);
check('a la mitjana global el projecte compta una sola vegada', global !== null && Math.abs(global.score - 22 / 3) < 1e-9);

check('filtre de dues àrees inclou el projecte una vegada',
  activities.filter(a => isInAnyArea(a, ['CATALA', 'MATES'])).length === 3 &&
  activities.filter(a => isInAnyArea(a, ['MATES'])).map(a => a.id).join() === 'problemes,projecte');
check('una àrea sense notes no afecta la mitjana conjunta',
  scorer.combinedAreasScore('s', activities, ['CATALA', 'ANGLES'])?.score === cat?.score);

const saved = withAreas({ ...problemes }, ['MATES', 'CATALA'], { MATES: 1, CATALA: 3 });
check('en desar, subject = primera àrea (compatibilitat amb versions antigues)',
  saved.subject === 'MATES' && saved.subjects?.join() === 'MATES,CATALA' && saved.subjectWeights?.CATALA === 3 && saved.subjectWeights?.MATES === undefined);
const single = withAreas({ ...projecte }, ['MATES'], {});
check('tornar a una sola àrea esborra les dades de diverses àrees',
  single.subject === 'MATES' && single.subjects === undefined && single.subjectWeights === undefined);
