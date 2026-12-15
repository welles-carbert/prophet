import React from 'react';
import { Clock, Flame, ShieldCheck, Sparkles, Users } from 'lucide-react';
import {
  computeOneInN,
  computeWinWorth,
  formatCrowdSummary,
  formatOneInN,
  getSideChance,
  isLongShot,
  isQuestionOpenForCall,
} from '../lib/rules';
import type { CallSide, PlayerCall, QuestionItem } from '../types/prophet';
import { formatCountdown, SECTOR_META } from './SectorMeta';

interface QuestionCardProps {
  question: QuestionItem;
  existingCall?: PlayerCall;
  nowMs: number;
  onSelectSide: (question: QuestionItem, side: CallSide) => void;
}

export const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  existingCall,
  nowMs,
  onSelectSide,
}) => {
  const meta = SECTOR_META[question.sector];
  const SectorIcon = meta.icon;
  const countdown = formatCountdown(question.ends, nowMs);
  const isOpen = isQuestionOpenForCall(question.ends, question.outcome, nowMs);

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

  return (
    <article
      data-testid={`question-card-${question.id}`}
      className={`${isSealed ? 'prophet-card-sealed' : 'prophet-card'} flex flex-col justify-between p-5 transition-transform duration-150`}
    >
      <div>
        {/* Top metadata row: sector icon + label + countdown + optional Long shot tag */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${meta.tint}`}
            >
              <SectorIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-[#164E63] truncate">
              {question.sector}
              {question.sub ? ` · ${question.sub}` : ''}
            </span>
            {hasLongShotSide && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 whitespace-nowrap">
                <Flame className="h-3 w-3 text-amber-600" aria-hidden="true" />
                Long shot
              </span>
            )}
          </div>

          <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums whitespace-nowrap">
            <Clock className="h-3.5 w-3.5 text-[#0284C7]" aria-hidden="true" />
            {countdown.label}
          </span>
        </div>

        {/* Question text */}
        <h3 className="mt-3 text-[17px] leading-snug font-semibold text-[#0C2538]">
          {question.text}
        </h3>
      </div>

      {/* Action zone OR Crowd Reveal card */}
      <div className="mt-4">
        {existingCall ? (
          <div
            data-testid={`crowd-reveal-${question.id}`}
            className={`animate-pop rounded-2xl border-2 px-4 py-3 ${
              isSealed
                ? 'border-amber-300 bg-amber-50/90'
                : existingCall.side === 'yes'
                  ? 'border-emerald-200 bg-emerald-50/80'
                  : 'border-rose-200 bg-rose-50/80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold text-white ${
                    existingCall.side === 'yes' ? 'bg-[#10B981]' : 'bg-[#F43F5E]'
                  }`}
                >
                  You called {existingCall.side === 'yes' ? 'Yes' : 'No'}
                </span>
                <span className="text-xs font-bold text-[#0C2538] tabular-nums">
                  {formatOneInN(existingCall.oneInN)} · +{existingCall.worth.toLocaleString()}
                </span>
              </div>

              {isSealed && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Sealed
                </span>
              )}
            </div>

            <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Users className="h-3.5 w-3.5 text-[#0284C7] shrink-0" aria-hidden="true" />
              <span>{crowdCard?.text}</span>
            </p>
          </div>
        ) : !isOpen ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-xs font-semibold text-slate-500">
            Calls locked 15 minutes before end
          </div>
        ) : (
          <div>
            {/* Crowd split intentionally hidden until the player calls */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onSelectSide(question, 'yes')}
                aria-label={`Call Yes on ${question.text}, worth +${yesWorth}`}
                className="btn-chunky flex items-center justify-center gap-1.5 rounded-2xl border-b-[#059669] bg-[#10B981] px-3 py-3 text-sm font-bold text-white hover:bg-[#0EA571] focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 cursor-pointer whitespace-nowrap"
              >
                <span>Yes</span>
                <span className="opacity-80">·</span>
                <span className="tabular-nums">+{yesWorth.toLocaleString()}</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectSide(question, 'no')}
                aria-label={`Call No on ${question.text}, worth +${noWorth}`}
                className="btn-chunky flex items-center justify-center gap-1.5 rounded-2xl border-b-[#BE123C] bg-[#F43F5E] px-3 py-3 text-sm font-bold text-white hover:bg-[#E11D48] focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-300 cursor-pointer whitespace-nowrap"
              >
                <span>No</span>
                <span className="opacity-80">·</span>
                <span className="tabular-nums">+{noWorth.toLocaleString()}</span>
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0284C7]" aria-hidden="true" />
                Crowd split unlocks after you call
              </span>
              <span className="tabular-nums font-medium">Wrong: −100</span>
            </div>
          </div>
        )}
      </div>
    </article>
  );
};
