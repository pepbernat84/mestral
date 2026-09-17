/**
 * src/services/gdrive/drive-errors.ts
 *
 * Errors de Drive amb significat propi per al motor de sincronització.
 * Viu separat de client.ts perquè les proves el puguin importar sense
 * arrossegar la capa d'autenticació.
 */

/**
 * El fitxer de Drive ja no existeix (esborrat, mogut a la paperera, permís
 * revocat). És l'únic cas en què la sincronització pot crear-ne un de nou de
 * manera segura: qualsevol altre error de lectura NO vol dir "no hi ha res".
 */
export class DriveFileNotFoundError extends Error {
  constructor(fileId: string) {
    super(`El fitxer ${fileId} ja no existeix a Google Drive.`);
    this.name = 'DriveFileNotFoundError';
  }
}
