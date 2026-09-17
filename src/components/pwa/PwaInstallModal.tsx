/**
 * src/components/pwa/PwaInstallModal.tsx
 * Visual modal with step-by-step instructions for installing Mestral on iOS (iPhone/iPad)
 * and direct 1-click install on Android, Windows, and macOS.
 */

import React from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { X, MestralLogo, AppleShare, PlusSquare, Smartphone, Download, Check } from '../icons/Icons';

interface PwaInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  isIOS: boolean;
  canInstallDirectly: boolean;
  onInstallDirectly: () => void;
}

export const PwaInstallModal: React.FC<PwaInstallModalProps> = ({
  isOpen,
  onClose,
  isIOS,
  canInstallDirectly,
  onInstallDirectly,
}) => {
  if (!isOpen) return null;

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header with Mestral branding */}
        <div className="relative bg-gradient-to-br from-[#0c2440] to-[#163a63] p-6 text-white text-center">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
            aria-label="Tancar"
          >
            <X size={18} />
          </button>

          <div className="flex justify-center mb-3">
            <div className="p-2 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 shadow-inner">
              <MestralLogo size={44} withBg={true} />
            </div>
          </div>

          <h3 className="text-xl font-black tracking-tight text-white">
            Instal·lar Mestral al dispositiu
          </h3>
          <p className="text-xs text-sky-200/90 mt-1 max-w-sm mx-auto font-medium">
            Gaudeix del quadern docent amb accés directe a pantalla completa i funcionament 100% autònom sense connexió.
          </p>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* iOS Specific Step-by-Step Guide */}
          {isIOS ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Smartphone size={15} className="text-sky-600" />
                <span>Passos per a iPhone i iPad (Safari)</span>
              </div>

              <div className="space-y-3">
                {/* Step 1 */}
                <div className="flex items-start gap-3.5 p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl">
                  <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-black text-sm shrink-0 border border-sky-200">
                    1
                  </div>
                  <div className="flex-1 text-xs">
                    <p className="font-bold text-slate-800 flex items-center gap-1.5">
                      <span>Toca el botó de Compartir</span>
                      <span className="inline-flex p-1 bg-white rounded-md border border-slate-200 shadow-2xs text-sky-600">
                        <AppleShare size={14} />
                      </span>
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      El trobaràs a la barra d'eines inferior de Safari (a la part inferior de la pantalla de l'iPhone).
                    </p>
                  </div>
                </div>

                {/* Step 2 */}
                <div className="flex items-start gap-3.5 p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl">
                  <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-black text-sm shrink-0 border border-sky-200">
                    2
                  </div>
                  <div className="flex-1 text-xs">
                    <p className="font-bold text-slate-800 flex items-center gap-1.5">
                      <span>Tria «Afegeix a la pantalla d'inici»</span>
                      <span className="inline-flex p-1 bg-white rounded-md border border-slate-200 shadow-2xs text-slate-700">
                        <PlusSquare size={14} />
                      </span>
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      Fes lliscar el menú cap avall fins a trobar l'opció amb el símbol més (<code className="font-semibold text-slate-700">+</code>).
                    </p>
                  </div>
                </div>

                {/* Step 3 */}
                <div className="flex items-start gap-3.5 p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl">
                  <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-black text-sm shrink-0 border border-sky-200">
                    3
                  </div>
                  <div className="flex-1 text-xs">
                    <p className="font-bold text-slate-800">
                      Prem «Afegeix» a la cantonada superior dreta
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      Ja tindràs la icona de Mestral a la pantalla d'inici com qualsevol altra aplicació nativa.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Android / Desktop Section */
            <div className="space-y-4">
              {canInstallDirectly ? (
                <div className="text-center p-4 bg-sky-50 border border-sky-200 rounded-2xl">
                  <p className="text-xs text-sky-900 font-medium mb-3">
                    El teu navegador permet instal·lar Mestral directament amb un sol clic:
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onInstallDirectly();
                      onClose();
                    }}
                    className="w-full py-3 px-4 bg-sky-600 hover:bg-sky-700 active:scale-98 text-white rounded-xl font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download size={16} />
                    <span>Instal·lar Mestral ara</span>
                  </button>
                </div>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 text-xs">
                  <p className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Download size={15} className="text-sky-600" />
                    <span>Instal·lació des del navegador:</span>
                  </p>
                  <p className="text-slate-600">
                    Prem el menú d'opcions del teu navegador (<code className="font-bold">⋮</code> o icona d'instal·lació a la barra d'adreces) i selecciona <strong className="text-slate-900">«Instal·lar Mestral»</strong> o <strong className="text-slate-900">«Afegeix a la pantalla d'inici»</strong>.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Advantages Grid */}
          <div className="pt-2 border-t border-slate-100">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
              Avantatges de la versió instal·lada
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-left">
                <div className="text-emerald-600 font-bold text-[11px] flex items-center gap-1 mb-1">
                  <Check size={13} />
                  <span>100% Offline</span>
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Funciona sense wifi a l'aula quan no hi ha cobertura.
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-left">
                <div className="text-sky-600 font-bold text-[11px] flex items-center gap-1 mb-1">
                  <Check size={13} />
                  <span>Pantalla completa</span>
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Sense barres de navegador, màxim espai per a les graelles.
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-left">
                <div className="text-sky-700 font-bold text-[11px] flex items-center gap-1 mb-1">
                  <Check size={13} />
                  <span>Privadesa total</span>
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Totes les notes es queden guardades al teu dispositiu.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-bold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition cursor-pointer shadow-2xs"
          >
            Entès, tancar
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
};
