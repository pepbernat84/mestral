/**
 * tests/merge-fields.test.ts
 *
 * Fusió camp per camp amb la referència de la darrera sincronització, i
 * recuperació de versions descartades (auditoria de novembre de 2026).
 */
import { check } from './helpers';
import { COLLECTION_FIELDS, mergeEntities, mergeFields, remoteWins } from '../src/services/gdrive/merge-entities';
import { mergeClass, sharedGroup } from '../src/services/gdrive/class-merge';
import { nextSyncBase } from '../src/services/gdrive/sync-base';
import { differingFields, restoredEntity, summariseFields } from '../src/services/gdrive/conflict-restore';

const T0 = '2026-11-01T08:00:00.000Z';
const T1 = '2026-11-02T08:00:00.000Z';
const T2 = '2026-11-03T08:00:00.000Z';
const st = (over: object = {}, at = T0) => ({ id: 's1', groupId: 'g', name: 'A', firstSurname: 'B', fullName: 'B, A', notes: '', createdAt: T0, updatedAt: at, isDeleted: false, ...over }) as any;
const STUDENT = COLLECTION_FIELDS.student;

// --- camps diferents
{
  const base = st();
  const local = st({ notes: 'diari' }, T1);
  const remote = st({ reportComment: 'butlletí' }, T2);
  const { entity, overlap } = mergeFields(base, local, remote, STUDENT);
  check('camps diferents: es conserven tots dos canvis, sense conflicte', entity.notes === 'diari' && entity.reportComment === 'butlletí' && !overlap);
  check('el resultat és posterior a les dues versions (guanya a tot arreu)', Date.parse(entity.updatedAt) === Date.parse(T2) + 1);
  const mirror = mergeFields(base, remote, local, STUDENT).entity;
  check('els dos ordinadors arriben exactament al mateix', JSON.stringify(Object.entries(entity).sort()) === JSON.stringify(Object.entries(mirror).sort()));
}

// --- el mateix camp
{
  const base = st();
  const { entity, overlap, overlapFields } = mergeFields(base, st({ notes: 'meu' }, T1), st({ notes: 'seu' }, T2), STUDENT);
  check('el mateix camp: guanya el més recent i queda anotat quin camp', entity.notes === 'seu' && overlap && overlapFields.join() === 'notes');
  const same = mergeFields(base, st({ notes: 'igual' }, T1), st({ notes: 'igual' }, T2), STUDENT);
  check('tots dos hi han posat el mateix: no és cap conflicte', !same.overlap && same.entity.notes === 'igual');
}

// --- col·leccions: reunions amb la família i observacions per trimestre
{
  const m = (id: string, summary: string) => ({ id, date: '2026-10-10', summary });
  const base = st({ familyMeetings: [m('m1', 'primera')], reportComments: { T1: 'bé' } });
  const local = st({ familyMeetings: [m('m1', 'primera'), m('m2', 'la tutora')], reportComments: { T1: 'bé', T2: 'tutora T2' } }, T1);
  const remote = st({ familyMeetings: [m('m1', 'primera'), m('m3', 'la co-tutora')], reportComments: { T1: 'molt bé', T3: 'co-tutora T3' } }, T2);
  const { entity, overlap } = mergeFields(base, local, remote, STUDENT);
  check('dos docents apunten cadascú una reunió: queden totes dues', entity.familyMeetings.map((x: any) => x.id).join() === 'm1,m3,m2' && !overlap);
  check('observacions de trimestres diferents: queden totes', entity.reportComments.T1 === 'molt bé' && entity.reportComments.T2 === 'tutora T2' && entity.reportComments.T3 === 'co-tutora T3');

  const bothEdit = mergeFields(base, st({ familyMeetings: [m('m1', 'versió A')] }, T1), st({ familyMeetings: [m('m1', 'versió B')] }, T2), STUDENT);
  check('la mateixa reunió canviada per tots dos: guanya la més recent i queda anotat', bothEdit.entity.familyMeetings[0].summary === 'versió B' && bothEdit.overlapFields.join() === 'familyMeetings');
  const removed = mergeFields(base, st({ familyMeetings: [] }, T1), st({ familyMeetings: [m('m1', 'primera'), m('m4', 'nova')] }, T2), STUDENT);
  check('un esborra una reunió i l\'altre n\'afegeix una altra: es respecten tots dos', removed.entity.familyMeetings.map((x: any) => x.id).join() === 'm4' && !removed.overlap);
}

// --- «Passar al GestIB»: què hi ha posat cadascú
{
  const base = st({ gestibMarks: { 'T1|MATES': { mark: 'AN' } } });
  const both = mergeFields(base, st({ gestibMarks: { 'T1|MATES': { mark: 'AN' }, 'T1|CATALA': { mark: 'AS' } } }, T1), st({ gestibMarks: { 'T1|MATES': { mark: 'AN' }, 'T1|ANGLES': { mark: 'AE' } } }, T2), STUDENT);
  check('dos docents passen cadascú la seva àrea al GestIB: hi són totes', Object.keys(both.entity.gestibMarks).sort().join() === 'T1|ANGLES,T1|CATALA,T1|MATES' && !both.overlap);
  const same = mergeFields(base, st({ gestibMarks: { 'T1|MATES': { mark: 'AS' } } }, T1), st({ gestibMarks: { 'T1|MATES': { mark: 'NA' } } }, T2), STUDENT);
  check('la mateixa nota marcada per tots dos: val la més recent, sense fer-ne revisar cap conflicte', same.entity.gestibMarks['T1|MATES'].mark === 'NA' && !same.overlap);
  const cleared = mergeFields(base, st({}, T1), st({ gestibMarks: { 'T1|MATES': { mark: 'AN' }, 'T1|ANGLES': { mark: 'AE' } } }, T2), STUDENT);
  check('un torna a començar una àrea mentre l\'altre en passa una altra: es respecten tots dos', Object.keys(cleared.entity.gestibMarks).join() === 'T1|ANGLES' && !cleared.overlap);
  const withNote = mergeFields(base, st({ gestibMarks: base.gestibMarks, notes: 'diari' }, T1), st({ gestibMarks: { 'T1|MATES': { mark: 'AS' } } }, T2), STUDENT);
  check('passar notes al GestIB no trepitja el diari que escriu l\'altre', withNote.entity.notes === 'diari' && withNote.entity.gestibMarks['T1|MATES'].mark === 'AS' && !withNote.overlap);
}

// --- notes finals ajustades
{
  const adj = (score: number, reason = '') => ({ score, calculated: 6.9, reason, at: T0 });
  const base = st({ adjustedGrades: { 'T1|MATES': adj(7) } });
  const both = mergeFields(base, st({ adjustedGrades: { 'T1|MATES': adj(7), 'T1|CATALA': adj(5) } }, T1), st({ adjustedGrades: { 'T1|MATES': adj(7), 'T1|ANGLES': adj(9) } }, T2), STUDENT);
  check('dos docents ajusten cadascú la seva àrea: hi són totes', Object.keys(both.entity.adjustedGrades).sort().join() === 'T1|ANGLES,T1|CATALA,T1|MATES' && !both.overlap);
  const same = mergeFields(base, st({ adjustedGrades: { 'T1|MATES': adj(8, 'meu') } }, T1), st({ adjustedGrades: { 'T1|MATES': adj(9, 'seu') } }, T2), STUDENT);
  check('la mateixa nota ajustada per tots dos: guanya la més recent, sencera, i queda anotat', same.entity.adjustedGrades['T1|MATES'].reason === 'seu' && same.entity.adjustedGrades['T1|MATES'].score === 9 && same.overlapFields.join() === 'adjustedGrades');
}

// --- una nota o una rúbrica no es barregen mai per dins
{
  const g = (value: object, at: string) => ({ id: 's1__a1', groupId: 'g', studentId: 's1', activityId: 'a1', value, createdAt: T0, updatedAt: at, isDeleted: false }) as any;
  const base = g({ type: 'NUMERIC', score: 5 }, T0);
  const local = g({ type: 'RUBRIC', levels: { c1: 3 }, score: 7.5 }, T1);
  const remote = g({ type: 'NUMERIC', score: 6 }, T2);
  const out = mergeEntities('grade', [local], [remote], T0, new Map([[base.id, base]]));
  check('una nota canviada per tots dos es queda SENCERA la més recent (mai trossos de dues)', JSON.stringify(out.merged[0].value) === JSON.stringify({ type: 'NUMERIC', score: 6 }) && out.conflicts.length === 1);
  check('el conflicte diu que és la nota', (out.conflicts[0].fields ?? []).join() === 'value');
}

// --- mergeEntities amb referència
{
  const base = st();
  const byId = new Map([[base.id, base]]);
  const onlyRemote = mergeEntities('student', [st()], [st({ notes: 'remot' }, T1)], T0, byId);
  check('només ha canviat a Drive: s\'aplica sense conflicte', onlyRemote.merged[0].notes === 'remot' && onlyRemote.appliedRemoteCount === 1 && onlyRemote.conflicts.length === 0);
  // rellotge local endarrerit: el canvi local té una data MÉS ANTIGA que la versió de Drive
  const late = mergeEntities('student', [st({ notes: 'local' }, '2026-10-01T00:00:00.000Z')], [st({}, T1)], T0, new Map([[base.id, st({}, T1)]]));
  check('només ha canviat aquí, amb el rellotge endarrerit: el canvi no es perd i passa a ser el més recent',
    late.merged[0].notes === 'local' && Date.parse(late.merged[0].updatedAt) === Date.parse(T1) + 1 && late.conflicts.length === 0);
  const bothNew = mergeEntities('student', [st({ notes: 'a' }, T1)], [st({ notes: 'b' }, T2)], T2, new Map());
  check('creat pels dos costats sense passar per la referència: és un conflicte anotat', bothNew.conflicts.length === 1 && bothNew.merged[0].notes === 'b');
}

// --- empats: simetria
{
  const a = st({ notes: 'a' }, T1), b = st({ notes: 'b' }, T1);
  check('mateixa data, contingut diferent: els dos ordinadors trien el mateix', remoteWins(a, b) !== remoteWins(b, a));
  const bad = st({ notes: 'x', updatedAt: 'ahir' });
  check('una data il·legible compta com la més antiga (i no trenca res)', remoteWins(bad, a) === true && remoteWins(a, bad) === false);
}

// --- configuració de la classe
{
  const grp = (over: object = {}, at = T0) => ({ id: 'g', name: '5è', academicYear: '2026-2027', createdAt: T0, updatedAt: at, isDeleted: false, ...over }) as any;
  const empty = { students: [], activities: [], grades: [] };
  const base = { group: grp(), ...empty };
  const local = { group: grp({ schoolName: 'CEIP Local', driveFileId: 'F1', syncEnabled: true, lastSyncedAt: T0 }, T1), ...empty };
  const remote = { group: grp({ reportHeader: 'Capçalera', isDeleted: true, driveFileId: 'ALTRE' }, T2), ...empty };
  const out = mergeClass(local, remote, T0, base);
  check('configuració: camps diferents de dos docents es conserven', out.state.group.schoolName === 'CEIP Local' && out.state.group.reportHeader === 'Capçalera' && out.conflicts.length === 0);
  check('un fitxer que digui «classe esborrada» no esborra la classe als altres', out.state.group.isDeleted === false);
  check('el fitxer de Drive d\'un altre dispositiu no viatja amb la configuració', (out.state.group as any).driveFileId === undefined && (sharedGroup(remote.group) as any).driveFileId === undefined);
  const clash = mergeClass({ group: grp({ name: '5è A' }, T1), ...empty }, { group: grp({ name: '5è B' }, T2), ...empty }, T0, base);
  check('configuració: el mateix camp canviat per tots dos queda al registre', clash.state.group.name === '5è B' && clash.conflicts.length === 1 && clash.conflicts[0].entityType === 'group' && clash.conflicts[0].discardedWasLocal && (clash.conflicts[0].fields ?? []).join() === 'name');
}

// --- la referència després d'una sincronització amb canvis fets mentrestant
{
  const agreed = { group: { id: 'g', name: 'nou' } as any, students: [st({ notes: 'acordat' }), st({ id: 's2' }), st({ id: 's3' })], activities: [], grades: [] };
  const previous = { group: { id: 'g', name: 'vell' } as any, students: [st({ notes: 'abans' }), st({ id: 's2', notes: 'abans' })], activities: [], grades: [] };
  const next = nextSyncBase(agreed, previous, new Set(['s1', 's3', 'g']));
  check('el que el docent ha tocat durant la sincronització conserva la referència d\'abans', next.students.find(s => s.id === 's1')!.notes === 'abans' && next.group.name === 'vell');
  check('la resta passa a la referència nova', next.students.find(s => s.id === 's2')!.notes === '');
  check('el que no tenia referència d\'abans queda fora (es tractarà com a conflicte anotat)', !next.students.some(s => s.id === 's3'));
  check('sense canvis mentrestant, la referència és el que s\'ha acordat', nextSyncBase(agreed, previous, new Set()) === agreed);
}

// --- recuperar una versió descartada
{
  const current = { id: 's1', name: 'A', notes: 'de l\'altre docent', reportComment: 'guanyador', avatarUrl: 'data:foto', updatedAt: T2 };
  const discarded = { id: 's1', name: 'A', notes: 'vell', reportComment: 'perdut', updatedAt: T1, updatedBy: 'jo@x.cat' };
  const precise = restoredEntity('student', current, discarded, ['reportComment'], T2);
  check('recuperar: només el camp on s\'havia perdut alguna cosa', precise.reportComment === 'perdut' && precise.notes === 'de l\'altre docent');
  check('recuperar un alumne no li treu la foto', precise.avatarUrl === 'data:foto');
  const whole = restoredEntity('student', current, discarded, undefined, T2);
  check('recuperar sense saber els camps: la versió sencera, però amb la foto d\'ara', whole.notes === 'vell' && whole.reportComment === 'perdut' && whole.avatarUrl === 'data:foto');
  const passed = restoredEntity('student', { ...current, gestibMarks: { 'T1|MATES': { mark: 'AS' } } }, { ...discarded, gestibMarks: { 'T1|MATES': { mark: 'AN' } } }, undefined, T2) as any;
  check('recuperar una versió d\'aquí no canvia el que hi ha al GestIB', passed.gestibMarks['T1|MATES'].mark === 'AS' && passed.notes === 'vell');

  const grpNow = { id: 'g', name: 'Nom nou', driveFileId: 'F1', syncEnabled: true, lastSyncedAt: T1, isDeleted: false, updatedAt: T2 };
  const grpOld = { id: 'g', name: 'Nom vell', isDeleted: false, updatedAt: T1 };
  const g = restoredEntity('group', grpNow, grpOld, undefined, T2);
  check('recuperar la configuració de la classe NO la desconnecta de Drive', g.name === 'Nom vell' && g.driveFileId === 'F1' && g.syncEnabled === true && g.lastSyncedAt === T1);
  check('camps diferents entre dues versions', differingFields(current, discarded).sort().join() === 'avatarUrl,notes,reportComment');
  check('al registre es veu quina nota final hi havia ajustada a cada versió', summariseFields({ adjustedGrades: { 'T1|MATES': { score: 7.5 }, 'ALL|EF': { score: 9 } } }, ['adjustedGrades']) === 'Notes finals ajustades: MATES (1r trimestre) 7,5, EF (tot el curs) 9'
    && summariseFields({}, ['adjustedGrades']) === 'Notes finals ajustades: (cap)');
  check('resum llegible del que hi ha a cada versió', summariseFields(discarded, ['reportComment']) === 'Observació del butlletí: «perdut»');
}
