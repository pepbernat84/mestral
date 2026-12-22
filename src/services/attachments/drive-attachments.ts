/**
 * src/services/attachments/drive-attachments.ts
 *
 * Els adjunts a Google Drive: un fitxer per adjunt a la carpeta de Mestral, amb una
 * marca invisible (l'identificador de l'adjunt) per trobar-lo. El nom del fitxer
 * no diu de qui és.
 *
 * Són al Drive de qui els adjunta. Amb el permís que demana Mestral (només els seus
 * fitxers), un co-tutor no els pot obrir encara que comparteixi la classe: en veu el nom.
 */

import { GoogleAuthService } from '../gdrive/auth';
import { GoogleDriveClient, driveFailure, driveFetch } from '../gdrive/client';

const PROPERTY = 'mestralAttachment';
/** Un PDF de 10 MB amb la wifi d'un centre pot tardar més que el minut i mig d'una sincronització. */
const TRANSFER_TIMEOUT_MS = 5 * 60_000;

async function token(): Promise<string> {
  const t = await GoogleAuthService.getAccessToken();
  if (!t) throw new Error('Not authenticated with Google Drive.');
  return t;
}

async function find(id: string, auth: string): Promise<string[]> {
  const q = `appProperties has { key='${PROPERTY}' and value='${id.replace(/['\\]/g, '')}' } and trashed = false`;
  const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)`, { headers: { Authorization: `Bearer ${auth}` } });
  if (!res.ok) throw await driveFailure('No s\'han pogut cercar els adjunts', res);
  return ((await res.json()).files ?? []).map((f: { id: string }) => f.id);
}

/** `className` va a la descripció del fitxer: és l'única manera de saber, des de Drive, de quina classe és. */
export async function uploadAttachment(id: string, mime: string, data: ArrayBuffer, className?: string): Promise<void> {
  const auth = await token();
  if (auth.startsWith('mock_')) return;
  if ((await find(id, auth)).length > 0) return; // ja hi era (una pujada anterior que no vam saber que havia acabat)
  const folder = await GoogleDriveClient.getOrCreateAppFolder();
  const ext = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const metadata = { name: `Adjunt_${id}.${ext}`, mimeType: mime, parents: [folder], appProperties: { [PROPERTY]: id }, ...(className ? { description: `Adjunt de la classe «${className}» (Mestral)` } : {}) };
  const boundary = `mestral${id.replace(/[^A-Za-z0-9]/g, '')}`;
  const text = new TextEncoder();
  const head = text.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`);
  const tail = text.encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(head.length + data.byteLength + tail.length);
  body.set(head);
  body.set(new Uint8Array(data), head.length);
  body.set(tail, head.length + data.byteLength);
  const res = await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size', {
    method: 'POST',
    headers: { Authorization: `Bearer ${auth}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  }, TRANSFER_TIMEOUT_MS);
  if (!res.ok) throw await driveFailure('No s\'ha pogut pujar l\'adjunt', res);
  const out = await res.json();
  if (out.size !== undefined && Number(out.size) !== data.byteLength) throw new Error('Google Drive no ha desat l\'adjunt sencer. Es tornarà a provar.');
}

/** Null si no hi és, o és al Drive d'un altre docent. */
export async function downloadAttachment(id: string): Promise<ArrayBuffer | null> {
  const auth = await token();
  if (auth.startsWith('mock_')) return null;
  const [fileId] = await find(id, auth);
  if (!fileId) return null;
  const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, { headers: { Authorization: `Bearer ${auth}` } }, TRANSFER_TIMEOUT_MS);
  if (!res.ok) throw await driveFailure('No s\'ha pogut baixar l\'adjunt', res);
  return res.arrayBuffer();
}

/** L'esborra de debò (no va a la paperera de Drive). */
export async function deleteAttachment(id: string): Promise<void> {
  const auth = await token();
  if (auth.startsWith('mock_')) return;
  for (const fileId of await find(id, auth)) {
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${auth}` } });
    if (!res.ok && res.status !== 404) throw await driveFailure('No s\'ha pogut esborrar l\'adjunt', res);
  }
}
