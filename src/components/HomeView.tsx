import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Calendar,
  Flame,
  LogIn,
  Sparkles,
  Target,
  Timer,
  Trophy,
} from 'lucide-react';
import {
  computeLeagueNudge,
  computeOneInN,
  formatOneInN,
  getSettlingSoonQuestions,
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
  profile: PlayerProfile | null;
  questions: QuestionItem[];
  callsMap: Record<string, PlayerCall>;
  ledger: LedgerEntry[];
  league: LeagueGroupSnapshot | null;
  recaps: { today: RecapSummary | null; week: RecapSummary | null };
  nowMs: number;
  pendingCallQuestionId?: string | null;
  pendingCallSide?: CallSide | null;
  guideActive: boolean;
  guideStep: 1 | 2 | 3;
  guideTargetQuestionId: string | null;
  onSkipGuide: () => void;
  onFinishGuide: () => void;
  onSelectSide: (question: QuestionItem, side: CallSide) => void;
  onNavigate: (view: AppView, opts?: { sector?: 'Long shots' }) => void;
  onEditSectors: () => void;
  onGoogleSignIn: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  questions,
  callsMap,
  ledger,
  league,
  recaps,
  nowMs,
  pendingCallQuestionId = null,
  pendingCallSide = null,
  guideActive,
  guideStep,
  guideTargetQuestionId,
  onSkipGuide,
  onFinishGuide,
  onSelectSide,
  onNavigate,
  onEditSectors,
  onGoogleSignIn,
}) => {
  const [boardTab, setBoardTab] = useState<BoardWhen>('today');

  const currentLeagueName = profile?.league ?? 'Novice';
  const leagueTheme = LEAGUE_THEMES[currentLeagueName];
  const rankIndex =
    profile && league ? league.members.findIndex((m) => m.uid === profile.uid) : -1;
  const myRank = rankIndex >= 0 ? rankIndex + 1 : 1;

  const leagueNudge = useMemo(() => {
    if (!profile || !league) {
      return {
        text: 'Sign in with Google to join your weekly league group.',
        targetName: null,
        callsNeeded: null,
      };
    }
    return computeLeagueNudge(league.members, profile.uid);
  }, [league, profile]);

  const accuracyPct =
    profile && profile.settledCalls >= 5
      ? Math.round((profile.correctCalls / profile.settledCalls) * 100)
      : null;

  const activeRecap = useMemo(() => {
    if (isSundayRecapCentral() && recaps.week) return recaps.week;
    if (isAfterDailyRecapCentral() && recaps.today) return recaps.today;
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

  // Part D #1: Settling soon row — up to 6 open questions settling in the next 3 hours
  const settlingSoonQuestions = useMemo(
    () => getSettlingSoonQuestions(questions, nowMs, 6),
    [questions, nowMs],
  );

  const forYouQuestions = useMemo(() => {
    const favSet = new Set(profile?.favoriteSectors ?? []);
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
  }, [questions, boardTab, profile?.favoriteSectors]);

  const longShotCount = useMemo(
    () =>
      questions.filter((q) => {
        const maxN = Math.max(
          computeOneInN(getSideChance(q.p_frozen, 'yes')),
          computeOneInN(getSideChance(q.p_frozen, 'no')),
        );
        return q.outcome === null && maxN >= 10;
      }).length,
    [questions],
  );

  return (
    <div className="space-y-6">
      {/* Signed-out welcome prompt (non-blocking — daily picks work immediately with no account!) */}
      {!profile && (
        <section
          aria-label="Play today without an account"
          className="prophet-card border-[var(--brand)]/40 bg-[var(--brand-soft)]/55 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--brand)]">
                Daily play — no account needed
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-[var(--ink)]">
                Call today’s picks right away — no sign-in required.
              </h1>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Make daily picks (settling within 24 hours) instantly. Sign in with Google only when you want to make multi-day picks, keep your permanent Correct Ledger, or climb weekly leagues.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="btn-chunky inline-flex items-center gap-2 rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-5 py-3 text-sm font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Sign in with Google
            </button>
          </div>
        </section>
      )}

      {/* Daily or Weekly Recap Banner (no ads inside) */}
      {activeRecap && (
        <section
          aria-label={activeRecap.period === 'week' ? 'Weekly recap' : 'Daily recap'}
          className="prophet-card animate-pop border-[var(--yes)]/40 bg-[var(--yes-soft)]/60 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--yes)]">
                {activeRecap.period === 'week' ? 'Weekly recap' : 'Daily recap'}
              </p>
              <p className="mt-1 font-display text-lg sm:text-xl font-bold text-[var(--ink)] tabular-nums">
                You called {activeRecap.correctCount} of {activeRecap.totalSettled} right{' '}
                {activeRecap.period === 'week' ? 'this week' : 'today'} ·{' '}
                <span className={activeRecap.netPoints >= 0 ? 'text-[var(--yes)]' : 'text-[var(--no)]'}>
                  {activeRecap.netPoints >= 0 ? '+' : ''}
                  {activeRecap.netPoints.toLocaleString()}
                </span>
                {activeRecap.rarestN ? ` · rarest ${formatOneInN(activeRecap.rarestN)}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calls')}
              className="btn-chunky rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-4 py-2 text-xs font-bold text-white hover:brightness-110 cursor-pointer"
            >
              See settled calls
            </button>
          </div>
        </section>
      )}

      {/* PART D #1: "Settling soon" row at the top of Home (up to 6 questions settling in next 3 hours) */}
      {settlingSoonQuestions.length > 0 && (
        <section
          aria-label="Settling soon"
          data-testid="settling-soon-section"
          className="space-y-3"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--brand)]">
                <Timer className="h-4 w-4" aria-hidden="true" />
                Settling in the next 3 hours
              </p>
              <h2 className="mt-0.5 font-display text-2xl font-bold text-[var(--ink)]">
                Settling soon
              </h2>
            </div>
            <p className="text-xs font-semibold text-[var(--muted)]">
              Lock a call now and get your result tonight
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {settlingSoonQuestions.map((q) => {
              const isGuideTarget = guideActive && guideTargetQuestionId === q.id;
              return (
                <QuestionCard
                  key={q.id}
                  question={q}
                  existingCall={callsMap[q.id]}
                  nowMs={nowMs}
                  isSignedIn={Boolean(profile)}
                  showLiveSeconds
                  selectedSide={pendingCallQuestionId === q.id ? pendingCallSide : null}
                  guideStep={isGuideTarget && (guideStep === 1 || guideStep === 3) ? guideStep : null}
                  onSkipGuide={onSkipGuide}
                  onFinishGuide={onFinishGuide}
                  onSelectSide={onSelectSide}
                />
              );
            })}
          </div>
        </section>
      )}

      {/* Top Overview Grid: League Card (with Nudge) + Accuracy + Seal Status */}
      <section aria-label="Your Prophet summary" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* League Card + League Nudge (Part D #5) */}
        <div className="prophet-card p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                This week’s league
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 font-display text-base font-bold text-white ${leagueTheme.badgeBg}`}
                >
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                  {currentLeagueName}
                </span>
                {profile?.trueProphetBadgeUntil &&
                  new Date(profile.trueProphetBadgeUntil).getTime() > nowMs && (
                    <span
                      title="Active True Prophet gold mark"
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--gold)] bg-[var(--gold-soft)] px-2 py-1 text-xs font-bold text-[#7D5200]"
                    >
                      <Award className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
                      True Prophet
                    </span>
                  )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('league')}
              className="text-xs font-bold text-[var(--brand)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Group →
            </button>
          </div>

          <p
            data-testid="league-nudge"
            className="mt-3 rounded-xl bg-[var(--brand-soft)]/70 px-3 py-2 text-xs font-bold text-[var(--brand)]"
          >
            {leagueNudge.text}
          </p>

          <div className="mt-3 flex items-end justify-between border-t border-[var(--line)] pt-3">
            <div>
              <p className="text-xs text-[var(--muted)]">Group rank</p>
              <p className="font-display text-2xl font-bold text-[var(--ink)] tabular-nums">
                #{myRank}
                <span className="text-sm font-medium text-[var(--muted)]">
                  /{Math.max(1, league?.members.length ?? 1)}
                </span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[var(--muted)]">Points this week</p>
              <p className="font-display text-2xl font-bold text-[var(--brand)] tabular-nums">
                {(profile?.weeklyPoints ?? 0) >= 0 ? '+' : ''}
                {(profile?.weeklyPoints ?? 0).toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {/* Accuracy Banner Card */}
        <div className="prophet-card p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Calling accuracy
            </p>
            {accuracyPct !== null ? (
              <p className="mt-2 font-display text-xl font-bold text-[var(--ink)]">
                You are correct{' '}
                <span className="text-[var(--yes)] tabular-nums">{accuracyPct}%</span> of the time!
              </p>
            ) : (
              <p className="mt-2 font-display text-lg font-bold text-[var(--ink)]">
                Accuracy unlocks after 5 settled calls
              </p>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[var(--line)] pt-3 text-xs font-semibold text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Target className="h-4 w-4 text-[var(--yes)]" aria-hidden="true" />
              {profile?.correctCalls ?? 0} right · {profile?.settledCalls ?? 0} settled
            </span>
            <span className="inline-flex items-center gap-1 text-[#7D5200] font-bold tabular-nums">
              <Flame className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
              {profile?.currentStreak ?? 0}d streak
            </span>
          </div>
        </div>

        {/* Every Pick is a Seal Status */}
        <div className="prophet-card p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#7D5200]">
              Every pick is a Seal
            </p>
            <p className="mt-2 font-display text-lg font-bold text-[var(--ink)] tabular-nums">
              {(profile?.sealsUsed ?? 0) === 0
                ? 'Lock any pick to place your first Seal'
                : `${profile?.sealsUsed} ${profile?.sealsUsed === 1 ? 'Seal' : 'Seals'} locked in`}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Every call you make is Sealed in gold automatically. Land any 1 in 20+ call to earn True Prophet.
            </p>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[var(--line)] pt-3 text-xs font-semibold">
            <span className="inline-flex items-center gap-1 font-bold text-[#7D5200] tabular-nums">
              <Sparkles className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
              Seals kept: {profile?.sealsKept ?? 0}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('board', { sector: 'Long shots' })}
              className="font-bold text-[var(--brand)] hover:underline cursor-pointer"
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
            <BookOpenCheck className="h-5 w-5 text-[var(--yes)]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              Latest in your Correct Ledger
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="inline-flex items-center gap-1 text-xs font-bold text-[var(--brand)] hover:underline cursor-pointer"
          >
            Open full Ledger
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {latestLedger.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            Every correct call is permanently saved here with its rarity and how many Prophets agreed. Lock a call to start your record.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
            {latestLedger.map((entry) => (
              <div
                key={entry.questionId}
                className={`rounded-2xl border-2 p-3.5 ${
                  entry.trueProphet
                    ? 'border-[var(--gold)] bg-[var(--gold-soft)]/70'
                    : 'border-[var(--line)] bg-[var(--bg)]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="text-[var(--yes)] tabular-nums">
                    +{entry.points.toLocaleString()} · {formatOneInN(entry.oneInN)}
                  </span>
                  {entry.trueProphet ? (
                    <span className="rounded-lg bg-[var(--gold)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--ink)]">
                      True Prophet
                    </span>
                  ) : (
                    <span className="text-[var(--muted)]">{entry.winTier}</span>
                  )}
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[var(--ink)] line-clamp-2">
                  {entry.text}
                </p>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  Called {entry.side === 'yes' ? 'Yes' : 'No'}
                  {entry.agreePct !== null ? ` · only ${entry.agreePct}% agreed` : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* AD SPOT: home */}
      <AdSpot name="home" adFree={profile?.adFree ?? false} className="my-4" />

      {/* "For you" Board */}
      <section aria-label="For you board">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
              For you
            </h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {profile && profile.favoriteSectors.length > 0 ? (
                <>
                  Prioritizing{' '}
                  <span className="font-bold text-[var(--brand)]">
                    {profile.favoriteSectors.join(', ')}
                  </span>
                  , then Trending.{' '}
                  <button
                    type="button"
                    onClick={onEditSectors}
                    className="font-bold text-[var(--brand)] hover:underline cursor-pointer"
                  >
                    Edit sectors
                  </button>
                </>
              ) : (
                <>
                  Showing Trending questions.{' '}
                  {profile && (
                    <button
                      type="button"
                      onClick={onEditSectors}
                      className="font-bold text-[var(--brand)] hover:underline cursor-pointer"
                    >
                      Pick your top 3 sectors
                    </button>
                  )}
                </>
              )}
            </p>
          </div>

          {/* Today / This week tabs */}
          <div
            role="tablist"
            aria-label="Board timeframe"
            className="inline-flex rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] p-1 self-start sm:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={boardTab === 'today'}
              onClick={() => setBoardTab('today')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                boardTab === 'today'
                  ? 'bg-[var(--brand)] text-white'
                  : 'text-[var(--muted)] hover:text-[var(--brand)]'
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
                  ? 'bg-[var(--brand)] text-white'
                  : 'text-[var(--muted)] hover:text-[var(--brand)]'
              }`}
            >
              This week
            </button>
          </div>
        </div>

        <p className="mt-2 text-xs text-[var(--muted)]">
          {boardTab === 'today'
            ? 'Settles by 6pm Central today · Every pick is Sealed · Locks 15 min before end'
            : 'Settles by Sunday 6pm Central · Every pick is Sealed · Land 1 in 20+ for True Prophet'}
        </p>

        {forYouQuestions.length === 0 ? (
          <div className="prophet-card mt-4 p-8 text-center">
            <p className="font-display text-lg font-bold text-[var(--ink)]">
              No open questions on this board right now
            </p>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Switch to {boardTab === 'today' ? 'This week' : 'Today'} or browse all sectors on the Board.
            </p>
            <button
              type="button"
              onClick={() => setBoardTab(boardTab === 'today' ? 'week' : 'today')}
              className="btn-chunky mt-4 rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              Switch to {boardTab === 'today' ? 'This week' : 'Today'}
            </button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {forYouQuestions.map((q) => {
              const isGuideTarget =
                guideActive &&
                settlingSoonQuestions.length === 0 &&
                guideTargetQuestionId === q.id;
              return (
                <QuestionCard
                  key={q.id}
                  question={q}
                  existingCall={callsMap[q.id]}
                  nowMs={nowMs}
                  isSignedIn={Boolean(profile)}
                  selectedSide={pendingCallQuestionId === q.id ? pendingCallSide : null}
                  guideStep={isGuideTarget && (guideStep === 1 || guideStep === 3) ? guideStep : null}
                  onSkipGuide={onSkipGuide}
                  onFinishGuide={onFinishGuide}
                  onSelectSide={onSelectSide}
                />
              );
            })}
          </div>
        )}

        {/* Quick CTA to browse Long shots & full board */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] px-5 py-4">
          <div className="text-sm text-[var(--muted)]">
            <span className="font-bold text-[var(--ink)]">{longShotCount} long shots</span> open
            across all 7 sectors right now.
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('board', { sector: 'Long shots' })}
              className="btn-chunky rounded-2xl border-2 border-[var(--gold)] border-b-[#9E6900] bg-[var(--gold-soft)] px-4 py-2.5 text-sm font-extrabold text-[#7D5200] hover:bg-[var(--gold)] hover:text-[var(--ink)] cursor-pointer whitespace-nowrap"
            >
              Explore Long shots
            </button>
            <button
              type="button"
              onClick={() => onNavigate('board')}
              className="btn-chunky rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-5 py-2.5 text-sm font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
            >
              Browse all questions →
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
