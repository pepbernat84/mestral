import React, { useState, useEffect } from 'react';
import { Student } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { useToast } from '../common/Toast';
import { StudentAvatar } from '../common/StudentAvatar';
import { FileText } from '../icons/Icons';

interface ObservationsViewProps {
  students: Student[];
}

export const ObservationsView: React.FC<ObservationsViewProps> = ({ students }) => {
  const { success } = useToast();
  
  // Local state for fast typing
  const [notes, setNotes] = useState<Record<string, string>>({});
  
  useEffect(() => {
    const initial: Record<string, string> = {};
    students.forEach(s => {
      initial[s.id] = s.notes || '';
    });
    setNotes(initial);
  }, [students]);

  const handleSaveNotes = async (student: Student, newNotes: string) => {
    if (student.notes === newNotes) return; // Cap canvi
    
    // Desa l'històric
    const originalNotes = student.notes || '';
    
    try {
      const updated = { ...student, notes: newNotes };
      await nativeDb.put('students', updated);
      
      success(
        'Observació desada',
        `S'ha guardat al diari de ${student.name}.`,
        {
          label: 'Desfer',
          onClick: async () => {
            const restored = { ...student, notes: originalNotes };
            await nativeDb.put('students', restored);
            setNotes(prev => ({ ...prev, [student.id]: originalNotes }));
          }
        }
      );
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto pb-12 pt-2">
      <div className="bg-gradient-to-r from-amber-50 to-orange-50 p-5 rounded-3xl border border-amber-200/60 shadow-sm flex items-start gap-4">
        <FileText className="w-7 h-7 mt-1 text-amber-700" />
        <div>
          <h2 className="text-amber-900 font-bold text-lg mb-1">Diari d'Aula i Observacions</h2>
          <p className="text-amber-800 text-sm leading-relaxed">
            Escriu incidències, control de deures, notes de comportament o comentaris d'entrevistes amb famílies per a cada alumne. Es desen automàticament en sortir del quadre de text.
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
              <textarea
                value={notes[s.id] ?? ''}
                onChange={e => setNotes(prev => ({ ...prev, [s.id]: e.target.value }))}
                onBlur={e => handleSaveNotes(s, e.target.value)}
                placeholder={`Afegeix una observació per a ${s.name}...`}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 focus:bg-white focus:ring-4 focus:ring-amber-500/20 focus:border-amber-400 outline-none transition-all resize-y min-h-[100px]"
              />
              {notes[s.id] && notes[s.id] !== (s.notes || '') && (
                <div className="absolute bottom-4 right-4 text-[10px] font-bold text-amber-500 uppercase tracking-wide bg-white px-2 py-1 rounded-md shadow-sm border border-amber-100">
                  Sense desar...
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
