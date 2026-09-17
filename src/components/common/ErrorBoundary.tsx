/**
 * src/components/common/ErrorBoundary.tsx
 *
 * Xarxa de seguretat de tota l'aplicació.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 * Sense això, qualsevol excepció durant el render (una rúbrica amb dades
 * inesperades, un grup rebut per sincronització amb un camp estrany) deixava
 * la pantalla en blanc, sense cap missatge ni manera de sortir-ne. Les dades
 * no es perden (són a IndexedDB), però el docent no ho sap.
 *
 * Ha de ser un component de classe: React només exposa componentDidCatch així.
 */

import React from 'react';

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[Mestral] Error de render no controlat:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-slate-800 font-sans">
        <div className="max-w-lg w-full bg-white rounded-3xl border border-slate-200 shadow-xl p-8 space-y-5">
          <div>
            <h1 className="text-xl font-black text-slate-900">Mestral ha trobat un error</h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              S'ha produït un error inesperat en mostrar aquesta pantalla.{' '}
              <strong>Les teves notes i dades de l'alumnat no s'han perdut</strong>: continuen
              desades en aquest dispositiu. Recarrega la pàgina per continuar.
            </p>
          </div>

          <details className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <summary className="cursor-pointer font-semibold text-slate-600">Detalls tècnics</summary>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[11px]">
              {error.name}: {error.message}
            </pre>
          </details>

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={this.handleReload}
              className="px-5 py-2.5 text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-sm transition cursor-pointer"
            >
              Recarregar Mestral
            </button>
          </div>
        </div>
      </div>
    );
  }
}
