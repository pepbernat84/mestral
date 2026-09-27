/**
 * tests/picker-bridge.test.ts
 * App d'iPhone/iPad: tornada del selector de Google Drive obert a Safari.
 */
import { check } from './helpers';
import { buildPickerReturnUrl, parsePickerReturnUrl } from '../src/services/gdrive/picker-bridge';

const STATE = '0123456789abcdef0123456789abcdef';
const files = [{ id: '1AbC_def-GhIjKlMnOp', name: '5è A · Mestral.json' }, { id: '1ZyX_wvu-TsRqPoNmLk', name: 'Rúbrica «Exposició oral»' }];

const url = buildPickerReturnUrl(STATE, files);
check("l'adreça de tornada obre l'app (mestral://)", url.startsWith('mestral://picker?'));
const back = parsePickerReturnUrl(url, STATE);
check('els fitxers triats arriben sencers (també amb accents i símbols)', JSON.stringify(back) === JSON.stringify(files));

check('cancel·lar retorna una llista buida', JSON.stringify(parsePickerReturnUrl(buildPickerReturnUrl(STATE, null), STATE)) === '[]');
check("una resposta amb un altre «state» s'ignora (una altra pàgina no hi pot colar fitxers)",
  parsePickerReturnUrl(buildPickerReturnUrl('f'.repeat(32), files), STATE) === null);
check("una adreça que no és del selector s'ignora", parsePickerReturnUrl('https://mestral.online/?state=' + STATE, STATE) === null);

const evil = `mestral://picker?state=${STATE}&files=${encodeURIComponent(JSON.stringify([{ id: '../../etc', name: 'x' }, { id: 'curt', name: 'y' }, { id: '1AbC_def-GhIjKlMnOp', name: 7 }]))}`;
const filtered = parsePickerReturnUrl(evil, STATE);
check('els identificadors estranys es descarten', filtered?.length === 1 && filtered[0].id === '1AbC_def-GhIjKlMnOp' && filtered[0].name === '');
check('un JSON malmès no fa petar res', JSON.stringify(parsePickerReturnUrl(`mestral://picker?state=${STATE}&files=%7Bno`, STATE)) === '[]');
