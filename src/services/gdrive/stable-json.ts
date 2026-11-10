/**
 * src/services/gdrive/stable-json.ts
 *
 * JSON amb les claus ordenades, per comparar dues dades sense que l'ordre de les
 * claus hi compti (l'esquema de validació reordena les claus del que arriba de
 * Drive). Un camp `undefined` no hi surt, com al JSON normal.
 */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(k => [k, (v as Record<string, unknown>)[k]]))
      : v
  );
}
