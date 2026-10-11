/**
 * tests/class-structure.test.ts
 * Compartir l'estructura d'una classe (activitats i ajustos, sense alumnat).
 */
import { check } from './helpers';
import {
  buildClassStructure,
  parseClassStructure,
  planStructureImport,
  settingsForNewClass,
  structureFileName,
} from '../src/services/structure/class-structure';
import { Activity, Group } from '../src/types/models';

const g = (id: string, extra: Partial<Group> = {}): Group => ({ id, name: id, academicYear: '2026-2027', updatedAt: '', createdAt: '', ...extra } as Group);
const act = (id: string, code: string, extra: Partial<Activity> = {}): Activity => ({
  id, groupId: 'A', code, title: id, date: '2026-10-01', term: 'T1', weight: 1, subject: 'MATES',
  evaluationType: 'NUMERIC', createdAt: '', updatedAt: '', updatedBy: 'origen@exemple.cat', ...extra,
} as Activity);

const robot = { code: 'CUSTOM_ROBOT', label: 'Robòtica', shortLabel: 'Robòtica', icon: 'folder', color: '' };
const source = g('A', {
  name: '5è A',
  customSubjects: [robot],
  averageColumnColor: 'teal',
  studentNameFormat: 'NAME_FIRST',
  driveFileId: 'drive-privat',
} as Partial<Group>);
const activities = [
  act('control', 'A1', { title: 'Control', color: 'rose', shortTitle: 'Ctrl' }),
  act('dictat', 'A2', { title: 'Dictat', subject: 'CATALA' }),
  act('mitjana', 'A3', { title: 'Mitjana', evaluationType: 'CALCULATED', weight: 0, config: { calculatedConfig: { formula: 'MITJANA(A1, A2)' } } }),
  act('robot', 'A4', { title: 'Robot', subject: 'CUSTOM_ROBOT' as any }),
  act('assistencia', 'A5', { title: 'Assistència', evaluationType: 'ATTENDANCE' }),
  act('esborrada', 'A6', { title: 'Esborrada', isDeleted: true }),
];

const file = buildClassStructure({ group: source, activities, sharedBy: 'jo@exemple.cat', now: '2026-10-11T00:00:00Z' });
const json = JSON.stringify(file);

check('el fitxer té nom llegible', structureFileName('5è A / matins') === 'Estructura_5è_A_matins.json');
check("porta les activitats copiables (sense assistència ni esborrades)",
  file.activities.map(a => a.title).join() === 'Control,Dictat,Mitjana,Robot');
check('cap rastre de qui va editar ni de la classe d\'origen',
  !json.includes('origen@exemple.cat') && !json.includes('drive-privat') && file.activities.every(a => a.groupId !== 'A'));
check('conserva color, títol curt i fórmula',
  file.activities[0].color === 'rose' && file.activities[0].shortTitle === 'Ctrl'
  && file.activities.find(a => a.title === 'Mitjana')?.config?.calculatedConfig?.formula === 'MITJANA(A1, A2)');
check('porta els ajustos de la classe', file.settings.averageColumnColor === 'teal'
  && file.settings.studentNameFormat === 'NAME_FIRST' && file.settings.customSubjects?.[0]?.code === 'CUSTOM_ROBOT');
check('sense ordre manual, cap activitat porta posició', file.activities.every(a => a.position === undefined));

// Selecció parcial: la nota combinada s'emporta les activitats que fa servir
{
  const partial = buildClassStructure({ group: source, activities, selectedIds: ['mitjana'], sharedBy: '', now: '2026-10-11T00:00:00Z' });
  check('una nota combinada triada sola s\'emporta les seves activitats',
    partial.activities.map(a => a.title).sort().join() === 'Control,Dictat,Mitjana');
}

// Ordre manual de les columnes
{
  const ordered = activities.map(a => ({ ...a, position: { control: 2, dictat: 0, mitjana: 1, robot: 3 }[a.id as 'control'] }));
  const f = buildClassStructure({ group: source, activities: ordered, sharedBy: '', now: '2026-10-11T00:00:00Z' });
  const byPos = [...f.activities].sort((a, b) => a.position! - b.position!).map(a => a.title).join();
  check("l'ordre manual de les columnes viatja amb l'estructura", byPos === 'Dictat,Mitjana,Control,Robot', byPos);
  check('sense camps temporals al fitxer', !JSON.stringify(f).includes('__structureRank'));
}

// Validació en rebre
const parsed = parseClassStructure(JSON.parse(json));
check('un fitxer bo es llegeix', parsed !== null && parsed.activities.length === 4 && parsed.sourceName === '5è A');
check('rebutja fitxers que no són una estructura',
  parseClassStructure({ app: 'Mestral', kind: 'RUBRIC', version: 1, activities: [] }) === null
  && parseClassStructure(null) === null && parseClassStructure({ ...file, activities: 'x' }) === null);
check('settingsForNewClass dona una còpia', (() => {
  const s = settingsForNewClass(parsed!);
  s.customSubjects!.push(robot);
  return parsed!.settings.customSubjects!.length === 1;
})());

// Importar a una classe que ja té activitats
{
  const target = g('B');
  const existing = [act('b1', 'A1', { groupId: 'B', title: ' control ' }), act('b2', 'A2', { groupId: 'B', title: 'Altra' })];
  let n = 0;
  const plan = planStructureImport({ file: parsed!, targetGroup: target, targetActivities: existing, now: '2026-10-11T00:00:00Z', newId: () => `nou${++n}` });
  check("no duplica les que la classe ja té", plan.skippedDuplicates.join() === 'Control' && !plan.toCreate.some(a => a.title === 'Control'));
  check('la fórmula apunta a l\'activitat que ja hi era',
    plan.toCreate.find(a => a.title === 'Mitjana')?.config?.calculatedConfig?.formula === 'MITJANA(A1, A3)',
    plan.toCreate.map(a => `${a.title}:${a.code}:${a.config?.calculatedConfig?.formula ?? ''}`).join());
  check('codis i ids nous de la classe destí', plan.toCreate.every(a => a.groupId === 'B' && a.id.startsWith('nou')));
  check('afegeix les matèries pròpies que falten', plan.subjectsToAdd.map(s => s.code).join() === 'CUSTOM_ROBOT');
  check('a una classe amb activitats, les noves no porten posició', plan.toCreate.every(a => a.position === undefined));
}

// Importar a una classe nova conserva l'ordre manual
{
  const ordered = activities.map(a => ({ ...a, position: { control: 2, dictat: 0, mitjana: 1, robot: 3 }[a.id as 'control'] }));
  const f = parseClassStructure(JSON.parse(JSON.stringify(buildClassStructure({ group: source, activities: ordered, sharedBy: '', now: '2026-10-11T00:00:00Z' }))))!;
  let n = 0;
  const plan = planStructureImport({ file: f, targetGroup: g('C', settingsForNewClass(f) as Partial<Group>), targetActivities: [], now: '2026-10-11T00:00:00Z', newId: () => `c${++n}` });
  const byPos = [...plan.toCreate].sort((a, b) => a.position! - b.position!).map(a => a.title).join();
  check('a una classe nova es conserva l\'ordre de les columnes', byPos === 'Dictat,Mitjana,Control,Robot', byPos);
  check('a una classe nova amb els ajustos no cal afegir matèries', plan.subjectsToAdd.length === 0);
}

// Nom del fitxer descarregat: sense accents (si no, Chrome desa «download»)
import { asciiFileName } from '../src/services/native/platform';
check('nom de descàrrega sense accents',
  asciiFileName('Estructura_5è_A.json') === 'Estructura_5e_A.json'
  && asciiFileName("Rubrica_Rúbrica_d'expressió·oral.json") === 'Rubrica_Rubrica_d_expressiooral.json'
  && asciiFileName('Còpia 2026-10-11.json') === 'Copia_2026-10-11.json'
  && asciiFileName('???.json') === 'fitxer.json');
