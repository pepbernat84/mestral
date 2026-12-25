/**
 * src/components/grading/cells/QualitativeCell.tsx
 * Qualitative score cell selector (AE, AN, AS, NA) with full keyboard navigation and quick-key entry
 */

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { GradeValue, QualitativeGradeValue, DEFAULT_QUALITATIVE_LEVELS, QualitativeLevelOption } from '../../../types/models';
import { Check, Trash2 } from '../../icons/Icons';
import { GradeMark, markHint, markLabel, markValue } from '../../../services/grades/grade-marks';
import { quickLevelForKey, typedLevel } from './quick-level';

interface QualitativeCellProps {
  gradeValue: QualitativeGradeValue | null;
  allowedLevels?: QualitativeLevelOption[];
  studentName: string;
  activityTitle: string;
  onSave: (val: GradeValue | null) => void;
  /** NP o Exempt (grade-marks.ts): es mostra en lloc del nivell. */
  mark?: GradeMark | null;
  isSaving?: boolean;
  isFocused?: boolean;
  onNavigate?: (direction: 'up' | 'down' | 'left' | 'right') => boolean | void;
}

/**
 * Quan es va posar l'última nota amb el teclat (a qualsevol cel·la qualitativa).
 * La nota ja passa a l'alumne següent; l'Enter que el docent prem tot seguit
 * (per costum, com a les numèriques) no ha de saltar-ne un altre.
 */
let lastQuickAssign = 0;
const ENTER_AFTER_QUICK_MS = 1500;

export const QualitativeCell: React.FC<QualitativeCellProps> = ({
  gradeValue,
  mark = null,
  allowedLevels = DEFAULT_QUALITATIVE_LEVELS,
  studentName,
  activityTitle,
  onSave,
  isSaving = false,
  isFocused,
  onNavigate,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  /** Lletra escrita que espera la segona (p. ex. «A» d'«AE»). */
  const typedRef = useRef('');
  /** El nivell que val si no arriba la segona lletra (per a l'Enter). */
  const pendingFallback = useRef<QualitativeLevelOption | null>(null);
  const typedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (typedTimer.current) clearTimeout(typedTimer.current); }, []);

  const openDropdown = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const top = spaceBelow < 190 ? Math.max(10, rect.top - 180) : rect.bottom + 4;
      const left = Math.max(10, Math.min(window.innerWidth - 180, rect.left + rect.width / 2 - 85));
      setDropdownPos({ top, left });
      setIsOpen(true);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current && !menuRef.current.contains(target) &&
        buttonRef.current && !buttonRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    const handleScrollOrResize = () => {
      setIsOpen(false);
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isFocused && buttonRef.current) {
      buttonRef.current.focus();
    }
  }, [isFocused]);

  const currentLevel = allowedLevels.find(l => l.code === gradeValue?.level);
  /** Un nivell que ja no és a l'escala (se n'ha canviat el codi): es veu, i no com si no hi hagués nota. */
  const oldLevel = gradeValue && !currentLevel ? String(gradeValue.level) : null;

  const handleSelect = (level: QualitativeLevelOption) => {
    onSave({
      type: 'QUALITATIVE',
      level: level.code,
      label: level.label,
    });
    setIsOpen(false);
  };

  const handleMark = (m: GradeMark) => {
    onSave(markValue(m));
    setIsOpen(false);
  };

  const handleClear = () => {
    onSave(null);
    setIsOpen(false);
  };

  /** Retorna false si no hi ha cel·la de destí. */
  const navigateNext = (direction: 'down' | 'up' | 'next' | 'prev'): boolean => {
    if (onNavigate) {
      const map = { down: 'down', up: 'up', prev: 'left', next: 'right' } as const;
      return onNavigate(map[direction]) !== false;
    }

    const currentCell = containerRef.current?.closest('td, th');
    const currentRow = containerRef.current?.closest('tr');
    const cellIndex = (currentRow && currentCell) ? Array.from(currentRow.children).indexOf(currentCell) : -1;

    let targetElement: Element | null = null;
    if (currentRow && cellIndex !== -1) {
      if (direction === 'down') {
        const nextRow = currentRow.nextElementSibling;
        if (nextRow && nextRow.children.length > cellIndex) targetElement = nextRow.children[cellIndex];
      } else if (direction === 'up') {
        const prevRow = currentRow.previousElementSibling;
        if (prevRow && prevRow.children.length > cellIndex) targetElement = prevRow.children[cellIndex];
      } else if (direction === 'prev') {
        targetElement = currentRow.children[cellIndex - 1];
      } else if (direction === 'next') {
        targetElement = currentRow.children[cellIndex + 1];
      }
    }

    if (targetElement) {
      setTimeout(() => {
        const trigger = targetElement?.querySelector('button, [role="button"], input') as HTMLElement;
        if (trigger) {
          trigger.focus();
          trigger.click();
        }
      }, 50);
      return true;
    }
    return false;
  };

  const applyQuick = (level: QualitativeLevelOption) => {
    handleSelect(level);
    lastQuickAssign = Date.now();
    navigateNext('down');
  };

  /** NP o Exempt escrits amb el teclat: es desa i es passa a l'alumne següent, com un nivell. */
  const applyMark = (m: GradeMark) => {
    onSave(markValue(m));
    setIsOpen(false);
    lastQuickAssign = Date.now();
    navigateNext('down');
  };

  const clearTyped = () => {
    if (typedTimer.current) clearTimeout(typedTimer.current);
    typedTimer.current = null;
    typedRef.current = '';
    pendingFallback.current = null;
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Assignació ràpida amb números (1, 2, 3… per ordre), amb el codi sencer
    // (AE, AN, AS, NA) o amb inicials, i passa a l'alumne següent. Vegeu
    // typedLevel: una lletra que pot començar un altre codi espera la segona.
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && (/^\p{L}$/u.test(e.key) || /^[1-9]$/.test(e.key))) {
      const typed = (typedRef.current + e.key).slice(-2);
      const typedUpper = typed.toUpperCase();
      if (typedUpper === 'NP' || typedUpper === 'EX') {
        e.preventDefault();
        clearTyped();
        applyMark(typedUpper === 'NP' ? 'NP' : 'EXEMPT');
        return;
      }
      let result = typedLevel(typed, allowedLevels);
      // «E» pot ser AE o el començament d'«EX» (exempt): s'espera la segona lletra
      if (typed.length === 1 && typedUpper === 'E' && result.level && !result.wait) {
        result = { wait: true, fallback: result.level };
      }
      // Dues lletres que no fan cap codi: es torna a començar amb l'última
      if (typed.length === 2 && !result.level) result = typedLevel(e.key, allowedLevels);
      if (result.level || result.wait) e.preventDefault();
      clearTyped();
      if (result.level) {
        applyQuick(result.level);
        return;
      }
      if (result.wait) {
        typedRef.current = e.key;
        const fallback = result.fallback;
        pendingFallback.current = fallback ?? null;
        // «A» sola és NA, però també el començament d'AE, AN i AS: si la segona
        // lletra arribava tard (ordinador lent, o escriure a poc a poc) es desava
        // NA en lloc d'AE. Un suspès no es posa mai per temps: cal «A» + Enter.
        // Amb les altres lletres («E» = AE, «N» = AN) sí, com sempre.
        const autoApply = !!fallback && String(fallback.code).toUpperCase() !== 'NA';
        typedTimer.current = setTimeout(() => {
          typedRef.current = '';
          typedTimer.current = null;
          pendingFallback.current = null;
          if (fallback && autoApply) applyQuick(fallback);
        }, autoApply ? 800 : 4000);
        return;
      }
    }
    // Enter amb una lletra pendent (p. ex. «N», que pot ser AN o el començament de NA):
    // val la lletra (abans es perdia i, a més, l'Enter passava a l'alumne següent)
    if (e.key === 'Enter' && typedRef.current && pendingFallback.current) {
      e.preventDefault();
      const fallback = pendingFallback.current;
      clearTyped();
      applyQuick(fallback);
      return;
    }
    if (typedRef.current) clearTyped();
    // L'Enter just després d'una nota posada amb el teclat no salta cap alumne:
    // la nota ja ha passat sola a l'alumne següent (abans la columna quedava «AN, –, AE, –…»)
    if (e.key === 'Enter' && Date.now() - lastQuickAssign < ENTER_AFTER_QUICK_MS) {
      e.preventDefault();
      lastQuickAssign = 0;
      return;
    }
    const quick = /^[1-9]$/.test(e.key) ? quickLevelForKey(e.key, allowedLevels) : undefined;
    if (quick) {
      e.preventDefault();
      applyQuick(quick);
      return;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      handleClear();
      return;
    }
    if (e.key === 'Escape') {
      setIsOpen(false);
      return;
    }

    // Alt+fletxa avall: entrar al menú per triar amb fletxes i Enter (sense ratolí i sense
    // saber-se els codis). Les fletxes soles continuen movent-se per la graella.
    if (e.key === 'ArrowDown' && e.altKey) {
      e.preventDefault();
      if (!isOpen) openDropdown();
      setTimeout(() => menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"], [role="menuitemradio"]')?.focus({ preventScroll: true }), isOpen ? 0 : 60);
      return;
    }

    // Grid Navigation
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      setIsOpen(false);
      navigateNext('down');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIsOpen(false);
      navigateNext('up');
    } else if (e.key === 'Tab') {
      setIsOpen(false);
      // Sense destí, el Tab natiu surt de la graella (abans quedava atrapat).
      if (navigateNext(e.shiftKey ? 'prev' : 'next')) e.preventDefault();
    }
  };

  /** Dins el menú: fletxes entre opcions, Enter tria (és un botó), Esc torna a la casella. */
  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    // El menú penja de la casella dins React: sense això, la graella rebria aquestes tecles
    e.stopPropagation();
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('button') ?? []);
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus({ preventScroll: true });
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      items[e.key === 'Home' ? 0 : items.length - 1]?.focus({ preventScroll: true });
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      buttonRef.current?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      // El botó es tria tot sol; el menú es tanca i el focus ha de tornar a la casella
      e.stopPropagation();
      setTimeout(() => buttonRef.current?.focus(), 0);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full h-full">
      <button
        ref={buttonRef}
        type="button"
        onClick={openDropdown}
        onKeyDown={handleKeyDown}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`${studentName}, ${activityTitle}: ${mark ? markLabel(mark) : currentLevel ? currentLevel.shortLabel : oldLevel ? `${oldLevel} (ja no és a l'escala)` : 'sense nota'}`}
        title={`Avaluar ${studentName} a l'activitat ${activityTitle} · Escriu el codi (AE, AN, AS, NA), NP, o prem 1-4. Alt+fletxa avall: triar al menú`}
        className={`w-full h-full flex items-center justify-center cursor-pointer focus:ring-2 focus:ring-sky-500 focus:outline-none rounded-lg transition-all duration-200 px-1 touch-manipulation relative select-none ${
          isSaving
            ? 'bg-emerald-50/90 ring-2 ring-emerald-400/80 shadow-2xs'
            : 'hover:bg-slate-100/80'
        }`}
      >
        {mark ? (
          <span
            className={`px-1.5 py-0.5 rounded text-xs font-bold border ${mark === 'NP' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-600 border-slate-300'}`}
            title={markHint(mark)}
          >
            {markLabel(mark)}
          </span>
        ) : currentLevel ? (
          <span className={`px-2 py-0.5 rounded text-xs font-bold border ${currentLevel.color}`}>
            {currentLevel.shortLabel}
          </span>
        ) : oldLevel ? (
          <span className="px-2 py-0.5 rounded text-xs font-bold border border-dashed border-slate-400 bg-slate-50 text-slate-600" title="Aquesta categoria ja no és a l'escala de l'activitat">
            {oldLevel}
          </span>
        ) : (
          <span className="text-slate-500 text-xs hover:text-slate-500">-</span>
        )}

        {/* Save indicator feedback (Item 5) */}
        {isSaving && (
          <span
            className="absolute top-0.5 right-0.5 flex items-center justify-center w-3.5 h-3.5 bg-emerald-500 text-white rounded-full shadow-2xs animate-in zoom-in-75 duration-150"
            title="Desat a la base de dades"
          >
            <Check size={9} className="stroke-[3]" />
          </span>
        )}
      </button>

      {isOpen && dropdownPos && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Nota de ${studentName}`}
          onKeyDown={handleMenuKeyDown}
          style={{
            position: 'fixed',
            top: dropdownPos.top,
            left: dropdownPos.left,
            zIndex: 99999,
          }}
          className="bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200/80 p-1.5 min-w-[190px] flex flex-col space-y-0.5 animate-in fade-in duration-150"
        >
          <div className="px-2.5 py-1 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100 flex items-center justify-between gap-3">
            <span>Nivell d'Assoliment</span>
            <span className="tabular-nums text-xs text-slate-500 font-medium normal-case" title="Escriu el codi (p. ex. AE) o el número">1-{allowedLevels.length} o codi</span>
          </div>
          {allowedLevels.map((lvl, idx) => (
            <button
              key={lvl.code}
              type="button"
              onMouseDown={e => {
                e.preventDefault();
                e.stopPropagation();
                handleSelect(lvl);
              }}
              onClick={e => {
                e.preventDefault();
                e.stopPropagation();
                handleSelect(lvl);
              }}
              role="menuitemradio"
              aria-checked={currentLevel?.code === lvl.code}
              className={`px-2.5 py-1.5 text-xs text-left font-medium flex items-center justify-between hover:bg-slate-50 rounded-lg transition cursor-pointer ${
                currentLevel?.code === lvl.code ? 'bg-sky-50/70 font-bold' : ''
              }`}
            >
              <div className="flex items-center space-x-2">
                <span className="text-xs text-slate-500 tabular-nums font-bold w-3">{idx + 1}.</span>
                <span className={`px-2 py-0.5 rounded text-xs font-bold border ${lvl.color}`}>
                  {lvl.shortLabel}
                </span>
              </div>
              <span className="text-slate-700 text-xs truncate ml-2 font-semibold">{lvl.label}</span>
            </button>
          ))}
          <div className="border-t border-slate-100 pt-1 mt-1 flex flex-col space-y-0.5">
            {(['NP', 'EXEMPT'] as GradeMark[]).map(m => (
              <button
                key={m}
                type="button"
                onMouseDown={e => { e.preventDefault(); e.stopPropagation(); handleMark(m); }}
                onClick={e => { e.preventDefault(); e.stopPropagation(); handleMark(m); }}
                title={markHint(m)}
                role="menuitemradio"
                aria-checked={mark === m}
                className={`w-full px-2.5 py-1.5 text-xs text-left font-medium flex items-center justify-between hover:bg-slate-50 rounded-lg transition cursor-pointer ${mark === m ? 'bg-sky-50/70 font-bold' : ''}`}
              >
                <span className={`px-1.5 py-0.5 rounded text-xs font-bold border ${m === 'NP' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-600 border-slate-300'}`}>{markLabel(m)}</span>
                <span className="text-slate-600 text-xs ml-2">{m === 'NP' ? 'No presentat (compta 0)' : 'No compta a la mitjana'}</span>
              </button>
            ))}
          </div>
          <div className="border-t border-slate-100 pt-1 mt-1">
            <button
              type="button"
              onMouseDown={e => {
                e.preventDefault();
                e.stopPropagation();
                handleClear();
              }}
              onClick={e => {
                e.preventDefault();
                e.stopPropagation();
                handleClear();
              }}
              role="menuitem"
              className="w-full px-2.5 py-1.5 text-xs text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg text-left transition cursor-pointer flex items-center space-x-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Esborrar nota (Supr)</span>
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
