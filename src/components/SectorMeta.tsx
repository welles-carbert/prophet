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
    tint: 'bg-sky-100 text-sky-800',
    iconColor: 'text-sky-600',
    blurb: 'Votes, bills, and policy calls',
  },
  Sports: {
    icon: Trophy,
    tint: 'bg-emerald-100 text-emerald-800',
    iconColor: 'text-emerald-600',
    blurb: 'NFL, NBA, MLB, NHL, Soccer & more',
  },
  'Pop Culture': {
    icon: Sparkles,
    tint: 'bg-rose-100 text-rose-800',
    iconColor: 'text-rose-500',
    blurb: 'Box office, charts, awards & TV',
  },
  Tech: {
    icon: Cpu,
    tint: 'bg-cyan-100 text-cyan-800',
    iconColor: 'text-cyan-600',
    blurb: 'Launches, apps, AI & hardware',
  },
  Business: {
    icon: Briefcase,
    tint: 'bg-amber-100 text-amber-900',
    iconColor: 'text-amber-600',
    blurb: 'Jobs, rates, deals & retail',
  },
  World: {
    icon: Globe2,
    tint: 'bg-teal-100 text-teal-800',
    iconColor: 'text-teal-600',
    blurb: 'Global summits, central banks & travel',
  },
  Science: {
    icon: FlaskConical,
    tint: 'bg-indigo-100 text-indigo-800',
    iconColor: 'text-indigo-600',
    blurb: 'Spaceflight, weather, physics & health',
  },
};

export function formatCountdown(endsIso: string, nowMs: number = Date.now()): {
  label: string;
  locked: boolean;
} {
  const endsMs = new Date(endsIso).getTime();
  if (!Number.isFinite(endsMs)) return { label: 'Ending soon', locked: false };
  const diffMs = endsMs - nowMs;
  if (diffMs <= 0) return { label: 'Ended', locked: true };
  if (diffMs <= 15 * 60 * 1000) {
    const mins = Math.max(1, Math.ceil(diffMs / 60000));
    return { label: `Locked · ends in ${mins}m`, locked: true };
  }
  const totalMins = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days >= 1) {
    return { label: `${days}d ${hours}h left`, locked: false };
  }
  if (hours >= 1) {
    return { label: `${hours}h ${mins}m left`, locked: false };
  }
  return { label: `${mins}m left`, locked: false };
}
