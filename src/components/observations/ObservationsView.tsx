import React from 'react';
import { Student } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { AutosaveTextarea } from '../common/AutosaveTextarea';
import { StudentAvatar } from '../common/StudentAvatar';
import { FileText } from '../icons/Icons';

interface ObservationsViewProps {
  students: Student[];
}

export const ObservationsView: React.FC<ObservationsViewProps> = ({ students }) => {
  // Es desa mentre s'escriu i en sortir de la pantalla (AutosaveTextarea). Abans
  // només es desava en sortir del quadre (recarregar perdia el text) i sense
  // updatedAt, així que la sincronització amb Drive no sabia que havia canviat.
  const saveNotes = async (studentId: string, text: string) => {
    const current = await nativeDb.get<Student>('students', studentId);
    if (!current || (current.notes || '') === text) return;
    await nativeDb.put('students', { ...current, notes: text, updatedAt: new Date().toISOString() });
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto pb-12 pt-2">
      <div className="bg-gradient-to-r from-amber-50 to-orange-50 p-5 rounded-3xl border border-amber-200/60 shadow-sm flex items-start gap-4">
        <FileText className="w-7 h-7 mt-1 text-amber-700" />
        <div>
          <h2 className="text-amber-900 font-bold text-lg mb-1">Diari d'Aula i Observacions</h2>
          <p className="text-amber-800 text-sm leading-relaxed">
            Escriu incidències, control de deures, notes de comportament o comentaris d'entrevistes amb famílies per a cada alumne. Es desen automàticament mentre escrius.
          </p>
        </div>
      </div>

      <div className="grid gap-3">
        {students.map(s => (
          <div key={s.id} className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-4 items-start transition-shadow focus-within:shadow-md focus-within:border-amber-300">
            <div className="flex items-center space-x-3 md:w-64 shrink-0 mt-1">
              <StudentAvatar student={s} size="lg" />
              <div>
                <div className="font-bold text-slate-800 leading-tight">{s.name}</div>
                <div className="text-xs text-slate-500 truncate font-medium">{s.firstSurname} {s.secondSurname || ''}</div>
              </div>
            </div>
            <div className="flex-1 w-full relative">
              <AutosaveTextarea
                value={s.notes || ''}
                onSave={text => saveNotes(s.id, text)}
                placeholder={`Afegeix una observació per a ${s.name}...`}
                aria-label={`Diari d'aula de ${s.name} ${s.firstSurname}`}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 focus:bg-white focus:ring-4 focus:ring-amber-500/20 focus:border-amber-400 outline-none transition-all resize-y min-h-[100px]"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
