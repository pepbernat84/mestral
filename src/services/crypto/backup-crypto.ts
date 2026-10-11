/**
 * src/services/crypto/backup-crypto.ts
 *
 * AES-GCM 256-bit encryption for backup files containing sensitive student data.
 * Uses the Web Crypto API (built-in to all modern browsers — zero dependencies).
 *
 * Security model:
 *  - Key derived from a user-supplied password using PBKDF2 (310,000 iterations, SHA-256)
 *  - Each export generates a fresh random 128-bit salt and 96-bit IV
 *  - Output format: JSON envelope { alg, kdf, salt, iv, ciphertext } all Base64-encoded
 *
 * RGPD compliance: Student photos (Base64 data URIs) and personal data are never
 * stored or transmitted in plaintext outside the device.
 */

import { APP_VERSION } from '../../version';

const PBKDF2_ITERATIONS = 310_000; // OWASP 2023 recommendation for PBKDF2-HMAC-SHA256
const ALGORITHM = 'AES-GCM';
const KEY_BITS = 256;
const IV_BYTES = 12;   // 96-bit IV — optimal for AES-GCM
const SALT_BYTES = 16; // 128-bit salt

const enc = new TextEncoder();
const dec = new TextDecoder();

/**
 * La Web Crypto API (`crypto.subtle`) NOMÉS existeix en context segur: HTTPS o
 * localhost. Si Mestral es publica per http:// amb un domini real, `crypto.subtle`
 * és undefined i tot això peta amb un TypeError incomprensible per al docent.
 *
 * Millor dir-ho clar i aviat.
 */
function requireWebCrypto(): SubtleCrypto {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error(
      "Aquest navegador no permet xifrar la còpia de seguretat perquè la pàgina no " +
      "s'està servint de manera segura. Mestral s'ha d'obrir amb https:// (o des de " +
      "localhost) perquè el xifrat de les dades de l'alumnat funcioni."
    );
  }
  return crypto.subtle;
}

/** Derive an AES-GCM key from a user password using PBKDF2 */
async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const subtle = requireWebCrypto();

  const baseKey = await subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: ALGORITHM, length: KEY_BITS },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Mida de bloc per convertir a Base64.
 *
 * La versió anterior feia `String.fromCharCode(...new Uint8Array(buf))`, que passa
 * CADA BYTE com un argument de funció. Els motors de JavaScript limiten el nombre
 * d'arguments a unes desenes de milers, així que qualsevol còpia de seguretat que
 * passés d'uns 64 KB xifrats petava amb "Maximum call stack size exceeded" —
 * és a dir, pràcticament totes les còpies reals, i amb tota seguretat qualsevol
 * que inclogués fotografies d'alumnes.
 *
 * 32 KB per bloc queda molt per sota del límit de qualsevol motor.
 */
const BASE64_CHUNK_BYTES = 0x8000;

function bufToBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_BYTES) {
    const chunk = bytes.subarray(offset, offset + BASE64_CHUNK_BYTES);
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(binary);
}

function base64ToBuf(b64: string): Uint8Array {
  // Bucle explícit en lloc de `Uint8Array.from(..., cb)`: mateix resultat, però
  // sense una crida de funció per byte en fitxers de desenes de megabytes.
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// ==========================================
// PUBLIC API
// ==========================================

export interface EncryptedBackupEnvelope {
  app: 'Mestral' | 'NotesCatilena';
  version: string;
  encrypted: true;
  alg: 'AES-GCM-256';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;   // Base64
  iv: string;     // Base64
  ciphertext: string; // Base64
}

/**
 * Clau derivada d'una contrasenya, per xifrar moltes còpies sense tornar-la a
 * demanar (còpies automàtiques). La CryptoKey NO és exportable: es pot desar a
 * IndexedDB i fer-la servir, però no se'n pot treure el valor. La contrasenya
 * no es desa enlloc. Cada fitxer porta la sal, i es desxifra igual que una
 * còpia manual: amb la contrasenya (decryptBackup).
 */
export interface BackupKey {
  key: CryptoKey;
  /** Sal en Base64 (la mateixa per a totes les còpies fetes amb aquesta clau). */
  salt: string;
}

export async function deriveBackupKey(password: string): Promise<BackupKey> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  return { key: await deriveKey(password, salt), salt: bufToBase64(salt) };
}

/** Xifra amb una clau ja derivada (IV nou a cada còpia). */
export async function encryptBackupWithKey(
  plaintextJson: string,
  backupKey: BackupKey,
  version = APP_VERSION
): Promise<EncryptedBackupEnvelope> {
  requireWebCrypto();
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ciphertext = await crypto.subtle.encrypt(
    { name: ALGORITHM, iv },
    backupKey.key,
    enc.encode(plaintextJson)
  );
  return {
    app: 'Mestral',
    version,
    encrypted: true,
    alg: 'AES-GCM-256',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: backupKey.salt,
    iv: bufToBase64(iv),
    ciphertext: bufToBase64(ciphertext),
  };
}

/**
 * Encrypts a plaintext backup JSON string with a user-supplied password.
 * Returns a JSON-serialisable EncryptedBackupEnvelope.
 */
export async function encryptBackup(
  plaintextJson: string,
  password: string,
  version = APP_VERSION
): Promise<EncryptedBackupEnvelope> {
  return encryptBackupWithKey(plaintextJson, await deriveBackupKey(password), version);
}

/**
 * Decrypts an EncryptedBackupEnvelope with the user-supplied password.
 * Returns the original plaintext JSON string.
 * Throws a user-friendly error if the password is wrong or the file is tampered.
 */
export async function decryptBackup(
  envelope: EncryptedBackupEnvelope,
  password: string
): Promise<string> {
  const salt = base64ToBuf(envelope.salt);
  const iv   = base64ToBuf(envelope.iv);
  const ct   = base64ToBuf(envelope.ciphertext);
  const key  = await deriveKey(password, salt);

  try {
    const plainBuf = await crypto.subtle.decrypt(
      { name: ALGORITHM, iv },
      key,
      ct
    );
    return dec.decode(plainBuf);
  } catch {
    throw new Error(
      'Contrasenya incorrecta o fitxer corromput. ' +
      'Comprova que estàs usant la mateixa contrasenya amb la qual vas crear la còpia de seguretat.'
    );
  }
}

/** Returns true if the parsed JSON object is an encrypted backup envelope */
export function isEncryptedEnvelope(obj: unknown): obj is EncryptedBackupEnvelope {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    (obj as any).encrypted === true &&
    (obj as any).alg === 'AES-GCM-256' &&
    typeof (obj as any).ciphertext === 'string'
  );
}
