import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Award, CheckCircle2, Crown, Sparkles, Trophy, XCircle } from 'lucide-react';
import { formatOneInN, LEAGUE_THEMES } from '../lib/rules';
import { soundFx } from '../lib/soundFx';
import type { LeagueName, PlayerCall, WeeklyRolloverNotice } from '../types/prophet';

interface ResultsMomentModalProps {
  calls: PlayerCall[];
  leagueName: LeagueName;
  leagueRank: number;
  onClose: () => void;
}

/**
 * Part D #2: Results Moment — plays newly settled calls one by one
 * (card flip, animated points count-up, short sound, gold burst for True Prophet),
 * then displays final summary "You called X of Y · +pts · Mystic league #3".
 * Never contains advertisements.
 */
export const ResultsMomentModal: React.FC<ResultsMomentModalProps> = ({
  calls,
  leagueName,
  leagueRank,
  onClose,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [displayPts, setDisplayPts] = useState(0);

  const isSummary = stepIndex >= calls.length;
  const activeCall = !isSummary ? calls[stepIndex] : null;

  // Animate points count-up and play sound on each call reveal
  useEffect(() => {
    if (!activeCall) return;
    const target = activeCall.pointsDelta ?? 0;
    if (activeCall.trueProphet) {
      soundFx.playTrueProphet();
    } else if (activeCall.status === 'won') {
      soundFx.playResultWin();
    } else if (activeCall.status === 'lost') {
      soundFx.playResultLoss();
    }

    let rafId = 0;
    const startMs = performance.now();
    const duration = 420;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startMs) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayPts(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeCall]);

  const wonCount = calls.filter((c) => c.status === 'won').length;
  const nonVoidCount = calls.filter((c) => c.status === 'won' || c.status === 'lost').length;
  const netPoints = calls.reduce((sum, c) => sum + (c.pointsDelta ?? 0), 0);
  const leagueTheme = LEAGUE_THEMES[leagueName];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="results-moment-heading"
      data-testid="results-moment-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--ink)]/60 p-4 backdrop-blur-sm"
    >
      {!isSummary && activeCall ? (
        <div
          key={activeCall.questionId}
          className={`${
            activeCall.trueProphet
              ? 'prophet-card-sealed animate-true-prophet'
              : 'prophet-card animate-result-flip'
          } w-full max-w-md p-6 text-center`}
        >
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--muted)] tabular-nums">
            Result {stepIndex + 1} of {calls.length}
          </p>

          <div className="mt-4 flex justify-center">
            {activeCall.trueProphet ? (
              <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--gold)] text-[var(--ink)] shadow-lg">
                <Award className="h-9 w-9" aria-hidden="true" />
              </span>
            ) : activeCall.status === 'won' ? (
              <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--yes)] text-white shadow-md">
                <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
              </span>
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--no-soft)] text-[var(--no)] border-2 border-[var(--no)]/30">
                <XCircle className="h-9 w-9" aria-hidden="true" />
              </span>
            )}
          </div>

          {activeCall.trueProphet && (
            <p className="mt-3 inline-flex items-center gap-1 rounded-xl bg-[var(--gold-soft)] border border-[var(--gold)] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#7D5200]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
              True Prophet!
            </p>
          )}

          <h2
            id="results-moment-heading"
            className="mt-3 font-display text-2xl font-bold text-[var(--ink)]"
          >
            {activeCall.status === 'won'
              ? `Called it! · ${activeCall.winTier ?? ''}`
              : activeCall.status === 'lost'
                ? 'Missed this one'
                : 'Voided · No score'}
          </h2>

          <p className="mt-2 text-sm font-semibold text-[var(--muted)]">
            “{activeCall.questionText}”
          </p>

          <p
            className={`mt-4 font-display text-3xl font-bold tabular-nums ${
              displayPts > 0
                ? 'text-[var(--yes)]'
                : displayPts < 0
                  ? 'text-[var(--no)]'
                  : 'text-[var(--muted)]'
            }`}
          >
            {displayPts > 0 ? `+${displayPts.toLocaleString()}` : displayPts.toLocaleString()} pts
          </p>

          <p className="mt-1 text-xs font-semibold text-[var(--muted)] tabular-nums">
            Called {activeCall.side === 'yes' ? 'Yes' : 'No'} · {formatOneInN(activeCall.oneInN)}
          </p>

          <button
            type="button"
            onClick={() => setStepIndex((i) => i + 1)}
            className={`btn-chunky mt-6 w-full rounded-2xl px-5 py-3 text-sm font-bold cursor-pointer ${
              activeCall.trueProphet
                ? 'border-b-[#9E6900] bg-[var(--gold)] text-[var(--ink)]'
                : 'border-b-[#3C26A6] bg-[var(--brand)] text-white hover:brightness-110'
            }`}
          >
            {stepIndex + 1 < calls.length ? 'Next result →' : 'See summary →'}
          </button>
        </div>
      ) : (
        <div className="prophet-card animate-pop w-full max-w-md p-7 text-center">
          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-3xl text-white shadow-md ${leagueTheme.badgeBg}`}
          >
            <Trophy className="h-8 w-8" aria-hidden="true" />
          </div>

          <p className="mt-4 text-xs font-extrabold uppercase tracking-wider text-[var(--brand)]">
            Results recap
          </p>

          <h2
            id="results-moment-heading"
            data-testid="results-moment-summary"
            className="mt-2 font-display text-2xl font-bold text-[var(--ink)] tabular-nums"
          >
            You called {wonCount} of {Math.max(wonCount, nonVoidCount)} ·{' '}
            <span className={netPoints >= 0 ? 'text-[var(--yes)]' : 'text-[var(--no)]'}>
              {netPoints >= 0 ? `+${netPoints.toLocaleString()}` : netPoints.toLocaleString()}
            </span>{' '}
            · {leagueName} league #{leagueRank}
          </h2>

          <p className="mt-2 text-xs text-[var(--muted)]">
            Every right call has been saved permanently to your Correct Ledger.
          </p>

          <button
            type="button"
            onClick={onClose}
            className="btn-chunky mt-6 w-full rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-5 py-3 text-sm font-bold text-white hover:brightness-110 cursor-pointer"
          >
            Back to the board
          </button>
        </div>
      )}
    </div>
  );
};

interface TrueProphetModalProps {
  call: PlayerCall;
  onClose: () => void;
}

/**
 * Gold celebration burst when a Sealed 1-in-20+ call comes true.
 * Never contains advertisements.
 */
export const TrueProphetModal: React.FC<TrueProphetModalProps> = ({ call, onClose }) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="true-prophet-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--ink)]/60 p-4 backdrop-blur-sm"
    >
      <div className="prophet-card-sealed animate-true-prophet w-full max-w-md p-7 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--gold)] text-[var(--ink)] shadow-lg">
          <Award className="h-9 w-9" aria-hidden="true" />
        </div>

        <p className="mt-4 inline-flex items-center gap-1 rounded-xl border border-[var(--gold)] bg-[var(--gold-soft)] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#7D5200]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
          Sealed Long Shot Landed
        </p>

        <h2
          id="true-prophet-heading"
          className="mt-2 font-display text-3xl font-bold text-[var(--ink)]"
        >
          True Prophet!
        </h2>

        <p className="mt-2 text-sm font-semibold text-[var(--ink)]">“{call.questionText}”</p>

        <p className="mt-3 font-display text-xl font-bold text-[#7D5200] tabular-nums">
          {formatOneInN(call.oneInN)} · +{(call.pointsDelta ?? call.worth).toLocaleString()} pts
        </p>

        <p className="mt-2 text-xs text-[var(--muted)]">
          Pinned in gold to the top of your Correct Ledger, with a gold mark beside your name in leagues for 7 days.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="btn-chunky mt-6 w-full rounded-2xl border-b-[#9E6900] bg-[var(--gold)] px-5 py-3 text-sm font-extrabold text-[var(--ink)] hover:brightness-105 cursor-pointer"
        >
          Claim my True Prophet mark
        </button>
      </div>
    </div>
  );
};

interface WeeklyNoticeModalProps {
  notice: WeeklyRolloverNotice;
  onDismiss: () => void;
}

/**
 * Promotion or Demotion screen shown after Monday 6am Central league reset.
 * Never contains advertisements.
 */
export const WeeklyNoticeModal: React.FC<WeeklyNoticeModalProps> = ({ notice, onDismiss }) => {
  const toTheme = LEAGUE_THEMES[notice.toLeague];
  const isPromo = notice.direction === 'promoted';
  const isDemo = notice.direction === 'demoted';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="weekly-notice-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--ink)]/55 p-4 backdrop-blur-sm"
    >
      <div className="prophet-card animate-pop w-full max-w-md p-7 text-center">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-3xl text-white shadow-md ${toTheme.badgeBg}`}
        >
          {notice.earnedWeeksProphet ? (
            <Crown className="h-8 w-8" aria-hidden="true" />
          ) : isPromo ? (
            <ArrowUp className="h-8 w-8" aria-hidden="true" />
          ) : isDemo ? (
            <ArrowDown className="h-8 w-8" aria-hidden="true" />
          ) : (
            <Trophy className="h-8 w-8" aria-hidden="true" />
          )}
        </div>

        <p className="mt-4 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          Weekly League Results · {notice.weekKey}
        </p>

        <h2
          id="weekly-notice-heading"
          className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]"
        >
          {notice.earnedWeeksProphet
            ? "You earned Week's Prophet!"
            : isPromo
              ? `Promoted to ${notice.toLeague}!`
              : isDemo
                ? `Stepped down to ${notice.toLeague}`
                : `Held steady in ${notice.toLeague}`}
        </h2>

        <p className="mt-2 text-sm text-[var(--muted)] tabular-nums">
          Finished #{notice.finalRank} of {notice.groupSize} with{' '}
          <strong className="text-[var(--ink)]">
            {notice.weeklyPoints >= 0 ? '+' : ''}
            {notice.weeklyPoints.toLocaleString()} pts
          </strong>
          .
        </p>

        <button
          type="button"
          onClick={onDismiss}
          className="btn-chunky mt-6 w-full rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-5 py-3 text-sm font-bold text-white hover:brightness-110 cursor-pointer"
        >
          Start the new week
        </button>
      </div>
    </div>
  );
};
