/**
 * src/components/common/EmptyState.tsx
 * Modern, branded empty state component with SVG artwork and actions
 */

import React from 'react';
import { MestralLogo, Plus } from '../icons/Icons';

interface EmptyStateProps {
  icon?: React.ReactNode;
  badgeText?: string;
  title: string;
  description: string;
  primaryAction?: {
    label: string;
    onClick: () => void;
    icon?: React.ReactNode;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
    icon?: React.ReactNode;
  };
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  badgeText,
  title,
  description,
  primaryAction,
  secondaryAction,
  className = '',
}) => {
  return (
    <div
      className={`relative overflow-hidden flex flex-col items-center justify-center p-8 sm:p-12 bg-white/95 rounded-3xl border border-slate-200/90 text-center shadow-xs ${className}`}
    >
      {/* Subtle decorative background gradient */}
      <div className="absolute -top-24 -right-24 w-48 h-48 bg-sky-100/50 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-cyan-100/40 rounded-full blur-3xl pointer-events-none" />

      {/* Graphic / Icon Container */}
      <div className="relative mb-4">
        {icon ? (
          <div className="w-16 h-16 rounded-2xl bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center shadow-2xs">
            {icon}
          </div>
        ) : (
          <div className="p-3 bg-gradient-to-tr from-sky-50 to-cyan-50 rounded-2xl ring-4 ring-sky-100/70 shadow-xs">
            <MestralLogo size={44} />
          </div>
        )}
      </div>

      {badgeText && (
        <span className="mb-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-sky-50 text-sky-800 border border-sky-200/80">
          {badgeText}
        </span>
      )}

      <h3 className="text-base sm:text-lg font-black text-slate-800 tracking-tight max-w-md">
        {title}
      </h3>

      <p className="text-xs text-slate-500 max-w-sm mt-1.5 mb-6 leading-relaxed">
        {description}
      </p>

      {/* Action Buttons */}
      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="flex items-center space-x-2 px-5 py-2.5 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer touch-manipulation active:scale-95"
            >
              {primaryAction.icon || <Plus className="w-4 h-4" />}
              <span>{primaryAction.label}</span>
            </button>
          )}

          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="flex items-center space-x-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer touch-manipulation"
            >
              {secondaryAction.icon}
              <span>{secondaryAction.label}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
