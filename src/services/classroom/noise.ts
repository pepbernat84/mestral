/**
 * src/services/classroom/noise.ts
 *
 * Sonòmetre de l'aula (lògica pura). Del micròfon només se'n treu el volum de cada
 * instant: el so no es grava, no es desa ni surt del dispositiu.
 *
 * El nivell va de 0 a 100 i NO són decibels de veritat: cada micròfon sent
 * diferent, i per això el límit el tria el docent amb la seva aula.
 */

/** Volum (RMS, 0-1) → nivell 0-100. De −60 dB (silenci) a −10 dB (crits a prop del micròfon). */
export function rmsToLevel(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return 0;
  const db = 20 * Math.log10(rms);
  return Math.max(0, Math.min(100, ((db + 60) / 50) * 100));
}

/** Volum d'un tros de senyal (mostres entre −1 i 1). */
export function rmsOf(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/** L'agulla puja de pressa i baixa a poc a poc: un cop de porta no la fa ballar. */
export function smoothLevel(previous: number, next: number): number {
  const k = next > previous ? 0.5 : 0.08;
  return previous + (next - previous) * k;
}

export type NoiseZone = 'OK' | 'NEAR' | 'OVER';
export const zoneOf = (level: number, limit: number): NoiseZone => (level >= limit ? 'OVER' : level >= limit * 0.8 ? 'NEAR' : 'OK');

export const LIMIT_MIN = 30;
export const LIMIT_MAX = 95;
export const LIMIT_DEFAULT = 65;
/** Per comptar un avís, el renou ha de passar del límit aquesta estona seguida. */
export const ALERT_AFTER_MS = 1500;

export interface NoiseState {
  /** Des de quan s'està per damunt del límit (null: no hi està). */
  overSince: number | null;
  /** Aquest excés ja s'ha comptat. */
  counted: boolean;
  alerts: number;
}
export const initialNoise: NoiseState = { overSince: null, counted: false, alerts: 0 };

/** Compta un avís per cada vegada que es passa del límit una estona seguida (no un per instant). */
export function trackNoise(state: NoiseState, level: number, limit: number, now: number): NoiseState {
  if (level < limit) return state.overSince === null ? state : { ...state, overSince: null, counted: false };
  if (state.overSince === null) return { ...state, overSince: now, counted: false };
  if (!state.counted && now - state.overSince >= ALERT_AFTER_MS) return { ...state, counted: true, alerts: state.alerts + 1 };
  return state;
}
