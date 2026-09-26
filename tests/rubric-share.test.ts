/**
 * tests/rubric-share.test.ts
 * Format del fitxer de rúbrica compartida per Drive.
 */
import { check } from './helpers';
import { parseSharedRubric, rubricFileName, isValidEmail, RUBRIC_FILE_PREFIX } from '../src/services/rubrics/rubric-share-format';

const template = {
  id: 'tmpl-1',
  title: 'Exposició oral',
  category: 'PERSONAL',
  createdAt: '2026-09-26T10:00:00Z',
  updatedAt: '2026-09-26T10:00:00Z',
  criteria: [{ id: 'c1', title: 'Claredat', weight: 1, levels: [{ title: 'Excel·lent', points: 4, description: 'x' }] }],
};
const file = { app: 'Mestral', kind: 'RUBRIC', version: 1, sharedBy: 'a@b.c', sharedAt: '2026-09-26T10:00:00Z', template };

check('un fitxer de rúbrica vàlid es llegeix', parseSharedRubric(file)?.title === 'Exposició oral');
check('una classe no es confon amb una rúbrica', parseSharedRubric({ app: 'Mestral', version: 1, entities: {} }) === null);
check("un fitxer d'una altra app es rebutja", parseSharedRubric({ ...file, app: 'Altres' }) === null);
check('una rúbrica sense criteris vàlids es rebutja',
  parseSharedRubric({ ...file, template: { ...template, criteria: [{ id: 'c', title: '', weight: 1, levels: [] }] } }) === null);
check('camps nous de versions futures es conserven',
  (parseSharedRubric({ ...file, template: { ...template, campNou: 1 } }) as any)?.campNou === 1);
check('el nom del fitxer porta el prefix i no té caràcters estranys',
  rubricFileName('Treball / grup: 1r?') === `${RUBRIC_FILE_PREFIX}Treball_grup_1r_.json`);
check('correus vàlids i no vàlids', isValidEmail('nom@educaib.eu') && !isValidEmail('nom@') && !isValidEmail('sense arrova'));
