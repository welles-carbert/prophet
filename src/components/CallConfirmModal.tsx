import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import {
  computeOneInN,
  computeWinWorth,
  formatOneInN,
  getCentralDateKey,
  getCentralWeekKey,
  getSideChance,
  isSealEligible,
  TRUE_PROPHET_MIN_N,
} from '../lib/rules';
import type { CallSide, PlayerProfile, QuestionItem } from '../types/prophet';

interface CallConfirmModalProps {
  question: QuestionItem;
  side: CallSide;
  profile: PlayerProfile;
  submitting: boolean;
  error: string | null;
  onConfirm: (seal: boolean) => void;
  onClose: () => void;
}

/**
 * Confirm sheet before locking a call.
 * Shows both numbers clearly ("Right: +300 · Wrong: −100") and optional Seal toggle for 1-in-10+ long shots.
 * Never contains advertisements.
 */
export const CallConfirmModal: React.FC<CallConfirmModalProps> = ({
  question,
  side,
  profile,
  submitting,
  error,
  onConfirm,
  onClose,
}) => {
  const [seal, setSeal] = useState(false);

  const sideChance = getSideChance(question.p_frozen, side);
  const oneInN = computeOneInN(sideChance);
  const worth = computeWinWorth(sideChance);
  const eligibleForSeal = isSealEligible(oneInN);
  const trueProphetShot = oneInN >= TRUE_PROPHET_MIN_N;

  const todayKey = getCentralDateKey();
  const weekKey = getCentralWeekKey();
  const sealAvailableForBoard =
    question.when === 'today'
      ? profile.lastTodaySealDate !== todayKey
      : profile.lastWeekSealKey !== weekKey;

  const canSeal = eligibleForSeal && sealAvailableForBoard;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-call-heading"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2538]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="prophet-card animate-pop w-full max-w-md p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">
              Confirm your call
            </p>
            <h2
              id="confirm-call-heading"
              className="mt-1 text-xl font-bold leading-snug text-[#0C2538]"
            >
              {question.text}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirm sheet"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-sky-50 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Pick summary & exact Right / Wrong score line */}
        <div className="mt-4 rounded-2xl border-2 border-[#CBE4F6] bg-[#F4FAFF] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-600">Your pick</span>
            <span
              className={`rounded-xl px-3 py-1 text-sm font-bold text-white ${
                side === 'yes' ? 'bg-[#10B981]' : 'bg-[#F43F5E]'
              }`}
            >
              {side === 'yes' ? 'Yes' : 'No'} · {formatOneInN(oneInN)}
            </span>
          </div>

          <p
            data-testid="confirm-score-line"
            className="mt-3 text-center text-base font-bold text-[#0C2538] tabular-nums"
          >
            <span className="text-[#059669]">Right: +{worth.toLocaleString()}</span>
            <span className="mx-2 text-slate-400">·</span>
            <span className="text-[#E11D48]">Wrong: −100</span>
          </p>
        </div>

        {/* Optional Seal toggle on 1-in-10+ long shots */}
        {eligibleForSeal && (
          <div
            className={`mt-4 rounded-2xl border-2 p-4 ${
              seal
                ? 'border-amber-400 bg-amber-50'
                : 'border-amber-200 bg-amber-50/40'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-bold text-amber-900">
                  <Sparkles className="h-4 w-4 text-amber-500" aria-hidden="true" />
                  Place your {question.when === 'today' ? "Today's" : "Week's"} Seal
                </p>
                <p className="mt-1 text-xs text-amber-800/90">
                  {!sealAvailableForBoard
                    ? question.when === 'today'
                      ? "You already used today's Seal."
                      : "You already used this week's Seal."
                    : trueProphetShot
                      ? '1 in 20+ long shot! If this lands while Sealed, you earn the rare True Prophet tag. No extra points.'
                      : 'Marks this long shot as your signature prophecy. Sealed cards glow gold. No extra points.'}
                </p>
              </div>
              <input
                type="checkbox"
                id="seal-call-toggle"
                aria-label="Seal this long shot call"
                disabled={!canSeal || submitting}
                checked={seal}
                onChange={(e) => setSeal(e.target.checked)}
                className="mt-1 h-5 w-5 accent-amber-500 cursor-pointer disabled:opacity-40"
              />
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"
          >
            {error}
          </div>
        )}

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="btn-chunky flex-1 rounded-2xl border-2 border-[#CBE4F6] border-b-[#9CC9E8] bg-white px-4 py-3 text-sm font-bold text-[#0C2538] hover:bg-sky-50 cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(seal)}
            disabled={submitting}
            className={`btn-chunky flex-[1.5] rounded-2xl px-4 py-3 text-sm font-bold text-white cursor-pointer disabled:opacity-50 ${
              seal
                ? 'border-b-amber-700 bg-[#F59E0B] hover:bg-amber-500'
                : 'border-b-[#0369A1] bg-[#0284C7] hover:bg-sky-600'
            }`}
          >
            {submitting ? 'Locking...' : seal ? 'Seal & Lock it' : 'Lock it'}
          </button>
        </div>
      </div>
    </div>
  );
};
