/**
 * src/services/planner/planner.ts
 *
 * Horari setmanal i programació per sessió (lògica pura).
 *
 * L'horari (`Group.timetable`) són les hores fixes de la classe, de dilluns a divendres.
 * El que es fa cada dia (`Group.sessionPlans`) té com a clau la data i l'hora de l'horari:
 * és la mateixa a tots els dispositius, i la sincronització fusiona sessió per sessió.
 *
 * Una sessió escrita no desapareix si després canvia l'horari: desa l'hora i l'àrea que
 * tenia, i es continua veient aquell dia com a «fora de l'horari».
 */

import type { DayOff, Group, SessionPlan, SessionStatus, TimetableSlot } from '../../types/models';

export const DAY_NAMES = ['Dilluns', 'Dimarts', 'Dimecres', 'Dijous', 'Divendres'];
/** Només limita el que s'escriu a mà: el que es passa d'una sessió a una altra no es retalla mai. */
export const PLAN_TEXT_MAX = 2000;
export const LABEL_MAX = 60;

export const SESSION_STATUSES: { code: SessionStatus; label: string }[] = [
  { code: 'DONE', label: 'Feta' },
  { code: 'PARTIAL', label: 'A mitges' },
  { code: 'CANCELLED', label: 'No s\'ha fet' },
];

type PlannerGroup = Pick<Group, 'id' | 'name' | 'timetable' | 'daysOff' | 'sessionPlans'>;

export interface Session {
  groupId: string;
  key: string;
  date: string;
  slotId: string;
  start: string;
  end: string;
  subject?: string;
  label?: string;
  plan: SessionPlan | null;
  /** Té text, però aquesta hora ja no és a l'horari d'aquell dia. */
  outOfTimetable: boolean;
  /** És un dia no lectiu (només surt si s'hi havia escrit alguna cosa). */
  dayOff?: boolean;
}

// ── Dates (aaaa-mm-dd, sense zones horàries) ────────────────────────────────

const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const addDays = (iso: string, days: number): string => new Date(toUtc(iso) + days * 86_400_000).toISOString().slice(0, 10);
/** 1 = dilluns … 7 = diumenge. */
export const weekday = (iso: string): number => new Date(toUtc(iso)).getUTCDay() || 7;
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(toUtc(v));

/** El dilluns de la setmana que toca mirar: en cap de setmana, la que ve. */
export function weekToShow(today: string): string {
  const d = weekday(today);
  return addDays(today, d >= 6 ? 8 - d : 1 - d);
}
export const mondayOf = (iso: string): string => addDays(iso, 1 - weekday(iso));

/** «12/1» */
export const shortDate = (iso: string): string => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;
/** «9.00» */
export const showTime = (t: string): string => t.replace(/^0/, '').replace(':', '.');

// ── Horari ──────────────────────────────────────────────────────────────────

const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const optionalText = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, LABEL_MAX) : undefined);

/** Per què no es pot desar aquesta hora (null si és correcta). */
export function slotProblem(days: number[], start: string, end: string): string | null {
  if (days.length === 0) return 'Tria almenys un dia.';
  if (!isTime(start) || !isTime(end)) return 'Posa l\'hora d\'inici i la d\'acabament.';
  if (end <= start) return 'L\'hora d\'acabament ha de ser després de la d\'inici.';
  return null;
}

const bySlot = (a: { start: string; end: string }, b: { start: string; end: string }) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end);

/** L'horari de la classe, en ordre i sense els valors il·legibles que pugui dur un fitxer. */
export function timetableOf(group: Pick<Group, 'timetable'>): TimetableSlot[] {
  const list = Array.isArray(group.timetable) ? group.timetable : [];
  return list
    .filter(s => s && typeof s.id === 'string' && Number.isInteger(s.day) && s.day >= 1 && s.day <= 5 && isTime(s.start) && isTime(s.end) && s.end > s.start)
    .sort((a, b) => a.day - b.day || bySlot(a, b) || a.id.localeCompare(b.id));
}

// ── Dies no lectius ─────────────────────────────────────────────────────────

/** Un curs sencer sense classe és un error en escriure l'any, no unes vacances. */
const MAX_OFF_DAYS = 120;

export function dayOffProblem(from: string, to: string): string | null {
  if (!isDate(from) || !isDate(to)) return 'Posa el primer dia i el darrer.';
  if (to < from) return 'El darrer dia ha de ser després del primer.';
  if (addDays(from, MAX_OFF_DAYS) < to) return `Són més de ${MAX_OFF_DAYS} dies: revisa l'any.`;
  return null;
}

/** Els dies no lectius de la classe, en ordre i sense els il·legibles. */
export function daysOffOf(group: Pick<Group, 'daysOff'>): DayOff[] {
  const list = Array.isArray(group.daysOff) ? group.daysOff : [];
  return list
    .filter(d => d && typeof d.id === 'string' && typeof d.from === 'string' && typeof d.to === 'string' && dayOffProblem(d.from, d.to) === null)
    .sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.id.localeCompare(b.id));
}

export const dayOffOn = (group: Pick<Group, 'daysOff'>, date: string): DayOff | undefined =>
  daysOffOf(group).find(d => d.from <= date && date <= d.to);

export const dayOffName = (d: DayOff): string => optionalText(d.label) ?? 'No lectiu';

// ── Sessions ────────────────────────────────────────────────────────────────

export const sessionKey = (date: string, slotId: string): string => `${date}|${slotId}`;

function readPlan(raw: unknown): SessionPlan | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const p = raw as Partial<SessionPlan>;
  return {
    text: typeof p.text === 'string' ? p.text : '',
    ...(SESSION_STATUSES.some(s => s.code === p.status) ? { status: p.status } : {}),
    ...(typeof p.carriedTo === 'string' ? { carriedTo: p.carriedTo } : {}),
    start: isTime(p.start) ? p.start : '00:00',
    end: isTime(p.end) ? p.end : '00:00',
    ...(typeof p.subject === 'string' ? { subject: p.subject } : {}),
    ...(typeof p.label === 'string' ? { label: p.label } : {}),
  };
}

const plansOf = (group: Pick<Group, 'sessionPlans'>): Record<string, unknown> =>
  typeof group.sessionPlans === 'object' && group.sessionPlans !== null && !Array.isArray(group.sessionPlans) ? group.sessionPlans : {};

const fromPlan = (groupId: string, key: string, plan: SessionPlan): Session => {
  const [date, ...rest] = key.split('|');
  return { groupId, key, date, slotId: rest.join('|'), start: plan.start, end: plan.end, subject: plan.subject, label: plan.label, plan, outOfTimetable: true };
};

/** Les sessions d'una classe entre dues dates (incloses), en ordre. */
export function sessionsBetween(group: PlannerGroup, from: string, to: string): Session[] {
  const slots = timetableOf(group);
  const plans = plansOf(group);
  const off = daysOffOf(group);
  const isOff = (date: string) => off.some(d => d.from <= date && date <= d.to);
  const out: Session[] = [];
  const seen = new Set<string>();
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const day = weekday(date);
    const dayOff = isOff(date);
    for (const s of slots) {
      if (s.day !== day) continue;
      const key = sessionKey(date, s.id);
      seen.add(key);
      // En un dia no lectiu no hi ha sessions, però el que s'hi havia escrit no s'amaga
      if (dayOff) {
        const written = readPlan(plans[key]);
        if (!written || (!written.text.trim() && !written.status)) continue;
      }
      out.push({
        groupId: group.id, key, date, slotId: s.id, start: s.start, end: s.end,
        subject: s.subject, label: optionalText(s.label), plan: readPlan(plans[key]), outOfTimetable: false, ...(dayOff ? { dayOff } : {}),
      });
    }
  }
  for (const [key, raw] of Object.entries(plans)) {
    const date = key.slice(0, 10);
    if (seen.has(key) || !isDate(date) || date < from || date > to) continue;
    const plan = readPlan(raw);
    if (plan && (plan.text.trim() || plan.status)) out.push(fromPlan(group.id, key, plan));
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || bySlot(a, b) || a.key.localeCompare(b.key));
}

/** Fins on es cerca la sessió següent: passa de llarg les vacances, no l'estiu. */
const NEXT_WITHIN_DAYS = 45;

/** La sessió següent de la mateixa àrea (i el mateix text, p. ex. un desdoblament), sense les que no es fan. */
export function nextSession(group: PlannerGroup, session: Session): Session | null {
  const same = (s: Session) => (s.subject ?? '') === (session.subject ?? '') && (session.subject ? true : (s.label ?? '') === (session.label ?? ''));
  const after = (s: Session) => s.date > session.date || s.start > session.start;
  return sessionsBetween(group, session.date, addDays(session.date, NEXT_WITHIN_DAYS))
    .find(s => !s.outOfTimetable && !s.dayOff && s.key !== session.key && same(s) && after(s) && s.plan?.status !== 'CANCELLED') ?? null;
}

/** Sessions que van quedar a mitges i no s'han passat enlloc, de més antiga a més nova. */
export function pendingSessions(group: PlannerGroup): Session[] {
  const live = new Map(timetableOf(group).map(s => [s.id, s]));
  const out: Session[] = [];
  for (const [key, raw] of Object.entries(plansOf(group))) {
    const plan = readPlan(raw);
    if (!plan || plan.status !== 'PARTIAL' || plan.carriedTo || !isDate(key.slice(0, 10))) continue;
    const session = fromPlan(group.id, key, plan);
    const slot = live.get(session.slotId);
    out.push(slot && slot.day === weekday(session.date)
      ? { ...session, start: slot.start, end: slot.end, subject: slot.subject, label: optionalText(slot.label), outOfTimetable: false }
      : session);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || bySlot(a, b));
}

export interface SessionEdit {
  text: string;
  status?: SessionStatus;
  /** El que es passa a la sessió següent (buit o absent: res). */
  carry?: string;
}

const planFor = (s: Session, text: string, status?: SessionStatus, carriedTo?: string): SessionPlan => ({
  text,
  ...(status ? { status } : {}),
  ...(carriedTo ? { carriedTo } : {}),
  start: s.start,
  end: s.end,
  ...(s.subject ? { subject: s.subject } : {}),
  ...(s.label ? { label: s.label } : {}),
});

/** La programació de la classe amb aquesta sessió canviada. No toca cap altra sessió, tret d'on es passa el pendent. */
export function withSession(group: PlannerGroup, session: Session, edit: SessionEdit): Record<string, SessionPlan> {
  const plans = { ...plansOf(group) } as Record<string, SessionPlan>;
  const text = edit.text.trim();
  const carry = edit.carry?.trim();
  const next = carry ? nextSession(group, session) : null;
  if (carry && next) {
    const before = readPlan(plans[next.key]);
    const joined = [`Pendent del ${shortDate(session.date)}: ${carry}`, before?.text.trim()].filter(Boolean).join('\n');
    plans[next.key] = planFor(next, joined, before?.status, before?.carriedTo);
  }
  const previous = readPlan(plans[session.key]);
  // Si es torna a marcar com a feta, deixa de constar que se'n va passar res
  const carriedTo = next?.key ?? (edit.status === 'DONE' ? undefined : previous?.carriedTo);
  if (!text && !edit.status) delete plans[session.key];
  else plans[session.key] = planFor(session, text, edit.status, carriedTo);
  return plans;
}

/**
 * Recuperar la programació descartada per la sincronització sense perdre la d'ara: les sessions
 * que falten es tornen a posar i, on el text és diferent, s'afegeix a sota.
 */
export function restoredPlans(current: unknown, discarded: unknown): Record<string, unknown> {
  const now = plansOf({ sessionPlans: current as Group['sessionPlans'] });
  const old = plansOf({ sessionPlans: discarded as Group['sessionPlans'] });
  const out: Record<string, unknown> = { ...now };
  for (const [key, raw] of Object.entries(old)) {
    const mine = readPlan(now[key]);
    const lost = readPlan(raw);
    if (!mine) { out[key] = raw; continue; }
    const text = lost?.text.trim();
    if (text && !mine.text.includes(text)) out[key] = { ...(now[key] as object), text: [mine.text.trim(), text].filter(Boolean).join('\n') };
  }
  return out;
}
