/**
 * src/components/common/Toast.tsx + ToastContext
 *
 * Global error and notification system.
 * Provides a React Context with a `useToast()` hook to show non-blocking
 * toast notifications from any component in the tree.
 *
 * Replaces all `alert()` / `console.error()` silent failures with
 * visible, accessible, auto-dismissing toasts that the teacher can act on.
 *
 * Also registers a global `window.onerror` and `unhandledrejection` handler
 * so that IndexedDB errors and unhandled promise rejections are surfaced
 * to the user instead of silently failing.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { CheckCircle, AlertCircle, AlertTriangle, Info } from '../icons/Icons';

// ==========================================
// TYPES
// ==========================================

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
  durationMs?: number; // default 5000
  /** Botó d'acció opcional (p. ex. «Desfer») */
  action?: { label: string; onClick: () => void };
  /**
   * Clau de coalescència: un toast nou amb la mateixa clau substitueix
   * l'anterior en lloc d'apilar-s'hi (canviar cinc notes seguides = un avís,
   * no cinc que tapen mitja graella).
   */
  key?: string;
}

interface ToastContextValue {
  toast: (msg: Omit<ToastMessage, 'id'>) => void;
  success: (title: string, description?: string, action?: ToastMessage['action']) => void;
  error:   (title: string, description?: string, action?: ToastMessage['action']) => void;
  warning: (title: string, description?: string, action?: ToastMessage['action']) => void;
  info:    (title: string, description?: string, action?: ToastMessage['action']) => void;
  /** Retira l'avís amb aquesta clau, si encara hi és (el que deia ja no és cert). */
  clear:   (key: string) => void;
}

// ==========================================
// CONTEXT
// ==========================================

const ToastContext = createContext<ToastContextValue | null>(null);

// ==========================================
// PROVIDER
// ==========================================

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    const t = timers.current.get(id);
    if (t) { clearTimeout(t); timers.current.delete(id); }
    setToasts(prev => prev.filter(m => m.id !== id));
  }, []);

  const toast = useCallback((msg: Omit<ToastMessage, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const duration = msg.durationMs ?? (msg.variant === 'error' ? 8000 : (msg.action ? 10_000 : 4000));

    setToasts(prev => {
      if (msg.key) {
        prev.filter(m => m.key === msg.key).forEach(m => {
          const t = timers.current.get(m.id);
          if (t) { clearTimeout(t); timers.current.delete(m.id); }
        });
      }
      const rest = msg.key ? prev.filter(m => m.key !== msg.key) : prev;
      // Màxim 3 a la pila: més ja no s'arriben a llegir i només tapen
      const trimmed = rest.length >= 3 ? rest.slice(1) : rest;
      return [...trimmed, { ...msg, id }];
    });

    const timer = setTimeout(() => dismiss(id), duration);
    timers.current.set(id, timer);
  }, [dismiss]);

  const clear = useCallback((key: string) => {
    setToasts(prev => {
      const gone = prev.filter(m => m.key === key);
      if (gone.length === 0) return prev;
      gone.forEach(m => {
        const t = timers.current.get(m.id);
        if (t) { clearTimeout(t); timers.current.delete(m.id); }
      });
      return prev.filter(m => m.key !== key);
    });
  }, []);

  const success = useCallback((title: string, description?: string, action?: ToastMessage['action']) =>
    toast({ variant: 'success', title, description, action }), [toast]);
  const error   = useCallback((title: string, description?: string, action?: ToastMessage['action']) =>
    toast({ variant: 'error',   title, description, action }), [toast]);
  const warning = useCallback((title: string, description?: string, action?: ToastMessage['action']) =>
    toast({ variant: 'warning', title, description, action }), [toast]);
  const info    = useCallback((title: string, description?: string, action?: ToastMessage['action']) =>
    toast({ variant: 'info',    title, description, action }), [toast]);

  // ---- Global unhandled error capture ----
  useEffect(() => {
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      event.preventDefault(); // suppress console error duplication
      const msg = event.reason?.message ?? String(event.reason);
      // Filter out noisy non-actionable errors
      if (msg.includes('ResizeObserver') || msg.includes('Script error')) return;
      toast({
        variant: 'error',
        title: 'Error inesperat',
        description: msg.slice(0, 200),
        durationMs: 10_000,
      });
    };

    const onError = (event: ErrorEvent) => {
      if (event.message?.includes('ResizeObserver')) return;
      toast({
        variant: 'error',
        title: 'Error de l\'aplicació',
        description: event.message?.slice(0, 200),
        durationMs: 10_000,
      });
    };

    window.addEventListener('unhandledrejection', onUnhandledRejection);
    window.addEventListener('error', onError);
    return () => {
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      window.removeEventListener('error', onError);
    };
  }, [toast]);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => { timers.current.forEach(t => clearTimeout(t)); };
  }, []);

  return (
    <ToastContext.Provider value={{ toast, success, error, warning, info, clear }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
};

// ==========================================
// HOOK
// ==========================================

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

// ==========================================
// UI: TOAST CONTAINER & INDIVIDUAL TOAST
// ==========================================

const VARIANT_STYLES: Record<ToastVariant, { bg: string; border: string; icon: React.FC<{ className?: string }>; iconColor: string; titleColor: string }> = {
  success: {
    bg: 'bg-white',
    border: 'border-emerald-400',
    icon: CheckCircle,
    iconColor: 'text-emerald-600',
    titleColor: 'text-emerald-900',
  },
  error: {
    bg: 'bg-white',
    border: 'border-rose-400',
    icon: AlertCircle,
    iconColor: 'text-rose-600',
    titleColor: 'text-rose-900',
  },
  warning: {
    bg: 'bg-white',
    border: 'border-amber-400',
    icon: AlertTriangle,
    iconColor: 'text-amber-600',
    titleColor: 'text-amber-900',
  },
  info: {
    bg: 'bg-white',
    border: 'border-sky-500',
    icon: Info,
    iconColor: 'text-sky-600',
    titleColor: 'text-sky-950',
  },
};

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="Notificacions"
      aria-live="polite"
      // A baix: a dalt tapaven la capçalera i, al mòbil, el nom de la classe (revisió visual)
      // Al mòbil, per sobre de la barra Anterior / Graella / Següent de la fitxa de l'alumne
      className="fixed inset-x-3 sm:inset-x-auto sm:right-4 z-[9999] flex flex-col items-stretch sm:items-end space-y-2 pointer-events-none bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] sm:bottom-4"
    >
      {toasts.map(t => (
        <ToastItem key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
};

const ToastItem: React.FC<{ toast: ToastMessage; onDismiss: (id: string) => void }> = ({
  toast: t,
  onDismiss,
}) => {
  const styles = VARIANT_STYLES[t.variant];

  // Sense descripció → «píndola» d'una línia (icona · text · acció · tancar):
  // tapa el mínim. Amb descripció (errors) → targeta de dues línies.
  const compact = !t.description;

  const actionButton = t.action && (
    <button
      type="button"
      onClick={() => {
        t.action!.onClick();
        onDismiss(t.id);
      }}
      className="shrink-0 text-xs font-bold uppercase tracking-wider text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 px-2.5 py-1 rounded-lg transition"
    >
      {t.action.label}
    </button>
  );

  return (
    <div
      role="alert"
      aria-atomic="true"
      className={`
        pointer-events-auto
        flex ${compact ? 'items-center space-x-2.5 px-3 py-2 max-w-xs' : 'items-start space-x-3 px-4 py-3 w-full sm:w-80 sm:max-w-sm'}
        ${styles.bg} border-l-4 ${styles.border}
        rounded-2xl shadow-lg shadow-slate-900/10
        animate-in slide-in-from-bottom-2 fade-in duration-200
      `}
    >
      <span className={`shrink-0 ${compact ? '' : 'mt-0.5'} ${styles.iconColor}`} aria-hidden>
        <styles.icon className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
      </span>

      <div className={`flex-1 min-w-0 ${compact ? 'flex items-center gap-2.5' : 'space-y-0.5'}`}>
        <p className={`text-xs font-bold leading-tight ${styles.titleColor} ${compact ? 'whitespace-nowrap' : ''}`}>
          {t.title}
        </p>
        {t.description && (
          <p className="text-xs text-slate-600 leading-snug break-words">
            {t.description}
          </p>
        )}
        {t.action && (compact ? actionButton : <div className="pt-1.5 pb-0.5">{actionButton}</div>)}
      </div>

      <button
        onClick={() => onDismiss(t.id)}
        aria-label="Tancar notificació"
        className="shrink-0 p-0.5 text-slate-500 hover:text-slate-700 rounded-md transition"
      >
        ✕
      </button>
    </div>
  );
};
