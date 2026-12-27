import React, { useState } from 'react';
import { requestConfirm } from '../common/ConfirmDialog';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { Student } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { nameFieldsOf, sameNameFields, withoutShouting } from '../../services/students/name-case';
import { applyEdits } from '../../services/forms/apply-edits';
import { useToast } from '../common/Toast';
import { Check, Plus, Trash2, Edit, Users, Camera } from '../icons/Icons';
import { GestibPhotoImportModal } from '../gestib/GestibPhotoImportModal';
import { v4 as uuidv4 } from 'uuid';

import { useStudentNaming } from '../common/StudentNaming';
interface StudentListModalProps {
  onClose: () => void;
  groupId: string;
  students: Student[];
}

/** El que es pot editar aquí d'un alumne. */
interface StudentForm { name: string; firstSurname: string; secondSurname: string; gestibId: string }
const formOf = (s?: Student): StudentForm => ({ name: s?.name ?? '', firstSurname: s?.firstSurname ?? '', secondSurname: s?.secondSurname ?? '', gestibId: s?.gestibId ?? '' });
const fieldsOf = (f: StudentForm) => {
  const name = f.name.trim(), firstSurname = f.firstSurname.trim(), secondSurname = f.secondSurname.trim();
  return {
    name,
    firstSurname,
    secondSurname: secondSurname || undefined,
    fullName: `${[firstSurname, secondSurname].filter(Boolean).join(' ')}, ${name}`,
    gestibId: f.gestibId.trim() || undefined,
  };
};

export const StudentListModal: React.FC<StudentListModalProps> = ({ onClose, groupId, students }) => {
  const { display: nameOf, compare: compareStudentNames } = useStudentNaming();
  const { success, error } = useToast();

  /** `id: null` és un alumne nou. `opened`: el formulari tal com era en obrir-lo. */
  const [editing, setEditing] = useState<{ id: string | null; opened: StudentForm } | null>(null);
  const [form, setForm] = useState<StudentForm>(formOf);
  const [isPhotoImportOpen, setIsPhotoImportOpen] = useState(false);
  const field = (key: keyof StudentForm) => ({ value: form[key], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [key]: e.target.value })) });
  const shouting = [...students].sort(compareStudentNames).flatMap(s => { const next = withoutShouting(s); return next ? [{ student: s, next }] : []; });
  const [reviewingNames, setReviewingNames] = useState(false);
  const canSave = !!form.name.trim() && !!form.firstSurname.trim();

  /** Canviar d'alumne amb canvis a mitges els perdia sense dir res. */
  const closeForm = async (): Promise<boolean> => {
    if (editing && JSON.stringify(form) !== JSON.stringify(editing.opened)) {
      const ok = await requestConfirm({
        title: 'Hi ha canvis sense desar',
        message: 'Si continues, el que has escrit en aquest alumne es perdrà.',
        confirmLabel: 'Descartar els canvis',
        cancelLabel: 'Continuar editant',
        danger: true,
      });
      if (!ok) return false;
    }
    setEditing(null);
    return true;
  };
  const open = async (student?: Student) => {
    if (!await closeForm()) return;
    const opened = formOf(student);
    setEditing({ id: student?.id ?? null, opened });
    setForm(opened);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !canSave) return;
    const next = fieldsOf(form);
    // Dos alumnes amb el mateix codi del GestIB: en passar-hi les notes, o en tornar a
    // importar la llista, anirien a l'alumne equivocat
    const twin = next.gestibId && students.find(s => s.id !== editing.id && s.gestibId === next.gestibId);
    if (twin) { error('Aquest codi del GestIB ja és d\'un altre alumne', nameOf(twin)); return; }

    try {
      if (editing.id) {
        // Només el que ha canviat aquí, damunt de la versió d'ara (apply-edits.ts)
        await nativeDb.update<Student>('students', editing.id, latest => applyEdits(latest, fieldsOf(editing.opened) as Student, next as Student));
      } else {
        const now = new Date().toISOString();
        await nativeDb.put<Student>('students', { id: uuidv4(), groupId, ...next, createdAt: now, updatedAt: now, isDeleted: false });
      }
      success('Alumne desat', `S'ha desat la informació de ${next.fullName}.`);
      setEditing(null);
    } catch (err: any) {
      error('Error en desar l\'alumne', err?.message);
    }
  };

  /** Els noms en majúscules, amb minúscules. Es pot desfer (si ningú no els ha tornat a canviar). */
  const tidyNames = async () => {
    const before = new Map(shouting.map(({ student, next }) => [student.id, { old: nameFieldsOf(student), next }]));
    try {
      const count = await nativeDb.updateMany<Student>('students', [...before.keys()], s => { const next = withoutShouting(s); return next && { ...s, ...next }; });
      setReviewingNames(false);
      success(count === 1 ? '1 nom canviat' : `${count} noms canviats`, undefined, {
        label: 'Desfer',
        onClick: () => {
          nativeDb.updateMany<Student>('students', [...before.keys()], s => (sameNameFields(s, before.get(s.id)!.next) ? { ...s, ...before.get(s.id)!.old } : null))
            .catch(err => error('No s\'ha pogut desfer', err?.message));
        },
      });
    } catch (err: any) {
      error('No s\'han pogut canviar els noms', err?.message);
    }
  };

  const handleDeleteStudent = async (id: string, fullName: string) => {
    const ok = await requestConfirm({
      title: `Eliminar ${fullName} de la classe?`,
      message: 'Deixarà de sortir a la graella i als butlletins (la foto s\'esborra). Just després ho podràs desfer.',
      confirmLabel: 'Eliminar l\'alumne',
      danger: true,
    });
    if (!ok) return;

    try {
      // RGPD: la foto s'esborra de seguida. La resta es pot recuperar.
      await nativeDb.update<Student>('students', id, ({ avatarUrl, ...st }) => ({ ...st, isDeleted: true }));
      if (editing?.id === id) setEditing(null); // el seu formulari ja no té sentit
      success('Alumne eliminat', `${fullName} s'ha eliminat de la classe.`, {
        label: 'Desfer',
        onClick: () => {
          nativeDb.update<Student>('students', id, st => (st.erased ? null : { ...st, isDeleted: false }))
            .catch(err => error('No s\'ha pogut desfer', err?.message));
        },
      });
    } catch (err: any) {
      error('Error en eliminar l\'alumne', err?.message);
    }
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-3xl flex flex-col max-h-[90vh]"
      >
        <ModalHeader title="Gestió de l'alumnat" subtitle="Llista i fitxa dels teus alumnes" icon={Users} titleId="modal-title" onClose={onClose} />

        {/* Content */}
        <div className="flex-1 overflow-hidden flex">
          {/* List Sidebar */}
          <div className="w-1/2 border-r border-slate-100 flex flex-col bg-slate-50">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <span className="text-sm font-semibold text-slate-600">{students.length} alumnes</span>
              <div className="flex items-center gap-1.5">
              {students.length > 0 && (
                <button
                  onClick={() => setIsPhotoImportOpen(true)}
                  className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer shadow-2xs"
                  title="Importar les fotos de l'alumnat des del PDF del GestIB"
                >
                  <Camera size={14} />
                  <span>Fotos GestIB</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => open()}
                className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg transition cursor-pointer shadow-2xs"
              >
                <Plus size={14} />
                <span>Nou alumne</span>
              </button>
              </div>
            </div>
            {shouting.length > 0 && !(reviewingNames && !editing) && (
              <div className="px-4 py-2.5 border-b border-slate-100 bg-sky-50 text-xs text-slate-700" data-testid="shouting-names">
                {shouting.length === 1 ? 'Hi ha 1 nom en majúscules.' : `Hi ha ${shouting.length} noms en majúscules.`}{' '}
                <button type="button" onClick={async () => { if (await closeForm()) setReviewingNames(true); }} className="font-semibold text-sky-700 underline cursor-pointer">Passar-los a minúscules</button>
              </div>
            )}
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {[...students].sort(compareStudentNames).map(st => (
                <div key={st.id} className={`flex items-center justify-between rounded-lg border transition ${editing?.id === st.id ? 'bg-white border-sky-300 shadow-xs' : 'border-transparent hover:bg-slate-100'}`}>
                  <button type="button" onClick={() => open(st)} aria-current={editing?.id === st.id ? true : undefined} className="flex-1 min-w-0 p-3 text-left cursor-pointer rounded-lg">
                    <span className="block font-semibold text-sm text-slate-800 truncate">{nameOf(st)}</span>
                    {st.gestibId && <span className="block text-xs text-slate-500 tabular-nums">{st.gestibId}</span>}
                  </button>
                  <div className="flex items-center space-x-1 shrink-0 pr-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteStudent(st.id, st.fullName)}
                      className="p-1.5 text-slate-500 hover:text-rose-500 hover:bg-rose-50 rounded-md transition"
                      title="Eliminar alumne"
                      aria-label={`Eliminar ${nameOf(st)}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
              {students.length === 0 && (
                <div className="text-center p-6 text-slate-500 text-sm">
                  Encara no hi ha alumnes.
                </div>
              )}
            </div>
          </div>

          {/* Edit Form */}
          <div className="w-1/2 flex flex-col bg-white">
            {editing ? (
              <form onSubmit={handleSaveStudent} className="flex-1 min-h-0 flex flex-col">
                <div className="p-6 flex-1 overflow-y-auto space-y-5">
                  <h3 className="text-lg font-bold text-slate-800 border-b border-slate-100 pb-2 mb-4">
                    {editing.id === null ? 'Nou alumne' : "Editar l'alumne"}
                  </h3>
                  
                  <div>
                    <label htmlFor="student-name" className="block text-sm font-semibold text-slate-700 mb-1">Nom *</label>
                    <input
                      id="student-name"
                      type="text"
                      {...field('name')}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
                    />
                  </div>
                  
                  <div>
                    <label htmlFor="student-surname-1" className="block text-sm font-semibold text-slate-700 mb-1">Primer llinatge *</label>
                    <input
                      id="student-surname-1"
                      type="text"
                      {...field('firstSurname')}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
                    />
                  </div>
                  
                  <div>
                    <label htmlFor="student-surname-2" className="block text-sm font-semibold text-slate-700 mb-1">Segon llinatge</label>
                    <input
                      id="student-surname-2"
                      type="text"
                      {...field('secondSurname')}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
                    />
                  </div>

                  <div>
                    <label htmlFor="student-gestib" className="block text-sm font-semibold text-slate-700 mb-1">Codi GestIB (opcional)</label>
                    <input
                      id="student-gestib"
                      type="text"
                      {...field('gestibId')}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
                    />
                  </div>
                </div>
                
                <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end space-x-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200/50 rounded-lg transition cursor-pointer"
                  >
                    Cancel·lar
                  </button>
                  <button
                    type="submit"
                    disabled={!canSave}
                    className="btn btn-primary"
                  >
                    <Check size={16} />
                    <span>Desar l'alumne</span>
                  </button>
                </div>
              </form>
            ) : reviewingNames && shouting.length > 0 ? (
              <div className="flex-1 min-h-0 flex flex-col" data-testid="tidy-names">
                <div className="p-6 flex-1 overflow-y-auto space-y-3" tabIndex={0} role="group" aria-label="Com quedaran els noms">
                  <h3 className="text-lg font-bold text-slate-800">Així quedaran els noms</h3>
                  <p className="text-xs text-slate-600">Només canvien els que són en majúscules. Si algun no queda bé, després el pots corregir a la seva fitxa.</p>
                  <ul className="text-sm text-slate-800 divide-y divide-slate-100">
                    {shouting.map(({ student, next }) => <li key={student.id} className="py-1.5 break-words">{next.fullName}</li>)}
                  </ul>
                </div>
                <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-wrap justify-end gap-3 shrink-0">
                  <button type="button" onClick={() => setReviewingNames(false)} className="btn btn-secondary">Cancel·lar</button>
                  <button type="button" onClick={() => { void tidyNames(); }} className="btn btn-primary">{shouting.length === 1 ? 'Canviar-lo' : `Canviar-los (${shouting.length})`}</button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                <div className="w-16 h-16 bg-slate-50 text-slate-500 rounded-full flex items-center justify-center mb-4">
                  <Edit size={32} />
                </div>
                <h3 className="text-slate-700 font-semibold mb-2">Cap alumne seleccionat</h3>
                <p className="text-slate-500 text-sm">Selecciona un alumne de la llista per editar-lo, o fes clic a "Nou alumne" per afegir-ne un.</p>
              </div>
            )}
          </div>
        </div>
      </div>
      <GestibPhotoImportModal
        isOpen={isPhotoImportOpen}
        onClose={() => setIsPhotoImportOpen(false)}
        students={students}
        onImported={count => success(count === 1 ? 'Foto importada' : `${count} fotos importades`, "Ja surten a la graella i a la fitxa de cada alumne.")}
      />
    </ModalOverlay>
  );
};
