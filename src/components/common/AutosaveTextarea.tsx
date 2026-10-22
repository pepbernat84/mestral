/**
 * src/components/common/AutosaveTextarea.tsx
 *
 * Quadre de text que es desa sol mentre s'escriu (amb un petit retard) i, sobretot,
 * també quan es tanca la finestra o es canvia de pantalla.
 *
 * PER QUÈ: les observacions només es desaven en sortir del quadre (onBlur). Tancar
 * els butlletins amb Esc o recarregar la pàgina perdia el que s'acabava d'escriure,
 * sense cap avís. Ara cada canvi es desa als ~0,8 s i, si el quadre desapareix amb
 * text pendent, es desa en aquell moment.
 */

import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

interface AutosaveTextareaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'defaultValue' | 'onChange'> {
  /** Valor desat. Si canvia des de fora (sincronització) i no hi ha res pendent, s'actualitza. */
  value: string;
  onSave: (text: string) => Promise<unknown> | void;
  delayMs?: number;
  /** Mostra «Desant…» / «Desat» al costat. */
  showStatus?: boolean;
}

/** Per afegir text des de fora (p. ex. una frase del banc de comentaris). */
export interface AutosaveTextareaHandle {
  /** Canvia tot el text a partir de l'actual (i el desa com si s'hagués escrit). */
  update: (fn: (current: string) => string) => void;
}

export const AutosaveTextarea = forwardRef<AutosaveTextareaHandle, AutosaveTextareaProps>(({ value, onSave, delayMs = 800, showStatus = true, onBlur, ...rest }, ref) => {
  const [text, setText] = useState(value);
  const textRef = useRef(value);
  textRef.current = text;
  const [status, setStatus] = useState<'idle' | 'pending' | 'saved'>('idle');
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;

  // Un canvi de fora (un altre ordinador, desfer) només s'aplica si no s'està escrivint
  useEffect(() => {
    if (pending.current === null) setText(value);
  }, [value]);

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current === null) return;
    const toSave = pending.current;
    pending.current = null;
    Promise.resolve(saveRef.current(toSave))
      .then(() => setStatus(s => (pending.current === null ? 'saved' : s)))
      .catch(err => console.error('[Autosave] No s\'ha pogut desar:', err));
  };

  const change = (next: string) => {
    textRef.current = next; // dos clics seguits abans de repintar no s'han de trepitjar
    setText(next);
    pending.current = next;
    setStatus('pending');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, delayMs);
  };

  useImperativeHandle(ref, () => ({ update: fn => change(fn(textRef.current)) }));

  // En desaparèixer (tancar amb Esc, canviar de pantalla), es desa el que quedi
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps

  // I si es tanca la pestanya mentre s'espera
  useEffect(() => {
    const onHide = () => flush();
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <textarea
        {...rest}
        value={text}
        onChange={e => change(e.target.value)}
        onBlur={e => {
          flush();
          onBlur?.(e);
        }}
      />
      {showStatus && status !== 'idle' && (
        <span className="print:hidden text-[11px] text-slate-500" aria-live="polite">
          {status === 'pending' ? 'Desant…' : 'Desat ✓'}
        </span>
      )}
    </>
  );
});
AutosaveTextarea.displayName = 'AutosaveTextarea';
