/**
 * src/components/common/ErrorBoundary.tsx
 *
 * Xarxa de seguretat de l'aplicació.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 * Sense això, qualsevol excepció durant el render (una rúbrica amb dades
 * inesperades, un grup rebut per sincronització amb un camp estrany) deixava
 * la pantalla en blanc, sense cap missatge ni manera de sortir-ne. Les dades
 * no es perden (són a IndexedDB), però el docent no ho sap.
 *
 * N'hi ha dues menes:
 *  - la de tota l'app (main.tsx): ocupa la pantalla;
 *  - amb `area`: només aquell tros. El menú, les altres classes i les altres vistes
 *    continuen funcionant. Abans, si el que fallava era una classe concreta, recarregar
 *    la tornava a obrir i no hi havia manera de sortir-ne.
 *
 * Ha de ser un component de classe: React només exposa componentDidCatch així.
 */

import React from 'react';
import { downloadPlainBackup } from '../../services/backup/backup-service';

interface ErrorBoundaryProps {
  /** Què ha fallat, en minúscules («aquesta vista»). Sense, és la de tota l'app. */
  area?: string;
  /** En canviar (una altra vista, una altra classe), es torna a provar. */
  resetKey?: string;
}

interface ErrorBoundaryState {
  error: Error | null;
  backup: 'idle' | 'busy' | 'done' | 'failed';
}

export class ErrorBoundary extends React.Component<React.PropsWithChildren<ErrorBoundaryProps>, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, backup: 'idle' };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[Mestral] Error de render no controlat:', error, info.componentStack);
  }

  componentDidUpdate(prev: ErrorBoundaryProps): void {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleBackup = () => {
    this.setState({ backup: 'busy' });
    downloadPlainBackup().then(
      () => this.setState({ backup: 'done' }),
      err => { console.error('[Mestral] No s\'ha pogut fer la còpia:', err); this.setState({ backup: 'failed' }); }
    );
  };

  render() {
    const { error, backup } = this.state;
    if (!error) return this.props.children;

    const { area } = this.props;
    const details = (
      <details className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
        <summary className="cursor-pointer font-semibold text-slate-600">Detalls tècnics</summary>
        <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs">
          {error.name}: {error.message}
        </pre>
      </details>
    );

    if (area) {
      return (
        <div role="alert" data-testid="area-error" className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 max-w-xl">
          <h2 className="text-base font-bold text-slate-900">No s'ha pogut mostrar {area}</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            <strong>Les notes i les dades de l'alumnat no s'han perdut</strong>: continuen desades en aquest dispositiu.
            Pots tornar-ho a provar o triar una altra vista o una altra classe. Si torna a passar, envia'ns els detalls tècnics.
          </p>
          {details}
          <button type="button" onClick={() => this.setState({ error: null })} className="btn btn-primary btn-sm">Tornar-ho a provar</button>
        </div>
      );
    }

    return (
      <div className="app-page min-h-screen bg-slate-50 flex items-center justify-center p-6 text-slate-800 font-sans">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-xl p-8 space-y-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Mestral ha trobat un error</h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              S'ha produït un error inesperat en mostrar aquesta pantalla.{' '}
              <strong>Les teves notes i dades de l'alumnat no s'han perdut</strong>: continuen
              desades en aquest dispositiu. Recarrega la pàgina per continuar.
            </p>
          </div>

          {details}

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={this.handleBackup} disabled={backup === 'busy'} className="btn btn-secondary">
                Baixar una còpia de les dades
              </button>
              <button type="button" onClick={this.handleReload} className="btn btn-primary">
                Recarregar Mestral
              </button>
            </div>
            <p className="text-xs text-slate-500 text-right" role="status">
              {backup === 'done' ? 'Còpia baixada. Es pot restaurar des de «Configuració».'
                : backup === 'failed' ? 'No s\'ha pogut baixar la còpia.'
                : 'La còpia no va xifrada: porta noms i notes. Guarda-la en un lloc segur.'}
            </p>
          </div>
        </div>
      </div>
    );
  }
}
