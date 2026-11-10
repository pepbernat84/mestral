/**
 * tests/sync-audit.test.ts
 * Auditoria del desat i la sincronització (novembre de 2026).
 *
 * Cada bloc reprodueix un risc trobat a l'auditoria: primer es va escriure la
 * prova (que fallava) i després la correcció.
 */
import { check } from './helpers';
import { validateSyncPayload } from '../src/services/backup/backup-schema';
import { checkLocalClass, foreignClassReason } from '../src/services/gdrive/class-validation';
import { explainSyncError } from '../src/services/gdrive/sync-errors';

const T0 = '2026-10-01T08:00:00.000Z';
const base = { createdAt: T0, updatedAt: T0, isDeleted: false };
const group = (extra = {}) => ({ id: 'g', name: '5è A', academicYear: '2026-2027', ...base, ...extra });
const student = (id: string, extra = {}) => ({ id, groupId: 'g', name: 'Aina', firstSurname: 'Alfa', fullName: 'Alfa, Aina', ...base, ...extra });
const activity = (id: string, extra = {}) => ({ id, groupId: 'g', title: 'Control', date: '2026-10-10', term: 'T1', weight: 1, evaluationType: 'NUMERIC', ...base, ...extra });
const grade = (id: string, extra = {}) => ({ id, groupId: 'g', studentId: 's1', activityId: 'a1', value: { type: 'NUMERIC', score: 7 }, ...base, ...extra });
const payload = (e: { group?: object; students?: object[]; activities?: object[]; grades?: object[] } = {}) => ({
  version: 1, groupId: 'g', groupName: '5è A', academicYear: '2026-2027', lastSyncedAt: T0, syncedBy: 'a@centre.cat', deviceOrigin: 'd',
  entities: { group: e.group ?? group(), students: e.students ?? [student('s1')], activities: e.activities ?? [activity('a1')], grades: e.grades ?? [grade('g1')] },
});
/** El que arriba a Drive: el JSON (un NaN hi arriba com a null, un undefined desapareix). */
const viaJson = (p: unknown) => JSON.parse(JSON.stringify(p));
const reads = (p: unknown) => validateSyncPayload(viaJson(p)).success;
const whyNot = (p: unknown) => { const v = validateSyncPayload(viaJson(p)); return v.success ? '' : v.errors.slice(0, 3).join(' | '); };

// ---------------------------------------------------------------------------
// A1 · Dades que es poden escriure a Mestral no han de deixar el fitxer de Drive
//      il·legible per a tothom («format que Mestral no reconeix», per sempre)
// ---------------------------------------------------------------------------
check('A1 (control): una classe normal es llegeix', reads(payload()), whyNot(payload()));

const reachable: [string, unknown][] = [
  ['curs acadèmic buit (el camp és lliure)', payload({ group: group({ academicYear: '' }) })],
  ['codi de nivell qualitatiu llarg (p. ex. «EXCEL·LENT»)', payload({ grades: [grade('g1', { value: { type: 'QUALITATIVE', level: 'EXCEL·LENT', label: 'Excel·lent' } })] })],
  ['comentari d\'una nota de més de 1.024 caràcters', payload({ grades: [grade('g1', { feedback: 'x'.repeat(3000) })] })],
  ['descripció d\'activitat llarga', payload({ activities: [activity('a1', { description: 'x'.repeat(5000) })] })],
  ['pes d\'activitat NaN (camp buit)', payload({ activities: [activity('a1', { weight: NaN })] })],
  ['pes d\'activitat de més de 100', payload({ activities: [activity('a1', { weight: 150 })] })],
  ['posició de columna NaN', payload({ activities: [activity('a1', { position: NaN })] })],
  ['nota numèrica NaN', payload({ grades: [grade('g1', { value: { type: 'NUMERIC', score: NaN } })] })],
  ['nota numèrica negativa', payload({ grades: [grade('g1', { value: { type: 'NUMERIC', score: -1 } })] })],
  ['criteri de rúbrica sense cap nivell', payload({ activities: [activity('a1', { evaluationType: 'RUBRIC', config: { rubricConfig: { criteria: [{ id: 'c1', title: 'C', weight: 1, levels: [] }] } } })] })],
  ['títol d\'activitat buit', payload({ activities: [activity('a1', { title: '' })] })],
  ['títol d\'activitat molt llarg', payload({ activities: [activity('a1', { title: 'x'.repeat(600) })] })],
  ['nom d\'alumne buit', payload({ students: [student('s1', { fullName: '', name: '', firstSurname: '' })] })],
  ['diari d\'aula molt llarg', payload({ students: [student('s1', { notes: 'x'.repeat(120_000) })] })],
  ['configuració numèrica amb NaN', payload({ activities: [activity('a1', { config: { numericConfig: { minScore: 0, maxScore: NaN, step: 0.5 } } })] })],
  ['puntuació màxima de 0,5', payload({ grades: [grade('g1', { value: { type: 'NUMERIC', score: 0.25, maxScore: 0.5 } })] })],
  ['nom d\'equip cooperatiu llarg', payload({ group: group({ cooperativeSets: [{ id: 'cs', groupId: 'g', title: 'Equips', createdAt: T0, updatedAt: T0, teams: [{ id: 't', name: 'x'.repeat(300), color: 'bg-red-100', members: [] }] }] }) })],
];
for (const [name, p] of reachable) check(`A1: ${name} no fa il·legible el fitxer`, reads(p), whyNot(p));

// Camps que l'esquema no coneix (d'una versió més nova): s'han de conservar, també dins objectes niats
{
  const rich = payload({
    activities: [activity('a1', { config: { numericConfig: { minScore: 0, maxScore: 10, step: 0.5, nouCamp: 'x' }, qualitativeConfig: { allowedLevels: [], nou: 1 }, calculatedConfig: { formula: 'A1', nou: true } } })],
    grades: [
      grade('g1', { value: { type: 'NUMERIC', score: 7, maxScore: 10, nou: 'n' } }),
      grade('g2', { studentId: 's2', value: { type: 'RUBRIC', criteria: { c1: { criterionId: 'c1', criterionTitle: 'C', selectedLevelIndex: 0, points: 1, maxPoints: 4, nou: 1 } }, totalScore: 1, maxTotalScore: 4, percentage: 25, nou: 2 } }),
      grade('g3', { studentId: 's3', value: { type: 'ATTENDANCE', status: 'LATE', minuts: 10 } }),
    ],
  });
  const out = validateSyncPayload(viaJson(rich));
  const text = out.success ? JSON.stringify(out.data) : '';
  check('A1: els camps desconeguts dins la configuració i les notes es conserven en llegir el fitxer',
    out.success && ['nouCamp', '"nou":1', '"nou":true', '"nou":"n"', '"nou":2', 'minuts'].every(k => text.includes(k)), text.slice(0, 300));
}

// Abans de pujar: el que no es podria tornar a llegir no es puja, i es diu quina dada és
{
  const ok = checkLocalClass({ group: group() as any, students: [student('s1')] as any, activities: [activity('a1', { weight: NaN })] as any, grades: [grade('g1')] as any });
  check('A1: les dades locals es normalitzen igual que les de Drive (pes NaN → 0)', ok.ok && ok.activities[0].weight === 0);
  const bad = checkLocalClass({ group: group() as any, students: [student('s1')] as any, activities: [activity('a1', { term: 'T9' })] as any, grades: [grade('g1')] as any });
  check('A1: una dada que no es podria tornar a llegir no es puja, i el missatge diu quina és',
    !bad.ok && /l'activitat «Control»/.test(bad.message) && /trimestre/.test(bad.message), bad.ok ? '' : bad.message);
  const badGrade = checkLocalClass({ group: group() as any, students: [student('s1')] as any, activities: [activity('a1')] as any, grades: [grade('g1', { value: { type: 'INVENTAT' } })] as any });
  check('A1: ...també per a una nota (diu l\'alumne i l\'activitat)', !badGrade.ok && /la nota de «Alfa, Aina» a «Control»/.test(badGrade.message), badGrade.ok ? '' : badGrade.message);
  const e = explainSyncError(new Error('Hi ha dades de «5è» que no es poden desar a Google Drive: l\'activitat «Control»: trimestre (x).'));
  check('A1: l\'avís al docent conserva el detall', e.kind === 'INVALID_LOCAL' && /Control/.test(e.hint));
}
// En llegir: un fitxer d'una altra classe no es fusiona mai
{
  const mine = viaJson(payload()) as any;
  check('A1 (control): el fitxer de la classe és de la classe', foreignClassReason(mine, 'g') === null);
  check('A1: un fitxer d\'una altra classe es detecta', foreignClassReason(mine, 'una-altra') !== null);
  const mixed = viaJson(payload({ students: [student('s1'), student('s2', { groupId: 'altra' })] })) as any;
  check('A1: ...i també alumnes d\'una altra classe dins el fitxer', /1 element/.test(foreignClassReason(mixed, 'g') ?? ''));
  check('A1: l\'avís ofereix triar el fitxer correcte', explainSyncError(new Error("El fitxer de Google Drive enllaçat amb «5è» no és d'aquesta classe (x).")).action === 'PICK_CLASS_FILE');
}
