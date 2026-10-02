/**
 * src/services/gdrive/scopes.ts
 *
 * Permisos de Google que demana Mestral (web i app). Un sol lloc: la pàgina
 * per a administradors i la sol·licitud (admin-request.ts) expliquen aquests.
 *
 * drive.file: només els fitxers que crea la mateixa aplicació (o que el docent
 * tria amb el selector), no la resta del Drive. Google el classifica com a
 * permís no sensible.
 */
export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];
