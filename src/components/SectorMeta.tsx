import React from 'react';
import {
  Briefcase,
  Cpu,
  FlaskConical,
  Globe2,
  Landmark,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { Sector } from '../types/prophet';

export const SECTOR_META: Record<
  Sector,
  {
    icon: React.FC<{ className?: string }>;
    tint: string;
    iconColor: string;
    blurb: string;
  }
> = {
  Politics: {
    icon: Landmark,
    tint: 'bg-[var(--brand-soft)] text-[var(--brand)]',
    iconColor: 'text-[var(--brand)]',
    blurb: 'Votes, bills, and policy calls',
  },
  Sports: {
    icon: Trophy,
    tint: 'bg-[var(--yes-soft)] text-[var(--yes)]',
    iconColor: 'text-[var(--yes)]',
    blurb: 'NFL, NBA, MLB, NHL, Soccer & more',
  },
  'Pop Culture': {
    icon: Sparkles,
    tint: 'bg-[var(--no-soft)] text-[var(--no)]',
    iconColor: 'text-[var(--no)]',
    blurb: 'Box office, charts, awards & TV',
  },
  Tech: {
    icon: Cpu,
    tint: 'bg-[#ECEFFA] text-[#36418A]',
    iconColor: 'text-[#36418A]',
    blurb: 'Launches, apps, AI & hardware',
  },
  Business: {
    icon: Briefcase,
    tint: 'bg-[var(--gold-soft)] text-[#7D5200]',
    iconColor: 'text-[#7D5200]',
    blurb: 'Jobs, rates, deals & retail',
  },
  World: {
    icon: Globe2,
    tint: 'bg-[#E6F4F1] text-[#0E6458]',
    iconColor: 'text-[#0E6458]',
    blurb: 'Global summits, central banks & travel',
  },
  Science: {
    icon: FlaskConical,
    tint: 'bg-[#F3E8FF] text-[#5E28A8]',
    iconColor: 'text-[#5E28A8]',
    blurb: 'Spaceflight, weather, physics & health',
  },
};

export function formatCountdown(
  endsIso: string,
  nowMs: number = Date.now(),
  showSeconds = false,
): {
  label: string;
  locked: boolean;
} {
  const endsMs = new Date(endsIso).getTime();
  if (!Number.isFinite(endsMs)) return { label: 'Ending soon', locked: false };
  const diffMs = endsMs - nowMs;
  if (diffMs <= 0) return { label: 'Ended', locked: true };
  if (diffMs <= 15 * 60 * 1000) {
    const mins = Math.max(1, Math.ceil(diffMs / 60000));
    return { label: `Locked · ${mins}m`, locked: true };
  }
  const totalSecs = Math.floor(diffMs / 1000);
  const totalMins = Math.floor(totalSecs / 60);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  const secs = totalSecs % 60;

  if (days >= 1) {
    return { label: `${days}d ${hours}h left`, locked: false };
  }
  if (showSeconds) {
    const pad = (n: number) => String(n).padStart(2, '0');
    if (hours >= 1) {
      return { label: `${hours}h ${pad(mins)}m ${pad(secs)}s`, locked: false };
    }
    return { label: `${mins}m ${pad(secs)}s`, locked: false };
  }
  if (hours >= 1) {
    return { label: `${hours}h ${mins}m left`, locked: false };
  }
  return { label: `${mins}m left`, locked: false };
}
