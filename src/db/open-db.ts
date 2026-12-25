/**
 * src/db/open-db.ts
 *
 * Connexió a una base de dades IndexedDB que se sap recuperar.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: a l'iPad i l'iPhone, quan Mestral passa una estona en
 * segon pla, el sistema talla la connexió amb la base de dades. En tornar, totes les
 * lectures i escriptures fallaven («Connection to Indexed Database server lost») fins a
 * recarregar la pàgina: el docent posava una nota i li sortia «La nota NO s'ha desat».
 * Ara es torna a obrir i l'operació es repeteix una vegada. És segur: una transacció que
 * falla no deixa res a mitges.
 */

/** La connexió s'ha perdut (i no és un error de les dades). */
export function isConnectionLost(err: unknown): boolean {
  const e = err as { name?: string; message?: string } | null;
  return e?.name === 'InvalidStateError'
    || /indexed database server lost|connection is clos(?:ed|ing)|database connection/i.test(String(e?.message ?? ''));
}

export type TransactionBody<R> = (tx: IDBTransaction, guard: (fn: () => void) => () => void) => () => R;

export class DbConnection {
  private promise: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly name: string,
    private readonly version: number,
    private readonly upgrade: (db: IDBDatabase) => void
  ) {}

  open(): Promise<IDBDatabase> {
    if (this.promise) return this.promise;
    const promise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('Sense IndexedDB')); return; }
      const req = indexedDB.open(this.name, this.version);
      req.onupgradeneeded = () => this.upgrade(req.result);
      req.onsuccess = () => {
        const db = req.result;
        // Si una altra pestanya (amb una versió nova de Mestral) vol migrar o esborrar la
        // base de dades, aquesta connexió oberta la bloquejaria per sempre.
        db.onversionchange = () => { db.close(); this.forget(promise); };
        // El sistema l'ha tancada (iPad en segon pla, dades del lloc esborrades)
        db.onclose = () => this.forget(promise);
        resolve(db);
      };
      req.onblocked = () => console.warn(`[DB] Una altra pestanya de Mestral bloqueja ${this.name}. Tanca-la.`);
      req.onerror = () => reject(req.error);
    });
    this.promise = promise;
    // Un error en obrir no s'ha de recordar: la propera vegada es torna a provar
    promise.catch(() => this.forget(promise));
    return promise;
  }

  private forget(promise: Promise<IDBDatabase>): void {
    if (this.promise === promise) this.promise = null;
  }

  /**
   * Fa una transacció. `body` hi posa les peticions; la promesa es resol amb el que
   * retorni la funció de `body` quan la transacció s'ha COMPLETAT (no quan la petició té
   * èxit: si després s'avorta —disc ple, pestanya que es tanca—, no s'ha desat res).
   *
   * `guard` embolcalla els `onsuccess` que poden fallar: l'error avorta la transacció i
   * arriba a qui ha demanat l'operació (sense, només es veia «AbortError»).
   */
  async run<R>(stores: string | string[], mode: IDBTransactionMode, body: TransactionBody<R>): Promise<R> {
    for (let attempt = 0; ; attempt++) {
      const opened = this.open();
      try {
        const db = await opened;
        return await new Promise<R>((resolve, reject) => {
          const tx = db.transaction(stores, mode);
          let failure: unknown = null;
          let result: () => R;
          tx.oncomplete = () => resolve(result());
          tx.onerror = () => reject(failure ?? tx.error);
          tx.onabort = () => reject(failure ?? tx.error ?? new Error('Transacció avortada'));
          const fail = (err: unknown) => {
            failure ??= err;
            try { tx.abort(); } catch { reject(failure); }
          };
          const guard = (fn: () => void) => () => { try { fn(); } catch (err) { fail(err); } };
          try {
            result = body(tx, guard);
          } catch (err) {
            fail(err);
          }
        });
      } catch (err) {
        if (attempt > 0 || !isConnectionLost(err)) throw err;
        this.forget(opened);
      }
    }
  }
}
