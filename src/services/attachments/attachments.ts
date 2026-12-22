/**
 * src/services/attachments/attachments.ts
 *
 * Adjunts (foto d'un examen, PDF) d'una nota o d'un alumne. Lògica pura.
 *
 * La llista (nom, tipus, mida) és a la nota o a l'alumne i se sincronitza amb la
 * classe. El CONTINGUT no: va a part (attachment-store.ts al navegador i un fitxer
 * per adjunt a Drive, drive-attachments.ts). Si anàs dins el fitxer de la classe,
 * cada sincronització hauria de baixar i pujar totes les fotos.
 */

import type { AttachmentMeta, Grade, Student } from '../../types/models';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Per nota o alumne. */
export const MAX_PER_OWNER = 10;
/** Adjunts que caben a una còpia de seguretat (el fitxer xifrat ocupa gairebé el doble). */
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
/** Un fitxer que ja no surt enlloc s'esborra passat aquest temps (una còpia de la classe encara el podria recuperar). */
export const ORPHAN_DAYS = 30;

export type AttachmentKind = 'image' | 'pdf';
export const kindOf = (mime: string): AttachmentKind | null =>
  mime === 'application/pdf' ? 'pdf' : /^image\/(jpeg|png|webp)$/.test(mime) ? 'image' : null;

/** El tipus de veritat, pels primers bytes (l'extensió o el que digui el sistema poden enganyar). */
export function sniffMime(bytes: Uint8Array): string | null {
  const at = (i: number, ...v: number[]) => v.every((x, k) => bytes[i + k] === x);
  if (at(0, 0x25, 0x50, 0x44, 0x46)) return 'application/pdf';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  return null;
}

/** Adjunts vàlids d'una nota o d'un alumne (el que ve de Drive pot dur qualsevol cosa). */
export function attachmentsOf(owner: { attachments?: AttachmentMeta[] } | null | undefined): AttachmentMeta[] {
  return Array.isArray(owner?.attachments) ? owner!.attachments!.filter(a => a && typeof a.id === 'string' && kindOf(a.mime) !== null) : [];
}

export function withAttachment(list: AttachmentMeta[] | undefined, item: AttachmentMeta): AttachmentMeta[] {
  return [...(list ?? []).filter(a => a.id !== item.id), item];
}
/** `undefined` si no en queda cap. */
export function withoutAttachment(list: AttachmentMeta[] | undefined, id: string): AttachmentMeta[] | undefined {
  const out = (list ?? []).filter(a => a.id !== id);
  return out.length > 0 ? out : undefined;
}

/** Tots els identificadors que surten a la classe (també a notes i alumnes esborrats: es poden recuperar). */
export function referencedIds(students: Student[], grades: Grade[], onlyStudents?: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  for (const s of students) if (!onlyStudents || onlyStudents.has(s.id)) attachmentsOf(s).forEach(a => out.add(a.id));
  for (const g of grades) if (!onlyStudents || onlyStudents.has(g.studentId)) attachmentsOf(g).forEach(a => out.add(a.id));
  return out;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

/** Nom net i no massa llarg, amb l'extensió que toca. */
export function cleanName(name: string, mime: string): string {
  const ext = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  // eslint-disable-next-line no-control-regex
  const stem = name.replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[\u0000-\u001f/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return `${stem || (ext === 'pdf' ? 'Document' : 'Foto')}.${ext}`;
}

export interface StoredFile {
  id: string;
  groupId: string;
  studentId: string;
  mime: string;
  size: number;
  createdAt: string;
  /** Contingut; null si ja s'ha esborrat i només falta treure'l de Drive. */
  data: ArrayBuffer | null;
  /** Comptes de Drive on ja és pujat (en un ordinador compartit n'hi pot haver més d'un). */
  uploadedTo?: string[];
  /** Comptes de Drive d'on falta esborrar-lo ('' = el que hi hagi connectat). */
  deleteFrom?: string[];
  /** Des de quan no surt a cap nota ni alumne. */
  orphanSince?: string;
}

export interface QueuePlan {
  upload: string[];
  remove: string[];
  /** Canvis a la marca d'orfe. */
  orphan: { id: string; since: string | undefined }[];
}

/** Què cal fer amb els fitxers d'una classe després de sincronitzar-la. */
export function planQueue(files: Omit<StoredFile, 'data'>[], referenced: ReadonlySet<string>, account: string, now: string): QueuePlan {
  const plan: QueuePlan = { upload: [], remove: [], orphan: [] };
  for (const f of files) {
    if (f.deleteFrom) {
      if (f.deleteFrom.includes('') || f.deleteFrom.includes(account)) plan.remove.push(f.id);
      continue;
    }
    if (!referenced.has(f.id)) {
      if (!f.orphanSince) plan.orphan.push({ id: f.id, since: now });
      else if (Date.parse(now) - Date.parse(f.orphanSince) > ORPHAN_DAYS * 86_400_000) plan.remove.push(f.id);
      continue;
    }
    if (f.orphanSince) plan.orphan.push({ id: f.id, since: undefined });
    if (!f.uploadedTo?.includes(account)) plan.upload.push(f.id);
  }
  return plan;
}

// ---- base64 (còpies de seguretat i imatges, que la política de seguretat vol com a «data:»)
export function toBase64(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function fromBase64(text: string): ArrayBuffer {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export type BackupFile = Pick<StoredFile, 'id' | 'groupId' | 'studentId' | 'mime' | 'size' | 'createdAt'> & { base64: string };

/** Els adjunts d'una còpia de seguretat que es poden restaurar (la resta s'ignora). */
export function readBackupFiles(raw: unknown, erasedStudents: ReadonlySet<string>): StoredFile[] {
  if (!Array.isArray(raw)) return [];
  const out: StoredFile[] = [];
  for (const f of raw as Partial<BackupFile>[]) {
    if (!f || typeof f.id !== 'string' || f.id.length > 128 || typeof f.groupId !== 'string' || typeof f.studentId !== 'string' || typeof f.base64 !== 'string') continue;
    if (erasedStudents.has(f.studentId)) continue;
    try {
      const data = fromBase64(f.base64);
      const mime = sniffMime(new Uint8Array(data));
      if (!mime || data.byteLength > MAX_FILE_BYTES) continue;
      out.push({ id: f.id, groupId: f.groupId, studentId: f.studentId, mime, size: data.byteLength, createdAt: typeof f.createdAt === 'string' ? f.createdAt : new Date().toISOString(), data });
    } catch { /* base64 il·legible */ }
  }
  return out;
}
