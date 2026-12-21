/** Una icona de seguiment (vegeu services/grades/grade-icons.ts). */
import React, { createContext, useContext } from 'react';
import { GRADE_ICONS, GradeIconCode, GradeIconInfo, ICON_COLORS, ICON_GLYPHS, glyphText, iconInfo } from '../../services/grades/grade-icons';

/** Les icones de la classe oberta (les de sempre i les pròpies). */
export const GradeIconSet = createContext<GradeIconInfo[]>(GRADE_ICONS);
export const useGradeIcons = () => useContext(GradeIconSet);

/** El dibuix, a partir de la definició. */
export const GradeIconArt: React.FC<{ glyph: string; color: string; size?: number }> = ({ glyph, color, size = 16 }) => {
  const text = glyphText(glyph);
  return (
    <span aria-hidden="true" className={`inline-flex items-center justify-center shrink-0 rounded border overflow-hidden ${(ICON_COLORS[color] ?? ICON_COLORS.slate).className}`} style={{ width: size, height: size }}>
      {text ? (
        <span className="font-bold leading-none whitespace-nowrap" style={{ fontSize: size * (text.length > 1 && /^[\p{L}\p{N}]+$/u.test(text) ? 0.5 : 0.62) }}>{text}</span>
      ) : (
        <svg width={size - 4} height={size - 4} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d={(ICON_GLYPHS[glyph] ?? ICON_GLYPHS.star).path} /></svg>
      )}
    </span>
  );
};

export const GradeIcon: React.FC<{ code: GradeIconCode; size?: number }> = ({ code, size }) => {
  const info = iconInfo(code, useGradeIcons());
  return <GradeIconArt glyph={info.glyph} color={info.color} size={size} />;
};

/** Icona amb el nom, i el recompte si se'n dona. */
export const GradeIconChip: React.FC<{ code: GradeIconCode; count?: number }> = ({ code, count }) => {
  const info = iconInfo(code, useGradeIcons());
  return (
    <span className="inline-flex items-center gap-1 text-xs text-slate-800">
      <GradeIconArt glyph={info.glyph} color={info.color} size={18} />
      {info.label}
      {count !== undefined && <strong className="tabular-nums">{count}</strong>}
    </span>
  );
};
