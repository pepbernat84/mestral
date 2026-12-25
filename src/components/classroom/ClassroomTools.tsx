/**
 * src/components/classroom/ClassroomTools.tsx
 *
 * Eines d'aula a pantalla completa (per projectar o al mòbil):
 *  - Alumne a l'atzar: sense els que avui tenen falta a la llista ni els que
 *    es treuen a mà; no en repeteix cap fins que han sortit tots (es recorda
 *    durant la sessió, per classe).
 *  - Temporitzador (compte enrere, amb avís sonor i visual) i cronòmetre.
 *  - Sonòmetre: el volum de l'aula amb el micròfon (no grava res; vegeu noise.ts).
 * No desa res a la classe: no afecta la sincronització.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Activity, GradeValue, Student } from '../../types/models';
import { StudentAvatar } from '../common/StudentAvatar';
import { useStudentNaming } from '../common/StudentNaming';
import { Megaphone, Shuffle, Timer, X } from '../icons/Icons';
import { LIMIT_DEFAULT, LIMIT_MAX, LIMIT_MIN, initialNoise, rmsOf, rmsToLevel, smoothLevel, trackNoise, zoneOf } from '../../services/classroom/noise';
import { attendanceDays, dayStatus } from '../../services/attendance/attendance-summary';
import { eligibleIds, formatClock, pickNext } from '../../services/classroom/picker';

interface Props {
  groupId: string;
  students: Student[];
  activities: Activity[];
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined;
  onClose: () => void;
}

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- atzar

const Picker: React.FC<Omit<Props, 'onClose'>> = ({ groupId, students, activities, resolveGradeValue }) => {
  const { display: nameOf } = useStudentNaming();
  const storeKey = `mestral_picker_${groupId}`;
  const absent = useMemo(() => {
    const today = attendanceDays(activities).find(d => d.date === todayKey());
    if (!today) return new Set<string>();
    return new Set(students.filter(s => { const st = dayStatus(s.id, today, resolveGradeValue); return st === 'ABSENT' || st === 'EXCUSED'; }).map(s => s.id));
  }, [activities, students, resolveGradeValue]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<string[]>(() => {
    try { return JSON.parse(sessionStorage.getItem(storeKey) ?? '[]'); } catch { return []; }
  });
  const [current, setCurrent] = useState<string | null>(null);
  const [shuffling, setShuffling] = useState<string | null>(null);
  const [showList, setShowList] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  useEffect(() => { try { sessionStorage.setItem(storeKey, JSON.stringify(picked)); } catch { /* només ara */ } }, [picked, storeKey]);

  const eligible = eligibleIds(students.map(s => s.id), excluded, absent);
  const byId = new Map(students.map(s => [s.id, s]));
  const doneInRound = picked.filter(id => eligible.includes(id)).length;

  const busy = useRef(false);
  const pick = () => {
    if (busy.current || shuffling || eligible.length === 0) return;
    busy.current = true;
    const result = pickNext(eligible, picked);
    const finish = () => { busy.current = false; setShuffling(null); setCurrent(result.id); setPicked(result.picked); };
    if (reducedMotion() || eligible.length < 2) { finish(); return; }
    // Uns quants noms seguits abans del bo (un segon). El primer, ja: així el botó
    // queda desactivat a l'instant (un doble clic engegava dues tries amb dades velles).
    setShuffling(eligible[Math.floor(Math.random() * eligible.length)]);
    let n = 0;
    timer.current = window.setInterval(() => {
      n++;
      setShuffling(eligible[Math.floor(Math.random() * eligible.length)]);
      if (n >= 12) { clearInterval(timer.current!); timer.current = null; finish(); }
    }, 80);
  };

  const shown = shuffling ?? current;
  const student = shown ? byId.get(shown) : undefined;

  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-6 p-4" data-testid="picker">
      <div className="min-h-[14rem] flex flex-col items-center justify-center gap-4" aria-live="polite">
        {student ? (
          <>
            <StudentAvatar student={student} size="lg" className="scale-150 mb-3" />
            <div className={`text-4xl sm:text-6xl font-bold text-slate-900 text-center ${shuffling ? 'opacity-60' : ''}`} data-testid="picked-name">{nameOf(student)}</div>
          </>
        ) : (
          <div className="text-lg text-slate-600 text-center">{eligible.length === 0 ? 'No hi ha cap alumne per triar.' : 'Toca el botó per triar un alumne.'}</div>
        )}
      </div>
      <button type="button" onClick={pick} disabled={!!shuffling || eligible.length === 0} className="btn btn-primary text-lg h-14 px-8" data-autofocus data-testid="pick-button">
        <Shuffle size={20} /> {current ? 'Un altre' : 'Triar un alumne'}
      </button>
      <div className="text-sm text-slate-600 text-center" data-testid="picker-status">
        Han sortit {doneInRound} de {eligible.length}
        {absent.size > 0 && <> · {absent.size} {absent.size === 1 ? 'té' : 'tenen'} falta avui i no surten</>}
        {doneInRound > 0 && <> · <button type="button" className="underline text-sky-700" onClick={() => { setPicked([]); setCurrent(null); }}>Tornar a començar</button></>}
      </div>
      <button type="button" className="text-sm font-semibold text-sky-700 hover:underline" onClick={() => setShowList(v => !v)} aria-expanded={showList}>
        {showList ? 'Amagar la llista' : `Treure'n algun (${excluded.size} trets)`}
      </button>
      {showList && (
        <div className="flex flex-wrap justify-center gap-1.5 max-w-3xl" role="group" aria-label="Alumnes que poden sortir">
          {students.map(s => {
            const isAbsent = absent.has(s.id);
            const on = !excluded.has(s.id) && !isAbsent;
            return (
              <button key={s.id} type="button" aria-pressed={on} disabled={isAbsent}
                onClick={() => setExcluded(prev => { const n = new Set(prev); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })}
                title={isAbsent ? 'Té falta avui' : on ? 'Pot sortir (toca per treure\'l)' : 'Tret (toca per tornar-lo a posar)'}
                className={`h-9 px-3 rounded-full border text-xs font-semibold ${on ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-500 border-slate-200 line-through'} disabled:opacity-50`}>
                {nameOf(s)}{isAbsent ? ' · falta' : ''}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- temporitzador

const PRESETS = [1, 2, 3, 5, 10, 15];

/**
 * L'avís sonor en acabar el temps. A l'iPhone i l'iPad només sona si l'àudio s'ha
 * preparat amb un toc (`prepare`, en prémer «Començar»): creat en acabar, no sonava mai.
 */
function useBeep() {
  const ctxRef = useRef<AudioContext | null>(null);
  useEffect(() => () => { void ctxRef.current?.close().catch(() => { /* ja tancat */ }); ctxRef.current = null; }, []);
  const prepare = () => {
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      ctxRef.current ??= new Ctx() as AudioContext;
      void ctxRef.current.resume().catch(() => { /* sense so */ });
    } catch { /* sense so */ }
  };
  return { prepare, play: () => { prepare(); if (ctxRef.current) beep(ctxRef.current); } };
}

function beep(ctx: AudioContext) {
  try {
    [0, 0.35, 0.7].forEach(t => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.3);
    });
  } catch { /* sense so */ }
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* sense vibració */ }
}

const Clock: React.FC = () => {
  const [mode, setMode] = useState<'TIMER' | 'STOPWATCH'>('TIMER');
  const [duration, setDuration] = useState(5 * 60_000);
  /** Quan acaba (temporitzador) o quan va començar (cronòmetre); null si està aturat. */
  const [anchor, setAnchor] = useState<number | null>(null);
  /** Temps que quedava / que portava en aturar-lo. */
  const [stored, setStored] = useState(5 * 60_000);
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(false);
  const [sound, setSound] = useState(true);
  const { prepare, play } = useBeep();

  useEffect(() => {
    if (anchor === null) return;
    const t = window.setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [anchor]);

  const running = anchor !== null;
  const value = mode === 'TIMER' ? (running ? anchor! - now : stored) : (running ? now - anchor! : stored);

  useEffect(() => {
    if (mode === 'TIMER' && running && value <= 0) {
      setAnchor(null);
      setStored(0);
      setDone(true);
      if (sound) play();
    }
  }, [mode, running, value, sound]);

  const start = () => { if (mode === 'TIMER' && sound) prepare(); setDone(false); const t = Date.now(); setNow(t); setAnchor(mode === 'TIMER' ? t + (stored > 0 ? stored : duration) : t - stored); if (mode === 'TIMER' && stored <= 0) setStored(duration); };
  const pause = () => { setStored(Math.max(0, value)); setAnchor(null); };
  const reset = () => { setAnchor(null); setDone(false); setStored(mode === 'TIMER' ? duration : 0); };
  const choose = (min: number) => { setDuration(min * 60_000); setStored(min * 60_000); setAnchor(null); setDone(false); };
  const adjust = (deltaMin: number) => {
    const d = Math.max(60_000, Math.min(180 * 60_000, (running ? value : stored) + deltaMin * 60_000));
    if (running) setAnchor(Date.now() + d); else setStored(d);
    if (!running) setDuration(d);
  };
  const switchMode = (m: 'TIMER' | 'STOPWATCH') => { setMode(m); setAnchor(null); setDone(false); setStored(m === 'TIMER' ? duration : 0); };

  const fraction = mode === 'TIMER' && duration > 0 ? Math.max(0, Math.min(1, value / duration)) : 0;
  const ending = mode === 'TIMER' && running && value <= 10_000;

  return (
    <div className={`flex-1 flex flex-col items-center justify-center gap-6 p-4 transition-colors ${done ? 'bg-rose-100' : ''}`} data-testid="clock">
      <div className="flex rounded-xl border border-slate-200 bg-white p-1 text-sm font-semibold" role="tablist" aria-label="Mode">
        {(['TIMER', 'STOPWATCH'] as const).map(m => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => switchMode(m)}
            className={`px-4 h-9 rounded-lg ${mode === m ? 'bg-sky-600 text-white' : 'text-slate-700'}`}>
            {m === 'TIMER' ? 'Temporitzador' : 'Cronòmetre'}
          </button>
        ))}
      </div>
      <div
        className={`text-7xl sm:text-9xl font-bold tabular-nums tracking-tight ${done ? 'text-rose-700' : ending ? 'text-amber-600' : 'text-slate-900'}`}
        role="timer" aria-live="off" data-testid="clock-display"
      >
        {formatClock(value, mode === 'TIMER')}
      </div>
      {done && <div className="text-2xl font-bold text-rose-700" role="alert">Temps!</div>}
      {mode === 'TIMER' && (
        <div className="w-full max-w-xl h-2 rounded-full bg-slate-200 overflow-hidden" aria-hidden="true">
          <div className={`h-full ${ending ? 'bg-amber-500' : 'bg-sky-600'}`} style={{ width: `${fraction * 100}%`, transition: 'width 0.2s linear' }} />
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {running
          ? <button type="button" onClick={pause} className="btn btn-primary text-lg h-14 px-8">Pausa</button>
          : <button type="button" onClick={start} className="btn btn-primary text-lg h-14 px-8" data-testid="clock-start">{(mode === 'TIMER' ? stored !== duration && stored > 0 : stored > 0) ? 'Continuar' : 'Començar'}</button>}
        <button type="button" onClick={reset} className="btn btn-secondary text-lg h-14 px-6">Reiniciar</button>
      </div>
      {mode === 'TIMER' && (
        <>
          <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Minuts">
            {PRESETS.map(m => (
              <button key={m} type="button" onClick={() => choose(m)} aria-pressed={!running && duration === m * 60_000}
                className={`h-10 min-w-[3.5rem] px-3 rounded-lg border text-sm font-semibold ${!running && duration === m * 60_000 ? 'bg-sky-50 border-sky-400 text-sky-900' : 'bg-white border-slate-200 text-slate-700'}`}>
                {m} min
              </button>
            ))}
            <button type="button" onClick={() => adjust(-1)} className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-semibold" aria-label="−1: un minut menys">−1</button>
            <button type="button" onClick={() => adjust(1)} className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-semibold" aria-label="+1: un minut més">+1</button>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={sound} onChange={e => { setSound(e.target.checked); if (e.target.checked) prepare(); }} /> Avís sonor en acabar
          </label>
        </>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- sonòmetre

const LIMIT_KEY = 'mestral_noise_limit';
const ZONE = {
  OK: { text: 'Bon ambient', bar: 'bg-emerald-500', label: 'text-emerald-700', page: '' },
  NEAR: { text: 'A prop del límit', bar: 'bg-amber-500', label: 'text-amber-700', page: '' },
  OVER: { text: 'Massa renou', bar: 'bg-rose-600', label: 'text-rose-700', page: 'bg-rose-100' },
} as const;

/** `active`: la pestanya es veu. En sortir-ne, el micròfon s'atura. */
const NoiseMeter: React.FC<{ active: boolean }> = ({ active }) => {
  const [on, setOn] = useState(false);
  const [level, setLevel] = useState(0);
  const [alerts, setAlerts] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [limit, setLimit] = useState(() => {
    try { const n = Number(localStorage.getItem(LIMIT_KEY)); return n >= LIMIT_MIN && n <= LIMIT_MAX ? n : LIMIT_DEFAULT; } catch { return LIMIT_DEFAULT; }
  });
  const limitRef = useRef(limit);
  limitRef.current = limit;
  const stopRef = useRef<(() => void) | null>(null);

  const stop = () => { stopRef.current?.(); stopRef.current = null; setOn(false); setLevel(0); };
  useEffect(() => { if (!active) stop(); }, [active]);
  useEffect(() => () => { stopRef.current?.(); }, []);
  useEffect(() => { try { localStorage.setItem(LIMIT_KEY, String(limit)); } catch { /* només ara */ } }, [limit]);

  const start = async () => {
    setProblem(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setProblem('Aquest navegador o aquesta app no deixa fer servir el micròfon.');
      return;
    }
    let stream: MediaStream;
    try {
      // Sense els filtres de les videotrucades: baixarien el volum tots sols i el nivell no seria de fiar
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (err: any) {
      setProblem(err?.name === 'NotAllowedError' || err?.name === 'SecurityError'
        ? 'No hi ha permís per fer servir el micròfon. Dona-l\'hi al navegador (la icona del cadenat, al costat de l\'adreça) i torna-ho a provar.'
        : err?.name === 'NotFoundError'
          ? 'No s\'ha trobat cap micròfon en aquest dispositiu.'
          : `No s'ha pogut obrir el micròfon (${err?.message ?? 'error desconegut'}).`);
      return;
    }
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new Ctx();
    // Alguns navegadors (Safari, i Chrome si el permís ha tardat) el creen en pausa: sense això el nivell es quedaria a zero
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    ctx.createMediaStreamSource(stream).connect(analyser); // (no es connecta als altaveus)
    const samples = new Float32Array(analyser.fftSize);
    let shown = 0;
    let state = initialNoise;
    // Amb un temporitzador i no amb requestAnimationFrame: ha de continuar mesurant amb la finestra en segon pla
    const timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      shown = smoothLevel(shown, rmsToLevel(rmsOf(samples)));
      const next = trackNoise(state, shown, limitRef.current, Date.now());
      if (next.alerts !== state.alerts) setAlerts(a => a + 1);
      state = next;
      setLevel(shown);
    }, 100);
    stopRef.current = () => {
      clearInterval(timer);
      stream.getTracks().forEach(t => t.stop());
      void ctx.close().catch(() => {});
    };
    setOn(true);
  };

  const zone = ZONE[on ? zoneOf(level, limit) : 'OK'];
  return (
    <div className={`flex-1 flex flex-col items-center justify-center gap-6 p-4 transition-colors ${on ? zone.page : ''}`} data-testid="noise">
      <div className={`text-4xl sm:text-6xl font-bold text-center ${on ? zone.label : 'text-slate-500'}`} aria-live="polite" data-testid="noise-zone">
        {on ? zone.text : 'Sonòmetre aturat'}
      </div>
      {/* El nivell, amb la marca del límit */}
      <div className="w-full max-w-2xl">
        <div
          className="relative h-12 sm:h-16 rounded-2xl bg-slate-200 overflow-hidden"
          role="meter" aria-label="Nivell de renou" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level)} aria-valuetext={on ? zone.text : 'Aturat'}
          data-testid="noise-level" data-level={Math.round(level)}
        >
          <div className={`h-full ${zone.bar}`} style={{ width: `${level}%`, transition: 'width 0.1s linear' }} />
          <div className="absolute inset-y-0 w-1 bg-slate-900" style={{ left: `${limit}%` }} aria-hidden="true" />
        </div>
        <label className="mt-4 flex items-center gap-3 text-sm text-slate-700">
          <span className="shrink-0 font-semibold">Límit</span>
          <input type="range" min={LIMIT_MIN} max={LIMIT_MAX} value={limit} onChange={e => setLimit(Number(e.target.value))} className="flex-1 accent-sky-600" aria-label="Límit de renou" />
        </label>
        <p className="mt-1 text-xs text-slate-600">Mou el límit fins on comença a ser massa per a la teva aula: cada micròfon sent diferent.</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {on
          ? <button type="button" onClick={stop} className="btn btn-primary text-lg h-14 px-8">Aturar</button>
          : <button type="button" onClick={() => { void start(); }} className="btn btn-primary text-lg h-14 px-8" data-testid="noise-start">Començar</button>}
        <span className="text-sm text-slate-700" data-testid="noise-alerts">
          Vegades que s'ha passat: <strong className="tabular-nums text-base">{alerts}</strong>
        </span>
        {alerts > 0 && <button type="button" onClick={() => setAlerts(0)} className="btn btn-secondary btn-sm">Posar a zero</button>}
      </div>
      {problem && <p role="alert" className="max-w-md text-center text-sm text-rose-700">{problem}</p>}
      <p className="max-w-md text-center text-xs text-slate-600">El micròfon només mesura el volum. El so no es grava, no es desa i no surt d'aquest dispositiu.</p>
    </div>
  );
};

// ---------------------------------------------------------------- pantalla

export const ClassroomTools: React.FC<Props> = props => {
  const [tab, setTab] = useState<'PICKER' | 'CLOCK' | 'NOISE'>(() => {
    // (el sonòmetre no es recorda: no ha d'obrir el micròfon tot sol)
    try { return sessionStorage.getItem('mestral_tools_tab') === 'CLOCK' ? 'CLOCK' : 'PICKER'; } catch { return 'PICKER'; }
  });
  useEffect(() => { try { sessionStorage.setItem('mestral_tools_tab', tab); } catch { /* només ara */ } }, [tab]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') props.onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [props.onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Eines d'aula" data-testid="classroom-tools" className="app-page fixed inset-0 z-[10000] bg-slate-50 flex flex-col">
      <div data-theme="light" className="bg-[#0c2440] text-white px-3 sm:px-4 py-2 flex items-center gap-2 shrink-0" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))' }}>
        <div role="tablist" aria-label="Eines" className="flex gap-1 flex-1 overflow-x-auto">
          <button type="button" role="tab" aria-selected={tab === 'PICKER'} onClick={() => setTab('PICKER')}
            className={`h-10 px-3 rounded-lg text-sm font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap ${tab === 'PICKER' ? 'bg-white text-slate-900' : 'text-slate-200 hover:bg-slate-800'}`}>
            <Shuffle size={16} /> <span className="hidden sm:inline">Alumne a l'atzar</span><span className="sm:hidden">Atzar</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'CLOCK'} onClick={() => setTab('CLOCK')}
            className={`h-10 px-3 rounded-lg text-sm font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap ${tab === 'CLOCK' ? 'bg-white text-slate-900' : 'text-slate-200 hover:bg-slate-800'}`}>
            <Timer size={16} /> <span className="hidden sm:inline">Temporitzador</span><span className="sm:hidden">Temps</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'NOISE'} onClick={() => setTab('NOISE')}
            className={`h-10 px-3 rounded-lg text-sm font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap ${tab === 'NOISE' ? 'bg-white text-slate-900' : 'text-slate-200 hover:bg-slate-800'}`}>
            <Megaphone size={16} /> <span className="hidden sm:inline">Sonòmetre</span><span className="sm:hidden">Renou</span>
          </button>
        </div>
        <button type="button" onClick={props.onClose} aria-label="Tancar les eines" className="icon-btn text-slate-200 hover:text-white hover:bg-slate-800"><X size={20} /></button>
      </div>
      {/* Els dos es mantenen muntats: el temporitzador continua si es canvia de pestanya */}
      <div className={tab === 'PICKER' ? 'flex-1 flex flex-col overflow-y-auto' : 'hidden'}><Picker {...props} /></div>
      <div className={tab === 'CLOCK' ? 'flex-1 flex flex-col overflow-y-auto' : 'hidden'}><Clock /></div>
      <div className={tab === 'NOISE' ? 'flex-1 flex flex-col overflow-y-auto' : 'hidden'}><NoiseMeter active={tab === 'NOISE'} /></div>
    </div>,
    document.body
  );
};
