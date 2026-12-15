import React, { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { SECTORS } from '../lib/rules';
import type { Sector } from '../types/prophet';
import { SECTOR_META } from './SectorMeta';

interface OnboardingModalProps {
  initialSectors: Sector[];
  saving: boolean;
  onSave: (sectors: Sector[]) => void;
  onSkip: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  initialSectors,
  saving,
  onSave,
  onSkip,
}) => {
  const [selected, setSelected] = useState<Sector[]>(initialSectors);

  const toggleSector = (sector: Sector) => {
    setSelected((prev) => {
      if (prev.includes(sector)) return prev.filter((s) => s !== sector);
      if (prev.length >= 3) return [...prev.slice(1), sector];
      return [...prev, sector];
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C2538]/45 p-4 backdrop-blur-[2px] overflow-y-auto"
    >
      <div className="prophet-card animate-pop my-auto w-full max-w-xl p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0284C7]">
              <Sparkles className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
              Welcome to Prophet
            </p>
            <h1
              id="onboarding-title"
              className="mt-1 text-2xl sm:text-3xl font-bold text-[#0C2538]"
            >
              What do you love calling?
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Pick your top 3 sectors to shape your Home board. You can change them anytime on your Profile.
            </p>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="text-sm font-semibold text-slate-500 hover:text-[#0284C7] whitespace-nowrap cursor-pointer"
          >
            Skip
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {SECTORS.map((sector) => {
            const meta = SECTOR_META[sector];
            const Icon = meta.icon;
            const isPicked = selected.includes(sector);
            return (
              <button
                key={sector}
                type="button"
                onClick={() => toggleSector(sector)}
                aria-pressed={isPicked}
                className={`btn-chunky flex items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left cursor-pointer ${
                  isPicked
                    ? 'border-[#10B981] border-b-[#059669] bg-emerald-50'
                    : 'border-[#CBE4F6] border-b-[#9CC9E8] bg-white hover:bg-sky-50/70'
                }`}
              >
                <span
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.tint}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-base font-bold text-[#0C2538]">{sector}</p>
                  <p className="text-xs text-slate-500 truncate">{meta.blurb}</p>
                </div>
                {isPicked && (
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#10B981] text-white">
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs font-semibold text-slate-500 tabular-nums">
            {selected.length} of 3 selected
          </p>
          <div className="flex w-full sm:w-auto items-center gap-3">
            <button
              type="button"
              onClick={onSkip}
              disabled={saving}
              className="btn-chunky flex-1 sm:flex-none rounded-2xl border-2 border-[#CBE4F6] border-b-[#9CC9E8] bg-white px-5 py-2.5 text-sm font-bold text-[#0C2538] hover:bg-sky-50 cursor-pointer"
            >
              Skip for now
            </button>
            <button
              type="button"
              onClick={() => onSave(selected)}
              disabled={saving || selected.length === 0}
              className="btn-chunky flex-1 sm:flex-none rounded-2xl border-b-[#059669] bg-[#10B981] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#0EA571] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Start calling'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
