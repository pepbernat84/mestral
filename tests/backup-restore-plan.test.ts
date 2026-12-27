/**
 * tests/backup-restore-plan.test.ts
 *
 * Restaurar una còpia de seguretat (auditoria de novembre de 2026): la còpia
 * mana, però no pot canviar com es connecta la classe amb Drive, ni perdre
 * contra el fitxer de Drive a la propera sincronització, ni esborrar res.
 */
import { check } from './helpers';
import { BackupData, planBackupRestore } from '../src/services/backup/restore-plan';
import { monotonicStamp } from '../src/db/native-db';
import { mergeClass } from '../src/services/gdrive/class-merge';

const OLD = '2026-10-01T10:00:00.000Z';
const MID = '2026-10-20T10:00:00.000Z';
const NOW = '2026-11-11T10:00:00.000Z';

const meta = (at: string) => ({ createdAt: OLD, updatedAt: at, isDeleted: false });
const group = (over: object = {}, at = OLD) => ({ id: 'g', name: '5è', academicYear: '2026-2027', ...meta(at), ...over }) as any;
const student = (id: string, over: object = {}, at = OLD) => ({ id, groupId: 'g', name: id, firstSurname: 'X', fullName: id, ...meta(at), ...over }) as any;
const activity = (id: string, over: object = {}, at = OLD) => ({ id, groupId: 'g', title: id, date: '2026-10-10', term: 'T1', weight: 1, evaluationType: 'NUMERIC', ...meta(at), ...over }) as any;
const grade = (id: string, s: string, a: string, score: number, at = OLD) => ({ id, groupId: 'g', studentId: s, activityId: a, value: { type: 'NUMERIC', score }, ...meta(at) }) as any;
const score = (g: any): number => g?.value?.score;
const data = (over: Partial<BackupData> = {}): BackupData => ({ groups: [], students: [], activities: [], grades: [], rubric_templates: [], comment_phrases: [], ...over });

// --- ordinador buit: tot entra tal qual
{
  const backup = data({ groups: [group({ driveFileId: 'F-COPIA', syncEnabled: true, lastSyncedAt: OLD })], students: [student('s1')], activities: [activity('a1')], grades: [grade('s1__a1', 's1', 'a1', 7)] });
  const plan = planBackupRestore(data(), backup, NOW);
  check('ordinador buit: s\'hi escriu tot', plan.writes.groups.length === 1 && plan.writes.students.length === 1 && plan.writes.grades.length === 1 && plan.added === 4 && plan.replaced === 0);
  check('ordinador buit: les dates de la còpia es conserven', plan.writes.grades[0].updatedAt === OLD && plan.writes.groups[0].driveFileId === 'F-COPIA');
  check('ordinador buit: no hi ha cap classe de què fer còpia', plan.touchedLocalGroupIds.length === 0);
}

// --- la classe ja hi és, connectada a un altre fitxer de Drive
{
  const local = data({
    groups: [group({ driveFileId: 'F-ARA', syncEnabled: true, lastSyncedAt: MID, name: '5è B' }, MID)],
    students: [student('s1', { notes: 'nou', avatarUrl: 'data:foto' }, MID), student('s2')],
    activities: [activity('a1')],
    grades: [grade('s1__a1', 's1', 'a1', 9, MID), grade('local-xyz', 's2', 'a1', 4, MID)],
  });
  const backup = data({
    groups: [group({ driveFileId: 'F-VELL', syncEnabled: false, lastSyncedAt: OLD })],
    students: [student('s1', { notes: 'antic' }), student('s2')],
    activities: [activity('a1')],
    grades: [grade('s1__a1', 's1', 'a1', 7), grade('copia-abc', 's2', 'a1', 6)],
  });
  const plan = planBackupRestore(local, backup, NOW);
  const g = plan.writes.groups[0];
  check('la classe continua al fitxer de Drive d\'ara, no al de la còpia', g.driveFileId === 'F-ARA' && g.syncEnabled === true && g.lastSyncedAt === MID);
  check('la configuració de la còpia mana i duu la data d\'ara', g.name === '5è' && g.updatedAt === NOW);
  const s1 = plan.writes.students.find(s => s.id === 's1')!;
  check('l\'alumne torna a com era a la còpia, amb la data d\'ara', s1.notes === 'antic' && s1.updatedAt === NOW);
  check('la foto que hi ha ara no es perd si la còpia no en duu', s1.avatarUrl === 'data:foto');
  check('el que és igual no es torna a escriure', !plan.writes.students.some(s => s.id === 's2') && plan.writes.activities.length === 0);
  const g1 = plan.writes.grades.find(x => x.id === 's1__a1')!;
  check('la nota de la còpia mana i duu la data d\'ara', score(g1) === 7 && g1.updatedAt === NOW);
  const g2 = plan.writes.grades.find(x => x.studentId === 's2')!;
  check('una nota a la mateixa cel·la amb un altre identificador s\'escriu damunt de la que hi ha (no s\'esborra res)',
    g2.id === 'local-xyz' && score(g2) === 6 && !plan.writes.grades.some(x => x.id === 'copia-abc'));
  check('se sap de quina classe cal fer còpia abans', plan.touchedLocalGroupIds.join() === 'g');
  check('compta el que canvia', plan.replaced === 4 && plan.added === 0, `${plan.replaced}/${plan.added}`);

  // I a la propera sincronització, la còpia restaurada guanya al fitxer de Drive
  const strip = (s: any) => { const { avatarUrl, ...rest } = s; return rest; };
  const before = { group: local.groups[0], students: local.students.map(strip), activities: local.activities, grades: local.grades };
  const after = {
    group: g,
    students: local.students.map(s => plan.writes.students.find(w => w.id === s.id) ?? s).map(strip),
    activities: local.activities,
    grades: local.grades.map(x => plan.writes.grades.find(w => w.id === x.id) ?? x),
  };
  const withBase = mergeClass(after, before, MID, before);
  check('sincronitzant després (amb referència), queda el que s\'ha restaurat', score(withBase.state.grades.find(x => x.id === 's1__a1')) === 7 && withBase.state.students.find(s => s.id === 's1')!.notes === 'antic' && withBase.state.group.name === '5è');
  const noBase = mergeClass(after, before, MID, null);
  check('sincronitzant després (sense referència), també', score(noBase.state.grades.find(x => x.id === 's1__a1')) === 7 && score(noBase.state.grades.find(x => x.id === 'local-xyz')) === 6);
}

// --- res del que s'ha fet després de la còpia es perd
{
  const obs = (id: string, text: string) => ({ id, date: '2026-10-10', tag: 'WORK', text, createdAt: OLD });
  const local = data({
    groups: [group({
      seatingChart: { rows: 2, columns: 2 }, sessionPlans: { 'd1|h': { text: 'nou' }, 'd0|h': { text: 'corregit' } },
      timetable: [{ id: 'h2', day: 1, start: '09:00', end: '10:00' }], cooperativeSets: [{ id: 'e2', name: 'Racons' }],
      customSubjects: [{ code: 'ROBOTICA', label: 'Robòtica' }],
      gradeCategories: [{ id: 'k1', name: 'Exàmens', percent: 100, area: 'MATES' }, { id: 'k2', name: 'Projecte', percent: 100, area: 'ROBOTICA' }],
    }, MID)],
    students: [
      student('s1', { observations: [obs('o1', 'corregida'), obs('o2', 'nova')], reportComments: { T1: 'nou', T2: 'segon' }, support: { profiles: ['DEA'] }, attachments: [{ id: 'f2' }], gestibMarks: { 'T1|MATES': { mark: 'AS' }, 'T1|EF': { mark: 'AE' } }, adjustedGrades: { 'T1|MATES': { score: 8, calculated: 7, at: MID }, 'T1|EF': { score: 9, calculated: 8, at: MID } } }, MID),
      student('s2', { notes: 'ara hi és' }, MID),
    ],
    activities: [activity('a1', { code: 'A1', title: 'Nou títol' }, MID), activity('a2', {}, MID)],
    grades: [
      { ...grade('s1__a1', 's1', 'a1', 9, MID), feedback: 'molt bé', icons: { ESTRELLA: true } },
      grade('s2__a1', 's2', 'a1', 6, MID),
      { ...grade('s1__a2', 's1', 'a2', 3, MID), isDeleted: true },
    ],
  });
  const backup = data({
    groups: [group({
      sessionPlans: { 'd0|h': { text: 'antic' } }, timetable: [{ id: 'h1', day: 1, start: '09:00', end: '10:00' }], cooperativeSets: [{ id: 'e1', name: 'Parelles' }],
      customSubjects: [{ code: 'TEATRE', label: 'Teatre' }], gradeCategories: [{ id: 'k0', name: 'Tot', percent: 100, area: 'MATES' }],
    })],
    students: [
      student('s1', { observations: [obs('o1', 'original')], reportComments: { T1: 'antic' }, attachments: [{ id: 'f1' }], gestibMarks: { 'T1|MATES': { mark: 'AN' }, 'T1|CATALA': { mark: 'NA' } }, adjustedGrades: { 'T1|MATES': { score: 5, calculated: 4.8, at: OLD } } }),
      student('s2', { isDeleted: true }),
    ],
    activities: [activity('a1', { title: 'Títol' }), activity('a2')],
    grades: [
      { ...grade('s1__a1', 's1', 'a1', 7), icons: { RETARD: true } },
      { ...grade('s2__a1', 's2', 'a1', 0), value: null },
      grade('s1__a2', 's1', 'a2', 5),
    ],
  });
  const { writes } = planBackupRestore(local, backup, NOW);
  const s1 = writes.students.find(s => s.id === 's1')! as any;
  check('observacions: les de totes dues bandes, i en les repetides mana la còpia', s1.observations.map((o: any) => `${o.id}:${o.text}`).sort().join() === 'o1:original,o2:nova');
  check('comentaris del butlletí: el trimestre que la còpia no té es queda', s1.reportComments.T1 === 'antic' && s1.reportComments.T2 === 'segon');
  check('adjunts i suport NESE posteriors a la còpia es queden', s1.attachments.map((a: any) => a.id).sort().join() === 'f1,f2' && s1.support.profiles[0] === 'DEA');
  check('el que s\'ha passat al GestIB no torna enrere amb la còpia', ['MATES:AS', 'EF:AE', 'CATALA:NA'].every(x => (s1 as any).gestibMarks[`T1|${x.split(':')[0]}`].mark === x.split(':')[1]));
  check('notes ajustades: mana la còpia, i les posteriors es queden', (s1 as any).adjustedGrades['T1|MATES'].score === 5 && (s1 as any).adjustedGrades['T1|EF'].score === 9);
  check('un alumne que a la còpia era a la paperera i ara no, no hi torna', !writes.students.some(s => s.id === 's2'));
  const g = writes.groups[0] as any;
  check('sessions, equips i plànol', g.sessionPlans['d0|h'].text === 'antic' && g.sessionPlans['d1|h'].text === 'nou' && g.cooperativeSets.length === 2 && g.seatingChart.rows === 2);
  check('horari: el de la còpia, sencer (dos horaris barrejats s\'encavalcarien)', g.timetable.map((h: any) => h.id).join() === 'h1');
  check('àrees pròpies: totes; categories: les de la còpia a cada àrea que en té', g.customSubjects.map((s: any) => s.code).sort().join() === 'ROBOTICA,TEATRE'
    && g.gradeCategories.map((c: any) => c.id).sort().join() === 'k0,k2');
  const a1 = writes.activities.find(a => a.id === 'a1')!;
  check('el codi d\'una columna no es perd (les fórmules en depenen)', a1.title === 'Títol' && a1.code === 'A1');
  const g1 = writes.grades.find(x => x.id === 's1__a1')! as any;
  check('nota: mana la còpia, i el comentari i les icones posteriors es queden', score(g1) === 7 && g1.feedback === 'molt bé' && g1.icons.ESTRELLA && g1.icons.RETARD);
  check('una cel·la que a la còpia era buida no esborra la nota d\'ara', !writes.grades.some(x => x.id === 's2__a1'));
  check('una nota que ara és a la paperera torna com era a la còpia', score(writes.grades.find(x => x.id === 's1__a2')) === 5);
}

// --- rellotges: el que hi ha ve d'un ordinador amb l'hora avançada
{
  const FUTURE = '2026-11-13T10:00:00.000Z';
  const local = data({ groups: [group()], students: [student('s1', { notes: 'del futur' }, FUTURE)] });
  const backup = data({ groups: [group()], students: [student('s1', { notes: 'còpia' })] });
  const plan = planBackupRestore(local, backup, NOW);
  check('el que es restaura sempre és posterior al que substitueix', Date.parse(plan.writes.students[0].updatedAt) === Date.parse(FUTURE) + 1);
}

// --- restaurar dues vegades no canvia res la segona
{
  const local = data({ groups: [group()], students: [student('s1')], grades: [grade('s1__a1', 's1', 'a1', 7)] });
  const plan = planBackupRestore(local, local, NOW);
  check('una còpia igual al que hi ha no escriu res', plan.replaced === 0 && plan.added === 0 && plan.writes.groups.length + plan.writes.students.length + plan.writes.grades.length === 0);
}

// --- monotonicStamp (desats del docent)
{
  const existing = { id: 'x', v: 1, updatedAt: '2026-11-11T12:00:00.000Z' };
  check('un canvi amb data posterior es deixa com ve', monotonicStamp({ id: 'x', v: 2, updatedAt: '2026-11-11T12:00:01.000Z' }, existing).updatedAt === '2026-11-11T12:00:01.000Z');
  check('un canvi amb data anterior (rellotge endarrerit) passa a ser posterior al que substitueix',
    monotonicStamp({ id: 'x', v: 2, updatedAt: '2026-11-11T09:00:00.000Z' }, existing).updatedAt === '2026-11-11T12:00:00.001Z');
  check('el mateix contingut amb data anterior no fa recular la data', monotonicStamp({ id: 'x', v: 1, updatedAt: '2026-11-11T09:00:00.000Z' }, existing).updatedAt === existing.updatedAt);
  check('sense versió anterior no es toca', monotonicStamp({ id: 'x', v: 2, updatedAt: OLD }, undefined).updatedAt === OLD);
  check('registres sense data no es toquen', (monotonicStamp({ id: 'x', v: 2 } as any, existing) as any).updatedAt === undefined);
  check('una data il·legible al que hi havia no espatlla el desat', monotonicStamp({ id: 'x', v: 2, updatedAt: OLD }, { id: 'x', updatedAt: 'ahir' }).updatedAt === OLD);
}
