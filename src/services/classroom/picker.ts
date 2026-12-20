/**
 * src/services/classroom/picker.ts
 *
 * «Alumne a l'atzar»: tria un alumne dels que hi són (sense els que avui
 * tenen falta a la llista ni els que el docent ha tret) i no en repeteix cap
 * fins que han sortit tots. Lògica pura (l'atzar es passa per poder-ho provar).
 */

export interface PickResult {
  id: string | null;
  /** Els que ja han sortit en aquesta volta (inclòs el nou). */
  picked: string[];
  /** S'ha acabat la volta i se n'ha començat una altra. */
  restarted: boolean;
}

/** Els que poden sortir: la classe menys els exclosos i els absents. */
export function eligibleIds(studentIds: string[], excluded: Set<string>, absent: Set<string>): string[] {
  return studentIds.filter(id => !excluded.has(id) && !absent.has(id));
}

export function pickNext(eligible: string[], picked: string[], random: () => number = Math.random): PickResult {
  if (eligible.length === 0) return { id: null, picked, restarted: false };
  const already = new Set(picked.filter(id => eligible.includes(id)));
  let pool = eligible.filter(id => !already.has(id));
  let restarted = false;
  let base = [...already];
  if (pool.length === 0) {
    // Volta acabada: tothom de nou, però no el darrer que ha sortit (si n'hi ha més d'un)
    const last = picked[picked.length - 1];
    pool = eligible.length > 1 ? eligible.filter(id => id !== last) : eligible;
    base = [];
    restarted = true;
  }
  const id = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  return { id, picked: [...base, id], restarted };
}

/** «02:05» (i «1:02:05» si passa d'una hora). Arrodoneix cap amunt: el compte enrere mai mostra 00:00 abans d'hora. */
export function formatClock(ms: number, roundUp = true): string {
  const total = Math.max(0, roundUp ? Math.ceil(ms / 1000) : Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
