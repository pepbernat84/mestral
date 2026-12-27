/**
 * src/services/attachments/attachment-service.ts
 *
 * Afegir, obrir i treure adjunts, i posar Drive al dia després de cada sincronització.
 */

import { nativeDb, RecordGoneError } from '../../db/native-db';
import { generateUUID } from '../../db/operations';
import { gradeCellKey } from '../gdrive/grade-dedupe';
import type { AttachmentMeta, Grade, Group, Student } from '../../types/models';
import { GoogleAuthService } from '../gdrive/auth';
import { usesAppSignIn } from '../gdrive/native-auth';
import { isCloudSyncEnabled } from '../gdrive/sync-policy';
import { withClassLock } from '../gdrive/sync-lock';
import { MAX_FILE_BYTES, MAX_PER_OWNER, cleanName, planQueue, referencedIds, sniffMime, withAttachment, withoutAttachment } from './attachments';
import { fileInfos, getFile, patchFile, putFile, removeFile } from './attachment-store';
import { attachmentSpace } from '../safety/storage-space';
import { deleteAttachment, downloadAttachment, uploadAttachment } from './drive-attachments';

/** D'una nota (alumne + activitat) o de l'alumne en general. */
export interface AttachmentOwner {
  groupId: string;
  studentId: string;
  activityId?: string;
}

export const ATTACHMENTS_CHANGED_EVENT = 'mestral-attachments-change';
const announce = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(ATTACHMENTS_CHANGED_EVENT)); };

const IMAGE_MAX_SIDE = 1800;
const NO_ROOM = 'No queda prou espai en aquest navegador. Allibera espai al dispositiu o treu adjunts que ja no necessitis.';

/** Foto reduïda i en JPEG (de pas, perd la ubicació i la resta de dades que hi posa la càmera). */
async function shrinkImage(file: Blob): Promise<ArrayBuffer> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Aquest navegador no pot obrir aquesta foto. Prova de desar-la com a JPG.');
  }
  const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
  if (!blob) throw new Error('No s\'ha pogut preparar la foto.');
  return blob.arrayBuffer();
}

/** Canvia la llista d'adjunts de la nota o de l'alumne, sobre la versió que hi ha ara. */
async function updateOwner(owner: AttachmentOwner, change: (list: AttachmentMeta[] | undefined) => AttachmentMeta[] | undefined, userEmail?: string): Promise<void> {
  const now = new Date().toISOString();
  const apply = <T extends { attachments?: AttachmentMeta[] }>(entity: T): T => {
    const next = { ...entity };
    // (la llista sencera: un tipus d'una versió futura no s'ha de perdre)
    const list = change(Array.isArray(entity.attachments) ? entity.attachments : undefined);
    if (list && list.length > 0) next.attachments = list; else delete next.attachments;
    return next;
  };
  if (owner.activityId) {
    const { studentId, activityId, groupId } = owner;
    await nativeDb.upsertGrade(studentId, activityId, existing => {
      const live = existing && !existing.isDeleted ? existing : undefined;
      return apply<Grade>({
        ...(live ?? { id: existing?.id ?? gradeCellKey(studentId, activityId), studentId, activityId, groupId, value: null, createdAt: existing?.createdAt ?? now }),
        updatedAt: now, updatedBy: userEmail, isDeleted: false,
      });
    });
    return;
  }
  await nativeDb.update<Student>('students', owner.studentId, student => {
    if (student.erased) throw new RecordGoneError();
    return apply({ ...student, updatedBy: userEmail });
  });
}

export async function addAttachment(owner: AttachmentOwner, file: File, currentCount: number, userEmail?: string): Promise<void> {
  if (currentCount >= MAX_PER_OWNER) throw new Error(`N'hi pot haver ${MAX_PER_OWNER} com a màxim.`);
  let mime = sniffMime(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  let data: ArrayBuffer;
  if (mime === 'application/pdf') {
    if (file.size > MAX_FILE_BYTES) throw new Error('El PDF fa més de 10 MB.');
    data = await file.arrayBuffer();
  } else if (mime || file.type.startsWith('image/')) {
    data = await shrinkImage(file);
    mime = 'image/jpeg';
  } else {
    throw new Error('Només s\'hi poden adjuntar fotos i PDF.');
  }
  const now = new Date().toISOString();
  const meta: AttachmentMeta = { id: generateUUID(), name: cleanName(file.name, mime), mime, size: data.byteLength, addedAt: now, ...(userEmail ? { addedBy: userEmail } : {}) };
  if (!await attachmentSpace.allows(data.byteLength)) { announce(); throw new Error(NO_ROOM); }
  // Primer el contingut: si no hi cap, no ha de quedar un nom que no es pot obrir
  try {
    await putFile({ id: meta.id, groupId: owner.groupId, studentId: owner.studentId, mime, size: meta.size, createdAt: now, data });
  } catch (err: any) {
    if (err?.name === 'QuotaExceededError') { attachmentSpace.markFull(); announce(); }
    throw new Error(err?.name === 'QuotaExceededError' ? NO_ROOM : `No s'ha pogut desar el fitxer (${err?.message ?? 'error desconegut'}).`);
  }
  try {
    await updateOwner(owner, list => withAttachment(list, meta), userEmail);
  } catch (err) {
    await removeFile(meta.id).catch(() => {});
    throw err;
  }
  announce();
}

export async function removeAttachment(owner: AttachmentOwner, meta: AttachmentMeta, userEmail?: string): Promise<void> {
  // Primer el fitxer: si es tanca Mestral a mitges, val més un nom sense fitxer que un fitxer amagat
  await discard([meta.id], owner.groupId, owner.studentId);
  attachmentSpace.released();
  await updateOwner(owner, list => withoutAttachment(list, meta.id), userEmail);
  announce();
}

/** Esborra el contingut d'aquí ara mateix i, si la classe es desa a Drive, deixa apuntat que se n'ha de treure. */
async function discard(ids: Iterable<string>, groupId: string, studentId: string): Promise<void> {
  const group = await nativeDb.get<Group>('groups', groupId);
  for (const id of ids) {
    const local = await getFile(id);
    const accounts = local?.uploadedTo ?? (group && isCloudSyncEnabled(group) ? [''] : []);
    if (accounts.length > 0) {
      await putFile({ id, groupId, studentId, mime: local?.mime ?? '', size: 0, createdAt: local?.createdAt ?? new Date().toISOString(), data: null, deleteFrom: accounts });
    } else {
      await removeFile(id);
    }
  }
}

/** Alumnes esborrats definitivament: fora els seus adjunts. S'ha de cridar abans de buidar-ne la fitxa. */
export async function eraseStudentAttachments(groupId: string, studentIds: ReadonlySet<string>): Promise<void> {
  const [students, grades, files] = await Promise.all([
    nativeDb.queryByIndex<Student>('students', 'groupId', groupId),
    nativeDb.queryByIndex<Grade>('grades', 'groupId', groupId),
    fileInfos(groupId),
  ]);
  const ids = referencedIds(students, grades, studentIds);
  for (const f of files) if (studentIds.has(f.studentId) && !f.deleteFrom) ids.add(f.id);
  await discard(ids, groupId, [...studentIds][0] ?? '');
}

const canUseDrive = () => !!GoogleAuthService.getStoredUser() && (usesAppSignIn() || GoogleAuthService.isAuthenticated());
const accountNow = () => GoogleAuthService.getStoredUser()?.email?.toLowerCase() ?? '';

export type OpenedAttachment =
  | { status: 'OK'; data: ArrayBuffer }
  /** És al Drive d'un altre docent, o encara no l'ha pujat el dispositiu on es va afegir. */
  | { status: 'ELSEWHERE' }
  | { status: 'NO_SESSION' };

export async function openAttachment(meta: AttachmentMeta, owner: AttachmentOwner): Promise<OpenedAttachment> {
  const local = await getFile(meta.id);
  if (local?.data) return { status: 'OK', data: local.data };
  if (!canUseDrive()) return { status: 'NO_SESSION' };
  const data = await downloadAttachment(meta.id);
  if (!data) return { status: 'ELSEWHERE' };
  const mime = sniffMime(new Uint8Array(data));
  if (!mime) throw new Error('El fitxer que hi ha a Drive no és una foto ni un PDF.');
  // Si queda poc espai, s'obre igualment però no se'n desa cap còpia aquí
  if (await attachmentSpace.allows(data.byteLength)) {
    await putFile({ id: meta.id, groupId: owner.groupId, studentId: owner.studentId, mime, size: data.byteLength, createdAt: meta.addedAt, data, uploadedTo: [accountNow()] }).catch(() => {});
  }
  return { status: 'OK', data };
}

/**
 * Què hi havia la darrera vegada que es va mirar cada classe sense quedar-hi res pendent. Si
 * no ha canviat res, no es torna a llegir (es crida després de cada sincronització).
 */
const settled = new Map<string, string>();
let localChanges = 0;
if (typeof window !== 'undefined') window.addEventListener(ATTACHMENTS_CHANGED_EVENT, () => { localChanges++; });

/** Puja els adjunts nous i treu de Drive els esborrats. Es crida després de sincronitzar la classe; mai llança. */
export async function syncAttachments(groupId: string): Promise<void> {
  try {
    await withClassLock(`adjunts-${groupId}`, async () => {
      const group = await nativeDb.get<Group>('groups', groupId);
      if (!group || !isCloudSyncEnabled(group) || !canUseDrive()) return;
      const [students, grades] = await Promise.all([
        nativeDb.queryByIndex<Student>('students', 'groupId', groupId),
        nativeDb.queryByIndex<Grade>('grades', 'groupId', groupId),
      ]);
      const account = accountNow();
      const referenced = referencedIds(students, grades);
      // (el dia hi és perquè els fitxers que ja no surten enlloc s'esborren passats uns dies)
      const signature = [account, localChanges, new Date().toDateString(), ...[...referenced].sort()].join('|');
      if (settled.get(groupId) === signature) return;
      const files = await fileInfos(groupId);
      const plan = planQueue(files, referenced, account, new Date().toISOString());
      for (const o of plan.orphan) await patchFile(o.id, { orphanSince: o.since });
      // Si un falla, es continua amb els altres (abans, un fitxer que Drive no volia deixava
      // tots els de darrere sense pujar); però amb dos errors seguits, ja es provarà després
      let failed = 0, inARow = 0;
      const each = async (ids: string[], work: (id: string) => Promise<void>) => {
        for (const id of ids) {
          if (inARow >= 2) { failed++; continue; }
          try { await work(id); inARow = 0; } catch (err) {
            failed++; inARow++;
            console.warn('[Adjunts] Un fitxer no s\'ha pogut posar al dia a Drive:', (err as Error)?.message);
          }
        }
      };
      await each(plan.remove, async id => {
        await deleteAttachment(id);
        const file = await getFile(id);
        const left = (file?.deleteFrom ?? file?.uploadedTo ?? []).filter(a => a && a !== account);
        if (left.length > 0) await patchFile(id, { data: null, size: 0, deleteFrom: left });
        else await removeFile(id);
      });
      await each(plan.upload, async id => {
        const file = await getFile(id);
        if (!file?.data || file.deleteFrom) return;
        await uploadAttachment(id, file.mime, file.data, group.name);
        await patchFile(id, { uploadedTo: [...(file.uploadedTo ?? []), account] });
        announce();
      });
      if (failed === 0 && plan.upload.length + plan.remove.length === 0) settled.set(groupId, signature);
    });
  } catch (err) {
    // Es tornarà a provar a la propera sincronització; mentrestant, l'adjunt diu que encara no és a Drive
    console.warn('[Adjunts] No s\'han pogut posar al dia a Drive:', (err as Error)?.message);
  }
}

/** On és cada adjunt, per dir-ho al docent. */
export async function attachmentPlaces(ids: string[]): Promise<Map<string, 'HERE' | 'HERE_AND_DRIVE'>> {
  const out = new Map<string, 'HERE' | 'HERE_AND_DRIVE'>();
  for (const id of ids) {
    const f = await getFile(id).catch(() => undefined);
    if (f?.data) out.set(id, f.uploadedTo?.length ? 'HERE_AND_DRIVE' : 'HERE');
  }
  return out;
}
