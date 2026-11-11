/**
 * src/services/gdrive/sync-diagnostics.ts
 *
 * Estat de la sincronització d'una classe, per al panell «Seguretat i
 * sincronització»: quin fitxer de Drive fa servir, de qui és, qui hi té accés,
 * qui hi ha desat i quan, i si n'hi ha còpies.
 *
 * PER QUÈ: quan dos docents no veien els mateixos canvis, l'única manera de saber
 * què passava era executar codi a la consola de cada ordinador. Ara el docent ho
 * veu (i ho pot copiar per demanar ajuda) sense que hi surti cap dada d'alumnes.
 */

import { nativeDb } from '../../db/native-db';
import { Group } from '../../types/models';
import { GoogleAuthService } from './auth';
import { GoogleDriveClient } from './client';
import { usesAppSignIn } from './native-auth';
import { explainSyncError } from './sync-errors';
import { CLASS_FILE_PREFIX, MERGED_FILE_PREFIX, readFileGroups } from './drive-duplicates';
import { ensurePersistentStorage, StoragePersistence } from '../safety/storage-persist';
import { DeviceMap, getDeviceId, lastSeenByEmail, presenceKey, silentCotutors } from './device-presence';

export interface DiagnosticsPerson {
  email: string;
  name?: string;
  role: string;
  lastSeen?: string;
}

export interface DiagnosticsDevice {
  id: string;
  label: string;
  email: string;
  name?: string;
  lastSyncedAt: string;
  appVersion?: string;
  thisDevice: boolean;
}

export interface DiagnosticsCopy {
  id: string;
  name: string;
  modifiedTime: string;
  sharedWithMe: boolean;
  merged: boolean;
  current: boolean;
}

export interface ClassSyncDiagnostics {
  /** El navegador s'ha compromès a no esborrar les dades pel seu compte (storage-persist.ts). */
  storage?: StoragePersistence;
  groupName: string;
  syncEnabled: boolean;
  signedIn: boolean;
  myEmail?: string;
  fileId?: string;
  /** null: el fitxer no es pot obrir (esborrat o sense accés). */
  file?: {
    name: string;
    modifiedTime: string;
    trashed: boolean;
    shared: boolean;
    owner?: string;
    ownedByMe: boolean;
    lastModifiedBy?: string;
  } | null;
  lastSyncedAt?: string;
  /** No s'ha pogut consultar Drive (sessió, permís de Drive...): el detail de l'error. */
  driveError?: string;
  people: DiagnosticsPerson[];
  devices: DiagnosticsDevice[];
  devicesSince?: string;
  copies: DiagnosticsCopy[];
}

export interface DiagnosticsWarning {
  level: 'error' | 'warning';
  text: string;
}

/** Què no va bé (lògica pura, es prova sense Drive). */
export function diagnosticsWarnings(d: ClassSyncDiagnostics, now: Date): DiagnosticsWarning[] {
  const out: DiagnosticsWarning[] = [];
  if (!d.syncEnabled) return out;
  if (!d.signedIn) {
    out.push({ level: 'warning', text: 'No tens la sessió de Google iniciada: els canvis només es desen en aquest dispositiu.' });
    return out;
  }
  if (!d.fileId) {
    out.push({ level: 'warning', text: 'Aquesta classe encara no té fitxer a Drive: es crearà en la propera sincronització.' });
  } else if (d.driveError) {
    const ex = explainSyncError(new Error(d.driveError));
    out.push({ level: 'error', text: `No s'ha pogut consultar Google Drive: ${ex.title}. ${ex.hint}` });
  } else if (d.file === null) {
    out.push({
      level: 'error',
      text: 'No es pot obrir el fitxer de la classe a Drive (potser s\'ha esborrat o t\'han tret l\'accés). Mira primer la ' +
        'paperera de Google Drive; si s\'ha perdut de veritat, pots crear-ne un de nou amb el botó de sota.',
    });
  } else if (d.file?.trashed) {
    out.push({ level: 'error', text: 'El fitxer de la classe és a la paperera de Drive. Treu-lo de la paperera perquè els altres docents el puguin fer servir.' });
  }
  const others = d.copies.filter(c => !c.current && !c.merged);
  if (others.length > 0) {
    out.push({
      level: 'warning',
      text: `Al teu Drive hi ha ${others.length === 1 ? 'una altra còpia' : `${others.length} còpies més`} d'aquesta classe. ` +
        'Mestral les unifica a la propera sincronització; si no desapareix aquest avís, demana ajuda.',
    });
  }
  const silent = silentCotutors(d.people.map(p => ({ emailAddress: p.email, displayName: p.name, role: p.role })),
    Object.fromEntries(d.devices.map(x => [x.id, x])), d.devicesSince, d.myEmail ?? '', now);
  for (const p of silent) {
    out.push({
      level: 'warning',
      text: `${p.name || p.email} té accés a la classe però ${p.lastSeen ? 'fa dies que no hi desa' : 'encara no hi ha desat'} des d'aquest fitxer. ` +
        'Si hi treballa, comprovau que al seu Mestral hi surt el mateix fitxer.',
    });
  }
  return out;
}

/** Text per copiar i enviar a qui ajudi. Sense cap dada d'alumnes. */
export function diagnosticsText(d: ClassSyncDiagnostics, now: Date): string {
  const lines = [
    `Mestral · Estat de la sincronització de «${d.groupName}» (${now.toLocaleString('ca-ES')})`,
    `Còpia a Drive: ${d.syncEnabled ? 'activada' : 'desactivada'} · Sessió de Google: ${d.signedIn ? `sí (${d.myEmail ?? '?'})` : 'no'}`,
    `Fitxer: ${d.fileId ?? '(cap)'}${d.file ? ` · «${d.file.name}» · propietari: ${d.file.owner ?? '?'}${d.file.trashed ? ' · A LA PAPERERA' : ''}` : d.file === null ? ' · NO ES POT OBRIR' : ''}`,
    `Darrera sincronització d'aquest dispositiu: ${d.lastSyncedAt ?? 'mai'}`,
    ...(d.storage ? [`Dades en aquest navegador: ${d.storage === 'persistent' ? 'protegides (el navegador no les esborra sol)' : d.storage === 'best-effort' ? 'NO protegides (el navegador les pot esborrar si falta espai)' : 'no se sap si estan protegides'}`] : []),
    ...(d.driveError ? [`Error de Drive: ${d.driveError}`] : []),
    `Docents amb accés:`,
    ...d.people.map(p => `  - ${p.name ?? ''} <${p.email}> ${p.role} · darrer desat: ${p.lastSeen ?? 'cap'}`),
    `Dispositius que hi desen (des de ${d.devicesSince ?? '?'}):`,
    ...d.devices.map(x => `  - ${x.label} · ${x.email} · ${x.lastSyncedAt} · v${x.appVersion ?? '?'}${x.thisDevice ? ' (aquest)' : ''}`),
    `Còpies de la classe al Drive:`,
    ...d.copies.map(c => `  - ${c.id} «${c.name}» ${c.modifiedTime}${c.current ? ' (EN ÚS)' : ''}${c.merged ? ' (fusionada)' : ''}${c.sharedWithMe ? ' (compartida amb mi)' : ''}`),
    `Avisos:`,
    ...diagnosticsWarnings(d, now).map(w => `  - ${w.text}`),
  ];
  return lines.join('\n');
}

/** Recull l'estat (consulta Drive; no escriu res). */
export async function collectClassSyncDiagnostics(groupId: string): Promise<ClassSyncDiagnostics> {
  const group = await nativeDb.get<Group>('groups', groupId);
  if (!group) throw new Error('No s\'ha trobat la classe.');
  const base: ClassSyncDiagnostics = {
    groupName: group.name,
    syncEnabled: group.syncEnabled === true,
    signedIn: usesAppSignIn() || GoogleAuthService.isAuthenticated(),
    myEmail: GoogleAuthService.getStoredUser()?.email,
    fileId: group.driveFileId,
    lastSyncedAt: group.lastSyncedAt,
    storage: await ensurePersistentStorage(),
    people: [],
    devices: [],
    copies: [],
  };
  if (!base.syncEnabled || !base.signedIn) return base;

  const me = (base.myEmail ?? '').toLowerCase();
  let devices: DeviceMap = {};
  if (group.driveFileId) {
    // (null només si Drive diu que no hi és; qualsevol altre error es mostra tal qual)
    let details: Awaited<ReturnType<typeof GoogleDriveClient.getFileDetails>> | undefined;
    try {
      details = await GoogleDriveClient.getFileDetails(group.driveFileId);
    } catch (err) {
      base.driveError = (err as Error)?.message ?? String(err);
    }
    base.file = details === undefined ? undefined : details && {
      name: details.name,
      modifiedTime: details.modifiedTime,
      trashed: details.trashed,
      shared: details.shared,
      owner: details.owners[0]?.displayName ? `${details.owners[0].displayName} <${details.owners[0].emailAddress}>` : details.owners[0]?.emailAddress,
      ownedByMe: details.owners.some(o => o.emailAddress?.toLowerCase() === me),
      lastModifiedBy: details.lastModifyingUser?.displayName || details.lastModifyingUser?.emailAddress,
    };
    if (details) {
      try {
        const payload = await GoogleDriveClient.readJsonFile<{ devices?: DeviceMap; devicesSince?: string }>(group.driveFileId);
        devices = payload?.devices && typeof payload.devices === 'object' ? payload.devices : {};
        base.devicesSince = typeof payload?.devicesSince === 'string' ? payload.devicesSince : undefined;
      } catch { /* sense registre */ }
      const seen = lastSeenByEmail(devices);
      base.people = (await GoogleDriveClient.listFilePermissions(group.driveFileId).catch(() => []))
        .filter(p => p.emailAddress)
        .map(p => ({ email: p.emailAddress!, name: p.displayName, role: p.role, lastSeen: seen.get(p.emailAddress!.toLowerCase()) }));
    }
  }
  const myDevice = getDeviceId();
  base.devices = Object.entries(devices)
    .map(([id, p]) => ({ id, label: p.label, email: p.email, name: p.name, lastSyncedAt: p.lastSyncedAt, appVersion: p.appVersion, thisDevice: id === myDevice || id === presenceKey(myDevice, base.myEmail ?? '') }))
    .sort((a, b) => b.lastSyncedAt.localeCompare(a.lastSyncedAt));

  try {
    const folder = await GoogleDriveClient.getOrCreateAppFolder();
    const files = await GoogleDriveClient.listGroupDataFiles(folder);
    const groupOf = readFileGroups();
    base.copies = files
      .filter(f => f.id === group.driveFileId || ((f.name.startsWith(CLASS_FILE_PREFIX) || f.name.startsWith(MERGED_FILE_PREFIX)) && groupOf[f.id] === groupId))
      .map(f => ({
        id: f.id,
        name: f.name,
        modifiedTime: f.modifiedTime,
        sharedWithMe: f.sharedWithMe,
        merged: f.name.startsWith(MERGED_FILE_PREFIX),
        current: f.id === group.driveFileId,
      }))
      .sort((a, b) => Number(b.current) - Number(a.current) || b.modifiedTime.localeCompare(a.modifiedTime));
  } catch (err) {
    base.driveError ??= (err as Error)?.message ?? String(err);
  }
  return base;
}
