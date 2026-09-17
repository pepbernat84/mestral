/**
 * src/components/common/PasswordDialog.tsx
 *
 * Diàleg de contrasenya per a les còpies de seguretat xifrades.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 * Abans es feia servir `window.prompt`, que mostra la contrasenya en clar a la
 * pantalla (a una aula amb projector, tothom la veu), no permet demanar-la dues
 * vegades per evitar errors de teclat, i en algunes PWA i WebViews queda
 * bloquejat i retorna null sense cap explicació.
 *
 * S'usa de manera imperativa des dels serveis (`requestPassword(...)` retorna
 * una promesa), igual que `prompt`, perquè el servei de còpies no és un
 * component. `PasswordDialogHost` s'ha de muntar una vegada a l'arrel de l'app.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Shield, X } from '../icons/Icons';

export interface PasswordRequest {
  title: string;
  message: string;
  /** Text del botó principal */
  confirmLabel?: string;
  /** Longitud mínima (per defecte 1: qualsevol contrasenya no buida) */
  minLength?: number;
  /** Demana-la dues vegades (en crear una còpia nova) */
  confirmTwice?: boolean;
}

type Resolver = (value: string | null) => void;
type Listener = (req: PasswordRequest | null, resolve: Resolver) => void;

let listener: Listener | null = null;

/** Demana una contrasenya al docent. Resol null si cancel·la. */
export function requestPassword(request: PasswordRequest): Promise<string | null> {
  return new Promise(resolve => {
    if (!listener) {
      // Sense host muntat (no hauria de passar): millor cancel·lar que penjar-se.
      resolve(null);
      return;
    }
    listener(request, resolve);
  });
}

export const PasswordDialogHost: React.FC = () => {
  const [request, setRequest] = useState<PasswordRequest | null>(null);
  const resolverRef = useRef<Resolver | null>(null);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listener = (req, resolve) => {
      // Si n'hi havia una de pendent, es cancel·la.
      resolverRef.current?.(null);
      resolverRef.current = resolve;
      setPassword('');
      setRepeat('');
      setError(null);
      setRequest(req);
    };
    return () => {
      listener = null;
    };
  }, []);

  useEffect(() => {
    if (request) setTimeout(() => inputRef.current?.focus(), 0);
  }, [request]);

  if (!request) return null;

  const minLength = request.minLength ?? 1;

  const finish = (value: string | null) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setRequest(null);
    resolve?.(value);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < minLength) {
      setError(`La contrasenya ha de tenir almenys ${minLength} caràcters.`);
      return;
    }
    if (request.confirmTwice && password !== repeat) {
      setError('Les dues contrasenyes no coincideixen.');
      return;
    }
    finish(password);
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="password-dialog-title"
      onKeyDown={e => { if (e.key === 'Escape') finish(null); }}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4 text-slate-800"
      >
        <div className="flex items-start justify-between">
          <div className="p-3 bg-sky-100 text-sky-700 rounded-xl w-fit">
            <Shield className="w-6 h-6" />
          </div>
          <button
            type="button"
            onClick={() => finish(null)}
            className="p-1.5 text-slate-500 hover:text-slate-600 rounded-lg hover:bg-slate-100"
            title="Cancel·lar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <h3 id="password-dialog-title" className="text-lg font-bold text-slate-900">{request.title}</h3>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed whitespace-pre-line">{request.message}</p>
        </div>

        <div className="space-y-2">
          <input
            ref={inputRef}
            type="password"
            autoComplete={request.confirmTwice ? 'new-password' : 'current-password'}
            value={password}
            onChange={e => { setPassword(e.target.value); setError(null); }}
            placeholder="Contrasenya"
            className="w-full text-sm px-3 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
          />
          {request.confirmTwice && (
            <input
              type="password"
              autoComplete="new-password"
              value={repeat}
              onChange={e => { setRepeat(e.target.value); setError(null); }}
              placeholder="Repeteix la contrasenya"
              className="w-full text-sm px-3 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
            />
          )}
          {error && <p className="text-xs text-rose-700 font-medium">{error}</p>}
        </div>

        <div className="flex items-center justify-end space-x-3 pt-1">
          <button
            type="button"
            onClick={() => finish(null)}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
          >
            Cancel·lar
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-lg shadow-sm transition cursor-pointer"
          >
            {request.confirmLabel ?? 'Continuar'}
          </button>
        </div>
      </form>
    </div>
  );
};
