import React, { useState } from 'react';
import { Award, Clock, LogIn, Sparkles } from 'lucide-react';
import { formatOneInN } from '../lib/rules';
import type { PlayerCall } from '../types/prophet';
import type { AppView } from './Header';
import { formatCountdown } from './SectorMeta';

interface CallsViewProps {
  calls: PlayerCall[];
  nowMs: number;
  isGuest?: boolean;
  onGoogleSignIn?: () => void;
  onNavigate: (view: AppView) => void;
}

export const CallsView: React.FC<CallsViewProps> = ({
  calls,
  nowMs,
  isGuest = false,
  onGoogleSignIn,
  onNavigate,
}) => {
  const [tab, setTab] = useState<'open' | 'settled'>('open');

  const openCalls = calls.filter((c) => c.status === 'open');
  const settledCalls = calls.filter((c) => c.status !== 'open');
  const shown = tab === 'open' ? openCalls : settledCalls;

  return (
    <div className="space-y-6">
      {isGuest && (
        <div className="prophet-card border-[var(--brand)]/35 bg-[var(--brand-soft)]/55 p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm font-semibold text-[var(--ink)]">
            Daily picks (under 24 hours) are saved in this browser. Sign in with Google to make multi-day picks and sync your account across devices.
          </p>
          {onGoogleSignIn && (
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="btn-chunky inline-flex items-center gap-1.5 rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Sign in with Google
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
            My calls
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Track your open countdowns and settled results.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Calls filter"
          className="inline-flex rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] p-1 self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'open'}
            onClick={() => setTab('open')}
            className={`rounded-xl px-4 py-2 text-sm font-bold cursor-pointer whitespace-nowrap ${
              tab === 'open'
                ? 'bg-[var(--brand)] text-white'
                : 'text-[var(--muted)] hover:text-[var(--brand)]'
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
              tab === 'settled'
                ? 'bg-[var(--brand)] text-white'
                : 'text-[var(--muted)] hover:text-[var(--brand)]'
            }`}
          >
            Settled ({settledCalls.length})
          </button>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="prophet-card p-10 text-center">
          <p className="font-display text-lg font-bold text-[var(--ink)]">
            {tab === 'open' ? 'No open calls right now' : 'No settled calls yet'}
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {tab === 'open'
              ? 'Head to the Board and make your first call!'
              : 'Once your open calls finish, results appear here with your Win Tier and points.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('board')}
            className="btn-chunky mt-4 rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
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
                    <span className="text-[var(--brand)]">
                      {call.sector}
                      {call.sub ? ` · ${call.sub}` : ''}
                    </span>

                    {call.status === 'open' ? (
                      <span className="inline-flex items-center gap-1 text-[var(--muted)] tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                        {countdown.label}
                      </span>
                    ) : isWin ? (
                      <span className="rounded-lg bg-[var(--yes-soft)] px-2.5 py-0.5 text-[var(--yes)]">
                        Called it! · {call.winTier}
                      </span>
                    ) : isLoss ? (
                      <span className="rounded-lg bg-[var(--no-soft)] px-2.5 py-0.5 text-[var(--no)]">
                        Missed
                      </span>
                    ) : (
                      <span className="rounded-lg bg-[var(--bg)] px-2.5 py-0.5 text-[var(--muted)]">
                        Void · 0 pts
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 font-display text-lg font-bold text-[var(--ink)]">
                    {call.questionText}
                  </h3>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-xs font-bold tabular-nums">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-xl px-2.5 py-1 text-white ${
                        call.side === 'yes' ? 'bg-[var(--yes)]' : 'bg-[var(--no)]'
                      }`}
                    >
                      {call.side === 'yes' ? 'Yes' : 'No'} · {formatOneInN(call.oneInN)}
                    </span>

                    {call.trueProphet && (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--gold)] px-2.5 py-1 text-[var(--ink)] font-extrabold">
                        <Award className="h-3.5 w-3.5" aria-hidden="true" />
                        True Prophet
                      </span>
                    )}

                    {call.sealed && !call.trueProphet && (
                      <span className="inline-flex items-center gap-1 rounded-xl border border-[var(--gold)]/60 bg-[var(--gold-soft)] px-2.5 py-1 text-[#7D5200]">
                        <Sparkles className="h-3 w-3 text-[var(--gold)]" aria-hidden="true" />
                        Sealed
                      </span>
                    )}

                    {call.loneProphet && (
                      <span className="rounded-xl bg-[var(--brand-soft)] px-2.5 py-1 text-[var(--brand)]">
                        Lone Prophet
                      </span>
                    )}
                  </div>

                  <div>
                    {call.status === 'open' ? (
                      <span className="text-[var(--muted)]">
                        Right: +{call.worth.toLocaleString()} · Wrong: −100
                      </span>
                    ) : isVoid ? (
                      <span className="text-[var(--muted)]">0 pts</span>
                    ) : (
                      <span
                        className={`text-sm font-extrabold ${
                          isWin ? 'text-[var(--yes)]' : 'text-[var(--no)]'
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
