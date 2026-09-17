/**
 * src/services/gdrive/remote-read.ts
 *
 * Decisió de lectura del fitxer remot abans de fusionar. Lògica pura (rep el
 * lector per paràmetre) perquè es pugui provar sense Drive ni IndexedDB.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 * Abans, QUALSEVOL error de lectura (quota exhaurida, 5xx, tall de xarxa) es
 * tractava com "no hi ha fitxer": es fusionava només amb les dades locals i es
 * feia PATCH sobre el fitxer existent, trepitjant els canvis del co-tutor que
 * només eren al núvol. Ara només es crea un fitxer nou quan Drive diu
 * explícitament que l'anterior ja no existeix; si no es pot llegir, no s'escriu.
 */

import { DriveFileNotFoundError } from './drive-errors';

export interface RemoteReadOutcome<T> {
  /** Contingut remot, o null si no hi ha fitxer (mai per un error de lectura). */
  payload: T | null;
  /** Id a fer servir per escriure: undefined vol dir "crea'n un de nou". */
  driveFileId: string | undefined;
}

export async function readRemoteForSync<T>(
  driveFileId: string | undefined,
  read: (fileId: string) => Promise<T>
): Promise<RemoteReadOutcome<T>> {
  if (!driveFileId) {
    return { payload: null, driveFileId: undefined };
  }

  try {
    return { payload: await read(driveFileId), driveFileId };
  } catch (err) {
    if (err instanceof DriveFileNotFoundError) {
      return { payload: null, driveFileId: undefined };
    }
    throw new Error(
      "No s'ha pogut llegir la classe des de Google Drive, així que no s'hi ha " +
      "desat res per no sobreescriure canvis d'altres docents. Els teus canvis " +
      "continuen desats en aquest dispositiu; es tornarà a provar més tard. " +
      `(${(err as Error)?.message ?? String(err)})`
    );
  }
}
