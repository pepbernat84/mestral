/**
 * src/components/grading/FinalScoreExplanationModal.tsx
 *
 * «D'on surt aquesta nota?»: en clicar la nota final d'un alumne, es mostra el
 * càlcul pas a pas (GroupScorer.explain): cada activitat amb la nota i el pes,
 * les categories amb el seu percentatge o la mitjana de les àrees. Abans només
 * hi havia un títol en passar-hi el ratolí (i al mòbil, res).
 */

import React from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { formatNota } from '../../services/calculations/format';
import type { ExplainedActivity, ExplainedStatus, FinalScore, ScoreExplanation } from '../../services/calculations/group-scoring';

interface FinalScoreExplanationModalProps {
  studentName: string;
  explanation: ScoreExplanation;
  /** Nivell i color d'una nota amb els llindars del grup. */
  tone: (score: number) => FinalScore;
  areaLabel: (area: string) => string;
  /** Trimestre o «tot el curs», per al subtítol. */
  scopeLabel: string;
  onClose: () => void;
}

const STATUS_TEXT: Record<ExplainedStatus, string> = {
  counts: '',
  np: 'NP: compta com un 0',
  exempt: 'Exempt: no compta',
  ungraded: 'Sense nota: no compta',
  'zero-weight': 'Pes 0: no compta',
  uncategorized: 'Sense categoria: no compta',
  'not-assigned': 'No la fa: no compta',
};

const counts = (r: ExplainedActivity) => r.status === 'counts' || r.status === 'np';
const fmtWeight = (w: number) => formatNota(w, 2).replace(/,00$/, '');

const ScoreChip: React.FC<{ score: number | null; tone: (s: number) => FinalScore; big?: boolean }> = ({ score, tone, big }) => {
  if (score === null) return <span className="text-xs text-slate-500">sense notes</span>;
  const t = tone(score);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`${big ? 'text-lg' : 'text-sm'} font-bold text-navy-900 tabular-nums`}>{formatNota(score, 2)}</span>
      {t.levelCode && <span className={`px-1.5 py-0.5 rounded text-xs font-bold border ${t.color}`}>{t.levelCode}</span>}
    </span>
  );
};

const ActivityTable: React.FC<{ rows: ExplainedActivity[]; showTotal?: boolean }> = ({ rows, showTotal = true }) => {
  if (rows.length === 0) return <p className="text-xs text-slate-500 px-1 py-1">Cap activitat.</p>;
  const used = rows.filter(counts);
  const totalWeight = used.reduce((s, r) => s + r.weight, 0);
  const sum = used.reduce((s, r) => s + (r.score ?? 0) * r.weight, 0);
  return (
    <table className="w-full text-xs">
      {rows.some(r => r.level) && (
        <caption className="caption-bottom pt-1.5 text-left text-xs text-slate-600">
          Els nivells compten amb el seu valor numèric per fer la mitjana (el dels nivells de la classe).
        </caption>
      )}
      <thead>
        <tr className="text-left text-xs uppercase tracking-wider text-slate-500">
          <th className="font-semibold py-1 pr-2">Activitat</th>
          <th className="font-semibold py-1 px-2 text-right">Nota</th>
          <th className="font-semibold py-1 pl-2 text-right">Pes</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map(r => (
          <tr key={r.activity.id} className={counts(r) ? '' : 'text-slate-500'}>
            <td className="py-1.5 pr-2">
              <span className="tabular-nums text-xs text-slate-500 mr-1.5">{r.code}</span>
              <span className={counts(r) ? 'text-slate-800 font-medium' : ''}>{r.activity.title}</span>
              {STATUS_TEXT[r.status] && <span className="block text-xs text-slate-500">{STATUS_TEXT[r.status]}</span>}
            </td>
            <td className="py-1.5 px-2 text-right tabular-nums font-semibold">
              {r.status === 'exempt' ? 'Exempt' : r.status === 'np' ? 'NP (0)' : r.score === null ? '—' : r.level ? `${r.level} = ${formatNota(r.score, 2)}` : formatNota(r.score, 2)}
            </td>
            <td className="py-1.5 pl-2 text-right tabular-nums">{fmtWeight(r.weight)}</td>
          </tr>
        ))}
      </tbody>
      {showTotal && used.length > 0 && totalWeight > 0 && (
        <tfoot>
          <tr className="border-t border-slate-200 text-slate-600">
            <td colSpan={3} className="pt-1.5 text-xs">
              Mitjana ponderada: {formatNota(sum, 2)} ÷ {fmtWeight(totalWeight)} (suma de pesos) = <strong className="text-slate-800">{formatNota(sum / totalWeight, 2)}</strong>
            </td>
          </tr>
        </tfoot>
      )}
    </table>
  );
};

const ExplanationBody: React.FC<{ e: ScoreExplanation; tone: (s: number) => FinalScore; areaLabel: (a: string) => string; nested?: boolean }> = ({ e, tone, areaLabel, nested }) => {
  if (e.kind === 'weighted') {
    return (
      <div className="space-y-2">
        {!nested && <p className="text-xs text-slate-600">Mitjana ponderada de les activitats: cada nota compta tantes vegades com el seu pes.</p>}
        <ActivityTable rows={e.activities} />
      </div>
    );
  }
  if (e.kind === 'categories') {
    const present = e.categories.filter(c => c.score !== null);
    return (
      <div className="space-y-3">
        {!nested && <p className="text-xs text-slate-600">Nota per categories: cada categoria fa la mitjana de les seves activitats i compta el seu percentatge.</p>}
        {e.categories.map(c => (
          <div key={c.category.id} className="rounded-xl border border-slate-200 p-2.5">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-bold text-slate-800">
                {c.category.name} <span className="font-semibold text-slate-500">· {c.category.percent} %</span>
                {c.score !== null && Math.abs(c.effectivePercent - c.category.percent) > 0.05 && (
                  <span className="font-normal text-slate-500"> (ara pesa un {formatNota(c.effectivePercent, 1)} %)</span>
                )}
              </span>
              <ScoreChip score={c.score} tone={tone} />
            </div>
            <ActivityTable rows={c.activities} showTotal={false} />
          </div>
        ))}
        {e.categories.some(c => c.score === null) && e.score !== null && (
          <p className="text-xs text-slate-600">Les categories encara sense notes no compten: el seu percentatge es reparteix entre la resta.</p>
        )}
        {e.uncategorized.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-2.5">
            <p className="text-xs font-bold text-amber-800 mb-1">Sense categoria (no compten)</p>
            <ActivityTable rows={e.uncategorized} showTotal={false} />
          </div>
        )}
        {present.length > 0 && e.score !== null && (
          <p className="text-xs text-slate-600">
            {present.map(c => `${formatNota(c.score as number, 2)} × ${formatNota(c.effectivePercent, 1)} %`).join(' + ')} = <strong className="text-slate-800">{formatNota(e.score, 2)}</strong>
          </p>
        )}
      </div>
    );
  }
  if (e.kind === 'received') {
    const when = new Date(e.receivedAt);
    return (
      <div className="space-y-2" data-testid="explanation-received">
        <p className="text-xs text-slate-600">
          La nota {nested ? 'd\'aquesta àrea' : `de ${areaLabel(e.area)}`} l'ha enviada <strong className="text-slate-800">{e.teacherName || 'l\'especialista'}</strong>
          {' '}({e.sourceGroupName}, {({ ALL: 'tot el curs', T1: '1r trimestre', T2: '2n trimestre', T3: '3r trimestre' } as Record<string, string>)[e.term] ?? e.term})
          {isNaN(when.getTime()) ? '' : `, rebuda el ${when.toLocaleDateString('ca-ES')}`}. No es fa la mitjana de les activitats d'aquesta classe.
        </p>
        <div className="flex items-center gap-2 text-xs"><span className="text-slate-500">Nota:</span> <ScoreChip score={e.score} tone={tone} /></div>
      </div>
    );
  }
  if (e.kind === 'formula') {
    return (
      <div className="space-y-2" data-testid="explanation-area-formula">
        <p className="text-xs text-slate-600">
          La nota {nested ? 'd\'aquesta àrea' : `de ${areaLabel(e.area)}`} és la de la nota combinada <strong className="text-slate-800">{e.code} · {e.activity.title}</strong>, marcada com a nota de l'àrea: no es fa la mitjana de les activitats.
        </p>
        <div className="rounded-xl border border-slate-200 p-2.5 text-xs space-y-1">
          <div><span className="text-slate-500">Fórmula:</span> <span className="font-semibold text-slate-800">{e.formula.replace(/(\d)\.(\d)/g, '$1,$2')}</span></div>
          {e.breakdown && <div className="text-slate-600">{e.breakdown}</div>}
          <div className="flex items-center gap-2"><span className="text-slate-500">Resultat:</span> <ScoreChip score={e.score} tone={tone} /></div>
        </div>
      </div>
    );
  }
  const scored = e.areas.filter(a => a.score !== null);
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-600">Mitjana de la nota de cada àrea (totes pesen igual). Toca una àrea per veure'n el detall.</p>
      {e.areas.map(a => (
        <details key={a.area} className="rounded-xl border border-slate-200 group">
          <summary className="flex items-center justify-between gap-2 p-2.5 cursor-pointer list-none">
            <span className="text-xs font-bold text-slate-800">{areaLabel(a.area)}</span>
            <ScoreChip score={a.score} tone={tone} />
          </summary>
          <div className="px-2.5 pb-2.5">
            <ExplanationBody e={a.detail} tone={tone} areaLabel={areaLabel} nested />
          </div>
        </details>
      ))}
      {scored.length > 0 && e.score !== null && (
        <p className="text-xs text-slate-600">
          ({scored.map(a => formatNota(a.score as number, 2)).join(' + ')}) ÷ {scored.length} = <strong className="text-slate-800">{formatNota(e.score, 2)}</strong>
        </p>
      )}
    </div>
  );
};

export const FinalScoreExplanationModal: React.FC<FinalScoreExplanationModalProps> = ({ studentName, explanation, tone, areaLabel, scopeLabel, onClose }) => (
  <ModalOverlay onClose={onClose} closeOnBackdrop className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
    <div data-testid="final-explanation" className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[88vh] flex flex-col overflow-hidden border border-slate-200 text-slate-800">
      <ModalHeader title="D'on surt la nota?" subtitle={<>{studentName} · {scopeLabel}</>} onClose={onClose} />
      <div className="px-5 py-4 overflow-y-auto">
        <ExplanationBody e={explanation} tone={tone} areaLabel={areaLabel} />
      </div>
    </div>
  </ModalOverlay>
);
