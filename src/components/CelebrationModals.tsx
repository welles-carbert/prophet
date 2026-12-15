import React from 'react';
import { ArrowDown, ArrowUp, Award, Crown, Sparkles, Trophy } from 'lucide-react';
import { formatOneInN, LEAGUE_THEMES } from '../lib/rules';
import type { PlayerCall, WeeklyRolloverNotice } from '../types/prophet';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C2538]/55 p-4 backdrop-blur-sm"
    >
      <div className="prophet-card-sealed animate-true-prophet w-full max-w-md p-7 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-lg">
          <Award className="h-9 w-9" aria-hidden="true" />
        </div>

        <p className="mt-4 inline-flex items-center gap-1 rounded-xl bg-amber-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-900">
          <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
          Sealed Long Shot Landed
        </p>

        <h2
          id="true-prophet-heading"
          className="mt-2 font-display text-3xl font-bold text-[#0C2538]"
        >
          True Prophet!
        </h2>

        <p className="mt-2 text-sm font-semibold text-slate-700">“{call.questionText}”</p>

        <p className="mt-3 font-display text-xl font-bold text-amber-600 tabular-nums">
          {formatOneInN(call.oneInN)} · +{(call.pointsDelta ?? call.worth).toLocaleString()} pts
        </p>

        <p className="mt-2 text-xs text-slate-600">
          Pinned in gold to the top of your Correct Ledger, with a gold mark beside your name in leagues for 7 days.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="btn-chunky mt-6 w-full rounded-2xl border-b-amber-700 bg-[#F59E0B] px-5 py-3 text-sm font-bold text-white hover:bg-amber-500 cursor-pointer"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C2538]/50 p-4 backdrop-blur-sm"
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

        <p className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-500">
          Weekly League Results · {notice.weekKey}
        </p>

        <h2
          id="weekly-notice-heading"
          className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0C2538]"
        >
          {notice.earnedWeeksProphet
            ? "You earned Week's Prophet!"
            : isPromo
              ? `Promoted to ${notice.toLeague}!`
              : isDemo
                ? `Stepped down to ${notice.toLeague}`
                : `Held steady in ${notice.toLeague}`}
        </h2>

        <p className="mt-2 text-sm text-slate-600 tabular-nums">
          Finished #{notice.finalRank} of {notice.groupSize} with{' '}
          <strong>
            {notice.weeklyPoints >= 0 ? '+' : ''}
            {notice.weeklyPoints.toLocaleString()} pts
          </strong>
          .
        </p>

        <button
          type="button"
          onClick={onDismiss}
          className="btn-chunky mt-6 w-full rounded-2xl border-b-[#0369A1] bg-[#0284C7] px-5 py-3 text-sm font-bold text-white hover:bg-sky-600 cursor-pointer"
        >
          Start the new week
        </button>
      </div>
    </div>
  );
};
