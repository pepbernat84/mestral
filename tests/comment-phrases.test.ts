/**
 * tests/comment-phrases.test.ts
 * Banc de frases per als comentaris del butlletí.
 */
import { check } from './helpers';
import { fillPhrase, appendPhrase, phraseScore, suggestPhrases, groupPhrasesByCategory, EXAMPLE_PHRASES } from '../src/services/reports/comment-phrases';
import { CommentPhrase } from '../src/types/models';

check('{nom} es canvia pel nom (qualsevol majúscula)', fillPhrase('{nom} llegeix bé. Ànims, {Nom}!', 'Aina') === 'Aina llegeix bé. Ànims, Aina!');
check('afegir una frase posa el punt i l\'espai que calen',
  appendPhrase('', 'Hola.') === 'Hola.' && appendPhrase('Bon trimestre.', 'Segueix així.') === 'Bon trimestre. Segueix així.'
  && appendPhrase('Bon trimestre', 'Segueix així.') === 'Bon trimestre. Segueix així.');

const ctx = { levelByArea: { MATES: 'AE', CATALA: 'NA' }, overallLevel: 'AS' };
check('àrea i nivell: només si l\'alumne té aquell nivell en aquella àrea',
  phraseScore({ area: 'MATES', level: 'AE' }, ctx) === 3 && phraseScore({ area: 'MATES', level: 'NA' }, ctx) === -1);
check('només àrea: si l\'alumne té nota a l\'àrea', phraseScore({ area: 'CATALA' }, ctx) === 2 && phraseScore({ area: 'ANGLES' }, ctx) === -1);
check('només nivell: segons el nivell global', phraseScore({ level: 'AS' }, ctx) === 1 && phraseScore({ level: 'AE' }, ctx) === -1);

const now = '2026-10-22T00:00:00Z';
const ph = (id: string, extra: Partial<CommentPhrase>): CommentPhrase => ({ id, text: id, createdAt: now, updatedAt: now, ...extra });
const list = [ph('general', {}), ph('global AS', { level: 'AS' }), ph('mates AE', { area: 'MATES', level: 'AE' }), ph('mates NA', { area: 'MATES', level: 'NA' }), ph('català', { area: 'CATALA' }), ph('esborrada', { area: 'MATES', level: 'AE', isDeleted: true })];
check('suggeriments: primer els més específics, sense els que no encaixen ni els esborrats',
  suggestPhrases(list, ctx).map(p => p.id).join() === 'mates AE,català,global AS');
check('agrupades per categoria, «Altres» al final',
  groupPhrasesByCategory([ph('b', { category: 'Zeta' }), ph('a', {}), ph('c', { category: 'Actitud' })]).map(([k]) => k).join() === 'Actitud,Zeta,Altres');
check('les frases d\'exemple fan servir nivells i àrees vàlids',
  EXAMPLE_PHRASES.length >= 10 && EXAMPLE_PHRASES.every(p => !p.level || ['AE', 'AN', 'AS', 'NA'].includes(p.level)));
