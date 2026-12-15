import React from 'react';
import { Sparkles, X } from 'lucide-react';
import {
  computeOneInN,
  computeWinWorth,
  formatOneInN,
  getSideChance,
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
 * Shows both numbers clearly ("Right: +300 · Wrong: −100"). Every pick is automatically Sealed in gold.
 * Never contains advertisements.
 */
export const CallConfirmModal: React.FC<CallConfirmModalProps> = ({
  question,
  side,
  submitting,
  error,
  onConfirm,
  onClose,
}) => {
  const sideChance = getSideChance(question.p_frozen, side);
  const oneInN = computeOneInN(sideChance);
  const worth = computeWinWorth(sideChance);
  const trueProphetShot = oneInN >= TRUE_PROPHET_MIN_N;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-call-heading"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2538]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="prophet-card-sealed animate-pop w-full max-w-md p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-600">
              Confirm &amp; Seal your call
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

        {/* Every pick is Sealed notice */}
        <div className="mt-4 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4">
          <p className="flex items-center gap-1.5 text-sm font-bold text-amber-900">
            <Sparkles className="h-4 w-4 text-amber-500" aria-hidden="true" />
            Every pick is Sealed
          </p>
          <p className="mt-1 text-xs text-amber-800/90">
            {trueProphetShot
              ? '1 in 20+ long shot! Because every pick is Sealed, landing this earns the rare True Prophet tag.'
              : 'This call is automatically Sealed in gold on the board and in your calls. Land any 1 in 20+ pick to earn True Prophet.'}
          </p>
        </div>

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
            onClick={() => onConfirm(true)}
            disabled={submitting}
            className="btn-chunky flex-[1.5] rounded-2xl border-b-amber-700 bg-[#F59E0B] px-4 py-3 text-sm font-bold text-white hover:bg-amber-500 cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Sealing...' : 'Seal & Lock it'}
          </button>
        </div>
      </div>
    </div>
  );
};
