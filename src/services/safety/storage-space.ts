/**
 * src/services/safety/storage-space.ts
 *
 * Que els adjunts no omplin el navegador fins que ja no s'hi pugui desar ni una nota.
 *
 * El Firefox i el Safari diuen l'espai que queda. El Chrome i l'Edge, no: per privadesa
 * responen sempre «el que ocupes i 10 GB més», encara que no hi càpiga res. Per això es
 * comprova de veritat: s'hi escriu un tros buit i s'esborra a l'instant.
 */

const MB = 1024 * 1024;
/** Per sota d'això s'avisa, si el navegador diu l'espai que queda. */
export const LOW_SPACE_BYTES = 100 * MB;
/** Els adjunts no toquen mai aquest darrer tros: és per a les notes. */
export const RESERVED_BYTES = 20 * MB;
/** Una comprovació val per a uns quants fitxers seguits, no una per foto. */
const PROOF_BYTES = 20 * MB;
const PROOF_MS = 5 * 60_000;

const PROBE_DB = 'Mestral_Comprovar_Espai';

export interface Space { low: boolean; /** Bytes lliures, si se saben. */ free: number | null }

/** El que diu el navegador. */
async function estimatedFree(): Promise<number | null> {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return typeof quota === 'number' && quota > 0 && typeof usage === 'number' ? Math.max(0, quota - usage) : null;
  } catch {
    return null;
  }
}

const removeProbe = () => new Promise<void>(resolve => {
  const req = indexedDB.deleteDatabase(PROBE_DB);
  req.onsuccess = req.onerror = req.onblocked = () => resolve();
});

/** Hi caben `bytes` més? Escrivint-los. Només és «no» si el navegador diu que és ple. */
async function reallyFits(bytes: number): Promise<boolean> {
  await removeProbe(); // (la que hagués quedat si Mestral es va tancar a mitges)
  try {
    return await new Promise<boolean>(resolve => {
      const isFull = (err: DOMException | null | undefined) => err?.name === 'QuotaExceededError';
      const open = indexedDB.open(PROBE_DB, 1);
      open.onupgradeneeded = () => { open.result.createObjectStore('p'); };
      open.onerror = () => resolve(!isFull(open.error));
      open.onsuccess = () => {
        const db = open.result;
        const done = (fits: boolean) => { db.close(); resolve(fits); };
        try {
          const tx = db.transaction('p', 'readwrite');
          tx.objectStore('p').put(new Blob([new Uint8Array(bytes)]), 1);
          tx.oncomplete = () => done(true);
          tx.onabort = () => done(!isFull(tx.error));
        } catch { done(true); }
      };
    });
  } catch {
    return true; // sense poder comprovar-ho, no s'ha d'impedir res
  } finally {
    await removeProbe();
  }
}

export const isLow = (free: number | null) => free !== null && free < LOW_SPACE_BYTES;

export class SpaceGuard {
  private proven = 0;
  private provenAt = -Infinity;
  private wasFull = false;

  constructor(
    private readonly free: () => Promise<number | null> = estimatedFree,
    private readonly fits: (bytes: number) => Promise<boolean> = reallyFits,
    private readonly now: () => number = Date.now
  ) {}

  /** Es pot desar un adjunt d'aquesta mida sense tocar el tros de les notes? */
  async allows(size: number): Promise<boolean> {
    const free = await this.free();
    if (free !== null && free - size < RESERVED_BYTES) { this.wasFull = true; return false; }
    if (this.proven - size < RESERVED_BYTES || this.now() - this.provenAt > PROOF_MS) {
      // Si no hi cap tot el tros gros, potser sí que hi cap just aquest fitxer
      const wide = RESERVED_BYTES + Math.max(size, PROOF_BYTES);
      let ok = await this.fits(wide);
      this.proven = ok ? wide : 0;
      if (!ok && size < PROOF_BYTES) { ok = await this.fits(RESERVED_BYTES + size); this.proven = ok ? RESERVED_BYTES + size : 0; }
      this.provenAt = this.now();
      if (!ok) { this.wasFull = true; return false; }
    }
    this.proven -= size;
    this.wasFull = false;
    return true;
  }

  /** Per avisar abans d'afegir res. */
  async status(): Promise<Space> {
    const free = await this.free();
    return { low: this.wasFull || isLow(free), free: isLow(free) ? free : null };
  }

  /** El navegador ha dit que és ple en desar de veritat. */
  markFull(): void { this.proven = 0; this.wasFull = true; }

  /** S'ha tret un adjunt: potser ja n'hi ha. */
  released(): void { this.wasFull = false; }
}

export const attachmentSpace = new SpaceGuard();
