/**
 * tests/rubric-levels.test.ts
 * Rúbriques en blanc, nombre de nivells, i activitats «Sí / No / A vegades».
 */
import { check } from './helpers';
import { blankRubric, blankCriterion, rubricLevelCount, rubricHasContent, levelsToDropHaveContent, resizeRubricLevels, untitledCriteria, fillUntitledCriteria, criteriaListLabel } from '../src/services/rubrics/rubric-levels';
import { yesNoLevels, isYesNoScale } from '../src/services/activities/yes-no-scale';
import { quickLevelForKey, typedLevel } from '../src/components/grading/cells/quick-level';
import { qualitativeLevelScore } from '../src/services/calculations/grade-normalization';
import { DEFAULT_QUALITATIVE_LEVELS, RubricCriterionConfig } from '../src/types/models';

// Rúbrica nova: en blanc
const blank = blankRubric();
check('una rúbrica nova és un sol criteri en blanc', blank.length === 1 && blank[0].title === '' && blank[0].levels.every(l => l.title === '' && l.description === ''));
check('per defecte té 4 nivells, de 4 punts a 1', blank[0].levels.map(l => l.points).join() === '4,3,2,1');
check('una rúbrica en blanc no té contingut', !rubricHasContent(blank));
check('blankRubric(5): 5 nivells', rubricLevelCount(blankRubric(5)) === 5 && blankCriterion(3).levels.map(l => l.points).join() === '3,2,1');

// Canviar el nombre de nivells
const written: RubricCriterionConfig[] = [{
  id: 'c', title: 'Claredat', weight: 1,
  levels: [
    { title: 'Excel·lent', points: 4, description: 'a' },
    { title: 'Notable', points: 3, description: 'b' },
    { title: 'Suficient', points: 2, description: 'c' },
    { title: 'Insuficient', points: 1, description: 'd' },
  ],
}];
check('té contingut', rubricHasContent(written));
const five = resizeRubricLevels(written, 5);
check('de 4 a 5 nivells: es conserven els textos i es renumeren els punts',
  five[0].levels.length === 5 && five[0].levels[0].title === 'Excel·lent' && five[0].levels[3].title === 'Insuficient' &&
  five[0].levels[4].title === '' && five[0].levels.map(l => l.points).join() === '5,4,3,2,1');
const three = resizeRubricLevels(written, 3);
check('de 4 a 3 nivells: es perd el darrer', three[0].levels.map(l => l.title).join() === 'Excel·lent,Notable,Suficient' && three[0].levels.map(l => l.points).join() === '3,2,1');
check('avisa si els nivells que sobren tenen text', levelsToDropHaveContent(written, 3) && !levelsToDropHaveContent(blankRubric(4), 3));
check("l'original no es modifica", written[0].levels.length === 4);

const custom: RubricCriterionConfig[] = [{ id: 'c', title: 'X', weight: 1, levels: [{ title: 'A', points: 10, description: '' }, { title: 'B', points: 6, description: '' }, { title: 'C', points: 2, description: '' }] }];
const custom4 = resizeRubricLevels(custom, 4);
check('si el docent havia canviat els punts, es respecten', custom4[0].levels.map(l => l.points).join() === '10,6,2,1');
check('els límits: entre 2 i 6 nivells', rubricLevelCount(resizeRubricLevels(written, 9)) === 6 && rubricLevelCount(resizeRubricLevels(written, 1)) === 2);

// Sí / No / A vegades
const yn = yesNoLevels();
check('escala Sí / No / A vegades', yn.map(l => l.label).join() === 'Sí,A vegades,No' && isYesNoScale(yn) && !isYesNoScale(DEFAULT_QUALITATIVE_LEVELS));
check('per a la mitjana: Sí 10, A vegades 5, No 0',
  qualitativeLevelScore('SI', yn) === 10 && qualitativeLevelScore('AV', yn) === 5 && qualitativeLevelScore('NO', yn) === 0);
check('cada activitat rep una còpia (canviar-la no toca la plantilla)', (() => { const a = yesNoLevels(); a[0].numericalEquivalent = 9; return yesNoLevels()[0].numericalEquivalent === 10; })());

// Tecles ràpides
check('Sí / No: S, N, A i 1, 2, 3',
  quickLevelForKey('S', yn)?.code === 'SI' && quickLevelForKey('N', yn)?.code === 'NO' && quickLevelForKey('A', yn)?.code === 'AV' &&
  quickLevelForKey('1', yn)?.code === 'SI' && quickLevelForKey('3', yn)?.code === 'NO' && quickLevelForKey('4', yn) === undefined);
check("l'escala oficial manté E, N, S, A i 1..4",
  quickLevelForKey('E', DEFAULT_QUALITATIVE_LEVELS)?.code === 'AE' && quickLevelForKey('A', DEFAULT_QUALITATIVE_LEVELS)?.code === 'NA' &&
  quickLevelForKey('S', DEFAULT_QUALITATIVE_LEVELS)?.code === 'AS' && quickLevelForKey('2', DEFAULT_QUALITATIVE_LEVELS)?.code === 'AN');
check('altres tecles no fan res', quickLevelForKey('Z', yn) === undefined && quickLevelForKey('Enter', yn) === undefined);

// Criteris sense títol: s'avisa en desar i, si es desa igualment, es diuen «Criteri N»
{
  const crit = (title: any) => ({ id: 'c', title, weight: 1, levels: [{ title: '', points: 1, description: '' }] });
  const criteria = [crit('Fluïdesa'), crit(''), crit('  '), crit(undefined)];
  check('es detecten els criteris sense títol (buits, només espais o sense camp)', untitledCriteria(criteria as any).join() === '2,3,4');
  check('si es desa igualment, es diuen «Criteri N»',
    fillUntitledCriteria(criteria as any).map(c => c.title).join('|') === 'Fluïdesa|Criteri 2|Criteri 3|Criteri 4');
  check('el missatge diu quins', criteriaListLabel([2]) === 'el criteri 2' && criteriaListLabel([2, 4]) === 'els criteris 2 i 4' && criteriaListLabel([1, 3, 4]) === 'els criteris 1, 3 i 4');
}

// Escriure el codi sencer en una cel·la qualitativa (abans «AE» posava NA + AE a dos alumnes)
{
  const L = DEFAULT_QUALITATIVE_LEVELS;
  const a = typedLevel('A', L);
  check('la «A» sola espera la segona lletra (i, si no n\'arriba cap, és NA)', a.wait && !a.level && a.fallback?.code === 'NA');
  check('«AE», «AN», «AS» i «NA» escrits sencers posen aquell nivell',
    typedLevel('AE', L).level?.code === 'AE' && typedLevel('AN', L).level?.code === 'AN' && typedLevel('as', L).level?.code === 'AS' && typedLevel('NA', L).level?.code === 'NA');
  check('la «N» espera (pot ser NA) i, sola, és AN', typedLevel('N', L).wait && typedLevel('N', L).fallback?.code === 'AN');
  check('E, S i els números són immediats',
    typedLevel('E', L).level?.code === 'AE' && !typedLevel('E', L).wait && typedLevel('S', L).level?.code === 'AS' && typedLevel('3', L).level?.code === 'AS');
  const yn = [
    { code: 'SI', label: 'Sí', shortLabel: 'Sí', color: '' },
    { code: 'NO', label: 'No', shortLabel: 'No', color: '' },
    { code: 'AV', label: 'A vegades', shortLabel: 'A vegades', color: '' },
  ] as any;
  check('a l\'escala Sí/No les inicials continuen sent immediates',
    typedLevel('S', yn).level?.code === 'SI' && typedLevel('N', yn).level?.code === 'NO' && typedLevel('A', yn).level?.code === 'AV');
}
