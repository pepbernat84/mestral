/**
 * tests/auto-backup.test.ts
 * Còpies de seguretat automàtiques: quan toca, noms, quines s'esborren i xifratge.
 */
import { check, checkAsync } from './helpers';
import {
  autoBackupFileName,
  backupDecision,
  filesToPrune,
  fingerprintSource,
  isAutoBackupFile,
  timeDue,
} from '../src/services/backup/auto-backup-plan';
import { decryptBackup, deriveBackupKey, encryptBackupWithKey } from '../src/services/crypto/backup-crypto';

const at = (iso: string) => new Date(iso);
const H = 60 * 60 * 1000;

// Quan toca
check('la primera còpia sempre toca', backupDecision({ frequency: 'DAILY' }, at('2026-10-11T08:00:00Z'), 'h1') === 'DUE');
check('si les dades no han canviat, no se\'n fa cap',
  backupDecision({ frequency: 'DAILY', lastBackupAt: '2026-10-01T08:00:00Z', lastHash: 'h1' }, at('2026-10-11T08:00:00Z'), 'h1') === 'UNCHANGED');
{
  const state = { frequency: 'DAILY' as const, lastBackupAt: '2026-10-10T08:00:00Z', lastHash: 'h1' };
  check('diària: no abans de 20 hores', backupDecision(state, new Date(Date.parse(state.lastBackupAt) + 19 * H), 'h2') === 'NOT_YET');
  check('diària: sí l\'endemà encara que s\'obri més d\'hora', backupDecision(state, new Date(Date.parse(state.lastBackupAt) + 21 * H), 'h2') === 'DUE');
}
{
  const state = { frequency: 'WEEKLY' as const, lastBackupAt: '2026-10-01T08:00:00Z', lastHash: 'h1' };
  check('setmanal: no al cap de 3 dies', backupDecision(state, at('2026-10-04T08:00:00Z'), 'h2') === 'NOT_YET');
  check('setmanal: sí al cap de 7 dies', backupDecision(state, at('2026-10-08T08:00:00Z'), 'h2') === 'DUE');
}
check('un rellotge endarrerit no bloqueja les còpies',
  backupDecision({ frequency: 'WEEKLY', lastBackupAt: '2030-01-01T00:00:00Z', lastHash: 'h1' }, at('2026-10-11T08:00:00Z'), 'h2') === 'DUE');
check('no es llegeixen les dades si encara no toca per temps',
  timeDue({ frequency: 'DAILY', lastBackupAt: '2026-10-11T08:00:00Z' }, at('2026-10-11T12:00:00Z')) === false
  && timeDue({ frequency: 'DAILY', lastBackupAt: '2026-10-09T08:00:00Z' }, at('2026-10-11T12:00:00Z')) === true);
check('sense canvis, es torna a mirar l\'endemà (no cada 15 minuts)',
  timeDue({ frequency: 'DAILY', lastBackupAt: '2026-10-01T08:00:00Z', lastCheckedAt: '2026-10-11T08:00:00Z' }, at('2026-10-11T12:00:00Z')) === false
  && timeDue({ frequency: 'DAILY', lastBackupAt: '2026-10-01T08:00:00Z', lastCheckedAt: '2026-10-10T08:00:00Z' }, at('2026-10-11T12:00:00Z')) === true);
check('l\'empremta no depèn de la data d\'exportació',
  fingerprintSource({ exportedAt: 'a', data: { x: 1 } } as any) === fingerprintSource({ exportedAt: 'b', data: { x: 1 } } as any));

// Noms
const name = autoBackupFileName(new Date(2026, 9, 11, 8, 5));
check('nom ordenable amb data i hora', name === 'Mestral_Auto_2026-10-11_0805.encrypted.json', name);
check('reconeix només les còpies automàtiques',
  isAutoBackupFile(name) && !isAutoBackupFile('Mestral_Backup_2026-10-11.encrypted.json') && !isAutoBackupFile('Mestral_Auto_notes.txt'));

// Quines s'esborren
{
  const files = [
    'Mestral_Auto_2026-10-03_0800.encrypted.json',
    'Mestral_Auto_2026-10-01_0800.encrypted.json',
    'Mestral_Backup_2026-09-01.encrypted.json', // manual: no es toca mai
    'Mestral_Auto_2026-10-02_0800.encrypted.json',
    'apunts.docx',
  ];
  check('esborra les més velles i en deixa N', filesToPrune(files, 2).join() === 'Mestral_Auto_2026-10-01_0800.encrypted.json');
  check('mai toca les còpies manuals ni altres fitxers', !filesToPrune(files, 1).some(f => !f.startsWith('Mestral_Auto_')));
  check('si n\'hi ha poques, no n\'esborra cap', filesToPrune(files, 10).length === 0);
  check('sempre en deixa almenys una', filesToPrune(files, 0).length === 2);
}

// Xifratge: una còpia automàtica s'obre amb la contrasenya, com una de manual
checkAsync('la còpia feta amb la clau desada es desxifra amb la contrasenya', async () => {
  const key = await deriveBackupKey('contrasenya-prova');
  const a = await encryptBackupWithKey('{"hola":1}', key, 'test');
  const b = await encryptBackupWithKey('{"hola":2}', key, 'test');
  const ok = (await decryptBackup(a, 'contrasenya-prova')) === '{"hola":1}' && (await decryptBackup(b, 'contrasenya-prova')) === '{"hola":2}';
  return ok && a.iv !== b.iv && a.salt === b.salt && key.key.extractable === false;
});
checkAsync('amb una altra contrasenya no s\'obre', async () => {
  const key = await deriveBackupKey('bona');
  const env = await encryptBackupWithKey('{}', key, 'test');
  return decryptBackup(env, 'dolenta').then(() => false, () => true);
});
