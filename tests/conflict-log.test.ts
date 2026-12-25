/**
 * tests/conflict-log.test.ts — registre de canvis sobreescrits (auditoria de desembre de 2026):
 * que no s'ompli l'espai del navegador ni es perdin conflictes nous en silenci.
 */
import { check } from './helpers';
import { ConflictLogEntry, fitEntries } from '../src/services/gdrive/conflict-log';
import { discardedPart, restoredEntity } from '../src/services/gdrive/conflict-restore';

const entry = (i: number, resolved = false): ConflictLogEntry => ({
  id: `c${i}`, groupId: 'g', entityType: 'grade', entityId: `e${i}`, entityName: '', keptSummary: '', discardedSummary: '',
  keptUpdatedAt: '', discardedUpdatedAt: '', discardedWasLocal: true, discardedItem: null, detectedAt: '', resolved,
});

{
  const list = Array.from({ length: 60 }, (_, i) => entry(i, i % 2 === 1));
  check('com a molt 50 entrades', fitEntries(list, () => true)!.length === 50);
  const room = (n: number) => (l: ConflictLogEntry[]) => l.length <= n;
  const some = fitEntries(list, room(30))!;
  check('sense espai: primer se\'n van els ja revisats', some.length === 25 && some.every(e => !e.resolved));
  const few = fitEntries(list, room(10))!;
  check('i després els més antics: els nous sempre hi són', few.length > 0 && few.length <= 10 && few[0].id === 'c0');
  check('una sola entrada, si només hi cap una', fitEntries(list, room(1))!.length === 1);
  check('emmagatzematge bloquejat: no falla', fitEntries(list, () => false) === null);
}

{
  const logo = 'data:image/png;base64,' + 'x'.repeat(200_000);
  const kept = { id: 'g', name: '5è B', schoolLogo: logo, timetable: [{ id: 'h' }], updatedAt: '2026-12-02' };
  const lost = { id: 'g', name: '5è A', schoolLogo: logo, timetable: [{ id: 'h' }], updatedAt: '2026-12-01', updatedBy: 'x' };
  const byField = discardedPart('group', kept, lost, ['name']);
  check('d\'una classe només es guarden els camps perduts', JSON.stringify(byField.item).length < 200 && byField.item.name === '5è A' && byField.item.updatedBy === 'x');
  const noBase = discardedPart('group', kept, lost, undefined);
  check('sense versió de partida, els que són diferents', noBase.fields!.join() === 'name' && noBase.item.schoolLogo === undefined);
  const back = restoredEntity('group', { ...kept, driveFileId: 'F' }, noBase.item, noBase.fields, '2026-12-03');
  check('recuperar-los no toca la resta de la configuració', back.name === '5è A' && back.schoolLogo === logo && back.driveFileId === 'F' && Array.isArray(back.timetable));
  let refused = false;
  try { restoredEntity('group', undefined, noBase.item, noBase.fields, '2026-12-03'); } catch { refused = true; }
  check('si la classe ja no hi és, no se\'n crea mitja', refused);
  check('un alumne es guarda sencer', discardedPart('student', { id: 's' }, { id: 's', notes: 'x' }, ['notes']).item.notes === 'x');
}
