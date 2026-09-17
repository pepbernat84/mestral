import React, { useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { X, Check } from '../icons/Icons';
import { SeatingChartDecorations } from '../../types/models';

interface ClassroomDecorModalProps {
  isOpen: boolean;
  onClose: () => void;
  decorations: SeatingChartDecorations | undefined;
  onSave: (decorations: SeatingChartDecorations) => void;
}

export const ClassroomDecorModal: React.FC<ClassroomDecorModalProps> = ({
  isOpen,
  onClose,
  decorations,
  onSave,
}) => {
  const [doorPos, setDoorPos] = useState<SeatingChartDecorations['doorPosition']>(decorations?.doorPosition || 'right-bottom');
  const [windowPos, setWindowPos] = useState<SeatingChartDecorations['windowPosition']>(decorations?.windowPosition || 'left');
  const [boardPos, setBoardPos] = useState<SeatingChartDecorations['boardPosition']>(decorations?.boardPosition || 'top');
  const [teacherDeskPos, setTeacherDeskPos] = useState<SeatingChartDecorations['teacherDeskPosition']>(decorations?.teacherDeskPosition || 'top');

  if (!isOpen) return null;

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full border border-slate-200 overflow-hidden">
        
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <h3 id="decor-modal-title" className="font-bold text-slate-800">
            Personalitzar Aula
          </h3>
          <button onClick={onClose} aria-label="Tancar" className="text-slate-400 hover:text-slate-600 transition p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <p className="text-[11px] text-slate-500 font-medium">
            Adapta els elements visuals de l'aula virtual per orientar-te millor segons com és la teva classe real.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                Posició de la Pissarra
              </label>
              <select
                value={boardPos}
                onChange={(e) => setBoardPos(e.target.value as any)}
                className="w-full text-xs bg-slate-50 border border-slate-300 rounded-xl px-2 py-2 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              >
                <option value="none">Amagada</option>
                <option value="top">Davant</option>
                <option value="bottom">Darrere</option>
                <option value="left">Esquerra</option>
                <option value="right">Dreta</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                Taula Professorat
              </label>
              <select
                value={teacherDeskPos}
                onChange={(e) => setTeacherDeskPos(e.target.value as any)}
                className="w-full text-xs bg-slate-50 border border-slate-300 rounded-xl px-2 py-2 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              >
                <option value="none">Amagada</option>
                <option value="top">Davant</option>
                <option value="bottom">Darrere</option>
                <option value="left">Esquerra</option>
                <option value="right">Dreta</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Posició de la Porta
            </label>
            <select
              value={doorPos}
              onChange={(e) => setDoorPos(e.target.value as any)}
              className="w-full text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
            >
              <option value="none">Sense porta</option>
              <option value="left-top">Paret Esquerra (A prop de dalt)</option>
              <option value="left-bottom">Paret Esquerra (Al fons)</option>
              <option value="right-top">Paret Dreta (A prop de dalt)</option>
              <option value="right-bottom">Paret Dreta (Al fons)</option>
              <option value="bottom-left">Paret Inferior (Esquerra)</option>
              <option value="bottom-right">Paret Inferior (Dreta)</option>
              <option value="top-left">Paret Superior (Esquerra)</option>
              <option value="top-right">Paret Superior (Dreta)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Posició de les Finestres
            </label>
            <select
              value={windowPos}
              onChange={(e) => setWindowPos(e.target.value as any)}
              className="w-full text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
            >
              <option value="none">Sense finestres</option>
              <option value="left">Paret Esquerra</option>
              <option value="right">Paret Dreta</option>
              <option value="bottom">Paret Inferior</option>
              <option value="top">Paret Superior</option>
            </select>
          </div>
        </div>

        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            onClick={() => {
              onSave({ doorPosition: doorPos, windowPosition: windowPos, boardPosition: boardPos, teacherDeskPosition: teacherDeskPos });
              onClose();
            }}
            className="flex items-center justify-center space-x-1.5 px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl text-xs shadow-xs transition cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Desar Canvis</span>
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
};
