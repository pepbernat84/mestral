/**
 * src/components/grading/GradeIconsEditor.tsx
 *
 * Icones de la classe: afegir-ne de pròpies (nom, dibuix o lletra/emoji, i
 * color), canviar-ne qualsevol i amagar les que no es fan servir. No se n'elimina
 * cap: una d'amagada es continua veient on ja és posada (grade-icons.ts).
 */

import React, { useState } from 'react';
import type { GradeIconDef, Group } from '../../types/models';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { useToast } from '../common/Toast';
import { Palette, Plus } from '../icons/Icons';
import { nativeDb } from '../../db/native-db';
import { generateUUID } from '../../db/operations';
import { GradeIconInfo, ICON_COLORS, ICON_GLYPHS, ICON_LABEL_MAX, glyphText, groupIcons, iconLabelProblem, textGlyph, withIconDef } from '../../services/grades/grade-icons';
import { GradeIconArt } from './GradeIcon';

interface Props {
  group: Group;
  otherGroups: Group[];
  userEmail?: string;
  onClose: () => void;
}

interface Draft { code: string | null; label: string; glyph: string; color: string; hidden: boolean }

export const GradeIconsEditor: React.FC<Props> = ({ group, otherGroups, userEmail, onClose }) => {
  const { toast, error } = useToast();
  const icons = groupIcons(group);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [everywhere, setEverywhere] = useState(false);
  const [busy, setBusy] = useState(false);

  /** Desa la icona a la classe (i a les altres, si s'ha marcat). */
  const store = async (def: GradeIconDef, onlyIfThere: boolean): Promise<boolean> => {
    setBusy(true);
    try {
      const targets = [group.id, ...(everywhere ? otherGroups.map(g => g.id) : [])];
      for (const id of targets) {
        const latest = await nativeDb.get<Group>('groups', id);
        if (!latest || (onlyIfThere && !groupIcons(latest).some(i => i.code === def.id))) continue;
        await nativeDb.put('groups', { ...latest, gradeIcons: withIconDef(latest.gradeIcons, def), updatedAt: new Date().toISOString(), ...(userEmail ? { updatedBy: userEmail } : {}) });
      }
      return true;
    } catch (err: any) {
      error('No s\'ha pogut desar la icona', err?.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!draft) return;
    const p = iconLabelProblem(draft.label, draft.code, icons);
    if (p) { setProblem(p); return; }
    const def: GradeIconDef = { id: draft.code ?? generateUUID(), label: draft.label.trim(), glyph: draft.glyph, color: draft.color, ...(draft.hidden ? { hidden: true } : {}) };
    if (!(await store(def, false))) return;
    // (a la classe oberta ja es veu a la llista; un avís taparia els botons al mòbil)
    if (everywhere) toast({ variant: 'success', title: `«${def.label}», a totes les classes`, key: 'grade-icons' });
    setDraft(null);
  };

  const toggleHidden = (i: GradeIconInfo) =>
    store({ id: i.code, label: i.label, glyph: i.glyph, color: i.color, ...(i.hidden ? {} : { hidden: true }) }, true);

  const edit = (i?: GradeIconInfo) => {
    setProblem(null);
    setDraft(i ? { code: i.code, label: i.label, glyph: i.glyph, color: i.color, hidden: i.hidden } : { code: null, label: '', glyph: 'heart', color: 'sky', hidden: false });
  };

  const row = (i: GradeIconInfo) => (
    <li key={i.code} className="flex items-center justify-between gap-2 px-3 py-1.5" data-testid="icon-row">
      <span className={`flex items-center gap-2.5 min-w-0 text-sm ${i.hidden ? 'text-slate-500' : 'text-slate-900'}`}>
        <GradeIconArt glyph={i.glyph} color={i.color} size={24} />
        <span className="truncate">{i.label}</span>
      </span>
      <span className="flex items-center gap-1 shrink-0">
        <button type="button" disabled={busy} onClick={() => edit(i)} aria-label={`Canviar ${i.label}`} className="h-9 px-2.5 rounded-lg text-xs font-semibold text-sky-800 hover:bg-sky-50">Canviar</button>
        <button type="button" disabled={busy} onClick={() => { void toggleHidden(i); }} aria-label={`${i.hidden ? 'Mostrar' : 'Amagar'} ${i.label}`} className="h-9 px-2.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100">{i.hidden ? 'Mostrar' : 'Amagar'}</button>
      </span>
    </li>
  );
  const visible = icons.filter(i => !i.hidden);
  const hidden = icons.filter(i => i.hidden);

  const everywhereBox = otherGroups.length > 0 && (
    <label className="flex items-start gap-2 text-xs text-slate-700">
      <input type="checkbox" checked={everywhere} onChange={e => setEverywhere(e.target.checked)} className="mt-0.5 w-4 h-4" />
      Fer els canvis també a les altres classes ({otherGroups.length})
    </label>
  );

  return (
    <ModalOverlay onClose={draft ? () => setDraft(null) : onClose} className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="icons-editor" className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <ModalHeader icon={Palette} title={draft ? (draft.code ? 'Canviar la icona' : 'Icona nova') : 'Icones de la classe'} subtitle={group.name} onClose={onClose} />
        {!draft ? (
          <>
            <div className="p-5 space-y-3 overflow-y-auto">
              <ul className="rounded-xl border border-slate-200 divide-y divide-slate-100">{visible.map(row)}</ul>
              {hidden.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-700 mb-1.5">Amagades</h4>
                  <ul className="rounded-xl border border-slate-200 divide-y divide-slate-100">{hidden.map(row)}</ul>
                </div>
              )}
              <p className="text-xs text-slate-600">Una icona amagada no s'ofereix, però es continua veient on ja l'has posada.</p>
              {everywhereBox}
            </div>
            <div className="flex justify-between gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
              <button type="button" onClick={() => edit()} className="btn btn-secondary"><Plus size={16} /> Icona nova</button>
              <button type="button" onClick={onClose} className="btn btn-primary">Fet</button>
            </div>
          </>
        ) : (
          <form onSubmit={e => { e.preventDefault(); void save(); }} className="flex flex-col min-h-0">
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex items-end gap-3">
                <GradeIconArt glyph={draft.glyph} color={draft.color} size={44} />
                <label className="flex-1 text-xs font-semibold text-slate-700">
                  Nom
                  <input
                    data-autofocus autoFocus value={draft.label} maxLength={ICON_LABEL_MAX} placeholder="Ex.: Agenda sense signar"
                    onChange={e => { setDraft({ ...draft, label: e.target.value }); setProblem(null); }}
                    aria-invalid={problem ? true : undefined}
                    className="mt-1 w-full h-11 px-3 border border-slate-300 rounded-lg text-sm font-normal focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 outline-none"
                  />
                </label>
              </div>
              {problem && <p role="alert" className="text-xs text-rose-700">{problem}</p>}
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1.5">Dibuix</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dibuix">
                  {Object.entries(ICON_GLYPHS).map(([key, g]) => (
                    <button key={key} type="button" aria-pressed={draft.glyph === key} aria-label={g.label} title={g.label} onClick={() => setDraft({ ...draft, glyph: key })}
                      className={`w-10 h-10 inline-flex items-center justify-center rounded-lg border ${draft.glyph === key ? 'border-sky-600 ring-1 ring-sky-600 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                      <GradeIconArt glyph={key} color={draft.color} size={24} />
                    </button>
                  ))}
                </div>
                <label className="mt-2 flex items-center gap-2 text-xs text-slate-700">
                  O una lletra o un emoji:
                  <input
                    value={glyphText(draft.glyph) ?? ''} aria-label="Lletra o emoji"
                    onChange={e => setDraft({ ...draft, glyph: textGlyph(e.target.value) ?? 'star' })}
                    className="w-16 h-10 px-2 border border-slate-300 rounded-lg text-center text-base"
                  />
                </label>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1.5">Color</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Color">
                  {Object.entries(ICON_COLORS).map(([key, c]) => (
                    <button key={key} type="button" aria-pressed={draft.color === key} onClick={() => setDraft({ ...draft, color: key })}
                      className={`h-9 px-2.5 rounded-lg border text-xs font-semibold ${c.className} ${draft.color === key ? 'ring-2 ring-offset-1 ring-sky-600' : ''}`}>
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
              {everywhereBox}
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
              <button type="button" onClick={() => setDraft(null)} className="btn btn-secondary">Cancel·lar</button>
              <button type="submit" disabled={busy} className="btn btn-primary">Desar la icona</button>
            </div>
          </form>
        )}
      </div>
    </ModalOverlay>
  );
};
