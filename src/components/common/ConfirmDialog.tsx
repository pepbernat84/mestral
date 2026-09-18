/**
 * src/components/common/ConfirmDialog.tsx
 *
 * Substitut dels `confirm()`, `prompt()` i `alert()` natius del navegador.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: l'app en tenia 33. Els diàlegs natius no es
 * poden estilar, en una PWA d'iOS o dins un WebView poden quedar bloquejats i
 * retornar «cancel·lat» sense explicació, i un `confirm` de «Segur que vols
 * esborrar...» amb dos botons «D'acord / Cancel·la» es prem sense llegir.
 *
 * API imperativa (com `requestPassword`): els serveis i components la criden
 * amb `await`. `DialogHost` s'ha de muntar una vegada a l'arrel de l'app.
 */

import React, { useEffect, useRef, useState } from 'react';
import { ModalOverlay } from './ModalOverlay';
import { AlertTriangle, Info, HelpCircle } from '../icons/Icons';

export interface ConfirmRequest {
  kind: 'confirm';
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Acció destructiva: botó vermell. */
  danger?: boolean;
  /** Cal escriure aquest text exacte per confirmar (purga total, etc.). */
  requireText?: string;
}

export interface TextRequest {
  kind: 'text';
  title: string;
  message?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
}

export interface NoticeRequest {
  kind: 'notice';
  title: string;
  message?: string;
  tone?: 'info' | 'warning' | 'error';
}

type Request = ConfirmRequest | TextRequest | NoticeRequest;
type Resolver = (value: unknown) => void;
type Listener = (req: Request, resolve: Resolver) => void;

let listener: Listener | null = null;

function ask<T>(req: Request): Promise<T> {
  return new Promise<T>(resolve => {
    if (!listener) {
      // Sense host (no hauria de passar): la resposta segura és «no».
      resolve((req.kind === 'notice' ? undefined : req.kind === 'text' ? null : false) as T);
      return;
    }
    listener(req, resolve as Resolver);
  });
}

/** «Segur que vols...?» → true si confirma. */
export const requestConfirm = (req: Omit<ConfirmRequest, 'kind'>) => ask<boolean>({ kind: 'confirm', ...req });
/** Demana un text curt → null si cancel·la. */
export const requestText = (req: Omit<TextRequest, 'kind'>) => ask<string | null>({ kind: 'text', ...req });
/** Avís que cal llegir (l'usuari el tanca). Per a coses menors, millor un toast. */
export const showNotice = (req: Omit<NoticeRequest, 'kind'>) => ask<void>({ kind: 'notice', ...req });

export const DialogHost: React.FC = () => {
  const [request, setRequest] = useState<Request | null>(null);
  const resolverRef = useRef<Resolver | null>(null);
  const [text, setText] = useState('');

  useEffect(() => {
    listener = (req, resolve) => {
      resolverRef.current?.(req.kind === 'notice' ? undefined : req.kind === 'text' ? null : false);
      resolverRef.current = resolve;
      setText(req.kind === 'text' ? (req.defaultValue ?? '') : '');
      setRequest(req);
    };
    return () => {
      listener = null;
    };
  }, []);

  if (!request) return null;

  const finish = (value: unknown) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setRequest(null);
    resolve?.(value);
  };

  const cancelValue = request.kind === 'notice' ? undefined : request.kind === 'text' ? null : false;
  const confirmDisabled =
    request.kind === 'confirm' && !!request.requireText && text.trim() !== request.requireText;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmDisabled) return;
    if (request.kind === 'text') {
      if (!text.trim()) return;
      finish(text.trim());
    } else if (request.kind === 'confirm') {
      finish(true);
    } else {
      finish(undefined);
    }
  };

  const tone = request.kind === 'notice' ? request.tone ?? 'info' : request.kind === 'confirm' && request.danger ? 'error' : 'info';
  const iconWrap =
    tone === 'error' ? 'bg-rose-100 text-rose-700' : tone === 'warning' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700';
  const Icon = request.kind === 'confirm' ? (request.danger ? AlertTriangle : HelpCircle) : tone === 'info' ? Info : AlertTriangle;
  const primaryClass =
    request.kind === 'confirm' && request.danger
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : 'bg-sky-700 hover:bg-sky-800 text-white';

  return (
    <ModalOverlay
      onClose={() => finish(cancelValue)}
      className="fixed inset-0 z-[210] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
    >
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4 text-slate-800">
        <div className={`p-3 rounded-xl w-fit ${iconWrap}`}>
          <Icon className="w-6 h-6" />
        </div>

        <div>
          <h3 className="text-lg font-bold text-slate-900">{request.title}</h3>
          {request.message && (
            <p className="text-xs text-slate-600 mt-2 leading-relaxed whitespace-pre-line">{request.message}</p>
          )}
        </div>

        {request.kind === 'text' && (
          <input
            type="text"
            data-autofocus
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={request.placeholder}
            className="w-full text-sm px-3 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
          />
        )}

        {request.kind === 'confirm' && request.requireText && (
          <div className="space-y-1">
            <label className="text-xs text-slate-600">
              Escriu <strong className="font-mono">{request.requireText}</strong> per confirmar:
            </label>
            <input
              type="text"
              data-autofocus
              value={text}
              onChange={e => setText(e.target.value)}
              autoComplete="off"
              className="w-full text-sm px-3 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none font-mono"
            />
          </div>
        )}

        <div className="flex items-center justify-end space-x-3 pt-1">
          {request.kind !== 'notice' && (
            <button
              type="button"
              onClick={() => finish(cancelValue)}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            >
              {request.kind === 'confirm' ? request.cancelLabel ?? 'Cancel·lar' : 'Cancel·lar'}
            </button>
          )}
          <button
            type="submit"
            disabled={confirmDisabled}
            data-autofocus={request.kind === 'notice' || (request.kind === 'confirm' && !request.requireText) ? true : undefined}
            className={`px-4 py-2 text-xs font-bold rounded-lg shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${primaryClass}`}
          >
            {request.kind === 'notice' ? 'Entesos' : request.confirmLabel ?? (request.kind === 'text' ? 'Desar' : 'Continuar')}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
};
