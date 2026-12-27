/**
 * tests/calculation-differential.test.ts
 *
 * La nota final, calculada dues vegades: per GroupScorer i per un segon càlcul escrit a
 * part, amb fraccions exactes de nombres enters (sense decimals binaris). Classes a
 * l'atzar amb numèriques de qualsevol escala, nivells, rúbriques, NP, exempts, pesos,
 * activitats a dues àrees, recuperacions i categories. Si mai no coincideixen, un dels
 * dos s'equivoca.
 */
import { check } from './helpers';
import { GroupScorer } from '../src/services/calculations/group-scoring';
import { exemptValue, npValue } from '../src/services/grades/grade-marks';

// ---- fraccions exactes
type Q = [bigint, bigint];
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));
const q = (n: bigint, d: bigint): Q => { const g = gcd(n, d) || 1n; return [n / g, d / g]; };
/** Un decimal curt (com l'escriu el docent) → fracció exacta. */
const dec = (x: number): Q => { const s = String(x); const k = s.includes('.') ? s.length - s.indexOf('.') - 1 : 0; return q(BigInt(s.replace('.', '')), 10n ** BigInt(k)); };
const add = (a: Q, b: Q) => q(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const mul = (a: Q, b: Q) => q(a[0] * b[0], a[1] * b[1]);
const div = (a: Q, b: Q) => q(a[0] * b[1], a[1] * b[0]);
/** Arrodonida a centèsimes, mitja cap amunt. */
const cents = (a: Q) => Number((a[0] * 200n + a[1]) / (a[1] * 2n));

let seed = 20261224;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = <T,>(l: T[]) => l[Math.floor(rnd() * l.length)];
const meta = { createdAt: '', updatedAt: '', isDeleted: false };
const LEVELS: Record<string, number> = { AE: 9.5, AN: 7.5, AS: 5.5, NA: 3.5 };
const AREAS = ['MATES', 'CATALA', 'MEDI'];
const WEIGHTS = [0, 0.1, 0.25, 0.3, 0.5, 1, 1, 1, 1.5, 2, 3, 40];

const inThe = (a: any, area: string): boolean => a.subject === area || !!a.subjects?.includes(area);

interface Case { acts: any[]; values: Map<string, any>; exact: Map<string, Q | null>; categories: any[] }

function build(): Case {
  const withCategories = rnd() < 0.35;
  const categories = withCategories
    ? AREAS.filter(() => rnd() < 0.6).flatMap(area => { const p = pick([[60, 30, 10], [50, 50], [33.3, 66.7], [70, 30]]); return p.map((percent, i) => ({ id: `${area}-${i}`, name: `C${i}`, percent, area })); })
    : [];
  const acts: any[] = [];
  const values = new Map<string, any>();
  const exact = new Map<string, Q | null>();
  const n = 1 + Math.floor(rnd() * 9);
  for (let i = 0; i < n; i++) {
    const id = `a${i}`;
    const type = pick(['NUMERIC', 'NUMERIC', 'NUMERIC', 'QUALITATIVE', 'RUBRIC']);
    const max = pick([10, 10, 10, 20, 4, 7, 100]);
    const area = pick(AREAS);
    const extra = rnd() < 0.2 ? [pick(AREAS.filter(a => a !== area))] : [];
    const weights = extra.length && rnd() < 0.7 ? { [area]: pick(WEIGHTS), [extra[0]]: pick(WEIGHTS) } : undefined;
    const byArea: Record<string, string> = {};
    for (const a of [area, ...extra]) { const c = categories.filter(x => x.area === a); if (c.length && rnd() < 0.85) byArea[a] = pick(c).id; }
    acts.push({
      id, groupId: 'g', title: id, date: `2026-10-0${1 + (i % 9)}`, term: 'T1', weight: pick(WEIGHTS), subject: area, ...(extra.length ? { subjects: [area, ...extra] } : {}), subjectWeights: weights,
      evaluationType: type, categoryByArea: byArea, studentIds: rnd() < 0.1 ? ['un-altre'] : undefined,
      config: type === 'NUMERIC' ? { numericConfig: { maxScore: max } } : {}, ...meta,
    });
    const r = rnd();
    if (r < 0.12) { values.set(id, undefined); exact.set(id, null); }
    else if (r < 0.18) { values.set(id, npValue()); exact.set(id, [0n, 1n]); }
    else if (r < 0.24) { values.set(id, exemptValue()); exact.set(id, null); }
    else if (type === 'NUMERIC') {
      const score = Math.round(rnd() * max * 100) / 100;
      values.set(id, { type, score, maxScore: max });
      exact.set(id, div(mul(dec(score), [10n, 1n]), dec(max)));
    } else if (type === 'QUALITATIVE') {
      const level = pick(Object.keys(LEVELS));
      values.set(id, { type, level });
      exact.set(id, dec(LEVELS[level]));
    } else {
      const maxTotal = pick([12, 16, 7.5, 30]);
      const total = Math.round(rnd() * maxTotal * 4) / 4;
      values.set(id, { type, criteria: {}, totalScore: total, maxTotalScore: maxTotal, percentage: Math.round((total / maxTotal) * 100) });
      exact.set(id, div(mul(dec(total), [10n, 1n]), dec(maxTotal)));
    }
    if (acts[i].studentIds) exact.set(id, null); // no la fa
  }
  return { acts, values, exact, categories };
}

/** El segon càlcul: de l'enunciat, no del codi. */
function expectedArea(c: Case, area: string): Q | null {
  const inArea = c.acts.filter(a => inThe(a, area));
  const weight = (a: any): Q => dec(a.subjectWeights?.[area] ?? a.weight);
  const mean = (list: any[]): Q | null => {
    let sum: Q = [0n, 1n], w: Q = [0n, 1n];
    for (const a of list) { const e = c.exact.get(a.id); if (!e) continue; sum = add(sum, mul(e, weight(a))); w = add(w, weight(a)); }
    return w[0] === 0n ? null : div(sum, w);
  };
  const cats = c.categories.filter(x => x.area === area);
  if (cats.length === 0) return mean(inArea);
  let sum: Q = [0n, 1n], p: Q = [0n, 1n];
  for (const cat of cats) {
    const m = mean(inArea.filter(a => a.categoryByArea[area] === cat.id));
    if (!m) continue;
    sum = add(sum, mul(m, dec(cat.percent))); p = add(p, dec(cat.percent));
  }
  return p[0] === 0n ? null : div(sum, p);
}

const N = 4000;
let compared = 0;
const wrong: string[] = [];
for (let k = 0; k < N; k++) {
  const c = build();
  const s = new GroupScorer({ adjusted: {}, group: { id: 'g', name: 'x', academicYear: '', gradeCategories: c.categories, ...meta } as any, activities: c.acts, resolveGradeValue: (_st, a) => c.values.get(a) });
  const areas: (Q | null)[] = [];
  for (const area of AREAS) {
    const want = expectedArea(c, area);
    if (c.acts.some(a => inThe(a, area))) areas.push(want);
    const got = s.areaScore('st', c.acts, area);
    compared++;
    if ((got === null) !== (want === null)) { wrong.push(`#${k} ${area}: ${got?.score} / ${want}`); continue; }
    if (!got || !want) continue;
    const w = cents(want);
    const level = w >= 900 ? 'AE' : w >= 700 ? 'AN' : w >= 500 ? 'AS' : 'NA';
    if (Math.round(got.score * 100 + 1e-6) !== w || got.levelCode !== level) wrong.push(`#${k} ${area}: ${got.score} ${got.levelCode} / ${w / 100} ${level}`);
  }
  // Nota global: ponderada de tot o, amb categories, mitjana de les àrees
  let want: Q | null;
  if (c.categories.length > 0) {
    const ok = areas.filter((x): x is Q => !!x);
    want = ok.length ? div(ok.reduce(add), [BigInt(ok.length), 1n]) : null;
  } else {
    let sum: Q = [0n, 1n], w: Q = [0n, 1n];
    for (const a of c.acts) { const e = c.exact.get(a.id); if (!e) continue; sum = add(sum, mul(e, dec(a.weight))); w = add(w, dec(a.weight)); }
    want = w[0] === 0n ? null : div(sum, w);
  }
  const got = s.finalScore('st', c.acts);
  compared++;
  if ((got === null) !== (want === null) || (got && want && Math.round(got.score * 100 + 1e-6) !== cents(want))) wrong.push(`#${k} global: ${got?.score} / ${want && cents(want) / 100}`);
}
check(`${compared} notes calculades dues vegades (GroupScorer i fraccions exactes) coincideixen, amb el nivell`, wrong.length === 0, `${wrong.length} diferents: ${wrong.slice(0, 6).join(' | ')}`);
