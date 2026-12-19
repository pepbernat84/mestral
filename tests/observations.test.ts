/**
 * tests/observations.test.ts — registre d'observacions de l'alumne.
 */
import { check } from './helpers';
import {
  authorLabel, classObservations, createObservation, observationTag, observationsOf,
  removeObservation, sortObservations, todayISO, upsertObservation,
} from '../src/services/students/observations';
import { COLLECTION_FIELDS, mergeFields } from '../src/services/gdrive/merge-entities';
import { validateSyncPayload } from '../src/services/backup/backup-schema';

const T0 = '2026-12-01T10:00:00.000Z';
const o = (id: string, date: string, createdAt: string, tag: any = 'OTHER', text = id) => ({ id, date, tag, text, createdAt });

check('de la més nova a la més antiga; el mateix dia, la darrera escrita primer',
  sortObservations([o('a', '2026-10-01', '1'), o('b', '2026-11-05', '1'), o('c', '2026-11-05', '2')]).map(x => x.id).join() === 'c,b,a');

const created = createObservation({ date: '2026-12-02', tag: 'WORK', text: '  No ha portat els deures  ' }, 'tutora@escola.cat', new Date(T0));
check('crear: text net, autor i data de creació', created.text === 'No ha portat els deures' && created.author === 'tutora@escola.cat' && created.createdAt === T0 && !!created.id);

const list = upsertObservation([o('a', '2026-10-01', '1')], created);
check('afegir i substituir pel mateix id', list.length === 2 && upsertObservation(list, { ...created, text: 'nou' }).find(x => x.id === created.id)!.text === 'nou');
check('esborrar', removeObservation(list, 'a').length === 1);
check('les esborrades o buides no surten', observationsOf({ observations: [o('a', '2026-10-01', '1'), { ...o('b', '2026-10-02', '1'), isDeleted: true }, o('c', '2026-10-03', '1', 'OTHER', '')] }).map(x => x.id).join() === 'a');
check('etiqueta desconeguda (d\'una versió més nova) es mostra com «Altres»', observationTag('XYZ').code === 'OTHER' && observationTag('BEHAVIOUR').label === 'Comportament');

const students = [
  { id: 's1', observations: [o('a', '2026-10-01', '1', 'WORK', 'Deures fets'), o('b', '2026-11-01', '1', 'BEHAVIOUR', 'Ha molestat')] },
  { id: 's2', observations: [o('c', '2026-10-15', '1', 'WORK', 'Sense deures')] },
  { id: 's3' },
];
check('diari de la classe barrejat i en ordre', classObservations(students).map(x => x.observation.id).join() === 'b,c,a');
check('filtre per alumne', classObservations(students, { studentId: 's2' }).map(x => x.observation.id).join() === 'c');
check('filtre per etiqueta', classObservations(students, { tag: 'WORK' }).map(x => x.observation.id).join() === 'c,a');
check('cerca sense majúscules', classObservations(students, { text: 'DEURES' }).length === 2);
check('dates des de / fins a', classObservations(students, { from: '2026-10-10', to: '2026-10-31' }).map(x => x.observation.id).join() === 'c');

check('autor: «Tu» o la part del correu', authorLabel('a@b.cat', 'A@b.cat') === 'Tu' && authorLabel('cotutor@b.cat', 'a@b.cat') === 'cotutor' && authorLabel(undefined) === null);
check('data d\'avui en format AAAA-MM-DD (hora local)', todayISO(new Date(2026, 0, 5, 23, 30)) === '2026-01-05');

// Sincronització: dos co-tutors apunten una observació alhora → es queden totes dues
const st = (over: object = {}, at = T0) => ({ id: 's1', groupId: 'g', name: 'A', firstSurname: 'B', fullName: 'B, A', createdAt: T0, updatedAt: at, isDeleted: false, ...over }) as any;
const base = st({ observations: [o('a', '2026-10-01', '1')] });
const local = st({ observations: [o('a', '2026-10-01', '1'), o('tutora', '2026-12-01', '2')] }, '2026-12-01T11:00:00.000Z');
const remote = st({ observations: [o('a', '2026-10-01', '1'), o('cotutor', '2026-12-01', '3')] }, '2026-12-01T12:00:00.000Z');
const merged = mergeFields(base, local, remote, COLLECTION_FIELDS.student);
check('fusió: les observacions de tots dos co-tutors es conserven',
  merged.entity.observations.map((x: any) => x.id).sort().join() === 'a,cotutor,tutora' && !merged.overlap);

// El fitxer de Drive amb observacions és vàlid
const T = T0;
const payload = {
  version: 1, groupId: 'g', groupName: '5è', academicYear: '2026-2027', lastSyncedAt: T, syncedBy: 'a@b.cat', deviceOrigin: 'd',
  entities: { group: { id: 'g', name: '5è', academicYear: '2026-2027', createdAt: T, updatedAt: T, isDeleted: false }, students: [st({ observations: [created] })], grades: [], activities: [] },
};
const res: any = validateSyncPayload(payload as any);
check('el fitxer de sincronització amb observacions és vàlid i les conserva', res.success && res.data.entities.students[0].observations[0].text === 'No ha portat els deures', JSON.stringify(res.errors ?? '').slice(0, 300));
