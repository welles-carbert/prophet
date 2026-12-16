import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, RefreshCw, Shield, Trophy } from 'lucide-react';
import { SECTORS } from '../lib/rules';
import type { HouseHealthData, PlayerProfile } from '../types/prophet';

interface HouseViewProps {
  profile: PlayerProfile;
  health: HouseHealthData | null;
  loading: boolean;
  error: string | null;
  onLoadHealth: () => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onRefreshQuestions: () => Promise<void>;
  onSettleSweep: () => Promise<void>;
  onSetOutcome: (questionId: string, outcome: 'yes' | 'no' | 'void') => Promise<void>;
  onToggleQuestionHidden: (questionId: string, hidden: boolean) => Promise<void>;
  onTogglePlayerHidden: (uid: string, hidden: boolean) => Promise<void>;
  onRenamePlayer: (uid: string, name: string) => Promise<void>;
  onWeeklyRollover: () => Promise<void>;
}

export const HouseView: React.FC<HouseViewProps> = ({
  profile,
  health,
  loading,
  error,
  onLoadHealth,
  onGoogleSignIn,
  onRefreshQuestions,
  onSettleSweep,
  onSetOutcome,
  onToggleQuestionHidden,
  onTogglePlayerHidden,
  onRenamePlayer,
  onWeeklyRollover,
}) => {
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [renameDrafts, setRenameDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (profile.isAdmin) {
      void onLoadHealth();
    }
  }, [profile.isAdmin, onLoadHealth]);

  if (!profile.isAdmin) {
    return (
      <div className="prophet-card p-8 text-center max-w-lg mx-auto">
        <Shield className="mx-auto h-10 w-10 text-[var(--brand)]" aria-hidden="true" />
        <h1 className="mt-3 font-display text-2xl font-bold text-[var(--ink)]">House (Admin only)</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          This page is restricted to UIDs listed in the server admin allowlist. Sign in with an authorized account to manage questions, outcomes, and leagues.
        </p>
        <button
          type="button"
          onClick={() => void onGoogleSignIn()}
          className="btn-chunky mt-5 rounded-2xl border-b-[#432BB0] bg-[var(--brand)] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
        >
          Switch account
        </button>
      </div>
    );
  }

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusyMsg(label);
    try {
      await fn();
    } finally {
      setBusyMsg(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="prophet-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand)]">
              House · Admin console (noindex)
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[var(--ink)]">
              Prophet Operations
            </h1>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Last refresh: {health?.lastRefreshAt ? new Date(health.lastRefreshAt).toLocaleString() : '—'} ·
              Last settle: {health?.lastSettleAt ? new Date(health.lastSettleAt).toLocaleString() : '—'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={Boolean(busyMsg)}
              onClick={() => void runAction('Refreshing questions...', onRefreshQuestions)}
              className="btn-chunky inline-flex items-center gap-1.5 rounded-2xl border-b-[#432BB0] bg-[var(--brand)] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh questions
            </button>
            <button
              type="button"
              disabled={Boolean(busyMsg)}
              onClick={() => void runAction('Running settle sweep...', onSettleSweep)}
              className="btn-chunky rounded-2xl border-b-[#075C4E] bg-[var(--yes)] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              Run settle sweep
            </button>
            <button
              type="button"
              disabled={Boolean(busyMsg)}
              onClick={() => void runAction('Rolling weekly leagues...', onWeeklyRollover)}
              className="btn-chunky inline-flex items-center gap-1.5 rounded-2xl border-b-[#B57B0A] bg-[var(--gold)] px-4 py-2 text-xs font-bold text-[var(--ink)] cursor-pointer disabled:opacity-50"
            >
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Weekly league rollover
            </button>
          </div>
        </div>

        {(busyMsg || error) && (
          <p className={`mt-3 text-xs font-bold ${error ? 'text-[var(--no)]' : 'text-[var(--brand)]'}`}>
            {error || busyMsg}
          </p>
        )}

        {/* Question Health per Sector */}
        {health && (
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {SECTORS.map((s) => (
              <div
                key={s}
                className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3 text-center"
              >
                <p className="text-xs font-bold text-[var(--ink)]">{s}</p>
                <p className="mt-1 font-display text-lg font-bold text-[var(--brand)] tabular-nums">
                  {health.bySector[s]?.total ?? 0}
                </p>
                <p className="text-[10px] text-[var(--muted)]">
                  Today {health.bySector[s]?.today ?? 0} · Wk {health.bySector[s]?.week ?? 0}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Manage Questions */}
      {health && (
        <section className="prophet-card p-6">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">
            Questions ({health.questions.length}) — Settle / Override / Hide
          </h2>
          <div className="mt-4 space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {health.questions.map((q) => (
              <div
                key={q.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-[var(--ink)] truncate">{q.text}</p>
                  <p className="text-[var(--muted)] tabular-nums">
                    {q.sector} · {q.when} · Calls: {q.calls_yes}Y / {q.calls_no}N · Status:{' '}
                    <strong>
                      {q.outcome === null
                        ? 'Open'
                        : q.outcome === true
                          ? 'YES'
                          : q.outcome === false
                            ? 'NO'
                            : 'VOID'}
                    </strong>
                    {q.sample ? ' · SAMPLE' : ''}
                    {q.hidden ? ' · HIDDEN' : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void runAction('Settling YES...', () => onSetOutcome(q.id, 'yes'))}
                    className="rounded-xl bg-[var(--yes-soft)] px-2.5 py-1 font-bold text-[var(--yes)] hover:bg-[var(--yes)] hover:text-white cursor-pointer"
                  >
                    Set Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => void runAction('Settling NO...', () => onSetOutcome(q.id, 'no'))}
                    className="rounded-xl bg-[var(--no-soft)] px-2.5 py-1 font-bold text-[var(--no)] hover:bg-[var(--no)] hover:text-white cursor-pointer"
                  >
                    Set No
                  </button>
                  <button
                    type="button"
                    onClick={() => void runAction('Voiding...', () => onSetOutcome(q.id, 'void'))}
                    className="rounded-xl bg-[var(--bg)] border border-[var(--line)] px-2.5 py-1 font-bold text-[var(--ink)] hover:bg-[var(--line)] cursor-pointer"
                  >
                    Void
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction('Updating visibility...', () =>
                        onToggleQuestionHidden(q.id, !q.hidden),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] px-2.5 py-1 font-bold text-[var(--muted)] hover:bg-[var(--bg)] cursor-pointer"
                  >
                    {q.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {q.hidden ? 'Show' : 'Hide'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Player Moderation */}
      {health && (
        <section className="prophet-card p-6">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">
            Players ({health.players.length})
          </h2>
          <div className="mt-4 space-y-2.5">
            {health.players.map((p) => (
              <div
                key={p.uid}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--line)] px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-bold text-[var(--ink)]">
                    {p.displayName} · <span className="text-[var(--brand)]">{p.league}</span>
                    {p.hiddenFromLeagues ? ' · Hidden from leagues' : ''}
                  </p>
                  <p className="text-[var(--muted)] tabular-nums">
                    {p.weeklyPoints} pts this week · {p.totalCalls} total calls
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="New display name"
                    value={renameDrafts[p.uid] ?? ''}
                    onChange={(e) =>
                      setRenameDrafts((prev) => ({ ...prev, [p.uid]: e.target.value }))
                    }
                    className="rounded-xl border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = (renameDrafts[p.uid] ?? '').trim();
                      if (next) {
                        void runAction('Renaming...', () => onRenamePlayer(p.uid, next));
                      }
                    }}
                    className="rounded-xl bg-[var(--brand-soft)] px-2.5 py-1 font-bold text-[var(--brand)] cursor-pointer"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction('Updating league visibility...', () =>
                        onTogglePlayerHidden(p.uid, !p.hiddenFromLeagues),
                      )
                    }
                    className="rounded-xl border border-[var(--line)] px-2.5 py-1 font-bold text-[var(--ink)] cursor-pointer"
                  >
                    {p.hiddenFromLeagues ? 'Restore to leagues' : 'Hide from leagues'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {loading && !health && (
        <div className="prophet-card p-6 text-center text-sm text-[var(--muted)]">
          Loading House health...
        </div>
      )}
    </div>
  );
};
