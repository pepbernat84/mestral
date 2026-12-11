/**
 * src/db/replace-equal-deep.ts
 *
 * «Compartició d'estructura»: torna `next`, però reaprofitant tot el que és
 * igual a `prev` (el mateix objecte, no una còpia). Si tot és igual, torna
 * `prev` sencer.
 *
 * PER QUÈ: cada vegada que es desa qualsevol cosa, les consultes en viu
 * (useNativeLiveQuery) tornen a llegir alumnes, activitats i notes, i
 * IndexedDB en dona objectes nous encara que no hagin canviat. Les cel·les de
 * la graella estan memoritzades per identitat: amb objectes nous es tornaven a
 * pintar totes (~3.000 cel·les per nota en una classe de 28×80). Ara només
 * canvien els objectes que han canviat de debò.
 *
 * Només objectes plans i llistes (el que ve d'IndexedDB); qualsevol altra cosa
 * (Date, Map, Blob…) es compara per identitat.
 */

const isPlainObject = (v: unknown): v is Record<string, unknown> => {
  if (v === null || typeof v !== 'object') return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

export function replaceEqualDeep<T>(prev: unknown, next: T): T {
  if (prev === next) return next;
  const prevArray = Array.isArray(prev);
  const nextArray = Array.isArray(next);
  if (prevArray && nextArray) {
    const a = prev as unknown[];
    const b = next as unknown as unknown[];
    // Les llistes de registres s'aparellen per `id` (un registre nou al mig no
    // ha de fer «canviar» tots els de després); la resta, per posició.
    const byId = new Map<unknown, unknown>();
    for (const item of a) if (isPlainObject(item) && 'id' in item) byId.set(item.id, item);
    let same = a.length === b.length;
    const out = b.map((item, i) => {
      const match = isPlainObject(item) && 'id' in item && byId.has(item.id) ? byId.get(item.id) : a[i];
      const shared = replaceEqualDeep(match, item);
      if (shared !== a[i]) same = false;
      return shared;
    });
    return (same ? prev : out) as T;
  }
  if (!prevArray && !nextArray && isPlainObject(prev) && isPlainObject(next)) {
    const prevKeys = Object.keys(prev);
    const nextKeys = Object.keys(next);
    let same = prevKeys.length === nextKeys.length;
    const out: Record<string, unknown> = {};
    for (const key of nextKeys) {
      out[key] = replaceEqualDeep(prev[key], next[key]);
      if (out[key] !== prev[key] || !(key in prev)) same = false;
    }
    return (same ? prev : out) as T;
  }
  return next;
}
