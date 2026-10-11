/**
 * tests/admin-request.test.ts
 * Sol·licitud a l'administrador del centre per autoritzar Mestral.
 */
import { check } from './helpers';
import { buildAdminRequestText, looksLikeAdminBlock } from '../src/services/gdrive/admin-request';
import { GOOGLE_SCOPES } from '../src/services/gdrive/scopes';

const text = buildAdminRequestText({ clientId: '123-abc.apps.googleusercontent.com', email: 'mestra@escola.example' });
check("el missatge porta l'identificador i el domini", text.includes('123-abc.apps.googleusercontent.com') && text.includes('escola.example'));
check("porta l'enllaç a les instruccions i a la privadesa", text.includes('administradors.html') && text.includes('privacitat.html'));
check("sense app d'iPhone no en parla", !text.includes('iPhone'));
check("amb l'app d'iPhone, també el seu identificador", buildAdminRequestText({ clientId: 'a', iosClientId: 'ios-1.apps.googleusercontent.com' }).includes('ios-1.apps.googleusercontent.com'));
check('reconeix els errors de bloqueig del domini',
  looksLikeAdminBlock('Error OAuth de Google: access_denied') && looksLikeAdminBlock('admin_policy_enforced') && !looksLikeAdminBlock('Failed to fetch'));
check('Mestral només demana drive.file i la identitat (cap permís sensible)',
  GOOGLE_SCOPES.length === 3 && GOOGLE_SCOPES.some(s => s.endsWith('/drive.file')) && !GOOGLE_SCOPES.some(s => /\/drive$|drive\.readonly|gmail|classroom/.test(s)));

check("inclou l'identificador de l'app d'ordinador si n'hi ha",
  buildAdminRequestText({ clientId: 'web-id', desktopClientId: 'escriptori-id' }).includes('escriptori-id')
  && !buildAdminRequestText({ clientId: 'web-id' }).includes("app d'ordinador"));
