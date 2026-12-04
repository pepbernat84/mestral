/**
 * tests/feedback-message.test.ts — el correu de «Suggeriments».
 */
import { check } from './helpers';
import { buildFeedbackMessage, describeDevice, FEEDBACK_ADDRESS } from '../src/services/feedback/feedback-message';

const WIN_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';
const WIN_EDGE = WIN_CHROME + ' Edg/142.0.0.0';
const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const CHROMEBOOK = 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';

check('reconeix els ordinadors habituals dels centres', [
  describeDevice(WIN_CHROME) === 'Windows · Chrome',
  describeDevice(WIN_EDGE) === 'Windows · Edge',
  describeDevice(MAC_SAFARI) === 'Mac · Safari',
  describeDevice(IPHONE) === 'iPhone · Safari',
  describeDevice(CHROMEBOOK) === 'Chromebook · Chrome',
  describeDevice('') === 'Altre sistema · altre navegador',
].every(Boolean));

const m = buildFeedbackMessage('1.30.5', WIN_CHROME, 'app');
check('el correu va a l\'adreça de contacte, amb assumpte i preguntes', m.mailtoUrl.startsWith(`mailto:${FEEDBACK_ADDRESS}?subject=`) && m.body.includes('Què et falta'));
check('porta la versió i el tipus d\'ordinador (per reproduir errors)', m.body.includes('Mestral 1.30.5 · Windows · Chrome · app'));
check('l\'enllaç de Gmail obre la redacció amb destinatari, assumpte i text', (() => {
  const u = new URL(m.gmailUrl);
  return u.hostname === 'mail.google.com' && u.searchParams.get('view') === 'cm' && u.searchParams.get('to') === FEEDBACK_ADDRESS
    && u.searchParams.get('su') === m.subject && u.searchParams.get('body') === m.body;
})());
check('el text del mailto es pot llegir sencer (accents i salts de línia ben codificats)', decodeURIComponent(m.mailtoUrl.split('body=')[1]) === m.body);
check('no porta cap dada personal ni de classes: només el que es veu aquí', !/@(?!mestral)/.test(m.body) && !/alumn[ea]s?:/i.test(m.body));
