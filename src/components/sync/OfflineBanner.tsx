/**
 * src/components/sync/OfflineBanner.tsx
 *
 * Franja discreta quan el dispositiu no té connexió. Mestral hi funciona igual
 * (tot es desa a l'ordinador o la tauleta), però el docent ha de saber que la
 * còpia a Google Drive espera, sobretot si després canviarà d'ordinador.
 * Abans no es deia enlloc fins que la còpia fallava (i al mòbil, el botó
 * d'estat és dins el menú lateral).
 */

import React, { useEffect, useRef, useState } from 'react';
import { CloudOff, CheckCircle } from '../icons/Icons';
import { useOnlineStatus } from '../common/useOnlineStatus';

interface OfflineBannerProps {
  /** La classe que es veu fa còpia a Drive (el text canvia: no hi ha res a esperar en mode local). */
  syncsToDrive: boolean;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({ syncsToDrive }) => {
  const online = useOnlineStatus();
  const wasOffline = useRef(false);
  const [backOnline, setBackOnline] = useState(false);

  useEffect(() => {
    if (!online) { wasOffline.current = true; setBackOnline(false); return; }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    setBackOnline(true);
    const t = setTimeout(() => setBackOnline(false), 4000);
    return () => clearTimeout(t);
  }, [online]);

  if (online && !backOnline) return null;

  if (online) {
    return (
      <div role="status" data-testid="online-again" className="flex items-center gap-2 px-4 py-1.5 bg-sky-50 border-b border-sky-200 text-sky-900 text-xs print:hidden">
        <CheckCircle className="w-4 h-4 text-sky-600 shrink-0" />
        <span>{syncsToDrive ? 'Torna a haver-hi connexió: els canvis es copien a Google Drive.' : 'Torna a haver-hi connexió.'}</span>
      </div>
    );
  }

  return (
    <div role="status" data-testid="offline-banner" className="flex items-center gap-2 px-4 py-1.5 bg-slate-100 border-b border-slate-300 text-slate-800 text-xs print:hidden">
      <CloudOff className="w-4 h-4 text-slate-600 shrink-0" />
      <span>
        <strong>Sense connexió.</strong>{' '}
        {syncsToDrive
          ? 'Podeu continuar posant notes: es desen en aquest dispositiu i es copiaran a Google Drive quan torni la connexió.'
          : 'Podeu continuar treballant: tot es desa en aquest dispositiu.'}
      </span>
    </div>
  );
};
