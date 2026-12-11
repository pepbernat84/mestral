/**
 * tests/replace-equal-deep.test.ts — reaprofitar els objectes que no canvien
 * (perquè la graella no torni a pintar totes les cel·les a cada nota).
 */
import { check } from './helpers';
import { replaceEqualDeep } from '../src/db/replace-equal-deep';

const grade = (id: string, score: number) => ({ id, studentId: 's', activityId: id, value: { type: 'NUMERIC', score }, updatedAt: 'x' });
{
  const prev = [grade('a', 5), grade('b', 6), grade('c', 7)];
  const same = JSON.parse(JSON.stringify(prev));
  check('tot igual: torna la mateixa llista (cap canvi per a React)', replaceEqualDeep(prev, same) === prev);

  const changed = JSON.parse(JSON.stringify(prev)); changed[1].value.score = 9;
  const out = replaceEqualDeep(prev, changed);
  check('una nota canviada: llista nova, però les altres són els mateixos objectes',
    out !== prev && out[0] === prev[0] && out[2] === prev[2] && out[1] !== prev[1] && out[1].value.score === 9);
  check('...i dins la canviada, el que no ha canviat també es reaprofita', (out[1] as any).studentId === 's');

  const inserted = [grade('z', 1), ...JSON.parse(JSON.stringify(prev))];
  const out2 = replaceEqualDeep(prev, inserted);
  check('un registre nou al principi no fa canviar els altres (s\'aparellen per id)',
    out2[1] === prev[0] && out2[2] === prev[1] && out2[3] === prev[2] && out2.length === 4);

  const removed = JSON.parse(JSON.stringify(prev)).slice(1);
  const out3 = replaceEqualDeep(prev, removed);
  check('un registre esborrat: llista nova amb els mateixos objectes', out3 !== prev && out3[0] === prev[1] && out3.length === 2);
}
{
  check('valors simples i null', replaceEqualDeep(1, 2) === 2 && replaceEqualDeep(null, null) === null && replaceEqualDeep({ a: 1 }, undefined) === undefined);
  const prev = { a: 1, b: { c: 2 } };
  check('un camp nou fa un objecte nou', replaceEqualDeep(prev, { a: 1, b: { c: 2 }, d: 3 }) !== prev);
  check('un camp tret fa un objecte nou', replaceEqualDeep(prev, { a: 1 } as any) !== prev);
  const d = new Date();
  check('el que no és un objecte pla es compara per identitat', replaceEqualDeep({ d }, { d: new Date(d) }).d !== d);
}
