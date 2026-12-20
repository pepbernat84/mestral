/**
 * tests/trash.test.ts — paperera.
 */
import { check } from './helpers';
import { restored, trashItems } from '../src/services/safety/trash';

const items = trashItems({
  activities: [
    { id: 'a1', title: 'Control', code: 'A1', term: 'T1', isDeleted: true, updatedAt: '2026-12-10', evaluationType: 'NUMERIC' } as any,
    { id: 'a2', title: 'Viva', isDeleted: false, updatedAt: '2026-12-12' } as any,
    { id: 'att', title: 'Assistència', isDeleted: true, updatedAt: '2026-12-13', evaluationType: 'ATTENDANCE' } as any,
  ],
  students: [{ id: 's1', name: 'Pau', firstSurname: 'Bernat', fullName: 'Bernat, Pau', isDeleted: true, updatedAt: '2026-12-15' } as any],
  groups: [{ id: 'g1', name: '5è B', academicYear: '2025-2026', isDeleted: true, updatedAt: '2026-12-01' } as any],
});
check('només el que està esborrat, sense assistència, el més recent primer', items.map(i => i.id).join() === 's1,a1,g1');
check('detall', items.find(i => i.id === 'a1')!.detail === 'A1 · 1r trim.' && items.find(i => i.id === 'g1')!.detail === '2025-2026');
const r = restored({ id: 'x', isDeleted: true, updatedAt: '2026-01-01' } as any, '2026-12-20T10:00:00Z');
check('recuperar: ja no està esborrat i porta data nova (guanya a la sincronització)', r.isDeleted === false && r.updatedAt === '2026-12-20T10:00:00Z');
