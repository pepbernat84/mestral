
import { Group, Student, Activity, Grade } from '../types/models';
import { announceDbChange, nativeDb } from './native-db';
import { currentAcademicYear, termForDate } from '../services/academic-year';
import { todayISO } from '../services/students/observations';

export const DEMO_GROUP_ID = 'demo-group-1';

export const seedCompleteDemoData = async (): Promise<string> => {
  const now = new Date().toISOString();
  const today = todayISO(); // Activity.date és YYYY-MM-DD
  // El trimestre d'avui: els butlletins s'obren al trimestre actual, i amb tot al 1r sortien
  // buits qui provàs Mestral a partir del gener
  const term = termForDate();
  const groupId = DEMO_GROUP_ID;

  const group: Group = {
    id: groupId,
    name: '6è Primària A',
    academicYear: currentAcademicYear(),
    schoolName: 'CEIP Es Molí',
    createdAt: now,
    updatedAt: now,
    customSubjects: []
  };

  const students: Student[] = [
    { id: 's1', groupId, fullName: 'Alcover Pons, Marina', gestibId: 'GEST-101', createdAt: now, updatedAt: now , name: 'Marina', firstSurname: 'Alcover', secondSurname: 'Pons'},
    { id: 's2', groupId, fullName: 'Bernat Sanchez, Pau', gestibId: 'GEST-102', createdAt: now, updatedAt: now , name: 'Pau', firstSurname: 'Bernat', secondSurname: 'Sanchez'},
    { id: 's3', groupId, fullName: 'Cardona Torres, Marc', gestibId: 'GEST-103', createdAt: now, updatedAt: now , name: 'Marc', firstSurname: 'Cardona', secondSurname: 'Torres'},
    { id: 's4', groupId, fullName: 'Darder Pizà, Laia', gestibId: 'GEST-104', createdAt: now, updatedAt: now , name: 'Laia', firstSurname: 'Darder', secondSurname: 'Pizà'},
    { id: 's5', groupId, fullName: 'Esteva Roig, Biel', gestibId: 'GEST-105', createdAt: now, updatedAt: now , name: 'Biel', firstSurname: 'Esteva', secondSurname: 'Roig'},
    { id: 's6', groupId, fullName: 'Ferrer Moll, Aina', gestibId: 'GEST-106', createdAt: now, updatedAt: now , name: 'Aina', firstSurname: 'Ferrer', secondSurname: 'Moll'},
    { id: 's7', groupId, fullName: 'Gomila Riudavets, Joan', gestibId: 'GEST-107', createdAt: now, updatedAt: now , name: 'Joan', firstSurname: 'Gomila', secondSurname: 'Riudavets'},
  ];

  const activities: Activity[] = [
    {
      id: 'a1', groupId, code: 'A1', title: 'Control Fraccions', subject: 'MATES', date: today,
      evaluationType: 'NUMERIC', term, weight: 1, config: { numericConfig: { minScore: 0, maxScore: 10, step: 0.25 } },
      createdAt: now, updatedAt: now
    },
    {
      id: 'a2', groupId, code: 'A2', title: 'Expressió Escrita', subject: 'CATALA', date: today,
      term, weight: 1, evaluationType: 'QUALITATIVE', config: { qualitativeConfig: { allowedLevels: [
        { code: 'AE', label: 'Assoliment excel·lent', shortLabel: 'AE', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
        { code: 'AN', label: 'Assoliment notable', shortLabel: 'AN', color: 'bg-sky-50 text-sky-700 border-sky-200' },
        { code: 'AS', label: 'Assoliment satisfactori', shortLabel: 'AS', color: 'bg-amber-50 text-amber-700 border-amber-200' },
        { code: 'NA', label: 'No assolit', shortLabel: 'NA', color: 'bg-rose-50 text-rose-700 border-rose-200' }
      ]}},
      createdAt: now, updatedAt: now
    },
    {
      id: 'a3', groupId, code: 'A3', title: 'Problemes', subject: 'MATES', date: today,
      evaluationType: 'NUMERIC', term, weight: 1, config: { numericConfig: { minScore: 0, maxScore: 10, step: 0.25 } },
      createdAt: now, updatedAt: now
    },
    {
      // Abans feia MITJANA(A1, A2) i A2 és de Català: la «Mitjana de Mates» no ho era
      id: 'a4', groupId, code: 'A4', title: 'Mitjana de Mates (calculada)', subject: 'MATES', date: today,
      term, weight: 0, evaluationType: 'CALCULATED', config: {
        calculatedConfig: {
          formula: 'MITJANA(A1, A3)',
          decimalPlaces: 2
        }
      },
      createdAt: now, updatedAt: now
    }
  ];

  const grades: Grade[] = [
    { id: 'g1', studentId: 's1', activityId: 'a1', groupId, value: { type: 'NUMERIC', score: 8.5, maxScore: 10 }, createdAt: now, updatedAt: now },
    { id: 'g2', studentId: 's1', activityId: 'a2', groupId, value: { type: 'QUALITATIVE', level: 'AE', label: 'Assoliment excel·lent' }, createdAt: now, updatedAt: now },
    { id: 'g3', studentId: 's2', activityId: 'a1', groupId, value: { type: 'NUMERIC', score: 4.5, maxScore: 10 }, createdAt: now, updatedAt: now },
    { id: 'g4', studentId: 's2', activityId: 'a2', groupId, value: { type: 'QUALITATIVE', level: 'NA', label: 'No assolit' }, createdAt: now, updatedAt: now },
    { id: 'g5', studentId: 's3', activityId: 'a1', groupId, value: { type: 'NUMERIC', score: 9.75, maxScore: 10 }, createdAt: now, updatedAt: now },
    { id: 'g6', studentId: 's3', activityId: 'a2', groupId, value: { type: 'QUALITATIVE', level: 'AE', label: 'Assoliment excel·lent' }, createdAt: now, updatedAt: now },
    { id: 'g7', studentId: 's4', activityId: 'a1', groupId, value: { type: 'NUMERIC', score: 6.0, maxScore: 10 }, createdAt: now, updatedAt: now },
    { id: 'g8', studentId: 's4', activityId: 'a2', groupId, value: { type: 'QUALITATIVE', level: 'AS', label: 'Assoliment satisfactori' }, createdAt: now, updatedAt: now },
    { id: 'g9', studentId: 's5', activityId: 'a1', groupId, value: { type: 'NUMERIC', score: 7.25, maxScore: 10 }, createdAt: now, updatedAt: now },
    { id: 'g10', studentId: 's5', activityId: 'a2', groupId, value: { type: 'QUALITATIVE', level: 'AN', label: 'Assoliment notable' }, createdAt: now, updatedAt: now },
    { id: 'g11', studentId: 's1', activityId: 'a3', groupId, value: { type: 'NUMERIC', score: 9, maxScore: 10 }, createdAt: now, updatedAt: now },
    { id: 'g12', studentId: 's2', activityId: 'a3', groupId, value: { type: 'NUMERIC', score: 5, maxScore: 10 }, createdAt: now, updatedAt: now },
    { id: 'g13', studentId: 's3', activityId: 'a3', groupId, value: { type: 'NUMERIC', score: 8.5, maxScore: 10 }, createdAt: now, updatedAt: now },
    { id: 'g14', studentId: 's4', activityId: 'a3', groupId, value: { type: 'NUMERIC', score: 6.5, maxScore: 10 }, createdAt: now, updatedAt: now },
    { id: 'g15', studentId: 's5', activityId: 'a3', groupId, value: { type: 'NUMERIC', score: 7, maxScore: 10 }, createdAt: now, updatedAt: now },
  ];

  // Només el grup de demostració: recarregar la demo no toca mai les classes reals. Tot en una
  // transacció (amb l'índex únic `student_activity`, una recàrrega a mitges deixava la demo coixa)
  const [oldStudents, oldActivities, oldGrades] = await Promise.all([
    nativeDb.queryByIndex<Student>('students', 'groupId', groupId),
    nativeDb.queryByIndex<Activity>('activities', 'groupId', groupId),
    nativeDb.queryByIndex<Grade>('grades', 'groupId', groupId),
  ]);
  const replace: [string, { id: string }[], { id: string }[]][] = [
    ['groups', [], [group]], ['students', oldStudents, students], ['activities', oldActivities, activities], ['grades', oldGrades, grades],
  ];
  await nativeDb.transaction(replace.map(([store]) => store), 'readwrite', tx => {
    for (const [name, old, next] of replace) {
      const store = tx.objectStore(name);
      for (const item of old) store.delete(item.id);
      for (const item of next) store.put(item);
    }
    return () => undefined;
  });
  for (const [store] of replace) announceDbChange({ store, groupIds: [groupId], origin: 'user' });

  return groupId;
};
