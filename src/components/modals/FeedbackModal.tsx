/**
 * src/components/modals/FeedbackModal.tsx
 *
 * «Suggeriments»: el docent explica què li falta o què no funciona, per correu.
 * Res no s'envia sol: s'obre el Gmail o el programa de correu amb el missatge
 * començat, o es copia el text per enganxar-lo on vulgui.
 */

import React, { useMemo, useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { X, Lightbulb } from '../icons/Icons';
import { APP_VERSION } from '../../version';
import { buildFeedbackMessage, FEEDBACK_ADDRESS } from '../../services/feedback/feedback-message';
import { isNativeApp, openExternal } from '../../services/native/platform';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** D'on s'ha obert (pantalla d'accés, app…): ajuda a entendre el context. */
  where: string;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose, where }) => {
  const [copied, setCopied] = useState(false);
  /** Sense accés al porta-retalls: es mostra el text perquè el docent el copiï. */
  const [showText, setShowText] = useState(false);
  const message = useMemo(
    () => buildFeedbackMessage(APP_VERSION, typeof navigator !== 'undefined' ? navigator.userAgent : '', where),
    [where]
  );

  if (!isOpen) return null;

  const fullText = `Per a: ${FEEDBACK_ADDRESS}\nAssumpte: ${message.subject}\n\n${message.body}`;

  const openGmail = () => {
    openExternal(message.gmailUrl).catch(() => window.open(message.gmailUrl, '_blank', 'noopener'));
  };
  const openMailApp = () => {
    if (isNativeApp()) openExternal(message.mailtoUrl).catch(() => { window.location.href = message.mailtoUrl; });
    else window.location.href = message.mailtoUrl;
  };
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setShowText(true);
    }
  };

  const btn = 'w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer';

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="feedback-title" data-testid="feedback-modal"
        className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 text-slate-800">
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-100 shrink-0">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <h3 id="feedback-title" className="text-base font-bold text-slate-900">Digues-nos què et falta</h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Mestral no mesura què fas servir: no envia res pel seu compte. Per saber què millorar,
                el millor és que ens ho expliquis tu.
              </p>
            </div>
          </div>
          <button aria-label="Tancar" onClick={onClose} className="text-slate-500 hover:text-slate-700 cursor-pointer shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 text-sm">
          <p className="text-slate-600 text-[13px] leading-relaxed">
            S'obrirà un correu a <strong className="text-slate-800">{FEEDBACK_ADDRESS}</strong> amb tres preguntes
            ja escrites: què fas servir més, què et falta i si hi ha res que no funcioni. Hi va també la versió de
            Mestral i el tipus d'ordinador, mai dades de les teves classes.
          </p>
          <button type="button" onClick={openGmail} className={`${btn} bg-sky-600 hover:bg-sky-700 text-white`}>
            Escriure amb Gmail
          </button>
          <button type="button" onClick={openMailApp} className={`${btn} bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200`}>
            Escriure amb el programa de correu
          </button>
          <button type="button" onClick={copyText} className={`${btn} bg-white hover:bg-slate-50 text-slate-700 border border-slate-200`}>
            {copied ? 'Copiat ✓' : 'Copiar el text i l\'adreça'}
          </button>
          {showText && (
            <textarea
              readOnly
              autoFocus
              value={fullText}
              onFocus={e => e.currentTarget.select()}
              aria-label="Text del correu per copiar"
              className="w-full h-40 text-xs font-mono p-2 rounded-lg border border-slate-300 bg-slate-50"
            />
          )}
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Si el botó del programa de correu no fa res, és que aquest ordinador no en té cap de configurat: fes servir
            el de Gmail o copia el text.
          </p>
        </div>
      </div>
    </ModalOverlay>
  );
};
