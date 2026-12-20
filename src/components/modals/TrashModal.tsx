/**
 * src/components/modals/TrashModal.tsx
 *
 * Paperera: activitats i alumnes esborrats de la classe, i classes
 * esborrades. «Recuperar» els torna tal com eren, amb les notes (la foto d'un
 * alumne no: s'esborra en treure'l, per privadesa).
 */

import React, { useEffect, useState } from 'react';
import type { Activity, Group, Student } from '../../types/models';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { useToast } from '../common/Toast';
import { Trash2 } from '../icons/Icons';
import { nativeDb } from '../../db/native-db';
import { TrashItem, restored, trashItems } from '../../services/safety/trash';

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
        <ModalHeader icon={Trash2} title="Paperera" subtitle="El que has esborrat es pot recuperar sempre, amb les notes." onClose={onClose} />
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
                        <button type="button" onClick={() => recover(item)} disabled={!!busy} className="btn btn-secondary btn-sm shrink-0" aria-label={`Recuperar ${item.label}`}>
                          {busy === item.id ? 'Recuperant…' : 'Recuperar'}
                        </button>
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
