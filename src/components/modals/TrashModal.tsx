/**
 * src/components/modals/TrashModal.tsx
 *
 * Paperera: activitats i alumnes esborrats de la classe, i classes
 * esborrades. «Recuperar» els torna tal com eren, amb les notes (la foto d'un
 * alumne no: s'esborra en treure'l, per privadesa). Un alumne també es pot
 * esborrar definitivament (petició d'una família): vegeu erase-student.ts.
 */

import React, { useEffect, useState } from 'react';
import type { Activity, Group, Student } from '../../types/models';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { useToast } from '../common/Toast';
import { requestConfirm } from '../common/ConfirmDialog';
import { Trash2 } from '../icons/Icons';
import { nativeDb } from '../../db/native-db';
import { TrashItem, restored, trashItems } from '../../services/safety/trash';
import { eraseStudentForever, otherClassesWithStudent } from '../../services/safety/erase-student-service';

interface Props {
  currentGroup: Group | null;
  onClose: () => void;
  /** En recuperar una classe, s'hi pot anar. */
  onOpenGroup?: (id: string) => void;
}

const STORE: Record<TrashItem['kind'], 'activities' | 'students' | 'groups'> = { activity: 'activities', student: 'students', group: 'groups' };

export const TrashModal: React.FC<Props> = ({ currentGroup, onClose, onOpenGroup }) => {
  const { success, error } = useToast();
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    const [activities, students, groups] = await Promise.all([
      currentGroup ? nativeDb.queryByIndex<Activity>('activities', 'groupId', currentGroup.id) : Promise.resolve([]),
      currentGroup ? nativeDb.queryByIndex<Student>('students', 'groupId', currentGroup.id) : Promise.resolve([]),
      nativeDb.getAll<Group>('groups'),
    ]);
    setItems(trashItems({ activities, students, groups }));
  };
  useEffect(() => { load(); }, [currentGroup?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const recover = async (item: TrashItem) => {
    setBusy(item.id);
    try {
      const store = STORE[item.kind];
      const current = await nativeDb.get<Activity | Student | Group>(store, item.id);
      if (!current) throw new Error('Ja no hi és.');
      await nativeDb.put(store, restored(current, new Date().toISOString()));
      if (item.kind === 'group') {
        success('Classe recuperada', `«${item.label}» torna a ser a la llista de classes.`, onOpenGroup ? { label: 'Anar-hi', onClick: () => onOpenGroup(item.id) } : undefined);
      } else {
        success(item.kind === 'activity' ? 'Activitat recuperada' : 'Alumne recuperat', `«${item.label}» torna a ser a la classe, amb les notes.`);
      }
      await load();
    } catch (err: any) {
      error('No s\'ha pogut recuperar', err?.message);
    } finally {
      setBusy(null);
    }
  };

  const erase = async (item: TrashItem) => {
    if (!currentGroup) return;
    setBusy(item.id);
    try {
      const student = await nativeDb.get<Student>('students', item.id);
      if (!student) throw new Error('Ja no hi és.');
      const others = await otherClassesWithStudent(student);
      const inDrive = !!currentGroup.driveFileId;
      const ok = await requestConfirm({
        title: `Esborrar definitivament ${item.label}?`,
        message: [
          `S'esborren el nom, les notes, l'assistència, les observacions, les entrevistes, els adjunts i les dades NESE que té a ${currentGroup.name}, també de les còpies automàtiques d'aquest navegador. No es pot desfer.`,
          inDrive ? 'Del fitxer de Google Drive i dels altres dispositius (també els dels co-tutors) desapareixerà quan cadascun sincronitzi.' : '',
          [
            'No s\'esborra de:',
            inDrive && '• L\'historial de versions del fitxer a Google Drive.',
            '• Les còpies de seguretat i els fitxers que hagis exportat o enviat.',
            '• Els textos on n\'hagis escrit el nom, com el diari de classe.',
            others.length > 0 && `• Altres classes on també hi és: ${others.join(', ')}.`,
          ].filter(Boolean).join('\n'),
        ].filter(Boolean).join('\n\n'),
        confirmLabel: 'Esborrar definitivament',
        danger: true,
        requireText: 'ESBORRAR',
      });
      if (!ok) return;
      await eraseStudentForever(currentGroup.id, item.id);
      success('Alumne esborrat definitivament', inDrive ? 'Es traurà de Google Drive a la propera sincronització.' : undefined);
      await load();
    } catch (err: any) {
      error('No s\'ha pogut esborrar', `${err?.message ?? ''} L'alumne continua a la Paperera: torna-ho a provar.`.trim());
    } finally {
      setBusy(null);
    }
  };

  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const sections: { kind: TrashItem['kind']; title: string }[] = [
    { kind: 'activity', title: currentGroup ? `Activitats de ${currentGroup.name}` : 'Activitats' },
    { kind: 'student', title: currentGroup ? `Alumnes de ${currentGroup.name}` : 'Alumnes' },
    { kind: 'group', title: 'Classes' },
  ];

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="trash" className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <ModalHeader icon={Trash2} title="Paperera" subtitle="El que hi ha aquí es pot recuperar, amb les notes." onClose={onClose} />
        <div className="p-5 space-y-4 overflow-y-auto">
          {!items ? (
            <p className="text-sm text-slate-500">Carregant…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-slate-600">La paperera és buida.</p>
          ) : (
            sections.map(sec => {
              const list = items.filter(i => i.kind === sec.kind);
              if (!list.length) return null;
              return (
                <section key={sec.kind}>
                  <h3 className="text-xs font-semibold text-slate-700 mb-1.5">{sec.title} ({list.length})</h3>
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {list.map(item => (
                      <li key={item.id} className="px-3 py-2 flex items-center justify-between gap-2" data-testid="trash-item">
                        <div className="min-w-0">
                          <div className="text-sm text-slate-900 truncate">{item.label}</div>
                          <div className="text-xs text-slate-500">
                            {[item.detail, item.deletedAt && `esborrat el ${fmtDate(item.deletedAt)}`].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                          {item.kind === 'student' && (
                            <button type="button" onClick={() => erase(item)} disabled={!!busy} className="px-2 py-1 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50" aria-label={`Esborrar definitivament ${item.label}`}>
                              Esborrar<span className="hidden sm:inline"> definitivament</span>
                            </button>
                          )}
                          <button type="button" onClick={() => recover(item)} disabled={!!busy} className="btn btn-secondary btn-sm" aria-label={`Recuperar ${item.label}`}>
                            Recuperar
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })
          )}
          <p className="text-xs text-slate-500">Les fotos dels alumnes no es recuperen: s'esborren en treure'ls de la classe, per privadesa.</p>
        </div>
      </div>
    </ModalOverlay>
  );
};
