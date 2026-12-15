import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Calendar,
  Flame,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import {
  computeOneInN,
  formatOneInN,
  getCentralDateKey,
  getCentralWeekKey,
  getSideChance,
  isAfterDailyRecapCentral,
  isSundayRecapCentral,
  LEAGUE_THEMES,
} from '../lib/rules';
import type {
  BoardWhen,
  CallSide,
  LeagueGroupSnapshot,
  LedgerEntry,
  PlayerCall,
  PlayerProfile,
  QuestionItem,
  RecapSummary,
} from '../types/prophet';
import { AdSpot } from './AdSpot';
import type { AppView } from './Header';
import { QuestionCard } from './QuestionCard';

interface HomeViewProps {
  profile: PlayerProfile;
  questions: QuestionItem[];
  callsMap: Record<string, PlayerCall>;
  ledger: LedgerEntry[];
  league: LeagueGroupSnapshot;
  recaps: { today: RecapSummary | null; week: RecapSummary | null };
  nowMs: number;
  onSelectSide: (question: QuestionItem, side: CallSide) => void;
  onNavigate: (view: AppView) => void;
  onEditSectors: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  questions,
  callsMap,
  ledger,
  league,
  recaps,
  nowMs,
  onSelectSide,
  onNavigate,
  onEditSectors,
}) => {
  const [boardTab, setBoardTab] = useState<BoardWhen>('today');

  const leagueTheme = LEAGUE_THEMES[profile.league];
  const rankIndex = league.members.findIndex((m) => m.uid === profile.uid);
  const myRank = rankIndex >= 0 ? rankIndex + 1 : 1;

  const todayKey = getCentralDateKey();
  const weekKey = getCentralWeekKey();
  const todaySealUnused = profile.lastTodaySealDate !== todayKey;
  const weekSealUnused = profile.lastWeekSealKey !== weekKey;

  const accuracyPct =
    profile.settledCalls >= 5
      ? Math.round((profile.correctCalls / profile.settledCalls) * 100)
      : null;

  const activeRecap = useMemo(() => {
    if (isSundayRecapCentral() && recaps.week) return recaps.week;
    if (isAfterDailyRecapCentral() && recaps.today) return recaps.today;
    // Also surface daily recap immediately once a player has settled calls today
    if (recaps.today) return recaps.today;
    return null;
  }, [recaps]);

  const latestLedger = useMemo(() => {
    return [...ledger]
      .sort((a, b) => {
        if (a.trueProphet !== b.trueProphet) return a.trueProphet ? -1 : 1;
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      })
      .slice(0, 3);
  }, [ledger]);

  const forYouQuestions = useMemo(() => {
    const favSet = new Set(profile.favoriteSectors);
    const matching = questions.filter((q) => q.when === boardTab && q.outcome === null);

    return [...matching]
      .sort((a, b) => {
        const aFav = favSet.has(a.sector) ? 1 : 0;
        const bFav = favSet.has(b.sector) ? 1 : 0;
        if (aFav !== bFav) return bFav - aFav;
        const aTotal = a.calls_yes + a.calls_no;
        const bTotal = b.calls_yes + b.calls_no;
        if (aTotal !== bTotal) return bTotal - aTotal;
        return new Date(a.ends).getTime() - new Date(b.ends).getTime();
      })
      .slice(0, 12);
  }, [questions, boardTab, profile.favoriteSectors]);

  return (
    <div className="space-y-6">
      {/* Daily or Weekly Recap Banner (no ads inside) */}
      {activeRecap && (
        <section
          aria-label={activeRecap.period === 'week' ? 'Weekly recap' : 'Daily recap'}
          className="prophet-card animate-pop border-emerald-300 bg-gradient-to-r from-emerald-50 to-sky-50 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                {activeRecap.period === 'week' ? 'Weekly recap' : 'Daily recap'}
              </p>
              <p className="mt-1 font-display text-lg sm:text-xl font-bold text-[#0C2538] tabular-nums">
                You called {activeRecap.correctCount} of {activeRecap.totalSettled} right{' '}
                {activeRecap.period === 'week' ? 'this week' : 'today'} ·{' '}
                <span className={activeRecap.netPoints >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                  {activeRecap.netPoints >= 0 ? '+' : ''}
                  {activeRecap.netPoints.toLocaleString()}
                </span>
                {activeRecap.rarestN ? ` · rarest ${formatOneInN(activeRecap.rarestN)}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calls')}
              className="btn-chunky rounded-2xl border-b-[#0369A1] bg-[#0284C7] px-4 py-2 text-xs font-bold text-white hover:bg-sky-600 cursor-pointer"
            >
              See settled calls
            </button>
          </div>
        </section>
      )}

      {/* Top Overview Grid: League Card + Accuracy + Seal Status */}
      <section aria-label="Your Prophet summary" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* League Card */}
        <div className="prophet-card p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                This week’s league
              </p>
              <div className="mt-2 flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 font-display text-base font-bold text-white ${leagueTheme.badgeBg}`}
                >
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                  {profile.league}
                </span>
                {profile.trueProphetBadgeUntil &&
                  new Date(profile.trueProphetBadgeUntil).getTime() > nowMs && (
                    <span
                      title="Active True Prophet gold mark"
                      className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800"
                    >
                      <Award className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                      True Prophet
                    </span>
                  )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('league')}
              className="text-xs font-bold text-[#0284C7] hover:underline cursor-pointer whitespace-nowrap"
            >
              Group →
            </button>
          </div>

          <div className="mt-4 flex items-end justify-between border-t border-sky-100 pt-3">
            <div>
              <p className="text-xs text-slate-500">Group rank</p>
              <p className="font-display text-2xl font-bold text-[#0C2538] tabular-nums">
                #{myRank}
                <span className="text-sm font-medium text-slate-400">
                  /{Math.max(1, league.members.length)}
                </span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Points this week</p>
              <p className="font-display text-2xl font-bold text-[#0284C7] tabular-nums">
                {profile.weeklyPoints >= 0 ? '+' : ''}
                {profile.weeklyPoints.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {/* Accuracy Banner Card */}
        <div className="prophet-card p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Calling accuracy
            </p>
            {accuracyPct !== null ? (
              <p className="mt-2 font-display text-xl font-bold text-[#0C2538]">
                You are correct{' '}
                <span className="text-[#10B981] tabular-nums">{accuracyPct}%</span> of the time!
              </p>
            ) : (
              <p className="mt-2 font-display text-lg font-bold text-[#0C2538]">
                Accuracy unlocks after 5 settled calls
              </p>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-sky-100 pt-3 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Target className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
              {profile.correctCalls} right · {profile.settledCalls} settled
            </span>
            <span className="inline-flex items-center gap-1 text-amber-600 font-bold tabular-nums">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              {profile.currentStreak}d streak
            </span>
          </div>
        </div>

        {/* Today's Seal Status */}
        <div className="prophet-card p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-600">
              Your Seal
            </p>
            <p className="mt-2 font-display text-lg font-bold text-[#0C2538]">
              {todaySealUnused
                ? 'Seal unused, find your long shot'
                : "Today's Seal is locked in"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Use on any 1 in 10+ call. Land a Sealed 1 in 20+ to earn True Prophet.
            </p>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-sky-100 pt-3 text-xs font-semibold">
            <span
              className={`inline-flex items-center gap-1 font-bold ${
                weekSealUnused ? 'text-amber-700' : 'text-slate-500'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              Week Seal: {weekSealUnused ? 'Ready' : 'Used'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('board')}
              className="font-bold text-[#0284C7] hover:underline cursor-pointer"
            >
              Find long shots →
            </button>
          </div>
        </div>
      </section>

      {/* Latest 3 Correct Ledger Highlights */}
      <section aria-label="Latest Correct Ledger highlights" className="prophet-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="h-5 w-5 text-[#10B981]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[#0C2538]">
              Latest in your Correct Ledger
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#0284C7] hover:underline cursor-pointer"
          >
            Open full Ledger
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {latestLedger.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">
            Every correct call is permanently saved here with its rarity and how many Prophets agreed. Lock a call below to start your record.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
            {latestLedger.map((entry) => (
              <div
                key={entry.questionId}
                className={`rounded-2xl border-2 p-3.5 ${
                  entry.trueProphet
                    ? 'border-amber-400 bg-amber-50/70'
                    : 'border-[#CBE4F6] bg-[#F7FCFF]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="text-[#059669] tabular-nums">
                    +{entry.points.toLocaleString()} · {formatOneInN(entry.oneInN)}
                  </span>
                  {entry.trueProphet ? (
                    <span className="rounded-lg bg-amber-500 px-2 py-0.5 text-[10px] text-white">
                      True Prophet
                    </span>
                  ) : (
                    <span className="text-slate-500">{entry.winTier}</span>
                  )}
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[#0C2538] line-clamp-2">
                  {entry.text}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Called {entry.side === 'yes' ? 'Yes' : 'No'}
                  {entry.agreePct !== null ? ` · only ${entry.agreePct}% agreed` : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* AD SPOT: home (below league card & overview, naturally > 170px from For you Yes/No buttons) */}
      <AdSpot name="home" adFree={profile.adFree} className="my-4" />

      {/* "For you" Board */}
      <section aria-label="For you board">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0C2538]">
              For you
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {profile.favoriteSectors.length > 0 ? (
                <>
                  Prioritizing{' '}
                  <span className="font-bold text-[#0284C7]">
                    {profile.favoriteSectors.join(', ')}
                  </span>
                  , then Trending.{' '}
                  <button
                    type="button"
                    onClick={onEditSectors}
                    className="font-bold text-[#0284C7] hover:underline cursor-pointer"
                  >
                    Edit sectors
                  </button>
                </>
              ) : (
                <>
                  Showing Trending questions.{' '}
                  <button
                    type="button"
                    onClick={onEditSectors}
                    className="font-bold text-[#0284C7] hover:underline cursor-pointer"
                  >
                    Pick your top 3 sectors
                  </button>
                </>
              )}
            </p>
          </div>

          {/* Today / This week tabs */}
          <div
            role="tablist"
            aria-label="Board timeframe"
            className="inline-flex rounded-2xl border-2 border-[#CBE4F6] bg-white p-1 self-start sm:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={boardTab === 'today'}
              onClick={() => setBoardTab('today')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                boardTab === 'today'
                  ? 'bg-[#0284C7] text-white'
                  : 'text-slate-600 hover:text-[#0284C7]'
              }`}
            >
              <Calendar className="h-4 w-4" aria-hidden="true" />
              Today
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={boardTab === 'week'}
              onClick={() => setBoardTab('week')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                boardTab === 'week'
                  ? 'bg-[#0284C7] text-white'
                  : 'text-slate-600 hover:text-[#0284C7]'
              }`}
            >
              This week
            </button>
          </div>
        </div>

        <p className="mt-2 text-xs text-slate-500">
          {boardTab === 'today'
            ? 'Settles by 6pm Central today · Calls lock 15 minutes before end'
            : 'Settles by Sunday 6pm Central · Long shots (1 in 10+) qualify for your Seal'}
        </p>

        {forYouQuestions.length === 0 ? (
          <div className="prophet-card mt-4 p-8 text-center">
            <p className="font-display text-lg font-bold text-[#0C2538]">
              No open questions on this board right now
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Switch to {boardTab === 'today' ? 'This week' : 'Today'} or browse all sectors on the Board.
            </p>
            <button
              type="button"
              onClick={() => setBoardTab(boardTab === 'today' ? 'week' : 'today')}
              className="btn-chunky mt-4 rounded-2xl border-b-[#0369A1] bg-[#0284C7] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              Switch to {boardTab === 'today' ? 'This week' : 'Today'}
            </button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {forYouQuestions.map((q) => (
              <QuestionCard
                key={q.id}
                question={q}
                existingCall={callsMap[q.id]}
                nowMs={nowMs}
                onSelectSide={onSelectSide}
              />
            ))}
          </div>
        )}

        {/* Quick CTA to browse full board & check long shots */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#CBE4F6] bg-white/80 px-5 py-4">
          <div className="text-sm text-slate-700">
            <span className="font-bold text-[#0C2538]">
              {questions.filter((q) => {
                const maxN = Math.max(
                  computeOneInN(getSideChance(q.p_frozen, 'yes')),
                  computeOneInN(getSideChance(q.p_frozen, 'no')),
                );
                return q.outcome === null && maxN >= 10;
              }).length}{' '}
              long shots
            </span>{' '}
            open across all 7 sectors right now.
          </div>
          <button
            type="button"
            onClick={() => onNavigate('board')}
            className="btn-chunky rounded-2xl border-b-[#059669] bg-[#10B981] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0EA571] cursor-pointer whitespace-nowrap"
          >
            Browse all questions →
          </button>
        </div>
      </section>
    </div>
  );
};
