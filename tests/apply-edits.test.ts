/** tests/apply-edits.test.ts — desar un formulari sense trepitjar el que ha canviat mentrestant. */
import { check } from './helpers';
import { applyEdits } from '../src/services/forms/apply-edits';

const opened = { id: 'a', title: 'Control', weight: 1, color: undefined as string | undefined, config: { max: 10 }, updatedAt: '1' };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

check('només el que s\'ha tocat: el títol és nostre i el pes, el del co-tutor',
  same(applyEdits({ ...opened, weight: 2, updatedAt: '2' }, opened, { ...opened, title: 'Control 1' }), { ...opened, title: 'Control 1', weight: 2, updatedAt: '2' }));
check('sense tocar res, queda el que hi ha ara', same(applyEdits({ ...opened, title: 'Un altre' }, opened, { ...opened }), { ...opened, title: 'Un altre' }));
check('un camp buidat s\'esborra', !('color' in applyEdits({ ...opened, color: 'sky' }, { ...opened, color: 'sky' }, { ...opened, color: undefined })));
check('un camp nou s\'afegeix', applyEdits({ ...opened }, opened, { ...opened, color: 'sky' }).color === 'sky');
check('un camp que aquest formulari no coneix es conserva', (applyEdits({ ...opened, locked: true } as any, opened as any, { ...opened, title: 'x' } as any) as any).locked === true);
check('objectes iguals amb les claus en un altre ordre no són cap canvi',
  same(applyEdits({ v: { a: 9, b: 9 } }, { v: { a: 1, b: 2 } }, { v: { b: 2, a: 1 } }), { v: { a: 9, b: 9 } }));
check('la data no la posa el formulari', applyEdits({ ...opened, updatedAt: '5' }, opened, { ...opened, updatedAt: '9' }).updatedAt === '5');
check('no toca l\'original', (() => { const latest = { ...opened }; applyEdits(latest, opened, { ...opened, title: 'x' }); return latest.title === 'Control'; })());
