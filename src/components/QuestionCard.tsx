import React, { useState } from 'react';
import { Clock, Flame, Lock, ShieldCheck, Sparkles, Users } from 'lucide-react';
import {
  computeOneInN,
  computeWinWorth,
  DEFAULT_QUESTION_SUMMARY,
  formatCrowdSummary,
  formatOneInN,
  getSideChance,
  isLongShot,
  isOverADayQuestion,
  isQuestionOpenForCall,
} from '../lib/rules';
import type { CallSide, PlayerCall, QuestionItem } from '../types/prophet';
import { formatCountdown, SECTOR_META } from './SectorMeta';

interface QuestionCardProps {
  question: QuestionItem;
  existingCall?: PlayerCall;
  nowMs: number;
  isSignedIn?: boolean;
  selectedSide?: CallSide | null;
  showLiveSeconds?: boolean;
  guideStep?: 1 | 3 | null;
  onSkipGuide?: () => void;
  onFinishGuide?: () => void;
  onSelectSide: (question: QuestionItem, side: CallSide) => void;
}

export const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  existingCall,
  nowMs,
  isSignedIn = false,
  selectedSide = null,
  showLiveSeconds = false,
  guideStep = null,
  onSkipGuide,
  onFinishGuide,
  onSelectSide,
}) => {
  const [summaryExpanded, setSummaryExpanded] = useState(false);

  const meta = SECTOR_META[question.sector];
  const SectorIcon = meta.icon;
  const countdown = formatCountdown(question.ends, nowMs, showLiveSeconds);
  const isOpen = isQuestionOpenForCall(question.ends, question.outcome, nowMs);
  const needsAccount = !isSignedIn && !existingCall && isOverADayQuestion(question, nowMs);

  const yesChance = getSideChance(question.p_frozen, 'yes');
  const noChance = getSideChance(question.p_frozen, 'no');
  const yesWorth = computeWinWorth(yesChance);
  const noWorth = computeWinWorth(noChance);
  const yesN = computeOneInN(yesChance);
  const noN = computeOneInN(noChance);

  const hasLongShotSide = isLongShot(yesN) || isLongShot(noN);
  const isSealed = Boolean(existingCall?.sealed);
  const crowdCard = existingCall
    ? formatCrowdSummary(existingCall.side, question.calls_yes, question.calls_no)
    : null;

  const summaryText =
    question.summary && question.summary.trim().length > 0
      ? question.summary.trim()
      : DEFAULT_QUESTION_SUMMARY;
  const canExpandSummary = summaryText.length > 96;

  const cardClass = isSealed
    ? 'prophet-card-sealed'
    : hasLongShotSide
      ? 'prophet-card-longshot'
      : 'prophet-card';

  return (
    <article
      data-testid={`question-card-${question.id}`}
      className={`${cardClass} ${
        guideStep ? 'ring-4 ring-[var(--brand)]/35' : ''
      } flex flex-col justify-between p-5 transition-transform duration-150`}
    >
      <div>
        {/* First-call guide Step 1 tooltip */}
        {guideStep === 1 && !existingCall && (
          <div
            data-testid="first-call-guide-step-1"
            className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-[var(--ink)] px-3.5 py-2.5 text-xs text-white animate-pop"
          >
            <div>
              <span className="font-extrabold text-[var(--gold)]">Step 1 of 3 · </span>
              <span className="font-semibold">
                Tap <strong>Yes</strong> or <strong>No</strong> below to try your first call!
              </span>
            </div>
            {onSkipGuide && (
              <button
                type="button"
                onClick={onSkipGuide}
                className="shrink-0 font-bold text-white/75 underline hover:text-white cursor-pointer"
              >
                Skip guide
              </button>
            )}
          </div>
        )}

        {/* Top metadata row: sector icon + label + SAMPLE/Long shot/Account chips + countdown */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span
              className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${meta.tint}`}
            >
              <SectorIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-[var(--ink)] font-bold truncate">
              {question.sector}
              {question.sub ? ` · ${question.sub}` : ''}
            </span>
            {hasLongShotSide && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--gold)]/60 bg-[var(--gold-soft)] px-2 py-0.5 text-[11px] font-bold text-[#7D5200] whitespace-nowrap">
                <Flame className="h-3 w-3 text-[var(--gold)]" aria-hidden="true" />
                Long shot
              </span>
            )}
            {needsAccount && (
              <span
                data-testid="account-needed-badge"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--brand)] whitespace-nowrap"
              >
                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                Account for multi-day
              </span>
            )}
            {question.sample && (
              <span
                data-testid="sample-badge"
                className="inline-flex items-center rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted)] whitespace-nowrap"
              >
                SAMPLE
              </span>
            )}
          </div>

          <span
            className={`inline-flex items-center gap-1 tabular-nums whitespace-nowrap font-bold ${
              showLiveSeconds ? 'text-[var(--brand)]' : 'text-[var(--muted)]'
            }`}
          >
            <Clock className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            {countdown.label}
          </span>
        </div>

        {/* Question text */}
        <h3 className="mt-3 text-[17px] leading-snug font-bold text-[var(--ink)]">
          {question.text}
        </h3>

        {/* Free plain-English summary (Part B: 2 lines with More/Less expand) */}
        <div className="mt-2">
          <p
            data-testid={`question-summary-${question.id}`}
            className={`text-xs leading-relaxed text-[var(--muted)] ${
              summaryExpanded ? '' : 'line-clamp-2'
            }`}
          >
            {summaryText}
          </p>
          {canExpandSummary && (
            <button
              type="button"
              onClick={() => setSummaryExpanded((v) => !v)}
              className="mt-1 text-xs font-bold text-[var(--brand)] hover:underline cursor-pointer"
            >
              {summaryExpanded ? 'Less' : 'More'}
            </button>
          )}
        </div>
      </div>

      {/* Action zone OR Crowd Reveal card */}
      <div className="mt-4">
        {existingCall ? (
          <div className="space-y-2">
            {guideStep === 3 && (
              <div
                data-testid="first-call-guide-step-3"
                className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--ink)] px-3.5 py-2.5 text-xs text-white animate-pop"
              >
                <div>
                  <span className="font-extrabold text-[var(--gold)]">Step 3 of 3 · </span>
                  <span className="font-semibold">
                    Locked &amp; Sealed! The crowd split is now unlocked below.
                  </span>
                </div>
                {onFinishGuide && (
                  <button
                    type="button"
                    onClick={onFinishGuide}
                    className="shrink-0 rounded-xl bg-[var(--brand)] px-2.5 py-1 font-bold text-white cursor-pointer"
                  >
                    Got it
                  </button>
                )}
              </div>
            )}

            <div
              data-testid={`crowd-reveal-${question.id}`}
              className={`animate-pop rounded-2xl border-2 px-4 py-3 ${
                isSealed
                  ? 'border-[var(--gold)] bg-[var(--gold-soft)]/70'
                  : existingCall.side === 'yes'
                    ? 'border-[var(--yes)] bg-[var(--yes-soft)]'
                    : 'border-[var(--no)] bg-[var(--no-soft)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold text-white ${
                      existingCall.side === 'yes' ? 'bg-[var(--yes)]' : 'bg-[var(--no)]'
                    }`}
                  >
                    You called {existingCall.side === 'yes' ? 'Yes' : 'No'}
                  </span>
                  <span className="text-xs font-bold text-[var(--ink)] tabular-nums">
                    {formatOneInN(existingCall.oneInN)} · +{existingCall.worth.toLocaleString()}
                  </span>
                </div>

                {isSealed && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--gold)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--ink)]">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Sealed
                  </span>
                )}
              </div>

              <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                <Users className="h-3.5 w-3.5 text-[var(--brand)] shrink-0" aria-hidden="true" />
                <span>{crowdCard?.text}</span>
              </p>
            </div>
          </div>
        ) : !isOpen ? (
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3 text-center text-xs font-semibold text-[var(--muted)]">
            Calls locked 15 minutes before end
          </div>
        ) : (
          <div>
            {/* Soft-filled Yes / No buttons showing "Yes · 1 in 6 · +500" */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-selected={selectedSide === 'yes' ? 'true' : 'false'}
                onClick={() => onSelectSide(question, 'yes')}
                aria-label={`Call Yes on ${question.text}, ${formatOneInN(yesN)}, worth +${yesWorth}`}
                className="btn-chunky btn-yes-soft flex items-center justify-center gap-1 whitespace-nowrap rounded-2xl px-2 py-2.5 text-xs font-bold focus:outline-none focus-visible:ring-4 focus-visible:ring-[var(--yes)]/30 cursor-pointer tabular-nums"
              >
                <span>Yes</span>
                <span className="opacity-65">·</span>
                <span>{formatOneInN(yesN)}</span>
                <span className="opacity-65">·</span>
                <span>+{yesWorth.toLocaleString()}</span>
              </button>

              <button
                type="button"
                data-selected={selectedSide === 'no' ? 'true' : 'false'}
                onClick={() => onSelectSide(question, 'no')}
                aria-label={`Call No on ${question.text}, ${formatOneInN(noN)}, worth +${noWorth}`}
                className="btn-chunky btn-no-soft flex items-center justify-center gap-1 whitespace-nowrap rounded-2xl px-2 py-2.5 text-xs font-bold focus:outline-none focus-visible:ring-4 focus-visible:ring-[var(--no)]/30 cursor-pointer tabular-nums"
              >
                <span>No</span>
                <span className="opacity-65">·</span>
                <span>{formatOneInN(noN)}</span>
                <span className="opacity-65">·</span>
                <span>+{noWorth.toLocaleString()}</span>
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--muted)]">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                Crowd split unlocks after you call
              </span>
              <span className="tabular-nums font-semibold">Wrong: −100</span>
            </div>
          </div>
        )}
      </div>
    </article>
  );
};
