/**
 * tests/sync-errors.test.ts
 * Els errors de sincronització s'expliquen en llenguatge de docent i diuen què fer.
 */
import { check } from './helpers';
import { errorInWords, explainSyncError } from '../src/services/gdrive/sync-errors';
import { DriveFileNotFoundError } from '../src/services/gdrive/drive-errors';

const kind = (msg: string, online = true) => explainSyncError(new Error(msg), online).kind;

check('sense connexió (navigator.onLine=false)', kind('qualsevol cosa', false) === 'OFFLINE');
check('"Failed to fetch" és sense connexió', kind('TypeError: Failed to fetch') === 'OFFLINE');
check('"Not authenticated" és sessió caducada i demana iniciar sessió',
  kind('Not authenticated with Google Drive.') === 'SESSION_EXPIRED' &&
  explainSyncError(new Error('Not authenticated with Google Drive.')).needsLogin);
check('401 de Drive és sessió caducada', kind('Failed to update Drive file: Unauthorized') === 'SESSION_EXPIRED');
check('finestra emergent bloquejada', kind("No s'ha completat l'inici de sessió amb Google. Comprova que no s'hagi bloquejat la finestra emergent") === 'POPUP_BLOCKED');
check('access_denied de Google', kind('Error OAuth de Google: access_denied') === 'ACCESS_DENIED');
check('origen no autoritzat és un problema de configuració, no del docent',
  kind('Error OAuth de Google: unauthorized_client / origin mismatch') === 'ORIGIN_NOT_AUTHORIZED');
check('fitxer esborrat de Drive', explainSyncError(new DriveFileNotFoundError('abc')).kind === 'FILE_MISSING');
check('403 és falta de permís al fitxer compartit', kind('Failed to update Drive file: Forbidden') === 'NO_PERMISSION');
const full = explainSyncError(new Error("Failed to update Drive file: 403 — storageQuotaExceeded · The user's Drive storage quota has been exceeded."));
check('Drive ple: ho diu, i no parla de permisos', full.kind === 'QUOTA' && full.title.includes('ple') && !full.hint.includes('propietari'));
check('límit de peticions (403 o 429): es tornarà a provar sol', ['403 — userRateLimitExceeded · User Rate Limit Exceeded', '403 — rateLimitExceeded', '429 Too Many Requests']
  .every(x => { const e = explainSyncError(new Error(`Failed to query Google Drive: ${x}`)); return e.kind === 'QUOTA' && e.hint.includes('provar sol') && !e.needsLogin; }));
check('el centre bloqueja les apps de Drive', kind('Failed to create Drive file: 403 — domainPolicy · The domain administrators have disabled Drive apps.') === 'ACCESS_DENIED');
check('el compte no ha donat accés al fitxer: cal triar-lo', explainSyncError(new Error('Failed to update Drive file: 403 — appNotAuthorizedToFile · The user has not granted the app 123 write access to the file x.')).action === 'PICK_CLASS_FILE');
check('només lectura continua sent falta de permís', kind('Failed to update Drive file: 403 — insufficientFilePermissions · The user does not have sufficient permissions for this file.') === 'NO_PERMISSION');
check('Google caigut', kind('Failed to query Google Drive: 503 — backendError · Backend Error') === 'OFFLINE' && !explainSyncError(new Error('X: 500')).needsLogin);
check('dispositiu ple no és Drive ple', explainSyncError(Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' })).kind === 'DEVICE_FULL');
check('sense la llibreria de Google', kind("No s'ha pogut carregar la llibreria d'inici de sessió de Google. Comprova la teva connexió") === 'OFFLINE');
check('un error nostre es diu tal com ve', errorInWords(new Error('És el teu propi correu: posa el del tutor o la tutora.'), 'x').startsWith('És el teu') && errorInWords(new Error('Failed to fetch'), 'x').startsWith('Sense connexió'));
check('fitxer amb format desconegut', kind("El fitxer d'aquesta classe a Google Drive té un format que Mestral no reconeix") === 'INVALID_FILE');
check('edició concurrent no és un error per al docent', kind('Un altre docent està desant canvis en aquesta classe ara mateix.') === 'CONCURRENT_EDIT');
check('error desconegut té text de reserva i el detall tècnic',
  explainSyncError(new Error('xyz-123')).kind === 'UNKNOWN' && explainSyncError(new Error('xyz-123')).technical === 'xyz-123');
check('tota explicació tranquil·litza: les dades són al dispositiu',
  ['Failed to fetch', 'Unauthorized', 'Forbidden', 'xyz'].every(m => explainSyncError(new Error(m)).hint.includes("no s'ha perdut res")));
check('finestra de Google bloquejada o tancada: cal tornar a iniciar sessió', (() => {
  const a = explainSyncError(new Error("El navegador ha bloquejat la finestra de Google. Permet les finestres emergents per a mestral.online i torna-ho a provar."));
  const b = explainSyncError(new Error("S'ha tancat la finestra de Google sense acabar d'iniciar la sessió."));
  const c = explainSyncError(new Error('Not authenticated: la sessió de Google ha caducat'));
  return a.needsLogin && b.needsLogin && c.needsLogin && c.kind === 'SESSION_EXPIRED';
})());
