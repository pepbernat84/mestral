import React, { useState } from 'react';
import { requestConfirm } from '../common/ConfirmDialog';
import { ModalOverlay } from '../common/ModalOverlay';
import { Student } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { useToast } from '../common/Toast';
import { X, Check, Plus, Trash2, Edit, Users, Camera } from '../icons/Icons';
import { GestibPhotoImportModal } from '../gestib/GestibPhotoImportModal';
import { v4 as uuidv4 } from 'uuid';

import { useStudentNaming } from '../common/StudentNaming';
interface StudentListModalProps {
  isOpen: boolean;
  onClose: () => void;
  groupId: string;
  students: Student[];
}

export const StudentListModal: React.FC<StudentListModalProps> = ({ isOpen, onClose, groupId, students }) => {
  const { display: nameOf, compare: compareStudentNames } = useStudentNaming();
  const { success, error } = useToast();
  
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  
  // For the edit form
  const [name, setName] = useState('');
  const [firstSurname, setFirstSurname] = useState('');
  const [secondSurname, setSecondSurname] = useState('');
  const [gestibId, setGestibId] = useState('');
  const [isPhotoImportOpen, setIsPhotoImportOpen] = useState(false);

  if (!isOpen) return null;

  const handleEditClick = (student: Student) => {
    setEditingStudent(student);
    setName(student.name);
    setFirstSurname(student.firstSurname);
    setSecondSurname(student.secondSurname || '');
    setGestibId(student.gestibId || '');
  };

  const handleAddNewClick = () => {
    setEditingStudent({
      id: uuidv4(),
      groupId,
      name: '',
      firstSurname: '',
      secondSurname: '',
      fullName: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setName('');
    setFirstSurname('');
    setSecondSurname('');
    setGestibId('');
  };

  const handleSaveStudent = async () => {
    if (!editingStudent || !name.trim() || !firstSurname.trim()) return;

    try {
      const fullName = secondSurname.trim() 
        ? `${firstSurname.trim()} ${secondSurname.trim()}, ${name.trim()}`
        : `${firstSurname.trim()}, ${name.trim()}`;

      const updated: Student = {
        ...editingStudent,
        name: name.trim(),
        firstSurname: firstSurname.trim(),
        secondSurname: secondSurname.trim() || undefined,
        fullName,
        gestibId: gestibId.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };

      await nativeDb.put('students', updated);
      success('Alumne desat', `S'ha desat la informació de ${fullName}.`);
      setEditingStudent(null);
    } catch (err: any) {
      error('Error en desar l\'alumne', err?.message);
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
      // Get the student and mark as soft-deleted for CRDT sync
      const st = await nativeDb.get<Student>('students', id);
      if (st) {
        st.isDeleted = true;
        st.avatarUrl = undefined; // RGPD: Purgar la imatge immediatament
        st.updatedAt = new Date().toISOString();
        await nativeDb.put('students', st);
        success('Alumne eliminat', `${fullName} s'ha eliminat de la classe.`, {
          label: 'Desfer',
          onClick: () => {
            void nativeDb.get<Student>('students', id).then(current => {
              if (current) return nativeDb.put('students', { ...current, isDeleted: false, updatedAt: new Date().toISOString() });
            });
          },
        });
      }
    } catch (err: any) {
      error('Error en eliminar l\'alumne', err?.message);
    }
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-3xl flex flex-col max-h-[90vh]"
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-sky-100 text-sky-700 rounded-xl">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 id="modal-title" className="text-xl font-bold text-slate-800">Gestió d'Alumnat</h2>
              <p className="text-sm text-slate-500 font-medium">Llista i fitxa dels teus alumnes</p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            aria-label="Tancar"
            className="p-2 text-slate-500 hover:text-slate-600 rounded-full hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-sky-500 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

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
                onClick={handleAddNewClick}
                className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg transition cursor-pointer shadow-2xs"
              >
                <Plus size={14} />
                <span>Nou Alumne</span>
              </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {[...students].sort(compareStudentNames).map(st => (
                <div key={st.id} className={`flex items-center justify-between p-3 rounded-lg border transition cursor-pointer ${editingStudent?.id === st.id ? 'bg-white border-sky-300 shadow-xs' : 'border-transparent hover:bg-slate-100'}`} onClick={() => handleEditClick(st)}>
                  <div className="truncate pr-4">
                    <div className="font-semibold text-sm text-slate-800 truncate">{nameOf(st)}</div>
                    {st.gestibId && <div className="text-xs text-slate-500 tabular-nums">{st.gestibId}</div>}
                  </div>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteStudent(st.id, st.fullName); }}
                      className="p-1.5 text-slate-500 hover:text-rose-500 hover:bg-rose-50 rounded-md transition"
                      title="Eliminar alumne"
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
            {editingStudent ? (
              <>
                <div className="p-6 flex-1 overflow-y-auto space-y-5">
                  <h3 className="text-lg font-bold text-slate-800 border-b border-slate-100 pb-2 mb-4">
                    {editingStudent.createdAt === editingStudent.updatedAt && !editingStudent.fullName ? 'Nou Alumne' : 'Editar Alumne'}
                  </h3>
                  
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Nom *</label>
                    <input
                      type="text"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">1r Cognom *</label>
                    <input
                      type="text"
                      value={firstSurname}
                      onChange={e => setFirstSurname(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">2n Cognom</label>
                    <input
                      type="text"
                      value={secondSurname}
                      onChange={e => setSecondSurname(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Codi GestIB (Opcional)</label>
                    <input
                      type="text"
                      value={gestibId}
                      onChange={e => setGestibId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none transition"
                    />
                  </div>
                </div>
                
                <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end space-x-3 shrink-0">
                  <button
                    onClick={() => setEditingStudent(null)}
                    className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200/50 rounded-lg transition cursor-pointer"
                  >
                    Cancel·lar
                  </button>
                  <button
                    onClick={handleSaveStudent}
                    disabled={!name.trim() || !firstSurname.trim()}
                    className="flex items-center space-x-2 px-4 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-xs transition cursor-pointer"
                  >
                    <Check size={16} />
                    <span>Desar Alumne</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                <div className="w-16 h-16 bg-slate-50 text-slate-500 rounded-full flex items-center justify-center mb-4">
                  <Edit size={32} />
                </div>
                <h3 className="text-slate-700 font-semibold mb-2">Cap alumne seleccionat</h3>
                <p className="text-slate-500 text-sm">Selecciona un alumne de la llista per editar-lo, o fes clic a "Nou Alumne" per afegir-ne un.</p>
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
