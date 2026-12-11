/**
 * src/components/auth/LoginScreen.tsx
 * Institutional Google Sign-In Screen (Auth Guard) for Notes Catilena / Mestral
 */

import React, { useState, useEffect } from 'react';
import { MestralLogo, Shield, CheckCircle, AlertCircle, RefreshCw, Settings } from '../icons/Icons';
import { GoogleAuthService, GoogleUserInfo } from '../../services/gdrive/auth';
import { nativeDb } from '../../db/native-db';
import { Group } from '../../types/models';
import { DEMO_GROUP_ID } from '../../db/demo-data';
import { APP_VERSION, DONATION_URL } from '../../version';
import { FeedbackModal } from '../modals/FeedbackModal';
import { AboutModal } from '../modals/AboutModal';
import { buildAdminRequestText, looksLikeAdminBlock } from '../../services/gdrive/admin-request';
import { getDesktopClientId, getIosClientId } from '../../services/gdrive/native-auth';

interface LoginScreenProps {
  onLoginSuccess: (user: GoogleUserInfo) => void;
  onContinueOffline: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLoginSuccess,
  onContinueOffline,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requestCopied, setRequestCopied] = useState(false);
  /** Si el navegador no deixa copiar, el text es mostra perquè el docent el copiï a mà. */
  const [requestText, setRequestText] = useState<string | null>(null);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  /**
   * El botó «Configuració tècnica» (canviar el Client ID de Google) confonia els
   * docents: només el necessita qui vulgui usar Mestral amb el seu propi projecte
   * de Google Cloud. S'amaga llevat que s'obri l'app amb `?config` a l'adreça.
   */
  const showTechConfig = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('config');
  const [clientIdInput, setClientIdInput] = useState(GoogleAuthService.getClientId() || '');
  const [isConfigured, setIsConfigured] = useState(GoogleAuthService.isConfigured());
  /**
   * Classes que ja hi ha desades en aquest navegador. Aquesta pantalla NO és
   * un control d'accés: «Continuar en mode local» mostra les dades de qui hagi
   * usat aquest navegador abans. En un ordinador compartit cal dir-ho clar.
   */
  const [storedGroupCount, setStoredGroupCount] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    nativeDb
      .getAll<Group>('groups')
      .then(groups => {
        if (!cancelled) setStoredGroupCount(groups.filter(g => !g.isDeleted && g.id !== DEMO_GROUP_ID).length);
      })
      .catch(() => { /* sense IndexedDB no hi ha res a avisar */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const configured = GoogleAuthService.isConfigured();
    setIsConfigured(configured);
    if (configured) {
      setClientIdInput(GoogleAuthService.getClientId() || '');
      GoogleAuthService.initGoogleClient().catch(err => {
        console.warn('[LoginScreen] Error initializing Google client:', err);
      });
    }
  }, []);

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const activeClientId = GoogleAuthService.getClientId();
      if (!activeClientId) {
        setIsConfigOpen(true);
        throw new Error('Configura el Client ID de Google per poder iniciar la sessió.');
      }

      const user = await GoogleAuthService.signIn();
      onLoginSuccess(user);
    } catch (err: any) {
      console.error('[LoginScreen] Sign-in error:', err);
      setErrorMessage(err.message || 'Error en connectar amb Google. Revisa la connexió.');
    } finally {
      setIsLoading(false);
    }
  };

  /** Copia el missatge per a l'administrador del centre (o el mostra si no es pot copiar). */
  const handleCopyAdminRequest = async () => {
    const text = buildAdminRequestText({
      clientId: GoogleAuthService.getClientId() ?? '',
      iosClientId: getIosClientId(),
      desktopClientId: getDesktopClientId(),
    });
    try {
      await navigator.clipboard.writeText(text);
      setRequestCopied(true);
      setTimeout(() => setRequestCopied(false), 4000);
    } catch {
      setRequestText(text);
    }
  };

  const handleSaveClientId = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = clientIdInput.trim();
    GoogleAuthService.setCustomClientId(cleanId);
    setIsConfigured(!!cleanId);
    setIsConfigOpen(false);
    setErrorMessage(null);
    if (cleanId) {
      GoogleAuthService.initGoogleClient(true).catch(console.error);
    }
  };

  return (
    <div
      className="min-h-screen bg-gradient-to-br from-navy-950 via-slate-900 to-sky-950 flex flex-col justify-between p-4 sm:p-6 text-slate-100 font-sans"
      style={{ paddingTop: 'max(1rem, env(safe-area-inset-top, 0px))' }}
    >
      {/* Top Bar with Minimal Branding */}
      <div className="w-full max-w-6xl mx-auto flex items-center justify-between py-2">
        <div className="flex items-center space-x-3">
          <MestralLogo size={36} withBg />
          <div>
            <span className="font-black tracking-tight text-white text-lg">Mestral</span>
            <span className="text-xs text-sky-300 ml-2 font-semibold bg-sky-900/60 px-2 py-0.5 rounded-full border border-sky-700/50">
              Quadern Docent
            </span>
          </div>
        </div>

        {showTechConfig && (
          <button
            type="button"
            onClick={() => setIsConfigOpen(!isConfigOpen)}
            className="text-xs text-slate-400 hover:text-white font-medium flex items-center space-x-1.5 px-3 py-1.5 rounded-lg hover:bg-slate-800/80 border border-slate-700/60 transition"
            title="Configuració tècnica de Google OAuth"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Configuració tècnica</span>
          </button>
        )}
      </div>

      {/* Center Auth Card */}
      <div className="w-full max-w-md mx-auto my-auto py-8">
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-2xl text-slate-800 border border-slate-100 relative overflow-hidden">
          {/* Decorative accent top line */}
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-teal-400 via-cyan-500 to-sky-600"></div>

          <div className="flex flex-col items-center text-center mb-6">
            <div className="mb-3 p-1 rounded-2xl ring-4 ring-sky-100 bg-white shadow-xs">
              <MestralLogo size={56} withBg />
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Accés Docent</h1>
            <p className="text-xs text-slate-500 mt-1 max-w-xs">
              Quadern d'Avaluació Escolar. Inicia sessió amb el teu compte per gestionar les teves aules.
            </p>
          </div>

          {/* Error Banner */}
          {errorMessage && (
            <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start space-x-2.5 text-xs text-rose-800 animate-fadeIn">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium leading-relaxed">{errorMessage}</div>
            </div>
          )}

          {/* Comptes de centre: l'administrador pot haver bloquejat les apps externes */}
          {errorMessage && (
            <div className="mb-5 p-3.5 bg-sky-50 border border-sky-200 rounded-2xl text-xs text-slate-700 text-left space-y-2 animate-fadeIn">
              <p className="font-bold text-sky-950">
                {looksLikeAdminBlock(errorMessage)
                  ? 'El teu centre ha d\'autoritzar Mestral'
                  : 'Fas servir el compte del teu centre?'}
              </p>
              <p className="leading-relaxed">
                Si Google t'ha dit «Accés bloquejat» o que l'administrador ha de revisar l'aplicació, el centre
                té bloquejades les apps externes. No ho pots arreglar tu: l'administrador ho autoritza en dos minuts.
                Mentrestant, pots fer servir el <strong>mode local</strong> (a sota).
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleCopyAdminRequest}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer"
                >
                  {requestCopied ? 'Copiat! Envia-ho per correu' : "Copiar el missatge per a l'administrador"}
                </button>
                <a href="./administradors.html" target="_blank" rel="noopener" className="font-semibold text-sky-700 underline">
                  Instruccions per a administradors
                </a>
              </div>
              {requestText && (
                <textarea
                  readOnly
                  value={requestText}
                  rows={8}
                  onFocus={e => e.currentTarget.select()}
                  aria-label="Missatge per a l'administrador del centre"
                  className="w-full mt-1 p-2 text-[11px] font-mono bg-white border border-sky-200 rounded-xl"
                />
              )}
            </div>
          )}

          {/* Primary Action: Google Login Button */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isLoading}
              className="w-full flex items-center justify-center space-x-3 py-3.5 px-4 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 font-bold text-sm rounded-2xl border border-slate-300 hover:border-slate-400 shadow-xs hover:shadow transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer group"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-slate-500" />
                  <span>Connectant amb Google...</span>
                </>
              ) : (
                <>
                  {/* Google 'G' SVG Logo */}
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                    />
                  </svg>
                  <span>Inicia sessió amb Google</span>
                </>
              )}
            </button>

            {/* Offline / Local Mode Rescue Button */}
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={onContinueOffline}
                className="text-xs text-slate-500 hover:text-slate-800 font-semibold underline underline-offset-2 transition cursor-pointer hover:bg-slate-50 py-1.5 px-3 rounded-xl"
              >
                Continuar en mode local / fora de línia
              </button>
              {storedGroupCount > 0 && (
                <p className="mt-2 text-[11px] leading-relaxed text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-left">
                  <strong>Atenció:</strong> en aquest navegador ja hi ha{' '}
                  {storedGroupCount === 1 ? '1 classe desada' : `${storedGroupCount} classes desades`}.
                  Aquesta pantalla no les protegeix: qualsevol persona que obri Mestral en aquest
                  ordinador les veurà. Si l'ordinador és compartit i no són teves, avisa qui les hi
                  hagi deixat perquè les purgui des de Configuració.
                </p>
              )}
            </div>
          </div>

          {/* Privacy & RGPD Badge */}
          <div className="mt-6 pt-5 border-t border-slate-100 flex items-start space-x-2.5 text-slate-500 text-[11px] leading-relaxed">
            <Shield className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <div>
              <strong className="text-slate-700 font-semibold">Les dades queden només en aquest ordinador. </strong>
              Les notes i les dades de l'alumnat es desen al navegador d'aquest equip, no en cap servidor. El compte de Google només serveix per identificar-te i, si ho actives, per desar una còpia al teu Google Drive.
            </div>
          </div>

          {/* Google Client ID Configuration Drawer */}
          {isConfigOpen && (
            <form onSubmit={handleSaveClientId} className="mt-5 pt-4 border-t border-slate-200 text-left animate-fadeIn">
              <div className="text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                <span>Configurar Google OAuth Client ID</span>
                {isConfigured && (
                  <span className="text-[11px] text-emerald-600 font-semibold flex items-center space-x-1">
                    <CheckCircle className="w-3 h-3" />
                    <span>Configurat</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mb-2">
                Introdueix l'identificador de client de Google Cloud Console per habilitar l'accés oficial:
              </p>
              <input
                type="text"
                value={clientIdInput}
                onChange={e => setClientIdInput(e.target.value)}
                placeholder="xxxx.apps.googleusercontent.com"
                className="w-full text-xs font-mono px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500 focus:border-sky-500 mb-2"
              />
              <div className="flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsConfigOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                >
                  Cancel·lar
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg shadow-xs transition"
                >
                  Desar Client ID
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Footer Disclaimer */}
      <div className="w-full max-w-md mx-auto text-center text-[11px] text-slate-400 font-medium py-2">
        <p className="mb-1.5 text-slate-500">
          App gratuïta, feta per un docent.
          {DONATION_URL && (
            <>
              {' '}Si t'és útil,{' '}
              <a href={DONATION_URL} target="_blank" rel="noopener noreferrer" className="underline text-rose-300 hover:text-rose-200">
                pots fer-hi una aportació
              </a>
              .
            </>
          )}
        </p>
        Mestral · Quadern Docent v{APP_VERSION} · Illes Balears ·{' '}
        <button type="button" onClick={() => setIsAboutOpen(true)} className="underline hover:text-slate-300 cursor-pointer">
          Quant a
        </button>{' '}
        · <a href="./info" className="underline hover:text-slate-300">Què és Mestral</a> ·{' '}
        <button type="button" onClick={() => setIsFeedbackOpen(true)} className="underline hover:text-slate-300 cursor-pointer">
          Suggeriments
        </button>{' '}·{' '}
        <a href="./privacitat.html" className="underline hover:text-slate-300">Privadesa</a> ·{' '}
        <a href="./condicions.html" className="underline hover:text-slate-300">Condicions</a> ·{' '}
        <a href="./administradors.html" className="underline hover:text-slate-300">Administradors de centre</a> ·{' '}
        <a href="https://github.com/pepbernat84/mestral" target="_blank" rel="noopener noreferrer" className="underline hover:text-slate-300" title="Mestral és programari lliure (AGPL 3.0)">Codi font</a>
      </div>

      <AboutModal isOpen={isAboutOpen} onClose={() => setIsAboutOpen(false)} />
      <FeedbackModal isOpen={isFeedbackOpen} onClose={() => setIsFeedbackOpen(false)} where="pantalla d'accés" />
    </div>
  );
};
