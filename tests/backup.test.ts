/**
 * tests/backup.test.ts
 * Esquema de validació de còpies de seguretat i xifrat AES-GCM.
 */

import { check, test, assert } from './helpers';
import { stableStringify } from '../src/services/gdrive/stable-json';
import { validateBackupPayload, validateSyncPayload } from '../src/services/backup/backup-schema';
import {
  encryptBackup,
  decryptBackup,
  isEncryptedEnvelope,
} from '../src/services/crypto/backup-crypto';

const now = '2026-09-07T10:00:00.000Z';

// ==========================================
// Esquema: ha de reflectir EXACTAMENT src/types/models.ts
// ==========================================
// Zod elimina les claus no declarades. Els camps que hi faltaven feien que una
// còpia amb columnes calculades es rebutgés sencera, i que plànols d'aula i
// equips cooperatius desapareguessin en silenci en restaurar.

const payload = {
  version: '1.5.0',
  exportedAt: now,
  app: 'Mestral',
  data: {
    groups: [{
      id: 'g-1', name: '6è A', academicYear: '2025-2026', createdAt: now, updatedAt: now,
      lastSyncedAt: now,
      syncEnabled: true,
      seatingChart: { rows: 5, cols: 6, activeDesks: ['0_0', '0_1'], assignments: { '0_0': 's1' } },
      cooperativeSets: [{
        id: 'cs-1', groupId: 'g-1', title: 'Projecte Medi', createdAt: now, updatedAt: now,
        teams: [{ id: 't1', name: 'Equip 1', color: 'indigo', members: [{ studentId: 's1', role: 'COORDINATOR' }] }],
        unassignedStudentIds: ['s2'],
      }],
      customQualitativeLevels: [
        { code: 'AE', label: 'Assoliment excel·lent', shortLabel: 'AE', color: 'emerald', numericalEquivalent: 9.5, minScoreThreshold: 9.0 },
        { code: 'AN', label: 'Assoliment notable', shortLabel: 'AN', color: 'blue', numericalEquivalent: 7.5, minScoreThreshold: 7.0 },
      ],
    }],
    students: [{
      id: 's1', groupId: 'g-1', name: 'Marina', firstSurname: 'Alcover',
      fullName: 'Alcover Pons, Marina', createdAt: now, updatedAt: now,
    }],
    activities: [
      { id: 'a1', groupId: 'g-1', title: 'Control', date: '2026-09-07', term: 'T1', weight: 1,
        evaluationType: 'NUMERIC', code: 'A1', createdAt: now, updatedAt: now },
      { id: 'a3', groupId: 'g-1', title: 'Mitjana', date: '2026-09-07', term: 'T1', weight: 0,
        evaluationType: 'CALCULATED', code: 'A2',
        config: { calculatedConfig: { formula: '40% * A1 + 60% * A2', decimalPlaces: 2 } },
        createdAt: now, updatedAt: now },
      // Còpia antiga amb data ISO completa en lloc de YYYY-MM-DD
      { id: 'a4', groupId: 'g-1', title: 'Antiga', date: now, term: 'T2', weight: 1,
        evaluationType: 'NUMERIC', createdAt: now, updatedAt: now },
    ],
    grades: [
      { id: 'gr1', studentId: 's1', activityId: 'a1', groupId: 'g-1',
        value: { type: 'NUMERIC', score: 8.5, maxScore: 10 }, createdAt: now, updatedAt: now },
      { id: 'gr2', studentId: 's1', activityId: 'a3', groupId: 'g-1',
        value: { type: 'CALCULATED', score: 6.8, formula: 'x', breakdown: 'y' }, createdAt: now, updatedAt: now },
    ],
  },
};

const result = validateBackupPayload(payload);
check('una còpia amb activitat CALCULATED es valida',
  result.success, result.success ? '' : (result as any).errors.join(' | '));

if (result.success) {
  const group = result.data.data.groups[0];
  const calculated = result.data.data.activities.find(a => a.id === 'a3')!;
  check('el plànol de l\'aula es conserva', group.seatingChart?.assignments['0_0'] === 's1');
  check('els equips cooperatius es conserven',
    group.cooperativeSets?.[0].teams[0].members[0].role === 'COORDINATOR');
  check('lastSyncedAt es conserva', group.lastSyncedAt === now);
  check('l\'autorització de sincronització es conserva', group.syncEnabled === true);
  check('la fórmula de la columna calculada es conserva',
    calculated.config?.calculatedConfig?.formula === '40% * A1 + 60% * A2');
  check('el codi estable de fórmula es conserva', calculated.code === 'A2');
  check("una activitat amb data ISO completa s'accepta",
    !!result.data.data.activities.find(a => a.id === 'a4'));
  check('una nota de tipus CALCULATED es conserva',
    result.data.data.grades[1].value?.type === 'CALCULATED');
  check('els nivells qualitatius personalitzats del grup es conserven',
    (group as any).customQualitativeLevels?.[0]?.code === 'AE' &&
    (group as any).customQualitativeLevels?.[0]?.minScoreThreshold === 9.0);
}

// El correu ve tal qual de GestIB i és informatiu: un valor que no sigui un
// correu RFC ("-", "sense correu") rebutjava la còpia SENCERA, i el docent es
// quedava amb un fitxer xifrat que no podia restaurar.
const withOddEmails = {
  ...payload,
  data: {
    ...payload.data,
    students: [
      { ...payload.data.students[0], id: 's-guio', email: '-' },
      { ...payload.data.students[0], id: 's-text', email: 'sense correu' },
      { ...payload.data.students[0], id: 's-buit', email: '' },
    ],
  },
};
const oddEmailResult = validateBackupPayload(withOddEmails);
check('un correu d\'alumne mal format NO invalida la còpia sencera',
  oddEmailResult.success, oddEmailResult.success ? '' : (oddEmailResult as any).errors.join(' | '));

// Funcions noves (assistència, decoració del plànol): si no són a l'esquema,
// o la còpia es rebutja sencera o el camp desapareix en silenci en restaurar.
const withNewFeatures = {
  ...payload,
  data: {
    ...payload.data,
    groups: [{ ...payload.data.groups[0], seatingChart: { ...payload.data.groups[0].seatingChart, decorations: { doorPosition: 'right-bottom', windowPosition: 'left' } } }],
    activities: [...payload.data.activities,
      { id: 'att1', groupId: 'g-1', title: 'Assistència 17/09/2026', date: '2026-09-17', term: 'T1', weight: 0,
        evaluationType: 'ATTENDANCE', createdAt: now, updatedAt: now }],
    grades: [...payload.data.grades,
      { id: 'gr-att', studentId: 's1', activityId: 'att1', groupId: 'g-1', value: { type: 'ATTENDANCE', status: 'LATE' }, createdAt: now, updatedAt: now }],
  },
};
const newFeaturesResult = validateBackupPayload(withNewFeatures);
check('una còpia amb control d\'assistència es valida',
  newFeaturesResult.success, newFeaturesResult.success ? '' : (newFeaturesResult as any).errors.join(' | '));
if (newFeaturesResult.success) {
  check("l'estat d'assistència es conserva",
    (newFeaturesResult.data.data.grades.find(g => g.id === 'gr-att')?.value as any)?.status === 'LATE');
  check('la decoració del plànol es conserva',
    (newFeaturesResult.data.data.groups[0].seatingChart as any)?.decorations?.doorPosition === 'right-bottom');
}

// Entrevistes amb la família i observació del butlletí: camps nous de l'alumne.
const withMeetings = {
  ...payload,
  data: {
    ...payload.data,
    students: [{
      ...payload.data.students[0],
      reportComment: 'Bon trimestre.',
      familyMeetings: [{ id: 'fm1', date: '2026-10-02', attendees: 'Mare', summary: 'Adaptació al curs', agreements: 'Revisar al desembre' }],
    }],
  },
};
const meetingsResult = validateBackupPayload(withMeetings);
check('les entrevistes amb la família i l\'observació del butlletí es conserven a la còpia',
  meetingsResult.success &&
  meetingsResult.data.data.students[0].familyMeetings?.[0]?.agreements === 'Revisar al desembre' &&
  meetingsResult.data.data.students[0].reportComment === 'Bon trimestre.');

{
  const withMarks = (gestibMarks: unknown) => validateBackupPayload({ ...payload, data: { ...payload.data, students: [{ ...payload.data.students[0], gestibMarks }] } });
  const good = withMarks({ 'T1|MATES': { mark: 'AN', keptFor: 'AS', campDelFutur: 1 }, 'T1|EF': { mark: '' } });
  check('el que s\'ha passat al GestIB es conserva a la còpia', good.success && JSON.stringify(good.data.data.students[0].gestibMarks) === JSON.stringify({ 'T1|MATES': { mark: 'AN', keptFor: 'AS', campDelFutur: 1 }, 'T1|EF': { mark: '' } }));
  const bad = withMarks({ 'T1|MATES': 'AN' });
  check('i si no es pot llegir, l\'alumne entra igualment', bad.success && bad.data.data.students.length === 1 && bad.data.data.students[0].gestibMarks === undefined);
}

{
  const withAdjusted = (adjustedGrades: unknown) => validateBackupPayload({ ...payload, data: { ...payload.data, students: [{ ...payload.data.students[0], adjustedGrades }] } });
  const mine = { 'T1|MATES': { score: 7, calculated: 6.9, reason: 'Participa molt', at: '2026-12-27T10:00:00.000Z', campDelFutur: 1 }, 'T1|EF': { score: 'x' } };
  const good = withAdjusted(mine);
  check('les notes ajustades es conserven a la còpia, també el que aquesta versió no entén', good.success && stableStringify(good.data.data.students[0].adjustedGrades) === stableStringify(mine));
}

// ---- Compatibilitat entre versions ----
// Un docent amb l'app ANTIGA (PWA no actualitzada) que restaura o sincronitza
// dades d'una versió NOVA no ha d'esborrar els camps que encara no coneix.
const fromTheFuture = {
  version: '99.0.0',
  app: 'Mestral',
  data: {
    groups: [{ ...payload.data.groups[0], campDelFutur: 'x', seatingChart: { rows: 1, cols: 1, activeDesks: [], assignments: {}, decoracioNova: 1 } }],
    students: [{ ...payload.data.students[0], campDelFutur: { a: 1 }, familyMeetings: [{ id: 'm', date: '2026-10-02', summary: 's', campDelFutur: true }] }],
    activities: [{ ...payload.data.activities[0], campDelFutur: 2, config: { campDelFutur: 3 } }],
    grades: [{ ...payload.data.grades[0], campDelFutur: 'y' }],
  },
};
const futureResult = validateBackupPayload(fromTheFuture);
check('els camps d\'una versió futura es conserven (còpia de seguretat)',
  futureResult.success &&
  (futureResult.data.data.groups[0] as any).campDelFutur === 'x' &&
  (futureResult.data.data.groups[0].seatingChart as any).decoracioNova === 1 &&
  (futureResult.data.data.students[0] as any).campDelFutur.a === 1 &&
  (futureResult.data.data.students[0].familyMeetings?.[0] as any).campDelFutur === true &&
  (futureResult.data.data.activities[0] as any).campDelFutur === 2 &&
  (futureResult.data.data.activities[0].config as any).campDelFutur === 3 &&
  (futureResult.data.data.grades[0] as any).campDelFutur === 'y');
const futureSync = validateSyncPayload({
  version: 1, groupId: 'g1', groupName: 'G', academicYear: '2026-2027', lastSyncedAt: '2026-10-02T00:00:00Z',
  syncedBy: 'a@b.c', deviceOrigin: 'test',
  entities: { group: fromTheFuture.data.groups[0], students: fromTheFuture.data.students, activities: fromTheFuture.data.activities, grades: fromTheFuture.data.grades },
});
check('els camps d\'una versió futura es conserven (fitxer de Drive compartit)',
  futureSync.success && (futureSync.data.entities.students[0] as any).campDelFutur.a === 1);
check('un camp conegut amb un tipus incorrecte continua rebutjant-se',
  !validateBackupPayload({ ...payload, data: { ...payload.data, groups: [{ ...payload.data.groups[0], name: 123 }] } }).success);

check('una còpia malmesa segueix sent rebutjada',
  !validateBackupPayload({
    version: '1', app: 'Mestral',
    data: { groups: [{ id: 'x' }], students: [], activities: [], grades: [] },
  }).success);

// ==========================================
// Fitxer de sincronització de Google Drive
// ==========================================
// Pot venir compartit per un altre docent o haver estat alterat a Drive: abans
// s'escrivia a IndexedDB tal qual, sense mirar-lo.

const syncPayload = {
  version: 1,
  groupId: 'g-1', groupName: '6è A', academicYear: '2025-2026',
  lastSyncedAt: now, syncedBy: 'mestre@educaib.eu', deviceOrigin: 'device_abc',
  entities: {
    group: payload.data.groups[0],
    students: payload.data.students,
    activities: payload.data.activities,
    grades: payload.data.grades,
  },
};
const syncOk = validateSyncPayload(syncPayload);
check('un fitxer de Drive ben format es valida',
  syncOk.success, syncOk.success ? '' : (syncOk as any).errors.join(' | '));

check('un fitxer de Drive amb entitats malformades es rebutja',
  !validateSyncPayload({ ...syncPayload, entities: { ...syncPayload.entities, students: [{ id: 42 }] } }).success);
check('una foto que no sigui una imatge (p. ex. javascript:) no hi entra, i no bloqueja la classe', (() => {
  const v = validateSyncPayload({
    ...syncPayload,
    entities: { ...syncPayload.entities, students: [{ ...payload.data.students[0], avatarUrl: 'javascript:alert(1)' }] },
  });
  return v.success && (v as any).data.entities.students[0].avatarUrl === undefined;
})());
check('un fitxer que no és de Mestral es rebutja', !validateSyncPayload({ hello: 'world' }).success);

// Una rúbrica amb un criteri sense títol (o amb textos massa llargs) bloquejava
// la sincronització de tota la classe: «El fitxer de Drive té un format que no reconeixem»
{
  const rubricActivity = {
    ...payload.data.activities[0], evaluationType: 'RUBRIC',
    config: { rubricConfig: { criteria: [
      { id: 'c1', weight: 1, levels: [{ title: 'A', points: 4, description: 'x'.repeat(900) }, { points: 1, description: null }] },
      { id: 'c2', title: '', weight: 1, levels: [{ title: 'A', points: 4, description: '' }] },
    ] } },
  };
  const r = validateSyncPayload({ ...syncPayload, entities: { ...syncPayload.entities, activities: [rubricActivity] } });
  const crit = r.success ? (r.data.entities.activities[0].config as any).rubricConfig.criteria : [];
  check('un criteri sense títol, un títol buit o un descriptor llarg no fan rebutjar el fitxer de Drive',
    r.success && crit[0].title === '' && crit[1].title === '' && crit[0].levels[1].title === '' && crit[0].levels[1].description === ''
    && crit[0].levels[0].description.length === 900, r.success ? '' : (r as any).errors.join(' | '));
}

// ==========================================
// Xifrat
// ==========================================

const smallBackup = JSON.stringify({ app: 'Mestral', version: '1.5.0', data: { groups: [] } });

test('cicle complet de xifrat i desxifrat', async () => {
  const envelope = await encryptBackup(smallBackup, 'contrasenya-de-prova');
  assert.ok(isEncryptedEnvelope(envelope), "l'envoltori té la forma esperada");
  assert.equal(envelope.alg, 'AES-GCM-256');
  assert.equal(envelope.kdf, 'PBKDF2-SHA256');
  assert.equal(envelope.iterations, 310_000);
  assert.equal(await decryptBackup(envelope, 'contrasenya-de-prova'), smallBackup);
});

test('una còpia de diversos MB (amb fotos) no peta en convertir-la a Base64', async () => {
  // El codi antic feia String.fromCharCode(...bytes), que passa cada byte com un
  // argument: qualsevol còpia de més de ~64 KB xifrats petava amb
  // "Maximum call stack size exceeded".
  const photo = 'data:image/jpeg;base64,' + 'A'.repeat(32_000);
  const students = Array.from({ length: 120 }, (_, i) => ({
    id: `s${i}`, fullName: `Alumne ${i}`, avatarUrl: photo,
  }));
  const big = JSON.stringify({ app: 'Mestral', data: { students } });

  const envelope = await encryptBackup(big, 'clau-de-classe');
  assert.equal(await decryptBackup(envelope, 'clau-de-classe'), big,
    'es restaura byte a byte idèntica');
});

test('una contrasenya equivocada falla amb missatge per al docent', async () => {
  const envelope = await encryptBackup(smallBackup, 'bona');
  await assert.rejects(
    () => decryptBackup(envelope, 'dolenta'),
    (err: Error) => err.message.includes('Contrasenya incorrecta')
  );
});

test('un fitxer manipulat es rebutja (AES-GCM autentica)', async () => {
  const envelope = await encryptBackup(smallBackup, 'clau');
  await assert.rejects(() => decryptBackup({ ...envelope, ciphertext: btoa('brossa') }, 'clau'));
});

test('cada exportació genera sal i IV nous', async () => {
  const a = await encryptBackup(smallBackup, 'mateixa-clau');
  const b = await encryptBackup(smallBackup, 'mateixa-clau');
  assert.notEqual(a.salt, b.salt);
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.ciphertext, b.ciphertext, 'mateix contingut, xifrats diferents');
});

// Ordre manual de les columnes (v1.10): camp nou opcional que s'ha de conservar
const withPosition = validateBackupPayload({
  ...payload, data: { ...payload.data, activities: [{ ...payload.data.activities[0], position: 3 }] },
});
check("l'ordre de les columnes (position) es conserva a la còpia",
  withPosition.success && withPosition.data.data.activities[0].position === 3);
check("una còpia sense ordre de columnes continua sent vàlida",
  validateBackupPayload(payload).success && (validateBackupPayload(payload) as any).data.data.activities[0].position === undefined);

// Títol abreujat i color de columna (activitat); format i ordre dels noms i color de la mitjana (classe)
{
  const withNew = validateBackupPayload({
    ...payload, data: {
      ...payload.data,
      groups: [{ ...payload.data.groups[0], studentNameFormat: 'NAME_FIRST', studentSortBy: 'NAME', averageColumnColor: 'teal' }],
      activities: [{ ...payload.data.activities[0], shortTitle: 'Fraccions', color: 'rose' }],
    },
  });
  check('els camps nous de classe i activitat es conserven a la còpia',
    withNew.success && withNew.data.data.groups[0].studentNameFormat === 'NAME_FIRST' && withNew.data.data.groups[0].averageColumnColor === 'teal' &&
    withNew.data.data.activities[0].shortTitle === 'Fraccions' && withNew.data.data.activities[0].color === 'rose');
}

// --- auditoria de desembre de 2026: una dada estranya no pot deixar el docent sense la còpia
{
  const g = payload.data.groups[0], s = payload.data.students[0], a = payload.data.activities[0], n = payload.data.grades[0];
  const odd = {
    ...payload,
    exportedAt: 'ahir',
    data: {
      ...payload.data,
      students: [{ ...s, updatedAt: '', createdAt: undefined, avatarUrl: 'http://x/y.png', observations: [{ id: 'o1', date: '', tag: 'WORK', text: 'hola', createdAt: now }] }, { id: 7, name: 'Trencat' }],
      activities: [{ ...a, date: '31/12/2026' }, { ...a, id: 'a9', evaluationType: 'INVENTAT', title: 'Rara' }],
    },
  };
  const v = validateBackupPayload(odd);
  check('una còpia amb dades estranyes es llegeix igualment', v.success, v.success ? '' : (v as any).errors.join(' | '));
  if (v.success) {
    check('es diu quines queden fora', v.skipped.map(x => `${x.store}:${x.name}`).join() === 'students:Trencat,activities:Rara', JSON.stringify(v.skipped));
    const st = v.data.data.students[0] as any;
    check('una data il·legible compta com la més antiga (no guanya a les bones)', st.updatedAt.startsWith('1970') && st.avatarUrl === undefined);
    check('una observació o una activitat sense dia clar es conserven', st.observations[0].text === 'hola' && /^\d{4}-\d{2}-\d{2}$/.test(st.observations[0].date)
      && /^\d{4}-\d{2}-\d{2}$/.test(v.data.data.activities[0].date));
  }
  check('sense cap classe llegible, es rebutja', !validateBackupPayload({ ...payload, data: { ...payload.data, groups: [{ name: 'x' }] } }).success);
  check('un fitxer d\'una altra aplicació es rebutja', !validateBackupPayload({ data: { items: [] } }).success);
  const categories = [{ id: 'k', name: 'Exàmens', percent: 60, area: 'MATES' }];
  const withCategories = validateBackupPayload({ ...payload, data: { ...payload.data, groups: [{ ...g, gradeCategories: categories }] } });
  check('les categories de la classe es conserven', withCategories.success && JSON.stringify((withCategories.data.data.groups[0] as any).gradeCategories) === JSON.stringify(categories));
  void n;
}

