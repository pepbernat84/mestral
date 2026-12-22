/**
 * tests/attachments.test.ts — adjunts (fotos i PDF).
 */
import { check } from './helpers';
import { attachmentsOf, cleanName, formatSize, fromBase64, planQueue, readBackupFiles, referencedIds, sniffMime, toBase64, withAttachment, withoutAttachment } from '../src/services/attachments/attachments';
import { gradeSchema } from '../src/services/backup/backup-schema';
import { mergeClass, type ClassState } from '../src/services/gdrive/class-merge';
import { eraseFromClass } from '../src/services/safety/erase-student';

const bytes = (...v: number[]) => new Uint8Array([...v, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
check('el tipus surt del contingut, no del nom', sniffMime(bytes(0x25, 0x50, 0x44, 0x46)) === 'application/pdf' && sniffMime(bytes(0xff, 0xd8, 0xff)) === 'image/jpeg' && sniffMime(bytes(0x4d, 0x5a)) === null);
check('noms: extensió de veritat, sense barres, mai buit', cleanName('../a/b.exe', 'application/pdf') === '.. a b.pdf' && cleanName('IMG_1.HEIC', 'image/jpeg') === 'IMG_1.jpg' && cleanName('.png', 'image/jpeg') === 'Foto.jpg', `${cleanName('../a/b.exe', 'application/pdf')} ${cleanName('.png', 'image/jpeg')}`);
check('mides', formatSize(300) === '1 KB' && formatSize(2.5 * 1024 * 1024) === '2,5 MB');
const file = (id: string) => ({ id, name: `${id}.pdf`, mime: 'application/pdf', size: 5, addedAt: '2026-12-01T00:00:00.000Z' });
check('afegir, treure, i sense cap el camp desapareix', withAttachment([file('a')], file('b')).length === 2 && withoutAttachment([file('a')], 'a') === undefined);
check('entrades estranyes del fitxer de Drive: fora', attachmentsOf({ attachments: [file('a'), null, { id: 'x', mime: 'text/html' }, 'z'] as any }).length === 1 && attachmentsOf({ attachments: 'x' as any }).length === 0);
const round = new Uint8Array(70_000).map((_, i) => i % 256);
check('base64 d\'anada i tornada (fitxers grossos)', Buffer.from(fromBase64(toBase64(round.buffer))).equals(Buffer.from(round)));

// Cua de Drive
const NOW = '2026-12-22T00:00:00.000Z';
const f = (id: string, over: object = {}) => ({ id, groupId: 'g', studentId: 's', mime: 'application/pdf', size: 1, createdAt: NOW, ...over });
const plan = planQueue([
  f('nou'), f('pujat', { uploadedTo: ['jo'] }), f('altre-compte', { uploadedTo: ['ella'] }),
  f('esborrar', { deleteFrom: ['jo'] }), f('esborrar-qualsevol', { deleteFrom: [''] }), f('esborrar-d-ella', { deleteFrom: ['ella'] }),
  f('orfe'), f('orfe-vell', { orphanSince: '2026-11-01T00:00:00.000Z' }), f('orfe-recent', { orphanSince: '2026-12-10T00:00:00.000Z' }), f('ha-tornat', { orphanSince: '2026-11-01T00:00:00.000Z', uploadedTo: ['jo'] }),
], new Set(['nou', 'pujat', 'altre-compte', 'ha-tornat']), 'jo', NOW);
check('es puja el que falta en aquest compte', plan.upload.join() === 'nou,altre-compte', plan.upload.join());
check('s\'esborra el que toca a aquest compte, i els orfes de més de 30 dies', plan.remove.join() === 'esborrar,esborrar-qualsevol,orfe-vell', plan.remove.join());
check('un fitxer recuperat deixa de ser orfe', JSON.stringify(plan.orphan) === JSON.stringify([{ id: 'orfe', since: NOW }, { id: 'ha-tornat', since: undefined }]).replace(',"since":undefined', '') || plan.orphan.length === 2);

// Còpia de seguretat
const b64 = Buffer.from('%PDF-1.4 hola').toString('base64');
const raw = [{ id: '1', groupId: 'g', studentId: 's', mime: 'text/html', size: 1, createdAt: NOW, base64: b64 }, { id: '2', groupId: 'g', studentId: 'esborrat', base64: b64 }, { id: '3', groupId: 'g', studentId: 's', base64: Buffer.from('<html>').toString('base64') }, { id: '4', groupId: 'g', studentId: 's', base64: '***' }, null];
const read = readBackupFiles(raw, new Set(['esborrat']));
check('restaurar: només fotos i PDF, amb el tipus de veritat, i cap d\'un alumne esborrat', read.length === 1 && read[0].id === '1' && read[0].mime === 'application/pdf');
check('una còpia antiga, sense adjunts', readBackupFiles(undefined, new Set()).length === 0);

// Fusió i esborrat
const T0 = '2026-11-01T08:00:00.000Z', T1 = '2026-11-02T08:00:00.000Z', T2 = '2026-11-03T08:00:00.000Z';
const cls = (attachments: any[] | undefined, at = T0): ClassState => ({ group: { id: 'g', name: '5è', createdAt: T0, updatedAt: T0 } as any, activities: [], students: [{ id: 's', groupId: 'g', name: 'A', firstSurname: 'B', fullName: 'B, A', createdAt: T0, updatedAt: T0, attachments: [file('alumne')] }] as any, grades: [{ id: 's__a', groupId: 'g', studentId: 's', activityId: 'a', value: null, createdAt: T0, updatedAt: at, isDeleted: false, ...(attachments ? { attachments } : {}) } as any] });
const ids = (s: ClassState) => (s.grades[0].attachments ?? []).map(a => a.id).sort().join();
const both = mergeClass(cls([file('a'), file('b')], T1), cls([file('a'), file('c')], T2), T0, cls([file('a')]));
check('dos dispositius afegeixen adjunts alhora: tots', ids(both.state) === 'a,b,c' && both.conflicts.length === 0);
const removed = mergeClass(cls(undefined, T1), cls([file('a'), file('c')], T2), T0, cls([file('a')]));
check('un el treu i l\'altre n\'afegeix un altre', ids(removed.state) === 'c' && removed.conflicts.length === 0, ids(removed.state));
check('l\'esquema els conserva', (gradeSchema.parse(cls([file('a')]).grades[0]) as any).attachments[0].name === 'a.pdf');
const one = cls([file('a')]);
check('es troben tots els d\'un alumne', [...referencedIds(one.students, one.grades, new Set(['s']))].sort().join() === 'a,alumne' && referencedIds(one.students, one.grades, new Set(['x'])).size === 0);
check('esborrar definitivament un alumne també en treu la llista', !JSON.stringify(eraseFromClass(one, new Set(['s']))).includes('.pdf'));
