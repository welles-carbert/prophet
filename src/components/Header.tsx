import React, { useState } from 'react';
import {
  BookOpenCheck,
  Compass,
  History,
  Home,
  ListChecks,
  Menu,
  Sparkles,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { LEAGUE_THEMES } from '../lib/rules';
import type { PlayerProfile } from '../types/prophet';

export type AppView =
  | 'home'
  | 'board'
  | 'ledger'
  | 'calls'
  | 'league'
  | 'time-machine'
  | 'profile'
  | 'house'
  | 'how-it-works'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'disclosure';

interface HeaderProps {
  currentView: AppView;
  profile: PlayerProfile | null;
  onNavigate: (view: AppView) => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'board', label: 'Board', icon: Compass },
  { id: 'ledger', label: 'Ledger', icon: BookOpenCheck },
  { id: 'calls', label: 'Calls', icon: ListChecks },
  { id: 'league', label: 'League', icon: Trophy },
  { id: 'time-machine', label: 'Time Machine', icon: History },
];

export const Header: React.FC<HeaderProps> = ({ currentView, profile, onNavigate }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const leagueTheme = profile ? LEAGUE_THEMES[profile.league] : LEAGUE_THEMES.Novice;

  const handleNav = (view: AppView) => {
    setMenuOpen(false);
    onNavigate(view);
  };

  return (
    <header className="sticky top-0 z-40 border-b-2 border-[#CBE4F6] bg-white/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-4">
        {/* Zone 1: Brand mark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2 text-left cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] rounded-xl"
        >
          <span className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0284C7] to-[#10B981] text-white shadow-sm">
            <Sparkles className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
          </span>
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0C2538]">
            Prophet
          </span>
        </button>

        {/* Zone 2: Primary navigation (Desktop) — House is intentionally NOT in public nav */}
        <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0284C7] text-white'
                    : 'text-[#1E3A5F] hover:bg-sky-50 hover:text-[#0284C7]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Profile button + Mobile menu toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          <button
            type="button"
            onClick={() => handleNav('profile')}
            aria-label="Open Profile"
            className={`inline-flex items-center gap-1.5 sm:gap-2 rounded-2xl border-2 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
              currentView === 'profile'
                ? 'border-[#0284C7] bg-sky-50 text-[#0284C7]'
                : 'border-[#CBE4F6] bg-white text-[#0C2538] hover:bg-sky-50'
            }`}
          >
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${leagueTheme.badgeBg}`}
              aria-hidden="true"
            />
            <span className="max-w-[78px] sm:max-w-[120px] truncate">
              {profile ? profile.displayName : 'Profile'}
            </span>
            <User className="h-4 w-4 shrink-0 text-[#0284C7]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border-2 border-[#CBE4F6] bg-white text-[#0C2538] hover:bg-sky-50 cursor-pointer"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-[#CBE4F6] bg-white px-4 py-3"
        >
          <div className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-sm font-bold cursor-pointer ${
                    active
                      ? 'bg-[#0284C7] text-white'
                      : 'bg-sky-50/70 text-[#0C2538] hover:bg-sky-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
};
