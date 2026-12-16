import React from 'react';

interface AdSpotProps {
  name: 'home' | 'board' | 'ledger' | 'league' | 'how-it-works';
  adFree?: boolean;
  /** Board spots require 150px vertical separation above and below from any Yes/No/Lock/Seal buttons */
  spaced?: boolean;
  className?: string;
}

/**
 * Static, non-moving Advertisement placeholder box.
 * Hidden automatically when player.adFree is true.
 * Never rendered inside confirm sheets, recaps, promotion screens, or True Prophet celebrations.
 */
export const AdSpot: React.FC<AdSpotProps> = ({
  name,
  adFree = false,
  spaced = false,
  className = '',
}) => {
  if (adFree) return null;

  return (
    <aside
      aria-label={`Advertisement (${name})`}
      data-ad-spot={name}
      className={`w-full ${spaced ? 'my-[150px]' : 'my-8'} ${className}`}
    >
      <div className="w-full rounded-[20px] border-2 border-dashed border-[var(--line)] bg-[var(--surface)]/75 px-4 py-6 text-center select-none">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
          Advertisement
        </p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Static sponsor space · {name}
        </p>
      </div>
    </aside>
  );
};
