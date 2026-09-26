/**
 * src/components/modals/ShareGroupModal.tsx
 * In-App Co-Teaching and Class Sharing Modal using Google Drive Permissions API
 */

import React, { useState, useEffect } from 'react';
import { requestConfirm } from '../common/ConfirmDialog';
import { ModalOverlay } from '../common/ModalOverlay';
import { X, Users, UserPlus, Trash2, CheckCircle2, AlertCircle, RefreshCw } from '../icons/Icons';
import { Group } from '../../types/models';
import { GoogleDriveClient, DrivePermission } from '../../services/gdrive/client';
import { SyncEngine } from '../../services/gdrive/synchronizer';
import { isCloudSyncEnabled } from '../../services/gdrive/sync-policy';
import { nativeDb } from '../../db/native-db';
import { CloudConsentDialog } from '../sync/CloudConsentDialog';

interface ShareGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  group: Group;
  onShared?: () => void;
}

export const ShareGroupModal: React.FC<ShareGroupModalProps> = ({
  isOpen,
  onClose,
  group,
  onShared,
}) => {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'writer' | 'reader'>('writer');
  const [permissions, setPermissions] = useState<DrivePermission[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  // Convidar algú és pujar la classe a Drive: si el docent encara no ho ha
  // autoritzat, primer veu el mateix diàleg de consentiment que al badge.
  const [isConsentOpen, setIsConsentOpen] = useState(false);

  const loadPermissions = async () => {
    if (!group.driveFileId) return;
    setIsLoading(true);
    try {
      const list = await GoogleDriveClient.listFilePermissions(group.driveFileId);
      setPermissions(list);
    } catch (err: any) {
      console.error('Error loading permissions:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && group.driveFileId) {
      loadPermissions();
    }
  }, [isOpen, group.driveFileId]);

  if (!isOpen) return null;

  const handleInviteCoTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;

    // Abans se saltava el consentiment i s'obria Google directament, sense dir
    // què es pujaria ni on. Ara el docent ho ha de confirmar primer.
    if (!isCloudSyncEnabled(group)) {
      setIsConsentOpen(true);
      return;
    }
    await inviteAfterConsent(cleanEmail);
  };

  const handleConsentConfirmed = async () => {
    setIsConsentOpen(false);
    await nativeDb.put('groups', {
      ...group,
      syncEnabled: true,
      updatedAt: new Date().toISOString(),
    });
    await inviteAfterConsent(email.trim());
  };

  const inviteAfterConsent = async (cleanEmail: string) => {
    setIsSubmitting(true);
    setMessage(null);

    try {
      // 1. If not yet synced, sync first
      let fileId = group.driveFileId;
      if (!fileId) {
        const syncRes = await SyncEngine.syncGroup(group.id);
        fileId = syncRes.driveFileId;
      }

      // 2. Add collaborator permission via Drive API
      await GoogleDriveClient.shareFileWithUser(fileId, cleanEmail, role, true);

      setEmail('');
      setMessage({
        text: `S'ha enviat la invitació de co-tutoria a ${cleanEmail} amb èxit!`,
        type: 'success',
      });
      await loadPermissions();
      if (onShared) onShared();
    } catch (err: any) {
      console.error('Error sharing with co-teacher:', err);
      setMessage({ text: err.message || 'Error en compartir la classe.', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevokePermission = async (permId: string, emailAddr: string) => {
    if (!group.driveFileId) return;
    const ok = await requestConfirm({
      title: `Revocar l'accés a ${emailAddr}?`,
      message: 'Deixarà de veure i editar aquesta classe al seu Mestral. Els canvis que ja havia fet es conserven.',
      confirmLabel: "Revocar l'accés",
      danger: true,
    });
    if (!ok) return;

    try {
      await GoogleDriveClient.removeFilePermission(group.driveFileId, permId);
      setPermissions(prev => prev.filter(p => p.id !== permId));
      setMessage({ text: `S'ha revocat l'accés a ${emailAddr}.`, type: 'success' });
    } catch (err: any) {
      setMessage({ text: 'Error en revocar permís: ' + err.message, type: 'error' });
    }
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-sky-100 text-sky-700 rounded-xl">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">Co-tutoria & Compartir Classe</h3>
              <p className="text-[11px] text-slate-500 font-medium">{group.name} ({group.academicYear})</p>
            </div>
          </div>
          <button aria-label="Tancar" onClick={onClose} className="text-slate-500 hover:text-slate-600 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {/* Info Banner */}
          <div className="p-3.5 bg-sky-50/70 border border-sky-200 rounded-xl text-sky-900 leading-relaxed">
            <p className="font-semibold mb-1">Com funciona la co-tutoria?</p>
            <p className="text-[11px] text-sky-800/90">
              Quan afegeixes un company/a de docència, rebrà un correu de Google. A Mestral, l'ha d'afegir des de «Classes al Drive» → «Triar classes compartides amb mi» (Google demana que la triï ell per privadesa).
            </p>
          </div>

          {/* Form to Invite Co-Teacher */}
          <form onSubmit={handleInviteCoTeacher} className="space-y-3">
            <label className="block font-bold text-slate-700">
              Afegir Co-tutor/a o Especialista per correu electrònic
            </label>
            <div className="flex items-center gap-2">
              <input
                type="email"
                required
                placeholder="Ex: cotutor@educaib.eu o gmail.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="flex-1 px-3.5 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none font-medium transition"
              />
              <select
                value={role}
                onChange={e => setRole(e.target.value as any)}
                className="px-2.5 py-2 border border-slate-300 rounded-xl text-xs bg-white font-bold text-slate-700 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition"
              >
                <option value="writer">Editor/a (Co-tutor)</option>
                <option value="reader">Només Lectura</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !email.trim()}
              className="w-full py-2.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-xs transition flex items-center justify-center space-x-1.5 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Enviant invitació...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Convidar a la Co-tutoria</span>
                </>
              )}
            </button>
          </form>

          {/* Message feedback */}
          {message && (
            <div
              className={`p-3 rounded-xl flex items-start space-x-2 text-xs font-medium border ${
                message.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-rose-50 text-rose-900 border-rose-200'
              }`}
            >
              {message.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              )}
              <span>{message.text}</span>
            </div>
          )}

          {/* Collaborators List */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                Docents amb accés a la classe ({permissions.length})
              </h4>
              {isLoading && <RefreshCw className="w-3 h-3 animate-spin text-slate-500" />}
            </div>

            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden max-h-48 overflow-y-auto">
              {permissions.length === 0 ? (
                <div className="p-4 text-center text-slate-500 text-xs">
                  {group.driveFileId ? 'No hi ha cap co-tutor afegit encara.' : 'Sincronitza la classe amb Drive per veure els permisos.'}
                </div>
              ) : (
                permissions.map(perm => (
                  <div key={perm.id} className="p-2.5 flex items-center justify-between hover:bg-slate-50">
                    <div className="flex items-center space-x-2">
                      <div className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center font-bold text-[11px] text-slate-700">
                        {perm.displayName ? perm.displayName.charAt(0).toUpperCase() : 'D'}
                      </div>
                      <div>
                        <div className="font-bold text-slate-800 text-xs">
                          {perm.displayName || perm.emailAddress}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {perm.emailAddress}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        perm.role === 'owner'
                          ? 'bg-sky-100 text-sky-900'
                          : perm.role === 'writer'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}>
                        {perm.role === 'owner' ? 'Propietari/a' : perm.role === 'writer' ? 'Co-tutor/a (Editor)' : 'Lector/a'}
                      </span>

                      {perm.role !== 'owner' && (
                        <button
                          type="button"
                          onClick={() => handleRevokePermission(perm.id, perm.emailAddress)}
                          className="p-1 text-slate-500 hover:text-rose-600 rounded transition"
                          title="Revocar accés"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-200/80 hover:bg-slate-300 rounded-xl transition"
          >
            Tancar
          </button>
        </div>
      </div>
      {isConsentOpen && (
        <CloudConsentDialog
          groupName={group.name}
          isBusy={isSubmitting}
          onCancel={() => setIsConsentOpen(false)}
          onConfirm={handleConsentConfirmed}
        />
      )}
    </ModalOverlay>
  );
};
