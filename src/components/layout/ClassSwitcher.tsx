/**
 * src/components/layout/ClassSwitcher.tsx
 *
 * Canviador de classe ràpid: el mateix menú des del títol de la classe, la
 * barra de dalt del mòbil i la barra lateral (també plegada). Les darreres
 * classes obertes surten a dalt; amb moltes classes, un quadre de cerca.
 * Teclat: fletxes, Retorn i Esc.
 *
 * El menú es pinta a part (portal al <body>, amb posició fixa calculada a
 * partir del botó): dins la barra lateral, la capçalera de la graella li passava per sobre.
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Group } from '../../types/models';
import { Plus, Search } from '../icons/Icons';
import { matchesGroup, orderGroups } from '../../services/groups/recent-groups';

interface ClassSwitcherProps {
  groups: Group[];
  currentGroupId: string | null;
  recent: string[];
  onSelect: (id: string) => void;
  onCreate?: () => void;
  /** Com es veu el botó. */
  renderTrigger: (props: { open: boolean; current: Group | undefined }) => React.ReactNode;
  triggerClassName?: string;
  triggerLabel?: string;
  /** Tema del menú: fosc (barra lateral i mòbil) o clar (títol de la pàgina). */
  tone?: 'dark' | 'light';
  testId?: string;
}

const SEARCH_FROM = 7;

export const ClassSwitcher: React.FC<ClassSwitcherProps> = ({
  groups, currentGroupId, recent, onSelect, onCreate, renderTrigger, triggerClassName = '', triggerLabel, tone = 'light', testId,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const current = groups.find(g => g.id === currentGroupId);
  const ordered = useMemo(() => orderGroups(groups, recent), [groups, recent]);
  const showSearch = ordered.recent.length + ordered.others.length >= SEARCH_FROM;
  const recentShown = ordered.recent.filter(g => matchesGroup(g, query));
  const othersShown = ordered.others.filter(g => matchesGroup(g, query));
  const flat = [...recentShown, ...othersShown];

  const close = (focusTrigger = true) => {
    setOpen(false);
    setQuery('');
    if (focusTrigger) triggerRef.current?.focus();
  };

  // Posició del menú sota el botó, dins la pantalla
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const place = () => {
      const r = triggerRef.current!.getBoundingClientRect();
      const width = Math.max(240, Math.min(320, window.innerWidth - 16));
      const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
      setPos({ top: r.bottom + 6, left, width });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);

  // En obrir: la classe actual marcada
  useEffect(() => {
    if (!open) return;
    const i = flat.findIndex(g => g.id === currentGroupId);
    setActive(i >= 0 ? i : 0);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // I el focus a la cerca o al menú tot d'una que és a la pantalla, abans de pintar-lo:
  // amb un requestAnimationFrame, una tecla premuda de pressa es perdia
  const placed = pos !== null;
  useLayoutEffect(() => {
    if (open && placed) (searchRef.current ?? menuRef.current)?.focus();
  }, [open, placed]);

  useEffect(() => { setActive(0); }, [query]);

  const choose = (id: string) => {
    close(false);
    if (id !== currentGroupId) onSelect(id);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(flat.length - 1, i + 1)); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(0, i - 1)); return; }
    if (e.key === 'Enter' && flat[active]) { e.preventDefault(); choose(flat[active].id); }
  };

  const dark = tone === 'dark';
  const item = (g: Group, index: number) => {
    const isCurrent = g.id === currentGroupId;
    const isActive = index === active;
    return (
      <button
        key={g.id}
        type="button"
        role="menuitemradio"
        aria-checked={isCurrent}
        onMouseEnter={() => setActive(index)}
        onClick={() => choose(g.id)}
        className={`w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-2 ${
          isActive ? (dark ? 'bg-slate-700/70' : 'bg-sky-50') : ''
        } ${isCurrent ? (dark ? 'text-sky-300 font-semibold' : 'text-sky-800 font-semibold') : dark ? 'text-slate-100' : 'text-slate-800'}`}
      >
        <span className="truncate">
          {g.name}
          <span className={`ml-1.5 text-xs font-normal ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{g.academicYear}</span>
        </span>
        {isCurrent && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" aria-hidden="true" />}
      </button>
    );
  };
  const heading = (text: string) => (
    <div className={`px-3 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{text}</div>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={triggerLabel ?? `Classe: ${current?.name ?? 'cap'}. Canviar de classe`}
        title="Canviar de classe"
        onClick={() => (open ? close() : setOpen(true))}
        className={triggerClassName}
        data-testid={testId}
      >
        {renderTrigger({ open, current })}
      </button>
      {open && pos && createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => close()} aria-hidden="true" />
          <div
            ref={menuRef}
            role="menu"
            aria-label="Les teves classes"
            tabIndex={-1}
            onKeyDown={onKeyDown}
            data-testid="class-switcher-menu"
            style={{ top: pos.top, left: pos.left, width: pos.width }}
            className={`fixed z-[61] rounded-xl shadow-2xl border py-1 outline-none max-h-[70vh] flex flex-col ${
              dark ? 'bg-[#132c4a] border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            {showSearch && (
              <div className="px-2 pt-1 pb-1.5">
                <div className={`flex items-center gap-2 px-2.5 h-9 rounded-lg border ${dark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                  <Search size={14} className={dark ? 'text-slate-400' : 'text-slate-500'} />
                  <input
                    ref={searchRef}
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Cercar classe"
                    aria-label="Cercar classe"
                    className="flex-1 bg-transparent outline-none text-sm"
                  />
                </div>
              </div>
            )}
            <div className="overflow-y-auto">
              {recentShown.length > 0 && heading('Darreres')}
              {recentShown.map((g, i) => item(g, i))}
              {othersShown.length > 0 && heading(recentShown.length > 0 ? 'Altres classes' : 'Les teves classes')}
              {othersShown.map((g, i) => item(g, recentShown.length + i))}
              {flat.length === 0 && <p className={`px-3 py-2 text-sm ${dark ? 'text-slate-400' : 'text-slate-500'}`}>Cap classe amb «{query}».</p>}
            </div>
            {onCreate && (
              <div className={`border-t mt-1 pt-1 px-1 ${dark ? 'border-slate-700' : 'border-slate-100'}`}>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { close(false); onCreate(); }}
                  className={`w-full px-2.5 py-2 rounded-lg text-left text-sm font-semibold flex items-center gap-1.5 ${dark ? 'text-sky-400 hover:bg-slate-800' : 'text-sky-700 hover:bg-sky-50'}`}
                >
                  <Plus size={14} /> Crear una classe nova…
                </button>
              </div>
            )}
          </div>
        </>,
        document.body
      )}
    </>
  );
};

/** Inicials d'una classe per a la barra plegada («5è B» → «5B»). */
export function classInitials(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const first = parts[0]?.match(/^\d+/)?.[0] ?? parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase().slice(0, 3);
}
