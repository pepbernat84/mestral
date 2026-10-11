/**
 * src/services/gdrive/admin-request.ts
 *
 * Sol·licitud perquè l'administrador de Google Workspace d'un centre autoritzi
 * Mestral.
 *
 * Els comptes de centre (Google Workspace for Education) sovint tenen bloquejades
 * les aplicacions externes «no configurades»: Google mostra «Accés bloquejat» i
 * no hi ha res que el docent ni Mestral hi puguin fer. La verificació de Google
 * tampoc no ho salta: és una decisió de l'administrador del domini. Per això
 * l'app li posa fàcil al docent demanar-ho, amb tot el que l'administrador
 * necessita. Instruccions completes: public/administradors.html.
 */

export const ADMIN_GUIDE_URL = 'https://mestral.online/administradors.html';
export const PRIVACY_URL = 'https://mestral.online/privacitat.html';


/** Errors de Google que vol dir que el domini ha bloquejat l'aplicació. */
export function looksLikeAdminBlock(message: string): boolean {
  return /admin_policy_enforced|access_denied|org_internal|administrador|administrator|blocked|bloquejat|restricted_client/i.test(message);
}

/** Text per enganxar en un correu a l'administrador del centre. */
export function buildAdminRequestText(options: {
  clientId: string;
  iosClientId?: string | null;
  desktopClientId?: string | null;
  email?: string | null;
}): string {
  const { clientId, iosClientId, desktopClientId, email } = options;
  const domain = email && email.includes('@') ? email.split('@')[1] : null;
  return [
    'Hola,',
    '',
    `Faig servir Mestral (https://mestral.online), un quadern d'avaluació gratuït per a docents, i en iniciar la sessió amb el meu compte${domain ? ` de ${domain}` : ' del centre'} Google diu que l'aplicació està bloquejada fins que l'administrador l'autoritzi.`,
    '',
    "Us puc demanar que l'afegiu com a aplicació de confiança a la consola d'administració de Google?",
    '',
    "  Seguretat → Accés i control de dades → Controls de l'API → Gestiona l'accés d'aplicacions de tercers → Configura una aplicació nova",
    '',
    `  Identificador de client (OAuth Client ID): ${clientId}`,
    ...(iosClientId ? [`  Identificador de l'app d'iPhone/iPad: ${iosClientId}`] : []),
    ...(desktopClientId ? [`  Identificador de l'app d'ordinador (Windows/Mac): ${desktopClientId}`] : []),
    '  Accés: De confiança (Trusted)',
    '',
    'Què demana Mestral:',
    '  - drive.file: només els fitxers que crea la mateixa aplicació, no la resta del Drive.',
    '  - El correu i el nom del compte, per identificar el docent.',
    "Les dades de l'alumnat es desen al dispositiu del docent i, si ho activa, al seu propi Drive. No passen per cap servidor de Mestral i les fotos de l'alumnat no es pugen mai.",
    '',
    `Instruccions per a administradors: ${ADMIN_GUIDE_URL}`,
    `Política de privadesa: ${PRIVACY_URL}`,
    '',
    'Gràcies!',
  ].join('\n');
}
