/**
 * tests/grade-marks.test.ts — «NP» (no presentat) i «Exempt» a les cel·les.
 */
import { check } from './helpers';
import { exemptValue, gradeMark, markLabel, npValue, parseMarkInput } from '../src/services/grades/grade-marks';
import { normalizeGradeScore, qualitativeLevelScore } from '../src/services/calculations/grade-normalization';
import { GroupScorer } from '../src/services/calculations/group-scoring';
import { validateSyncPayload } from '../src/services/backup/backup-schema';
import { buildGridCsv } from '../src/services/export/grid-export';
import { DEFAULT_QUALITATIVE_LEVELS } from '../src/types/models';

// --- què ha escrit el docent
check('«NP», «np» i «N.P.» són no presentat', ['NP', 'np', ' N.P. '].every(t => parseMarkInput(t) === 'NP'));
check('«EX», «exempt», «Exempta» i «exempció» són exempt', ['EX', 'exempt', 'Exempta', 'exempció'].every(t => parseMarkInput(t) === 'EXEMPT'));
check('una nota o un altre text no són cap marca', ['8,5', '0', 'N', 'E', 'AE', ''].every(t => parseMarkInput(t) === null));

// --- com compten
check('NP compta com un 0, sigui quina sigui l\'escala', normalizeGradeScore(npValue(), { config: { numericConfig: { minScore: 0, maxScore: 20, step: 1 } } } as any) === 0);
check('Exempt no compta', normalizeGradeScore(exemptValue()) === null);
check('es reconeixen les marques (i no en una nota normal)', gradeMark(npValue()) === 'NP' && gradeMark(exemptValue()) === 'EXEMPT'
  && gradeMark({ type: 'NUMERIC', score: 0 }) === null && gradeMark({ type: 'QUALITATIVE', level: 'NA' }) === null && markLabel('EXEMPT') === 'Exempt');

// --- una versió anterior de Mestral, que no coneix les marques, compta el mateix
check('versió anterior: NP és un 0 numèric', npValue().type === 'NUMERIC' && npValue().score === 0);
check('versió anterior: el nivell d\'Exempt no té valor i no compta', qualitativeLevelScore(exemptValue().level, DEFAULT_QUALITATIVE_LEVELS) === null);

// --- i el fitxer de Drive continua sent vàlid, amb les marques intactes
{
  const T0 = '2026-12-01T10:00:00.000Z';
  const meta = { createdAt: T0, updatedAt: T0, isDeleted: false };
  const payload = {
    version: 1, groupId: 'g', groupName: '5è', academicYear: '2026-2027', lastSyncedAt: T0, syncedBy: 'a@b.cat', deviceOrigin: 'd',
    entities: {
      group: { id: 'g', name: '5è', academicYear: '2026-2027', ...meta },
      students: [{ id: 's1', groupId: 'g', name: 'A', firstSurname: 'B', fullName: 'B, A', ...meta }],
      activities: [{ id: 'a1', groupId: 'g', title: 'Control', date: '2026-11-10', term: 'T1', weight: 1, evaluationType: 'NUMERIC', ...meta },
                   { id: 'a2', groupId: 'g', title: 'Projecte', date: '2026-11-11', term: 'T1', weight: 1, evaluationType: 'QUALITATIVE', ...meta }],
      grades: [{ id: 'g1', groupId: 'g', studentId: 's1', activityId: 'a1', value: npValue(), ...meta },
               { id: 'g2', groupId: 'g', studentId: 's1', activityId: 'a2', value: exemptValue(), ...meta }],
    },
  };
  const out = validateSyncPayload(JSON.parse(JSON.stringify(payload)));
  check('el fitxer de Drive amb NP i Exempt és vàlid', out.success, out.success ? '' : out.errors.join(' | '));
  const grades = out.success ? (out.data.entities.grades as any[]) : [];
  check('...i les marques hi queden (no es perden en llegir-lo)', grades.find(g => g.id === 'g1')?.value?.mark === 'NP' && grades.find(g => g.id === 'g2')?.value?.mark === 'EXEMPT');
}

// --- mitjanes i fórmules
const meta = { createdAt: '', updatedAt: '', isDeleted: false };
const group = { id: 'g', name: '5è', academicYear: '2026-2027', ...meta } as any;
const acts = [
  { id: 'a1', groupId: 'g', code: 'A1', title: 'Control 1', date: '', term: 'T1', weight: 1, evaluationType: 'NUMERIC', ...meta },
  { id: 'a2', groupId: 'g', code: 'A2', title: 'Control 2', date: '', term: 'T1', weight: 1, evaluationType: 'NUMERIC', ...meta },
  { id: 'a3', groupId: 'g', code: 'A3', title: 'Mitjana', date: '', term: 'T1', weight: 0, evaluationType: 'CALCULATED', config: { calculatedConfig: { formula: 'MITJANA(A1, A2)', decimalPlaces: 2 } }, ...meta },
] as any[];
const scorerWith = (a2: any) => {
  const values: Record<string, any> = { s_a1: { type: 'NUMERIC', score: 8 }, s_a2: a2 };
  return new GroupScorer({ adjusted: {}, group, activities: acts, resolveGradeValue: (s, a) => values[`${s}_${a}`] });
};
check('amb un NP, la mitjana el compta com un 0', scorerWith(npValue()).finalScore('s', acts.slice(0, 2))?.score === 4);
check('amb un Exempt, la mitjana es fa amb la resta', scorerWith(exemptValue()).finalScore('s', acts.slice(0, 2))?.score === 8);
{
  const missing = scorerWith(undefined).evaluateCalculated('s', acts[2]);
  check('una fórmula avisa quan li falta una nota (MITJANA se la saltava en silenci)', missing.score === 8 && (missing.missing ?? []).join() === 'A2', JSON.stringify(missing));
  const exempt = scorerWith(exemptValue()).evaluateCalculated('s', acts[2]);
  check('...però no si l\'alumne n\'està exempt', exempt.score === 8 && !exempt.missing, JSON.stringify(exempt));
  const np = scorerWith(npValue()).evaluateCalculated('s', acts[2]);
  check('...ni si és un NP (compta 0)', np.score === 4 && !np.missing, JSON.stringify(np));
}

// --- exportació
{
  const values: Record<string, any> = { s_a1: npValue(), s_a2: exemptValue() };
  const resolveGradeValue = (s: string, a: string) => values[`${s}_${a}`];
  const scorer = new GroupScorer({ adjusted: {}, group, activities: acts, resolveGradeValue });
  const csv = buildGridCsv({
    students: [{ id: 's', groupId: 'g', name: 'A', firstSurname: 'B', fullName: 'B, A', ...meta } as any],
    activities: acts.slice(0, 2), scorer, resolveGradeValue, codeOf: a => a.code, areas: [], withLevels: false,
    finalScore: id => scorer.finalScore(id, acts.slice(0, 2)),
  });
  const row = csv.replace(/^﻿/, '').split('\r\n')[1].split(';');
  check('a l\'exportació surten «NP» i «Exempt», i la nota final els té en compte', row[3] === 'NP' && row[4] === 'Exempt' && row[5] === '0', row.join(';'));
}
