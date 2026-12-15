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
        <Shield className="mx-auto h-10 w-10 text-[#0284C7]" aria-hidden="true" />
        <h1 className="mt-3 font-display text-2xl font-bold text-[#0C2538]">House (Admin only)</h1>
        <p className="mt-2 text-sm text-slate-600">
          This page is restricted to the Prophet admin account. Sign in with your verified admin Google account to manage questions, outcomes, and leagues.
        </p>
        <button
          type="button"
          onClick={() => void onGoogleSignIn()}
          className="btn-chunky mt-5 rounded-2xl border-b-[#0369A1] bg-[#0284C7] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
        >
          Sign in with Google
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
            <p className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">
              House · Admin console (noindex)
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#0C2538]">
              Prophet Operations
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Last refresh: {health?.lastRefreshAt ? new Date(health.lastRefreshAt).toLocaleString() : '—'} ·
              Last settle: {health?.lastSettleAt ? new Date(health.lastSettleAt).toLocaleString() : '—'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={Boolean(busyMsg)}
              onClick={() => void runAction('Refreshing questions...', onRefreshQuestions)}
              className="btn-chunky inline-flex items-center gap-1.5 rounded-2xl border-b-[#0369A1] bg-[#0284C7] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh questions
            </button>
            <button
              type="button"
              disabled={Boolean(busyMsg)}
              onClick={() => void runAction('Running settle sweep...', onSettleSweep)}
              className="btn-chunky rounded-2xl border-b-[#059669] bg-[#10B981] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              Run settle sweep
            </button>
            <button
              type="button"
              disabled={Boolean(busyMsg)}
              onClick={() => void runAction('Rolling weekly leagues...', onWeeklyRollover)}
              className="btn-chunky inline-flex items-center gap-1.5 rounded-2xl border-b-amber-700 bg-[#F59E0B] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Weekly league rollover
            </button>
          </div>
        </div>

        {(busyMsg || error) && (
          <p className={`mt-3 text-xs font-bold ${error ? 'text-rose-600' : 'text-[#0284C7]'}`}>
            {error || busyMsg}
          </p>
        )}

        {/* Question Health per Sector */}
        {health && (
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {SECTORS.map((s) => (
              <div
                key={s}
                className="rounded-2xl border border-[#CBE4F6] bg-[#F7FCFF] p-3 text-center"
              >
                <p className="text-xs font-bold text-[#0C2538]">{s}</p>
                <p className="mt-1 font-display text-lg font-bold text-[#0284C7] tabular-nums">
                  {health.bySector[s]?.total ?? 0}
                </p>
                <p className="text-[10px] text-slate-500">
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
          <h2 className="font-display text-lg font-bold text-[#0C2538]">
            Questions ({health.questions.length}) — Settle / Override / Hide
          </h2>
          <div className="mt-4 space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {health.questions.map((q) => (
              <div
                key={q.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#CBE4F6] bg-white px-4 py-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-[#0C2538] truncate">{q.text}</p>
                  <p className="text-slate-500 tabular-nums">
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
                    {q.hidden ? ' · HIDDEN' : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void runAction('Settling YES...', () => onSetOutcome(q.id, 'yes'))}
                    className="rounded-xl bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800 hover:bg-emerald-200 cursor-pointer"
                  >
                    Set Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => void runAction('Settling NO...', () => onSetOutcome(q.id, 'no'))}
                    className="rounded-xl bg-rose-100 px-2.5 py-1 font-bold text-rose-800 hover:bg-rose-200 cursor-pointer"
                  >
                    Set No
                  </button>
                  <button
                    type="button"
                    onClick={() => void runAction('Voiding...', () => onSetOutcome(q.id, 'void'))}
                    className="rounded-xl bg-slate-100 px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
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
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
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
          <h2 className="font-display text-lg font-bold text-[#0C2538]">
            Players ({health.players.length})
          </h2>
          <div className="mt-4 space-y-2.5">
            {health.players.map((p) => (
              <div
                key={p.uid}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#CBE4F6] px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-bold text-[#0C2538]">
                    {p.displayName} · <span className="text-[#0284C7]">{p.league}</span>
                    {p.hiddenFromLeagues ? ' · Hidden from leagues' : ''}
                  </p>
                  <p className="text-slate-500 tabular-nums">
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
                    className="rounded-xl border border-[#CBE4F6] px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = (renameDrafts[p.uid] ?? '').trim();
                      if (next) {
                        void runAction('Renaming...', () => onRenamePlayer(p.uid, next));
                      }
                    }}
                    className="rounded-xl bg-sky-100 px-2.5 py-1 font-bold text-sky-800 cursor-pointer"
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
                    className="rounded-xl border border-slate-200 px-2.5 py-1 font-bold text-slate-700 cursor-pointer"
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
        <div className="prophet-card p-6 text-center text-sm text-slate-500">
          Loading House health...
        </div>
      )}
    </div>
  );
};
