/**
 * tests/erase-student.test.ts — esborrar definitivament un alumne.
 */
import { check } from './helpers';
import { mergeClass, type ClassState } from '../src/services/gdrive/class-merge';
import { planBackupRestore } from '../src/services/backup/restore-plan';
import { studentSchema, gradeSchema } from '../src/services/backup/backup-schema';
import { eraseFromClass, eraseStudentRecord } from '../src/services/safety/erase-student';
import { planRestore } from '../src/services/safety/snapshot-plan';
import { trashItems } from '../src/services/safety/trash';

const at = '2026-12-01T10:00:00.000Z';
const meta = { createdAt: at, updatedAt: at, isDeleted: false };
const SECRET = 'SECRET';
const make = (): ClassState => JSON.parse(JSON.stringify({
  group: {
    id: 'g', name: '5è', academicYear: '2026-2027', ...meta,
    seatingChart: { rows: 1, cols: 2, activeDesks: ['0_0', '0_1'], assignments: { '0_0': 's1', '0_1': 's2' } },
    cooperativeSets: [{ id: 'c', groupId: 'g', title: 'Projecte', createdAt: at, updatedAt: at, unassignedStudentIds: ['s1'], teams: [{ id: 't', name: 'Equip', color: 'x', members: [{ studentId: 's1' }, { studentId: 's2' }] }] }],
    receivedAreaGrades: [{ id: 'MUS|T1', area: 'MUS', areaLabel: 'Música', term: 'T1', teacherName: 'X', sourceGroupName: '5è', receivedAt: at, grades: { s1: { score: 4 }, s2: { score: 7 } } }],
  },
  students: [
    { id: 's1', groupId: 'g', name: SECRET, firstSurname: SECRET, fullName: SECRET, gestibId: SECRET, email: SECRET, notes: SECRET, avatarUrl: `data:image/png;${SECRET}`,
      support: { profiles: ['NEE'], note: SECRET }, familyMeetings: [{ id: 'm', date: '2026-11-01', summary: SECRET }], observations: [{ id: 'o', date: '2026-11-01', tag: 'WORK', text: SECRET, createdAt: at }],
      reportComments: { T1: SECRET }, gestibMarks: { 'T1|MATES': { mark: SECRET } }, adjustedGrades: { 'T1|MATES': { score: 5, calculated: 4.8, reason: SECRET, at } }, updatedBy: SECRET, campNou: SECRET, ...meta },
    { id: 's2', groupId: 'g', name: 'Bel', firstSurname: 'Mas', fullName: 'Mas, Bel', ...meta },
  ],
  activities: [{ id: 'a1', groupId: 'g', title: 'Control', ...meta }],
  grades: [
    { id: 's1__a1', groupId: 'g', studentId: 's1', activityId: 'a1', value: { type: 'NUMERIC', score: 3 }, feedback: SECRET, updatedBy: SECRET, ...meta },
    { id: 's2__a1', groupId: 'g', studentId: 's2', activityId: 'a1', value: { type: 'NUMERIC', score: 8 }, ...meta },
  ],
}));
const ids = new Set(['s1']);
const NOW = '2026-12-21T10:00:00.000Z';
const erased = eraseFromClass(make(), ids, NOW);
const text = (x: unknown) => JSON.stringify(x);
const score = (s: ClassState, id: string) => (s.grades.find(g => g.id === id)?.value as any)?.score;

check('no en queda cap dada, ni camps que encara no existeixen', !text(erased).includes(SECRET) && score(erased, 's1__a1') === undefined);
check('ni al plànol, ni als equips, ni a les notes rebudes d\'especialistes', !text(erased.group).includes('s1'), text(erased.group));
check('els altres alumnes no canvien', text(erased.students[1]) === text(make().students[1]) && score(erased, 's2__a1') === 8 && erased.group.receivedAreaGrades![0].grades.s2.score === 7);
check('tot el que canvia porta la data d\'ara', [erased.group, erased.students[0], erased.grades[0]].every(x => x.updatedAt === NOW));
check('esborrar-lo dues vegades no canvia res', text(eraseFromClass(erased, ids, '2027-01-01T00:00:00.000Z')) === text(erased));
check('sense rastre a la configuració, no es toca', eraseFromClass(erased, ids).group === erased.group);
check('la marca és igual a tots els dispositius', text({ ...eraseStudentRecord({ ...make().students[0], createdAt: NOW }), updatedAt: '' }) === text({ ...erased.students[0], updatedAt: '' }));
check('la marca passa l\'esquema del fitxer', studentSchema.safeParse({ ...erased.students[0], id: '0b0e1b62-9f0e-4c53-9d0e-0c1c2d3e4f50', groupId: '0b0e1b62-9f0e-4c53-9d0e-0c1c2d3e4f51' }).success && gradeSchema.safeParse(erased.grades[0]).success);
check('no surt a la paperera', trashItems({ students: erased.students }).length === 0);

// Sincronització: el co-tutor l'ha canviat DESPRÉS, sense connexió, i hi ha posat una nota nova
const cotutor = (): ClassState => {
  const s = make();
  Object.assign(s.students[0], { notes: `${SECRET} nou`, isDeleted: false, updatedAt: '2027-02-01T00:00:00.000Z' });
  s.activities.push({ id: 'a2', groupId: 'g', title: 'Nou', ...meta } as any);
  s.grades.push({ id: 'llarg', groupId: 'g', studentId: 's1', activityId: 'a2', value: { type: 'NUMERIC', score: 9 }, feedback: SECRET, ...meta, updatedAt: '2027-02-01T00:00:00.000Z' } as any);
  return s;
};
for (const [name, base] of [['amb referència', make()], ['sense referència', null]] as [string, ClassState | null][]) {
  const down = mergeClass(cotutor(), erased, at, base);
  check(`${name}: el co-tutor en rep l'esborrat encara que l'hagués canviat després`, !text(down).includes(SECRET) && score(down.state, 's2__a1') === 8, text(down.conflicts));
  check(`${name}: les notes noves d'altres coses arriben`, down.state.activities.length === 2 && down.differsFromRemote);
  const up = mergeClass(erased, cotutor(), at, base);
  check(`${name}: si un dispositiu antic l'havia tornat a pujar, se'n torna a treure`, !text(up).includes(SECRET) && up.differsFromRemote);
  const again = mergeClass(erased, down.state, at, base);
  check(`${name}: tots dos acaben igual`, !mergeClass(again.state, down.state, at, null).differsFromRemote && text(again.state.students) === text(down.state.students));
}
const twoFiles = mergeClass(eraseFromClass(make(), ids, '2026-12-22T10:00:00.000Z'), erased, at, make());
check('esborrat a dos dispositius alhora: cap conflicte', twoFiles.conflicts.length === 0);

// Còpies d'abans
const plan = planRestore(erased, make(), NOW);
check('una còpia automàtica o una versió antiga de Drive no el fan tornar', !text(plan).includes(SECRET) && !text(plan.group).includes('s1'), text(plan));
const asBackup = (s: ClassState) => ({ groups: [s.group], students: s.students, activities: s.activities, grades: s.grades, rubric_templates: [], comment_phrases: [] });
const fromBackup = planBackupRestore(asBackup(erased), asBackup(make()), NOW);
check('una còpia de seguretat restaurada en el mateix ordinador tampoc', !text(fromBackup).includes(SECRET), text(fromBackup.writes));
const elsewhere = planBackupRestore(asBackup({ ...make(), students: [], grades: [], activities: [] }), asBackup(make()), NOW);
check('en un ordinador que no en sap res, la còpia el porta (com diu la finestra)', text(elsewhere).includes(SECRET));
const intoOld = planBackupRestore(asBackup(make()), asBackup(erased), NOW);
check('una còpia feta després d\'esborrar-lo el treu, també la foto', !text(intoOld.writes.students).includes(SECRET));
