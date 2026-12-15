import React, { useState } from 'react';
import { Award, Clock, Sparkles } from 'lucide-react';
import { formatOneInN } from '../lib/rules';
import type { PlayerCall } from '../types/prophet';
import type { AppView } from './Header';
import { formatCountdown } from './SectorMeta';

interface CallsViewProps {
  calls: PlayerCall[];
  nowMs: number;
  onNavigate: (view: AppView) => void;
}

export const CallsView: React.FC<CallsViewProps> = ({ calls, nowMs, onNavigate }) => {
  const [tab, setTab] = useState<'open' | 'settled'>('open');

  const openCalls = calls.filter((c) => c.status === 'open');
  const settledCalls = calls.filter((c) => c.status !== 'open');
  const shown = tab === 'open' ? openCalls : settledCalls;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0C2538]">
            My calls
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track your open countdowns and settled results.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Calls filter"
          className="inline-flex rounded-2xl border-2 border-[#CBE4F6] bg-white p-1 self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'open'}
            onClick={() => setTab('open')}
            className={`rounded-xl px-4 py-2 text-sm font-bold cursor-pointer whitespace-nowrap ${
              tab === 'open' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:text-[#0284C7]'
            }`}
          >
            Open ({openCalls.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'settled'}
            onClick={() => setTab('settled')}
            className={`rounded-xl px-4 py-2 text-sm font-bold cursor-pointer whitespace-nowrap ${
              tab === 'settled' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:text-[#0284C7]'
            }`}
          >
            Settled ({settledCalls.length})
          </button>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="prophet-card p-10 text-center">
          <p className="font-display text-lg font-bold text-[#0C2538]">
            {tab === 'open' ? 'No open calls right now' : 'No settled calls yet'}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {tab === 'open'
              ? 'Head to the Board and make your first call!'
              : 'Once your open calls finish, results appear here with your Win Tier and points.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('board')}
            className="btn-chunky mt-4 rounded-2xl border-b-[#059669] bg-[#10B981] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            Browse questions
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {shown.map((call) => {
            const countdown = formatCountdown(call.ends, nowMs);
            const isWin = call.status === 'won';
            const isLoss = call.status === 'lost';
            const isVoid = call.status === 'void';

            return (
              <article
                key={call.questionId}
                className={`${
                  call.sealed ? 'prophet-card-sealed' : 'prophet-card'
                } ${call.status !== 'open' ? 'animate-result-flip' : ''} p-5 flex flex-col justify-between`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                    <span className="text-[#0284C7]">
                      {call.sector}
                      {call.sub ? ` · ${call.sub}` : ''}
                    </span>

                    {call.status === 'open' ? (
                      <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-[#0284C7]" aria-hidden="true" />
                        {countdown.label}
                      </span>
                    ) : isWin ? (
                      <span className="rounded-lg bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
                        Called it! · {call.winTier}
                      </span>
                    ) : isLoss ? (
                      <span className="rounded-lg bg-rose-100 px-2.5 py-0.5 text-rose-700">
                        Missed
                      </span>
                    ) : (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-slate-600">
                        Void · 0 pts
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 font-display text-lg font-bold text-[#0C2538]">
                    {call.questionText}
                  </h3>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-sky-100 pt-3 text-xs font-bold tabular-nums">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-xl px-2.5 py-1 text-white ${
                        call.side === 'yes' ? 'bg-[#10B981]' : 'bg-[#F43F5E]'
                      }`}
                    >
                      {call.side === 'yes' ? 'Yes' : 'No'} · {formatOneInN(call.oneInN)}
                    </span>

                    {call.trueProphet && (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1 text-white">
                        <Award className="h-3.5 w-3.5" aria-hidden="true" />
                        True Prophet
                      </span>
                    )}

                    {call.sealed && !call.trueProphet && (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-2.5 py-1 text-amber-800">
                        <Sparkles className="h-3 w-3 text-amber-500" aria-hidden="true" />
                        Sealed
                      </span>
                    )}

                    {call.loneProphet && (
                      <span className="rounded-xl bg-indigo-100 px-2.5 py-1 text-indigo-800">
                        Lone Prophet
                      </span>
                    )}
                  </div>

                  <div>
                    {call.status === 'open' ? (
                      <span className="text-slate-600">
                        Right: +{call.worth.toLocaleString()} · Wrong: −100
                      </span>
                    ) : isVoid ? (
                      <span className="text-slate-500">0 pts</span>
                    ) : (
                      <span
                        className={`text-sm font-extrabold ${
                          isWin ? 'text-[#059669]' : 'text-[#E11D48]'
                        }`}
                      >
                        {(call.pointsDelta ?? 0) >= 0 ? '+' : ''}
                        {(call.pointsDelta ?? 0).toLocaleString()} pts
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
