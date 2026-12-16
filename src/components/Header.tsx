import React, { useState } from 'react';
import {
  BookOpenCheck,
  Compass,
  Flame,
  History,
  Home,
  ListChecks,
  LogIn,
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
  authBusy?: boolean;
  onNavigate: (view: AppView) => void;
  onGoogleSignIn: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'board', label: 'Board', icon: Compass },
  { id: 'ledger', label: 'Ledger', icon: BookOpenCheck },
  { id: 'calls', label: 'Calls', icon: ListChecks },
  { id: 'league', label: 'League', icon: Trophy },
  { id: 'time-machine', label: 'Time Machine', icon: History },
];

export const Header: React.FC<HeaderProps> = ({
  currentView,
  profile,
  authBusy = false,
  onNavigate,
  onGoogleSignIn,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const leagueTheme = profile ? LEAGUE_THEMES[profile.league] : LEAGUE_THEMES.Novice;
  const streak = profile?.currentStreak ?? 0;

  const handleNav = (view: AppView) => {
    setMenuOpen(false);
    onNavigate(view);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[var(--ink)] text-white shadow-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-4">
        {/* Zone 1: Brand mark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2 text-left cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gold)] rounded-xl"
        >
          <span className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-2xl bg-[var(--brand)] text-white shadow-sm ring-1 ring-white/15">
            <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-[var(--gold)]" aria-hidden="true" />
          </span>
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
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
                className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gold)] ${
                  active
                    ? 'bg-[var(--brand)] text-white shadow-sm'
                    : 'text-white/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Flame streak counter + Profile/Sign-in + Mobile menu toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          {/* Flame streak counter */}
          <span
            data-testid="header-streak"
            title={`Daily calling streak: ${streak} ${streak === 1 ? 'day' : 'days'}`}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--gold)]/40 bg-white/10 px-2.5 py-1.5 text-xs font-extrabold text-[var(--gold-soft)] tabular-nums whitespace-nowrap"
          >
            <Flame className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
            <span>{streak}d</span>
          </span>

          {profile ? (
            <button
              type="button"
              onClick={() => handleNav('profile')}
              aria-label="Open Profile"
              className={`inline-flex items-center gap-1.5 sm:gap-2 rounded-2xl border px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                currentView === 'profile'
                  ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                  : 'border-white/20 bg-white/10 text-white hover:bg-white/15'
              }`}
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/40 ${leagueTheme.badgeBg}`}
                aria-hidden="true"
              />
              <span className="max-w-[72px] sm:max-w-[116px] truncate">{profile.displayName}</span>
              <User className="h-4 w-4 shrink-0 text-white/80" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={authBusy}
              className="btn-chunky inline-flex items-center gap-1.5 rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-3 py-1.5 text-xs sm:text-sm font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{authBusy ? 'Signing in...' : 'Sign in'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-white/10 bg-[var(--ink)] px-4 py-3"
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
                      ? 'bg-[var(--brand)] text-white'
                      : 'bg-white/10 text-white/90 hover:bg-white/15'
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
