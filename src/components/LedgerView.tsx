import React, { useMemo, useState } from 'react';
import { Award, Check, Copy, Share2, Sparkles, Trophy, User } from 'lucide-react';
import {
  buildLedgerShareText,
  formatOneInN,
  LEAGUE_THEMES,
  SECTORS,
} from '../lib/rules';
import type {
  LedgerEntry,
  PlayerProfile,
  PublicLedgerResponse,
  Sector,
} from '../types/prophet';
import { AdSpot } from './AdSpot';

interface LedgerViewProps {
  profile: PlayerProfile | null;
  entries: LedgerEntry[];
  publicLedgerUsername: string | null;
  publicLedgerData: PublicLedgerResponse | null;
  publicLedgerError: string | null;
  onExitPublicView: () => void;
}

type LedgerSort = 'newest' | 'rarest' | 'crowd';

export const LedgerView: React.FC<LedgerViewProps> = ({
  profile,
  entries,
  publicLedgerUsername,
  publicLedgerData,
  publicLedgerError,
  onExitPublicView,
}) => {
  const [sectorFilter, setSectorFilter] = useState<Sector | 'All'>('All');
  const [monthFilter, setMonthFilter] = useState<string>('All');
  const [longShotsOnly, setLongShotsOnly] = useState(false);
  const [sortBy, setSortBy] = useState<LedgerSort>('newest');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isPublicMode = Boolean(publicLedgerUsername);
  const activeEntries = isPublicMode ? (publicLedgerData?.entries ?? []) : entries;
  const activeName = isPublicMode
    ? (publicLedgerData?.displayName ?? publicLedgerUsername ?? 'Prophet')
    : (profile?.displayName ?? 'Prophet');
  const activeCorrect = isPublicMode
    ? (publicLedgerData?.correctCount ?? 0)
    : (profile?.correctCalls ?? 0);
  const activeSettled = isPublicMode
    ? (publicLedgerData?.settledCount ?? 0)
    : (profile?.settledCalls ?? 0);
  const accuracyPct =
    activeSettled > 0 ? Math.round((activeCorrect / activeSettled) * 100) : null;

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const e of activeEntries) {
      const d = new Date(e.date);
      if (Number.isFinite(d.getTime())) {
        set.add(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
      }
    }
    return Array.from(set).sort().reverse();
  }, [activeEntries]);

  const filtered = useMemo(() => {
    const list = activeEntries.filter((e) => {
      if (sectorFilter !== 'All' && e.sector !== sectorFilter) return false;
      if (longShotsOnly && e.oneInN < 10) return false;
      if (monthFilter !== 'All') {
        const d = new Date(e.date);
        const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
        if (ym !== monthFilter) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (a.trueProphet !== b.trueProphet) return a.trueProphet ? -1 : 1;
      if (sortBy === 'rarest') return b.oneInN - a.oneInN;
      if (sortBy === 'crowd') {
        const aPct = a.agreePct ?? 100;
        const bPct = b.agreePct ?? 100;
        return aPct - bPct;
      }
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
  }, [activeEntries, sectorFilter, monthFilter, longShotsOnly, sortBy]);

  const handleShare = async (entry: LedgerEntry) => {
    const shareText = buildLedgerShareText({
      text: entry.text,
      oneInN: entry.oneInN,
      agreePct: entry.agreePct,
      dateIso: entry.date,
      displayName: activeName,
      siteUrl: typeof window !== 'undefined' ? window.location.origin : 'https://prophet.app',
    });

    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedId(entry.questionId);
      setTimeout(() => setCopiedId((curr) => (curr === entry.questionId ? null : curr)), 2200);
    } catch {
      setCopiedId(entry.questionId);
    }
  };

  if (isPublicMode && publicLedgerError) {
    return (
      <div className="prophet-card p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-[var(--ink)]">
          Correct Ledger unavailable
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">{publicLedgerError}</p>
        <button
          type="button"
          onClick={onExitPublicView}
          className="btn-chunky mt-5 rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
        >
          Back to my Correct Ledger
        </button>
      </div>
    );
  }

  const publicLeagueTheme = publicLedgerData ? LEAGUE_THEMES[publicLedgerData.league] : null;

  return (
    <div className="space-y-6">
      {/* Public Ledger Banner */}
      {isPublicMode && publicLedgerData && publicLeagueTheme && (
        <div className="prophet-card flex flex-wrap items-center justify-between gap-4 border-[var(--brand)] bg-[var(--brand-soft)]/50 p-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--brand)] text-white">
              <User className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                  {publicLedgerData.displayName}’s Ledger
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-0.5 text-xs font-bold text-white ${publicLeagueTheme.badgeBg}`}
                >
                  <Trophy className="h-3 w-3" aria-hidden="true" />
                  {publicLedgerData.league}
                </span>
                {publicLedgerData.trueProphetCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-xl border border-[var(--gold)] bg-[var(--gold-soft)] px-2.5 py-0.5 text-xs font-bold text-[#7D5200]">
                    <Award className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
                    {publicLedgerData.trueProphetCount} True Prophet
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                Public Correct Ledger · Display name only
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitPublicView}
            className="btn-chunky rounded-2xl border-2 border-[var(--line)] border-b-[#CFC7E3] bg-[var(--surface)] px-4 py-2 text-xs font-bold text-[var(--ink)] hover:bg-[var(--bg)] cursor-pointer"
          >
            View my Ledger
          </button>
        </div>
      )}

      {/* Header Headline */}
      <div className="prophet-card p-6">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--yes)]">
          The Correct Ledger
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
          {isPublicMode ? `${activeName} has` : "You've"} called it{' '}
          <span className="text-[var(--brand)] tabular-nums">{activeCorrect}</span>{' '}
          {activeCorrect === 1 ? 'time' : 'times'}.
          {accuracyPct !== null && (
            <span className="ml-2 text-[var(--yes)] tabular-nums">
              Correct {accuracyPct}% of the time.
            </span>
          )}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--muted)]">
          Every right call lives here permanently. Every pick is Sealed, and 1-in-20+ True Prophet hits stay pinned in gold at the top.
        </p>

        {/* Filters & Sort */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <label className="sr-only" htmlFor="ledger-sector-filter">
            Filter by sector
          </label>
          <select
            id="ledger-sector-filter"
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value as Sector | 'All')}
            className="rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-bold text-[var(--ink)] cursor-pointer"
          >
            <option value="All">All sectors</option>
            {SECTORS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="ledger-month-filter">
            Filter by month
          </label>
          <select
            id="ledger-month-filter"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-bold text-[var(--ink)] cursor-pointer"
          >
            <option value="All">All months</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-bold text-[var(--ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={longShotsOnly}
              onChange={(e) => setLongShotsOnly(e.target.checked)}
              className="h-4 w-4 accent-[var(--gold)]"
            />
            Long shots only (1 in 10+)
          </label>

          <label className="sr-only" htmlFor="ledger-sort">
            Sort Ledger
          </label>
          <select
            id="ledger-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as LedgerSort)}
            className="ml-auto rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs sm:text-sm font-bold text-[var(--ink)] cursor-pointer"
          >
            <option value="newest">Sort: Newest</option>
            <option value="rarest">Sort: Rarest</option>
            <option value="crowd">Sort: Most against the crowd</option>
          </select>
        </div>
      </div>

      {/* Ledger Entries */}
      {filtered.length === 0 ? (
        <div className="prophet-card p-10 text-center">
          <p className="font-display text-lg font-bold text-[var(--ink)]">
            No Correct Ledger entries yet
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            When your calls settle right, they are copied here forever so you can prove you called it.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((entry, idx) => {
            const dateStr = new Date(entry.date).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              timeZone: 'America/Chicago',
            });
            return (
              <React.Fragment key={entry.questionId}>
                <article
                  className={`${
                    entry.trueProphet ? 'prophet-card-sealed' : 'prophet-card'
                  } p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span className="text-[var(--muted)]">{dateStr}</span>
                      <span className="text-[var(--line)]">·</span>
                      <span className="text-[var(--brand)]">
                        {entry.sector}
                        {entry.sub ? ` · ${entry.sub}` : ''}
                      </span>
                      <span className="rounded-lg bg-[var(--yes-soft)] px-2 py-0.5 text-[var(--yes)]">
                        {entry.winTier}
                      </span>
                      {entry.trueProphet && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--gold)] px-2.5 py-0.5 text-[var(--ink)] font-extrabold">
                          <Award className="h-3.5 w-3.5" aria-hidden="true" />
                          True Prophet · Pinned
                        </span>
                      )}
                      {entry.sealed && !entry.trueProphet && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--gold)]/60 bg-[var(--gold-soft)] px-2 py-0.5 text-[#7D5200]">
                          <Sparkles className="h-3 w-3 text-[var(--gold)]" aria-hidden="true" />
                          Sealed
                        </span>
                      )}
                      {entry.loneProphet && (
                        <span className="rounded-lg bg-[var(--brand-soft)] px-2 py-0.5 text-[var(--brand)]">
                          Lone Prophet
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2 font-display text-lg font-bold text-[var(--ink)]">
                      “{entry.text}”
                    </h3>

                    <p className="mt-1 text-sm font-semibold text-[var(--muted)] tabular-nums">
                      Called{' '}
                      <span
                        className={
                          entry.side === 'yes'
                            ? 'text-[var(--yes)] font-bold'
                            : 'text-[var(--no)] font-bold'
                        }
                      >
                        {entry.side === 'yes' ? 'Yes' : 'No'}
                      </span>{' '}
                      · {formatOneInN(entry.oneInN)} ·{' '}
                      <span className="text-[var(--yes)] font-bold">
                        +{entry.points.toLocaleString()} pts
                      </span>
                      {entry.agreePct !== null
                        ? ` · only ${entry.agreePct}% of Prophets saw it`
                        : ' · early call'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleShare(entry)}
                    className="btn-chunky inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 border-[var(--line)] border-b-[#CFC7E3] bg-[var(--surface)] px-4 py-2.5 text-xs font-bold text-[var(--brand)] hover:bg-[var(--brand-soft)]/50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedId === entry.questionId ? (
                      <>
                        <Check className="h-4 w-4 text-[var(--yes)]" aria-hidden="true" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Share2 className="h-4 w-4" aria-hidden="true" />
                        Share
                      </>
                    )}
                  </button>
                </article>

                {(idx + 1) % 10 === 0 && idx < filtered.length - 1 && (
                  <AdSpot name="ledger" adFree={profile?.adFree ?? false} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Share hint */}
      {!isPublicMode && profile?.publicLedger && (
        <div className="rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
          <span>
            Your public Ledger is live at{' '}
            <code className="font-mono font-bold text-[var(--brand)]">
              /?view=ledger&amp;u={encodeURIComponent(profile.displayName)}
            </code>
          </span>
          <button
            type="button"
            onClick={() => {
              const url = `${window.location.origin}/?view=ledger&u=${encodeURIComponent(profile.displayName)}`;
              void navigator.clipboard.writeText(url).catch(() => {});
              setCopiedId('__profile_url');
              setTimeout(() => setCopiedId(null), 2000);
            }}
            className="inline-flex items-center gap-1 font-bold text-[var(--brand)] hover:underline cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            {copiedId === '__profile_url' ? 'Copied link' : 'Copy public link'}
          </button>
        </div>
      )}
    </div>
  );
};
