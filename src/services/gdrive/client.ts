/**
 * src/services/gdrive/client.ts
 * Google Drive REST API v3 client with Permissions API for in-app co-teaching
 */

import { GoogleAuthService } from './auth';
import { DriveFileInfo } from '../../types/sync';
import { DriveFileNotFoundError } from './drive-errors';
import { md5Hex } from './md5';

export { DriveFileNotFoundError };

export const APP_FOLDER_NAME = 'Mestral_Data';
export const LEGACY_APP_FOLDER_NAME = 'Notes_Catilena_Data';

/**
 * Marca invisible (appProperties) amb l'identificador de la classe a cada fitxer
 * de classe: les còpies d'una classe es troben per aquí, sense llegir-les ni
 * dependre del nom ni de la carpeta on siguin.
 */
export const CLASS_GROUP_PROPERTY = 'mestralGroupId';

/** Resultat d'escriure el fitxer d'una classe. */
export interface ClassFileWrite {
  id: string;
  /** true: Drive ha desat exactament el que s'ha enviat; null: no s'ha pogut comprovar. */
  verified: boolean | null;
}

export interface DriveRevision {
  id: string;
  modifiedTime: string;
  size?: string;
  keepForever?: boolean;
  lastModifyingUser?: { displayName?: string; emailAddress?: string };
}

export interface DrivePermission {
  id: string;
  displayName?: string;
  emailAddress: string;
  role: 'owner' | 'writer' | 'reader';
  photoLink?: string;
}

/**
 * Error de Drive amb el codi HTTP i el motiu que dona Google. Abans només s'hi
 * posava `statusText`, que arriba buit amb HTTP/2: el docent veia «Failed to query
 * Google Drive:» i no se sabia si era la sessió, el permís de Drive o un altre cas.
 */
export async function driveFailure(what: string, res: Response): Promise<Error> {
  let detail = '';
  try {
    const body = await res.clone().json();
    const reason = body?.error?.errors?.[0]?.reason ?? body?.error?.status;
    detail = [reason, body?.error?.message].filter(Boolean).join(' · ');
  } catch { /* sense cos JSON */ }
  return new Error(`${what}: ${res.status}${res.statusText ? ` ${res.statusText}` : ''}${detail ? ` — ${detail}` : ''}`);
}

/** Temps màxim d'una petició a Drive (les pujades de fitxers grans tenen el mateix marge). */
export const DRIVE_TIMEOUT_MS = 90_000;

/**
 * `fetch` amb temps màxim. Sense això, una connexió que es queda penjada (wifi
 * del centre amb portal d'accés, portàtil que s'adorm a mitja petició) deixava la
 * sincronització «Desant…» per sempre: no fallava mai, així que tampoc es
 * reintentava, i no es pujava res més fins a recarregar la pàgina.
 */
export async function driveFetch(input: string, init: RequestInit = {}, timeoutMs = DRIVE_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  // El temporitzador NO s'atura en arribar la capçalera de la resposta: també ha de
  // tallar una descàrrega del contingut que es quedi a mitges. Si la petició ja ha
  // acabat quan salta, no fa res.
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    clearTimeout(timer);
    if (controller.signal.aborted) {
      throw new Error('Network timeout: Google Drive no ha contestat a temps (la connexió s\'ha quedat penjada).');
    }
    throw err;
  }
}

export class GoogleDriveClient {
  private static getHeaders(token: string, contentType = 'application/json') {
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': contentType,
    };
  }

  /**
   * Finds or creates the visible root folder "Mestral_Data" in My Drive
   */
  public static async getOrCreateAppFolder(): Promise<string> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');

    if (token.startsWith('mock_')) {
      return 'mock_app_folder_id';
    }

    const query = `(name = '${APP_FOLDER_NAME}' or name = '${LEGACY_APP_FOLDER_NAME}') and mimeType = 'application/vnd.google-apps.folder' and trashed = false and 'root' in parents`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)`;

    const res = await driveFetch(searchUrl, {
      headers: this.getHeaders(token),
    });

    if (!res.ok) {
      throw await driveFailure(`Failed to query Google Drive`, res);
    }

    const data = await res.json();
    if (data.files && data.files.length > 0) {
      return data.files[0].id;
    }

    const createUrl = 'https://www.googleapis.com/drive/v3/files';
    const folderMetadata = {
      name: APP_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
      description: 'Carpeta visible de dades de Mestral per a sincronització de grups i notes',
    };

    const createRes = await driveFetch(createUrl, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(folderMetadata),
    });

    if (!createRes.ok) {
      throw await driveFailure(`Failed to create app folder in Google Drive`, createRes);
    }

    const newFolder = await createRes.json();
    return newFolder.id;
  }

  /**
   * Totes les pàgines d'una cerca de fitxers. Drive en torna com a molt 100 per
   * pàgina: sense seguir `nextPageToken`, un docent amb molts fitxers (anys de
   * classes, fitxers compartits, còpies «Fusionada_…») en deixava de veure una
   * part, i una classe podia semblar que no tenia fitxer i crear-ne un de nou.
   * Retorna null si la primera pàgina falla (cada cridant decideix què fer-ne).
   */
  private static async listAllFiles(url: string, token: string): Promise<{ files: any[]; failed: Response | null }> {
    const files: any[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 20; page++) {
      const res = await driveFetch(pageToken ? `${url}&pageToken=${encodeURIComponent(pageToken)}` : url, { headers: this.getHeaders(token) });
      if (!res.ok) return { files, failed: res };
      const data = await res.json();
      files.push(...(data.files || []));
      pageToken = data.nextPageToken;
      if (!pageToken) break;
    }
    return { files, failed: null };
  }

  /**
   * List JSON group data files from both "My Drive" and "Shared with me"
   */
  public static async listGroupDataFiles(appFolderId: string): Promise<DriveFileInfo[]> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');

    if (token.startsWith('mock_')) {
      return [
        {
          id: 'mock_file_6a',
          name: 'Notes_6A_2025-2026.json',
          modifiedTime: new Date().toISOString(),
          sharedWithMe: false,
          owners: [{ displayName: 'Tu (Propietari)', emailAddress: 'mestre@educaib.eu' }],
        },
      ];
    }

    const folderQuery = `'${appFolderId}' in parents and mimeType = 'application/json' and trashed = false`;
    const folderUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(folderQuery)}&fields=nextPageToken,files(id,name,modifiedTime,owners,size,shared,appProperties)&pageSize=100`;

    const sharedQuery = `sharedWithMe = true and mimeType = 'application/json' and trashed = false and name contains 'Notes_'`;
    const sharedUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(sharedQuery)}&fields=nextPageToken,files(id,name,modifiedTime,owners,size,shared,appProperties)&pageSize=100`;

    const [ownedData, sharedData] = await Promise.all([
      this.listAllFiles(folderUrl, token),
      this.listAllFiles(sharedUrl, token),
    ]);
    // Si Drive no ha contestat bé, NO es pot fer veure que no hi ha cap fitxer:
    // abans una consulta fallida es llegia com «llista buida», i una classe (o el
    // banc de rúbriques) que encara no tenia fitxer en aquest dispositiu en creava
    // un de nou encara que ja n'hi hagués un, propi o compartit.
    const failed = ownedData.failed ?? sharedData.failed;
    if (failed) throw await driveFailure(`No s'han pogut consultar els fitxers de Google Drive`, failed);

    const ownedFiles: DriveFileInfo[] = (ownedData.files || []).map((f: any) => ({
      id: f.id,
      name: f.name,
      modifiedTime: f.modifiedTime,
      sharedWithMe: false,
      shared: f.shared === true,
      owners: f.owners || [],
      size: f.size,
      groupId: f.appProperties?.[CLASS_GROUP_PROPERTY],
    }));

    const sharedFiles: DriveFileInfo[] = (sharedData.files || []).map((f: any) => ({
      id: f.id,
      name: f.name,
      modifiedTime: f.modifiedTime,
      sharedWithMe: true,
      shared: true,
      owners: f.owners || [],
      size: f.size,
      groupId: f.appProperties?.[CLASS_GROUP_PROPERTY],
    }));

    const fileMap = new Map<string, DriveFileInfo>();
    ownedFiles.forEach(f => fileMap.set(f.id, f));
    sharedFiles.forEach(f => fileMap.set(f.id, f));

    return Array.from(fileMap.values());
  }

  /** Fitxers de classe (propis o compartits) amb la marca d'aquesta classe, siguin on siguin. */
  public static async findClassFiles(groupId: string): Promise<DriveFileInfo[]> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');
    if (token.startsWith('mock_')) return [];
    const q = `appProperties has { key='${CLASS_GROUP_PROPERTY}' and value='${groupId.replace(/'/g, "\\'")}' } and trashed = false`;
    const data = await this.listAllFiles(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=nextPageToken,files(id,name,modifiedTime,owners,ownedByMe,shared,appProperties)&pageSize=100`,
      token
    );
    if (data.failed) throw await driveFailure(`No s'han pogut cercar els fitxers de la classe`, data.failed);
    return (data.files || []).map((f: any) => ({
      id: f.id,
      name: f.name,
      modifiedTime: f.modifiedTime,
      sharedWithMe: f.ownedByMe === false,
      shared: f.shared === true,
      owners: f.owners || [],
      groupId: f.appProperties?.[CLASS_GROUP_PROPERTY],
    }));
  }

  /** Posa la marca de la classe a un fitxer que encara no en té (fitxers d'abans de la v1.28). */
  public static async markClassFile(fileId: string, groupId: string): Promise<void> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');
    if (token.startsWith('mock_')) return;
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
      method: 'PATCH',
      headers: { ...this.getHeaders(token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ appProperties: { [CLASS_GROUP_PROPERTY]: groupId } }),
    });
    if (!res.ok) throw await driveFailure(`No s'ha pogut marcar el fitxer`, res);
  }

  /**
   * Escriu el fitxer d'una classe i comprova que Drive hi ha desat exactament el
   * que s'ha enviat (MD5 que calcula Drive contra el d'aquí). Si es crea, ja porta
   * la marca de la classe. `keepForever`: aquesta versió no caduca a l'historial
   * de Drive (se'n guarda una per dia; vegeu synchronizer.ts).
   */
  public static async writeClassFile(
    fileName: string,
    payload: unknown,
    groupId: string,
    parentFolderId: string,
    existingFileId: string | undefined,
    options: { keepForever?: boolean } = {}
  ): Promise<ClassFileWrite> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');
    // Sense sagnat: a cada canvi es puja la classe sencera, i els espais en feien gairebé la meitat
    const jsonString = JSON.stringify(payload);
    if (token.startsWith('mock_')) {
      return { id: await this.writeJsonFile(fileName, payload, parentFolderId, existingFileId), verified: null };
    }
    const params = `fields=id,md5Checksum${options.keepForever ? '&keepRevisionForever=true' : ''}`;
    let res: Response;
    if (existingFileId) {
      res = await driveFetch(`https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=media&${params}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: jsonString,
      });
    } else {
      const boundary = '-------314159265358979323846';
      const metadata = {
        name: fileName,
        mimeType: 'application/json',
        parents: [parentFolderId],
        appProperties: { [CLASS_GROUP_PROPERTY]: groupId },
      };
      const body =
        `\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}` +
        `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${jsonString}\r\n--${boundary}--`;
      res = await driveFetch(`https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&${params}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      });
    }
    if (!res.ok) {
      // Drive només en guarda 200 «per sempre» per fitxer: si ja n'hi ha prou, es desa
      // igualment sense marcar la versió (la sincronització no s'ha d'aturar per això)
      if (options.keepForever && res.status === 400) {
        return this.writeClassFile(fileName, payload, groupId, parentFolderId, existingFileId, {});
      }
      throw await driveFailure(existingFileId ? 'Failed to update Drive file' : 'Failed to create Drive file', res);
    }
    const data = await res.json();
    const remote = typeof data.md5Checksum === 'string' ? data.md5Checksum : null;
    return { id: data.id, verified: remote ? remote === md5Hex(new TextEncoder().encode(jsonString)) : null };
  }

  /** Versions anteriors del fitxer que guarda Drive (de la més nova a la més antiga). */
  public static async listRevisions(fileId: string): Promise<DriveRevision[]> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');
    if (token.startsWith('mock_')) return [];
    const res = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}/revisions?pageSize=200&fields=${encodeURIComponent('revisions(id,modifiedTime,size,keepForever,lastModifyingUser(displayName,emailAddress))')}`,
      { headers: this.getHeaders(token) }
    );
    if (!res.ok) throw await driveFailure(`No s'han pogut llegir les versions de Drive`, res);
    const data = await res.json();
    return ((data.revisions || []) as DriveRevision[]).sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
  }

  /** Contingut d'una versió anterior del fitxer. */
  public static async readRevision<T>(fileId: string, revisionId: string): Promise<T> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}/revisions/${revisionId}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw await driveFailure(`No s'ha pogut llegir aquesta versió`, res);
    return await res.json();
  }

  /**
   * Canvia el nom d'un fitxer. Mestral no esborra mai cap fitxer de classe (ni a la
   * paperera): les còpies ja fusionades es reanomenen i es queden on són.
   */
  public static async renameFile(fileId: string, name: string): Promise<void> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');
    if (token.startsWith('mock_')) return;
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
      method: 'PATCH',
      headers: { ...this.getHeaders(token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      throw await driveFailure(`No s'ha pogut canviar el nom del fitxer`, res);
    }
  }

  /** Dades d'un fitxer per al panell d'estat de la sincronització. Null si Drive diu que no hi és (404). */
  public static async getFileDetails(fileId: string): Promise<{
    name: string;
    modifiedTime: string;
    trashed: boolean;
    shared: boolean;
    owners: { displayName: string; emailAddress: string }[];
    lastModifyingUser?: { displayName?: string; emailAddress?: string };
  } | null> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) return null;
    if (token.startsWith('mock_')) return null;
    const fields = 'name,modifiedTime,trashed,shared,owners(displayName,emailAddress),lastModifyingUser(displayName,emailAddress)';
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=${encodeURIComponent(fields)}`, {
      headers: this.getHeaders(token),
    });
    // Només un 404 vol dir «no hi és o no hi tens accés»; la resta (sessió,
    // permís de Drive, Google saturat) és un error i no s'ha de confondre amb això
    if (res.status === 404) return null;
    if (!res.ok) throw await driveFailure('No s\'ha pogut consultar el fitxer de la classe', res);
    const f = await res.json();
    return {
      name: f.name,
      modifiedTime: f.modifiedTime,
      trashed: f.trashed === true,
      shared: f.shared === true,
      owners: f.owners || [],
      lastModifyingUser: f.lastModifyingUser,
    };
  }

  /** Fitxers de classe propis que són a la paperera de Drive (dins la carpeta de Mestral). */
  public static async listTrashedClassFiles(appFolderId: string): Promise<DriveFileInfo[]> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');
    if (token.startsWith('mock_')) return [];
    const q = `'${appFolderId}' in parents and mimeType = 'application/json' and trashed = true and name contains 'Notes_'`;
    const data = await this.listAllFiles(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=nextPageToken,files(id,name,modifiedTime,shared)&pageSize=100`,
      token
    );
    if (data.failed) return [];
    return (data.files || []).map((f: any) => ({
      id: f.id,
      name: f.name,
      modifiedTime: f.modifiedTime,
      sharedWithMe: false,
      shared: f.shared === true,
      owners: [],
    }));
  }

  /** Treu un fitxer de la paperera de Drive. */
  public static async restoreFile(fileId: string): Promise<void> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');
    if (token.startsWith('mock_')) return;
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
      method: 'PATCH',
      headers: { ...this.getHeaders(token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: false }),
    });
    if (!res.ok) {
      throw await driveFailure(`No s'ha pogut treure el fitxer de la paperera`, res);
    }
  }

  /**
   * Marca de versió actual del fitxer, per detectar escriptures d'altres docents.
   *
   * Drive manté un enter `version` que s'incrementa a cada modificació. El fem
   * servir per no sobreescriure a cegues el fitxer d'un co-tutor que hagi desat
   * mentre nosaltres fusionàvem.
   *
   * Retorna null si no es pot consultar: en aquest cas la sincronització continua
   * com abans (no volem bloquejar el desat del docent per una consulta fallida).
   */
  public static async getFileVersion(fileId: string): Promise<string | null> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) return null;

    if (token.startsWith('mock_')) {
      return localStorage.getItem(`mock_drive_version_${fileId}`);
    }

    try {
      const url = `https://www.googleapis.com/drive/v3/files/${fileId}?fields=version,modifiedTime`;
      const res = await driveFetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return null;
      const data = await res.json();
      return data.version ?? data.modifiedTime ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Reads raw JSON content from a Google Drive file by ID
   */
  public static async readJsonFile<T>(fileId: string): Promise<T> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');

    if (token.startsWith('mock_')) {
      const mockStorage = localStorage.getItem(`mock_drive_${fileId}`);
      if (mockStorage) return JSON.parse(mockStorage);
      throw new Error('Mock file not found in local cache');
    }

    const downloadUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
    const res = await driveFetch(downloadUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.status === 404) {
      throw new DriveFileNotFoundError(fileId);
    }
    if (!res.ok) {
      throw await driveFailure(`Failed to download file from Google Drive`, res);
    }

    return await res.json();
  }

  /**
   * Writes / Updates a JSON data file on Google Drive
   */
  public static async writeJsonFile<T>(
    fileName: string,
    payload: T,
    parentFolderId?: string,
    existingFileId?: string
  ): Promise<string> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');

    const jsonString = JSON.stringify(payload, null, 2);

    if (token.startsWith('mock_')) {
      const fileId = existingFileId || 'mock_file_' + Date.now();
      localStorage.setItem(`mock_drive_${fileId}`, jsonString);
      // El mode simulat també incrementa la versió, perquè el control de
      // concurrència es comporti igual que amb Drive real.
      const prev = parseInt(localStorage.getItem(`mock_drive_version_${fileId}`) || '0', 10);
      localStorage.setItem(`mock_drive_version_${fileId}`, String(prev + 1));
      return fileId;
    }

    if (existingFileId) {
      const uploadUrl = `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=media`;
      const res = await driveFetch(uploadUrl, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: jsonString,
      });

      if (!res.ok) {
        throw await driveFailure(`Failed to update Drive file`, res);
      }

      const data = await res.json();
      return data.id;
    } else {
      const boundary = '-------314159265358979323846';
      const delimiter = `\r\n--${boundary}\r\n`;
      const closeDelimiter = `\r\n--${boundary}--`;

      const metadata = {
        name: fileName,
        mimeType: 'application/json',
        parents: parentFolderId ? [parentFolderId] : undefined,
      };

      const multipartRequestBody =
        delimiter +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify(metadata) +
        delimiter +
        'Content-Type: application/json\r\n\r\n' +
        jsonString +
        closeDelimiter;

      const uploadUrl = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
      const res = await driveFetch(uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartRequestBody,
      });

      if (!res.ok) {
        throw await driveFailure(`Failed to create Drive file`, res);
      }

      const data = await res.json();
      return data.id;
    }
  }

  // ==========================================
  // IN-APP CO-TEACHING PERMISSIONS API
  // ==========================================

  /**
   * Share file with a co-teacher by email directly from the app
   */
  public static async shareFileWithUser(
    fileId: string,
    emailAddress: string,
    role: 'writer' | 'reader' = 'writer',
    sendNotificationEmail = true
  ): Promise<DrivePermission> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');

    if (token.startsWith('mock_')) {
      return {
        id: 'mock_perm_' + Date.now(),
        displayName: emailAddress.split('@')[0],
        emailAddress,
        role,
      };
    }

    const url = `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?sendNotificationEmail=${sendNotificationEmail}&fields=id,displayName,emailAddress,role,photoLink`;
    const body = {
      role,
      type: 'user',
      emailAddress: emailAddress.trim(),
    };

    const res = await driveFetch(url, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(body),
    });

    if (!res.ok) throw await driveFailure('No s\'ha pogut compartir el fitxer', res);

    return await res.json();
  }

  /**
   * List all teachers / collaborators with access to this class file
   */
  public static async listFilePermissions(fileId: string): Promise<DrivePermission[]> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');

    if (token.startsWith('mock_')) {
      return [
        {
          id: 'perm_owner',
          displayName: 'Tu (Tutor/a)',
          emailAddress: 'mestre.demo@educaib.eu',
          role: 'owner',
        },
      ];
    }

    const url = `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?fields=permissions(id,displayName,emailAddress,role,photoLink)`;
    const res = await driveFetch(url, {
      headers: this.getHeaders(token),
    });

    // (abans tornava una llista buida i es llegia «No hi ha cap co-tutor»)
    if (!res.ok) throw await driveFailure('No s\'ha pogut saber qui té accés al fitxer', res);
    const data = await res.json();
    return data.permissions || [];
  }

  /**
   * Revoke / delete access from a collaborator
   */
  public static async removeFilePermission(fileId: string, permissionId: string): Promise<void> {
    const token = await GoogleAuthService.getAccessToken();
    if (!token) throw new Error('Not authenticated with Google Drive.');

    if (token.startsWith('mock_')) return;

    const url = `https://www.googleapis.com/drive/v3/files/${fileId}/permissions/${permissionId}`;
    const res = await driveFetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      throw await driveFailure(`Failed to remove permission`, res);
    }
  }
}
