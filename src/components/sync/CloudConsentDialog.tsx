/**
 * src/components/sync/CloudConsentDialog.tsx
 *
 * Consentiment informat abans de pujar una classe a Google Drive.
 *
 * Fins ara qualsevol grup començava a pujar-se automàticament 3 segons després
 * de la primera nota, sense que el docent en fos conscient. Ara ha de dir que sí,
 * sabent exactament què surt del dispositiu i què no. El mateix diàleg s'usa en
 * activar la còpia des del badge i en convidar un co-tutor (que abans saltava
 * directament a Google sense cap explicació).
 */

import React from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { Cloud } from '../icons/Icons';

export const CloudConsentDialog: React.FC<{
  groupName: string;
  isBusy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ groupName, isBusy, onCancel, onConfirm }) => (
  <ModalOverlay onClose={onCancel} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4 text-slate-800">
      <div className="p-3 bg-sky-100 text-sky-700 rounded-xl w-fit">
        <Cloud className="w-6 h-6" />
      </div>

      <div>
        <h3 className="text-lg font-bold text-slate-900">
          Desar &laquo;{groupName}&raquo; a Google Drive?
        </h3>
        <p className="text-xs text-slate-600 mt-2 leading-relaxed">
          Activaràs una còpia automàtica d'aquesta classe al teu Google Drive, que et
          permet treballar des de diversos dispositius i compartir-la amb un co-tutor.
        </p>
      </div>

      <div className="space-y-2 text-xs">
        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
          <div className="font-bold mb-1">Què es pujarà al núvol</div>
          <ul className="list-disc list-inside space-y-0.5 text-amber-800">
            <li>Noms i llinatges de l'alumnat</li>
            <li>Identificadors GestIB, que poden incloure el NIF o NIE de l'alumne</li>
            <li>Correus electrònics, si la llista importada en duia</li>
            <li>Totes les notes, comentaris, rúbriques i faltes d'assistència</li>
            <li>El diari d'observacions, les entrevistes amb les famílies i el suport educatiu (NESE)</li>
            <li>Les fotos d'exàmens i els PDF que adjuntis, en fitxers a part</li>
          </ul>
          <p className="mt-1.5 text-xs text-amber-700">
            El fitxer queda a la teva carpeta &laquo;Mestral_Data&raquo;, sota el teu compte de Google.
            No va xifrat. Si comparteixes la classe, l'altre docent ho veurà tot, tret del contingut dels adjunts, mentre no li treguis el permís.
          </p>
        </div>

        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900">
          <div className="font-bold mb-1">Què NO surt mai d'aquest dispositiu</div>
          <ul className="list-disc list-inside space-y-0.5 text-emerald-800">
            <li>Les fotos de cara de l'alumnat (les de la fitxa)</li>
          </ul>
        </div>
      </div>

      <p className="text-xs text-slate-500 leading-relaxed">
        Si no ho actives, la classe continua funcionant igual, desada només en aquest
        dispositiu. Recorda fer còpies de seguretat xifrades.
      </p>

      <div className="flex items-center justify-end space-x-3 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
        >
          Mantenir només en local
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={onConfirm}
          className="btn btn-primary btn-sm"
        >
          Activar la còpia a Drive
        </button>
      </div>
    </div>
  </ModalOverlay>
);

