import React, { useState } from 'react';
import { Check, ExternalLink, Flame, History, Send, Share2, Sparkles } from 'lucide-react';
import type { TimeMachineDayState, TimeMachineTier } from '../types/prophet';

interface TimeMachineViewProps {
  dayState: TimeMachineDayState | null;
  loading: boolean;
  onSubmitGuess: (promptId: string, guess: string) => Promise<void>;
}

const TIER_STYLES: Record<
  TimeMachineTier,
  { label: string; badge: string; border: string; bg: string }
> = {
  common: {
    label: 'Common · +100',
    badge: 'bg-[var(--yes)] text-white',
    border: 'border-[var(--yes)]/35',
    bg: 'bg-[var(--yes-soft)]/70',
  },
  uncommon: {
    label: 'Uncommon · +300',
    badge: 'bg-[#4E6196] text-white',
    border: 'border-[#CCD4E8]',
    bg: 'bg-[#EEF1F8]',
  },
  rare: {
    label: 'Rare · +700',
    badge: 'bg-[var(--brand)] text-white',
    border: 'border-[var(--brand)]/35',
    bg: 'bg-[var(--brand-soft)]/70',
  },
  deep: {
    label: 'Deep Cut · +1,500',
    badge: 'bg-[var(--gold)] text-[var(--ink)] font-extrabold',
    border: 'border-[var(--gold)]',
    bg: 'bg-[var(--gold-soft)]/80',
  },
  miss: {
    label: 'Not in the records · 0',
    badge: 'bg-[var(--muted)] text-white',
    border: 'border-[var(--line)]',
    bg: 'bg-[var(--bg)]',
  },
};

export const TimeMachineView: React.FC<TimeMachineViewProps> = ({
  dayState,
  loading,
  onSubmitGuess,
}) => {
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [copiedShare, setCopiedShare] = useState(false);

  if (loading || !dayState) {
    return (
      <div className="prophet-card p-8 text-center">
        <p className="font-display text-lg font-bold text-[var(--ink)]">
          Warming up today’s Time Machine...
        </p>
      </div>
    );
  }

  const answeredCount = Object.keys(dayState.results).length;
  const allDone = answeredCount >= dayState.prompts.length;

  const handleSubmit = async (e: React.FormEvent, promptId: string) => {
    e.preventDefault();
    const text = (inputs[promptId] ?? '').trim();
    if (text.length < 2) {
      setErrors((prev) => ({
        ...prev,
        [promptId]: 'Type a historical event, person, or milestone.',
      }));
      return;
    }
    setSubmittingId(promptId);
    setErrors((prev) => ({ ...prev, [promptId]: '' }));
    try {
      await onSubmitGuess(promptId, text);
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        [promptId]: err instanceof Error ? err.message : 'Could not check your answer.',
      }));
    } finally {
      setSubmittingId(null);
    }
  };

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(dayState.shareText);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2200);
    } catch {
      setCopiedShare(true);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <section className="prophet-card p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--brand)]">
              <History className="h-4 w-4 text-[var(--yes)]" aria-hidden="true" />
              Daily Side Game · Time Machine #{dayState.puzzleNumber}
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
              How deep is your memory?
            </h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              5 prompts a day, the same for everyone. Deeper, rarer answers score more: Common (100), Uncommon (300), Rare (700), Deep Cut (1,500). Separate from weekly leagues.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="rounded-2xl border-2 border-[var(--line)] bg-[var(--bg)] px-4 py-2.5 text-center min-w-[92px]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Today
              </p>
              <p className="font-display text-2xl font-bold text-[var(--brand)] tabular-nums">
                {dayState.totalScore.toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border-2 border-[var(--gold)] bg-[var(--gold-soft)] px-4 py-2.5 text-center min-w-[92px]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#7D5200]">
                Streak
              </p>
              <p className="font-display text-2xl font-bold text-[#7D5200] tabular-nums inline-flex items-center gap-1">
                <Flame className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" />
                {dayState.streak}
              </p>
            </div>
          </div>
        </div>

        {/* Progress + Share Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
          <div className="flex items-center gap-2 text-lg" aria-label="Daily result emojis">
            {dayState.prompts.map((p) => {
              const r = dayState.results[p.id];
              return (
                <span
                  key={p.id}
                  title={r ? `${p.yearOrEra}: ${r.tier}` : `${p.yearOrEra}: unanswered`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg)] text-base"
                >
                  {r ? r.emoji : '⬜'}
                </span>
              );
            })}
            <span className="ml-2 text-xs font-bold text-[var(--muted)] tabular-nums">
              {answeredCount} / {dayState.prompts.length} answered
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyShare()}
            disabled={answeredCount === 0}
            className="btn-chunky inline-flex items-center gap-1.5 rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-45 cursor-pointer"
          >
            {copiedShare ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                Copied share line!
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Share score
              </>
            )}
          </button>
        </div>

        {allDone && (
          <div className="mt-4 rounded-2xl border-2 border-[var(--yes)]/35 bg-[var(--yes-soft)] px-4 py-3 text-xs font-bold text-[var(--yes)]">
            <Sparkles className="mr-1.5 inline h-4 w-4" aria-hidden="true" />
            All 5 complete! Share strip:{' '}
            <span className="font-mono">{dayState.shareText.replace('\n', ' · ')}</span>
          </div>
        )}
      </section>

      {/* 5 Daily Prompts */}
      <div className="space-y-4">
        {dayState.prompts.map((prompt, idx) => {
          const result = dayState.results[prompt.id];
          const style = result ? TIER_STYLES[result.tier] : null;
          const err = errors[prompt.id];

          return (
            <article key={prompt.id} className="prophet-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <span className="text-[var(--brand)]">
                  Prompt {idx + 1} of {dayState.prompts.length} · {prompt.yearOrEra}
                </span>
              </div>

              <h2 className="mt-1.5 font-display text-lg sm:text-xl font-bold text-[var(--ink)]">
                {prompt.prompt}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--muted)]">Hint: {prompt.hint}</p>

              {result && style ? (
                <div
                  className={`animate-pop mt-4 rounded-2xl border-2 p-4 ${style.border} ${style.bg}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg" aria-hidden="true">
                        {result.emoji}
                      </span>
                      <span className={`rounded-xl px-2.5 py-1 text-xs font-bold ${style.badge}`}>
                        {style.label}
                      </span>
                    </div>
                    {result.rarityPct !== null && (
                      <span className="text-xs font-bold text-[var(--muted)] tabular-nums">
                        {result.rarityPct}% of players named this
                      </span>
                    )}
                  </div>

                  {result.matched ? (
                    <div className="mt-2.5 space-y-1">
                      <p className="text-sm font-bold text-[var(--ink)]">
                        Matched: {result.canonicalAnswer}
                      </p>
                      <p className="text-sm text-[var(--ink)]/90">{result.fact}</p>
                      {result.sourceUrl && (
                        <a
                          href={result.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--brand)] hover:underline"
                        >
                          Source
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-[var(--muted)]">
                      “{result.guess}” — Not in the records for this prompt.
                    </p>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleSubmit(e, prompt.id)}
                  className="mt-4 flex flex-col sm:flex-row gap-2.5"
                >
                  <label htmlFor={`tm-input-${prompt.id}`} className="sr-only">
                    Your answer for {prompt.prompt}
                  </label>
                  <input
                    id={`tm-input-${prompt.id}`}
                    type="text"
                    value={inputs[prompt.id] ?? ''}
                    onChange={(e) =>
                      setInputs((prev) => ({ ...prev, [prompt.id]: e.target.value }))
                    }
                    placeholder="Type an event, milestone, or name..."
                    disabled={submittingId === prompt.id}
                    className="flex-1 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--brand)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submittingId === prompt.id}
                    className="btn-chunky inline-flex items-center justify-center gap-1.5 rounded-2xl border-b-[#075649] bg-[var(--yes)] px-5 py-2.5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {submittingId === prompt.id ? 'Checking...' : 'Check'}
                  </button>
                </form>
              )}

              {err && (
                <p role="alert" className="mt-2 text-xs font-bold text-[var(--no)]">
                  {err}
                </p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
