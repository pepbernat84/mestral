/**
 * src/components/sync/PickerBridgePage.tsx
 *
 * Pàgina https://mestral.online/?picker=1 que obre l'app d'iPhone/iPad a Safari
 * perquè el docent triï a Google Drive les classes o rúbriques compartides.
 * En acabar, torna a l'app amb `mestral://picker?...` (vegeu picker-bridge.ts).
 *
 * No carrega la resta de Mestral (ni la base de dades local): només el
 * selector de Google.
 */

import React, { useState } from 'react';
import { MestralLogo } from '../icons/Icons';
import { pickSharedFilesWeb, PickedFile } from '../../services/gdrive/picker';
import { buildPickerReturnUrl } from '../../services/gdrive/picker-bridge';

export const PickerBridgePage: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const state = params.get('state') ?? '';
  const title = (params.get('title') ?? 'Tria els fitxers que t\'han compartit').slice(0, 120);
  const hint = params.get('hint') ?? undefined;
  const [status, setStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [returnUrl, setReturnUrl] = useState<string | null>(null);

  const goBack = (files: PickedFile[] | null) => {
    const url = buildPickerReturnUrl(state, files);
    setReturnUrl(url);
    window.location.href = url;
  };

  const handlePick = async () => {
    setStatus('busy');
    setMessage('');
    try {
      const files = await pickSharedFilesWeb(title, hint);
      setStatus('done');
      setMessage(files.length === 0 ? 'No has triat cap fitxer.' : files.length === 1 ? 'Has triat 1 fitxer.' : `Has triat ${files.length} fitxers.`);
      goBack(files);
    } catch (err: any) {
      setStatus('error');
      setMessage(err?.message ?? 'Error desconegut.');
    }
  };

  if (!/^[0-9a-f]{32}$/.test(state)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-sm text-slate-600">
        Aquesta pàgina s'obre des de l'app de Mestral per a iPhone i iPad.
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-sm w-full bg-white rounded-3xl border border-slate-200 shadow-xl p-6 space-y-4 text-center">
        <MestralLogo size={44} className="mx-auto" />
        <h1 className="text-lg font-black text-slate-900">{title}</h1>
        <p className="text-xs text-slate-600 leading-relaxed">
          S'obrirà Google Drive perquè triïs els fitxers que t'han compartit. Després tornaràs a l'app.
          {hint && <> Fes servir el compte <strong>{hint}</strong>.</>}
        </p>
        {message && (
          <p className={`text-xs ${status === 'error' ? 'text-red-600' : 'text-slate-700'}`} role={status === 'error' ? 'alert' : undefined}>
            {message}
          </p>
        )}
        {status !== 'done' ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={handlePick}
              disabled={status === 'busy'}
              className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold disabled:opacity-60"
            >
              {status === 'busy' ? 'Obrint Google Drive…' : 'Obrir Google Drive'}
            </button>
            <button type="button" onClick={() => goBack(null)} className="w-full py-2 text-xs font-semibold text-slate-600 hover:underline">
              Cancel·lar i tornar a l'app
            </button>
          </div>
        ) : (
          returnUrl && (
            <a href={returnUrl} className="block w-full py-3 rounded-xl bg-sky-600 text-white text-sm font-bold">
              Tornar a l'app
            </a>
          )
        )}
      </div>
    </div>
  );
};
