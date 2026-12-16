import React, { useEffect } from 'react';
import { CalendarClock, LogIn, Sparkles, X } from 'lucide-react';
import {
  computeOneInN,
  computeWinWorth,
  DEFAULT_QUESTION_SUMMARY,
  formatOneInN,
  getSideChance,
  isOverADayQuestion,
  TRUE_PROPHET_MIN_N,
} from '../lib/rules';
import type { CallSide, QuestionItem } from '../types/prophet';

interface CallConfirmModalProps {
  question: QuestionItem;
  side: CallSide;
  isSignedIn: boolean;
  nowMs: number;
  submitting: boolean;
  error: string | null;
  showGuideStep2?: boolean;
  onSkipGuide?: () => void;
  onConfirm: (seal: boolean) => void;
  onSignIn: () => void;
  onClose: () => void;
}

/**
 * Confirm sheet before locking a call.
 * Daily picks (<= 24h) can be locked right away without an account.
 * Over-a-day picks (> 24h) prompt Google sign-in so Prophet can track the account and pick.
 * Never contains advertisements.
 */
export const CallConfirmModal: React.FC<CallConfirmModalProps> = ({
  question,
  side,
  isSignedIn,
  nowMs,
  submitting,
  error,
  showGuideStep2 = false,
  onSkipGuide,
  onConfirm,
  onSignIn,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const sideChance = getSideChance(question.p_frozen, side);
  const oneInN = computeOneInN(sideChance);
  const worth = computeWinWorth(sideChance);
  const trueProphetShot = oneInN >= TRUE_PROPHET_MIN_N;
  const overADay = isOverADayQuestion(question, nowMs);
  const requiresAccount = !isSignedIn && overADay;
  const isGuestDailyPick = !isSignedIn && !overADay;
  const fullSummary =
    question.summary && question.summary.trim().length > 0
      ? question.summary.trim()
      : DEFAULT_QUESTION_SUMMARY;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-call-heading"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--ink)]/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="prophet-card-sealed animate-pop w-full max-w-md p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {showGuideStep2 && (
          <div
            data-testid="first-call-guide-step-2"
            className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-[var(--ink)] px-3.5 py-2.5 text-xs text-white"
          >
            <div>
              <span className="font-extrabold text-[var(--gold)]">Step 2 of 3 · </span>
              <span className="font-semibold">
                Check what resolves Yes, then tap <strong>Seal &amp; Lock it</strong>!
              </span>
            </div>
            {onSkipGuide && (
              <button
                type="button"
                onClick={onSkipGuide}
                className="shrink-0 font-bold text-white/75 underline hover:text-white cursor-pointer"
              >
                Skip
              </button>
            )}
          </div>
        )}

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#7D5200]">
              Confirm &amp; Seal your call
            </p>
            <h2
              id="confirm-call-heading"
              className="mt-1 text-xl font-bold leading-snug text-[var(--ink)]"
            >
              {question.text}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirm sheet"
            className="rounded-xl p-1.5 text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Full plain-English summary so player knows exact resolution condition */}
        <div
          data-testid="confirm-full-summary"
          className="mt-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3 text-xs leading-relaxed text-[var(--ink)]"
        >
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--muted)]">
            How this resolves
          </p>
          <p className="mt-1 font-medium">{fullSummary}</p>
        </div>

        {/* Pick summary & exact Right / Wrong score line */}
        <div className="mt-3.5 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[var(--muted)]">Your pick</span>
            <span
              className={`rounded-xl px-3 py-1 text-sm font-bold text-white ${
                side === 'yes' ? 'bg-[var(--yes)]' : 'bg-[var(--no)]'
              }`}
            >
              {side === 'yes' ? 'Yes' : 'No'} · {formatOneInN(oneInN)}
            </span>
          </div>

          <p
            data-testid="confirm-score-line"
            className="mt-3 text-center text-base font-bold text-[var(--ink)] tabular-nums"
          >
            <span className="text-[var(--yes)]">Right: +{worth.toLocaleString()}</span>
            <span className="mx-2 text-[var(--muted)]">·</span>
            <span className="text-[var(--no)]">Wrong: −100</span>
          </p>
        </div>

        {/* Multi-day account gate OR Every pick is Sealed notice */}
        {requiresAccount ? (
          <div
            data-testid="over-a-day-account-notice"
            className="mt-3.5 rounded-2xl border-2 border-[var(--brand)]/40 bg-[var(--brand-soft)] p-3.5"
          >
            <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--brand)]">
              <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
              Account needed for multi-day picks
            </p>
            <p className="mt-1 text-xs text-[var(--ink)]/85 leading-relaxed">
              This question settles in more than a day. Sign in with Google so Prophet can track your account and score this pick when it finishes. Daily picks (under 24 hours) never require an account.
            </p>
          </div>
        ) : (
          <div className="mt-3.5 rounded-2xl border-2 border-[var(--gold)] bg-[var(--gold-soft)] p-3.5">
            <p className="flex items-center gap-1.5 text-sm font-bold text-[#7D5200]">
              <Sparkles className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
              Every pick is Sealed
            </p>
            <p className="mt-1 text-xs text-[#6B4600]">
              {trueProphetShot
                ? '1 in 20+ long shot! Because every pick is Sealed, landing this earns the rare True Prophet tag.'
                : isGuestDailyPick
                  ? 'Daily pick — no account needed! Saved in this browser and automatically Sealed in gold.'
                  : 'This call is automatically Sealed in gold on the board and in your calls. Land any 1 in 20+ pick to earn True Prophet.'}
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3.5 rounded-2xl border-2 border-[var(--no)]/35 bg-[var(--no-soft)] px-4 py-3 text-sm font-semibold text-[var(--no)]"
          >
            {error}
          </div>
        )}

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="btn-chunky flex-1 rounded-2xl border-2 border-[var(--line)] border-b-[#C9C1DE] bg-[var(--surface)] px-4 py-3 text-sm font-bold text-[var(--ink)] hover:bg-[var(--bg)] cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          {!requiresAccount ? (
            <button
              type="button"
              data-testid="confirm-lock-btn"
              onClick={() => onConfirm(true)}
              disabled={submitting}
              className="btn-chunky flex-[1.6] rounded-2xl border-b-[#9E6900] bg-[var(--gold)] px-4 py-3 text-sm font-extrabold text-[var(--ink)] hover:brightness-105 cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Sealing...' : 'Seal & Lock it'}
            </button>
          ) : (
            <button
              type="button"
              data-testid="confirm-signin-btn"
              onClick={onSignIn}
              disabled={submitting}
              className="btn-chunky flex-[1.6] inline-flex items-center justify-center gap-1.5 rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-4 py-3 text-sm font-bold text-white hover:brightness-110 cursor-pointer disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Sign in with Google to Lock
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
