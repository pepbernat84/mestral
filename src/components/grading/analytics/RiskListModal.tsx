/**
 * src/components/grading/analytics/RiskListModal.tsx
 *
 * Llista dels alumnes que necessiten atenció (student-risk.ts), amb el motiu.
 * Clicar-ne un obre la seva fitxa.
 */

import React from 'react';
import { ModalOverlay } from '../../common/ModalOverlay';
import { ModalHeader } from '../../common/ModalHeader';
import { AlertTriangle, ChevronRight } from '../../icons/Icons';
import type { Student } from '../../../types/models';
import { RISK_RULES, type RiskReason } from '../../../services/students/student-risk';

interface RiskListModalProps {
  students: Student[];
  risksOf: (studentId: string) => RiskReason[];
  nameOf: (s: Student) => string;
  scopeLabel: string;
  onOpenStudent: (s: Student) => void;
  onClose: () => void;
}

const KIND_STYLE: Record<RiskReason['kind'], string> = {
  AREA: 'bg-rose-50 text-rose-800 border-rose-200',
  ABSENCES: 'bg-amber-50 text-amber-900 border-amber-200',
  LATES: 'bg-amber-50 text-amber-900 border-amber-200',
};

export const RiskListModal: React.FC<RiskListModalProps> = ({ students, risksOf, nameOf, scopeLabel, onOpenStudent, onClose }) => (
  <ModalOverlay onClose={onClose} closeOnBackdrop className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
    <div data-testid="risk-list" className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[88vh] flex flex-col overflow-hidden border border-slate-200">
      <ModalHeader
        icon={AlertTriangle}
        title="Alumnes que necessiten atenció"
        subtitle={`${scopeLabel} · ${students.length === 1 ? '1 alumne' : `${students.length} alumnes`}`}
        onClose={onClose}
      />
      <ul className="overflow-y-auto divide-y divide-slate-100">
        {students.map(st => (
          <li key={st.id}>
            <button type="button" onClick={() => onOpenStudent(st)} className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-slate-50">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-slate-900">{nameOf(st)}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {risksOf(st.id).map((r, i) => (
                    <span key={i} className={`px-2 py-0.5 rounded-md border text-xs font-medium ${KIND_STYLE[r.kind]}`}>{r.text}</span>
                  ))}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <p className="px-5 py-3 border-t border-slate-200 text-xs text-slate-600 bg-slate-50">
        Avisa d'una àrea per sota de {RISK_RULES.passScore}, de {RISK_RULES.unexcusedAbsences} o més faltes sense justificar (o un
        {' '}{Math.round(RISK_RULES.absenceRate * 100)} % dels dies) i de {RISK_RULES.lates} o més retards. Només és un avís: no canvia cap nota.
      </p>
    </div>
  </ModalOverlay>
);
