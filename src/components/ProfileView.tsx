import React, { useState } from 'react';
import {
  Award,
  Check,
  Flame,
  LogOut,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { formatOneInN, LEAGUE_THEMES, SECTORS } from '../lib/rules';
import type { PlayerProfile, Sector } from '../types/prophet';
import type { AppView } from './Header';

interface ProfileViewProps {
  profile: PlayerProfile;
  authBusy: boolean;
  onUpdateSettings: (updates: {
    displayName?: string;
    favoriteSectors?: Sector[];
    publicLedger?: boolean;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onNavigate: (view: AppView) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  authBusy,
  onUpdateSettings,
  onSignOut,
  onDeleteAccount,
  onNavigate,
}) => {
  const [nameInput, setNameInput] = useState(profile.displayName);
  const [sectors, setSectors] = useState<Sector[]>(profile.favoriteSectors);
  const [savingName, setSavingName] = useState(false);
  const [savingSectors, setSavingSectors] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const leagueTheme = LEAGUE_THEMES[profile.league];
  const accuracyPct =
    profile.settledCalls > 0
      ? Math.round((profile.correctCalls / profile.settledCalls) * 100)
      : null;

  const sectorAccuracyItems = SECTORS.map((s) => {
    const st = profile.sectorStats[s];
    if (!st || st.settled === 0) return null;
    return { sector: s, pct: Math.round((st.correct / st.settled) * 100), settled: st.settled };
  }).filter(Boolean) as Array<{ sector: Sector; pct: number; settled: number }>;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    setFeedback(null);
    try {
      await onUpdateSettings({ displayName: nameInput });
      setFeedback({ type: 'ok', text: 'Display name saved!' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update display name.',
      });
    } finally {
      setSavingName(false);
    }
  };

  const toggleSector = (s: Sector) => {
    setSectors((prev) => {
      if (prev.includes(s)) return prev.filter((item) => item !== s);
      if (prev.length >= 3) return [...prev.slice(1), s];
      return [...prev, s];
    });
  };

  const handleSaveSectors = async () => {
    setSavingSectors(true);
    setFeedback(null);
    try {
      await onUpdateSettings({ favoriteSectors: sectors });
      setFeedback({ type: 'ok', text: 'Favorite sectors updated!' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save sectors.',
      });
    } finally {
      setSavingSectors(false);
    }
  };

  const handleTogglePublic = async (checked: boolean) => {
    setFeedback(null);
    try {
      await onUpdateSettings({ publicLedger: checked });
      setFeedback({
        type: 'ok',
        text: checked ? 'Your Correct Ledger is now public.' : 'Your Correct Ledger is private.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update public setting.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Account Status */}
      <section className="prophet-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
                {profile.displayName}
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-bold text-white ${leagueTheme.badgeBg}`}
              >
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                {profile.league}
              </span>
            </div>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Signed in with Google{profile.email ? ` (${profile.email})` : ''}. Your calls, streaks, and Correct Ledger stay synced.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onSignOut()}
              disabled={authBusy}
              className="btn-chunky inline-flex items-center gap-2 rounded-2xl border-2 border-[var(--line)] border-b-[#CFC7E3] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold text-[var(--ink)] hover:bg-[var(--brand-soft)] disabled:opacity-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-4 rounded-2xl border-2 px-4 py-2.5 text-sm font-bold ${
              feedback.type === 'ok'
                ? 'border-[var(--yes)]/35 bg-[var(--yes-soft)] text-[var(--yes)]'
                : 'border-[var(--no)]/35 bg-[var(--no-soft)] text-[var(--no)]'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </section>

      {/* Stats & Streaks */}
      <section aria-label="Career statistics" className="prophet-card p-6">
        <h2 className="font-display text-xl font-bold text-[var(--ink)]">Stats &amp; streaks</h2>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <p className="text-xs font-semibold text-[var(--muted)]">Calls made</p>
            <p className="mt-1 font-display text-2xl font-bold text-[var(--ink)] tabular-nums">
              {profile.totalCalls}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <p className="text-xs font-semibold text-[var(--muted)]">Correct %</p>
            <p className="mt-1 font-display text-2xl font-bold text-[var(--yes)] tabular-nums">
              {accuracyPct !== null ? `${accuracyPct}%` : '—'}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <p className="text-xs font-semibold text-[var(--muted)]">Best week</p>
            <p className="mt-1 font-display text-2xl font-bold text-[var(--brand)] tabular-nums">
              +{profile.bestWeekPoints.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <p className="text-xs font-semibold text-[var(--muted)]">Highest league</p>
            <p className="mt-1 font-display text-lg font-bold text-[var(--ink)]">
              {profile.highestLeague}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--gold)]/45 bg-[var(--gold-soft)] p-3.5">
            <p className="text-xs font-semibold text-[#7A5200]">Daily streak</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#7A5200] tabular-nums inline-flex items-center gap-1">
              <Flame className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" />
              {profile.currentStreak}d
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <p className="text-xs font-semibold text-[var(--muted)]">Rarest call ever</p>
            <p className="mt-1 font-display text-xl font-bold text-[var(--ink)] tabular-nums">
              {profile.rarestCallN > 0 ? formatOneInN(profile.rarestCallN) : '—'}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--gold)]/45 bg-[var(--gold-soft)] p-3.5">
            <p className="text-xs font-semibold text-[#7A5200]">True Prophet</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#7A5200] tabular-nums inline-flex items-center gap-1">
              <Award className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" />
              {profile.trueProphetCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <p className="text-xs font-semibold text-[var(--muted)]">Seals kept / used</p>
            <p className="mt-1 font-display text-xl font-bold text-[var(--ink)] tabular-nums">
              {profile.sealsKept} / {profile.sealsUsed}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <p className="text-xs font-semibold text-[var(--muted)]">Lone Prophet</p>
            <p className="mt-1 font-display text-2xl font-bold text-[var(--brand)] tabular-nums">
              {profile.loneProphetCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <p className="text-xs font-semibold text-[var(--muted)]">Week’s Prophet</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#7A5200] tabular-nums">
              {profile.weeksProphetBadges}
            </p>
          </div>
        </div>

        {/* By-Sector Accuracy */}
        <div className="mt-4 border-t border-[var(--line)] pt-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
            By-sector accuracy
          </p>
          {sectorAccuracyItems.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--muted)]">
              Settle calls across sectors to see your breakdown (e.g. Sports 71% · Politics 58%).
            </p>
          ) : (
            <p className="mt-1.5 text-sm font-bold text-[var(--ink)] tabular-nums">
              {sectorAccuracyItems.map((it) => `${it.sector} ${it.pct}%`).join(' · ')}
            </p>
          )}
        </div>
      </section>

      {/* Settings Grid: Display Name, Favorite Sectors, Public Ledger, Go Ad-Free */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Display Name & Public Ledger Toggle */}
        <section className="prophet-card p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">Display name</h2>
            <p className="text-xs text-[var(--muted)]">
              3–20 characters. Shown in weekly leagues and optional public Ledger. Never shows your email.
            </p>
            <form onSubmit={(e) => void handleSaveName(e)} className="mt-3 flex gap-2">
              <label htmlFor="profile-display-name" className="sr-only">
                Display name
              </label>
              <input
                id="profile-display-name"
                type="text"
                minLength={3}
                maxLength={20}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="flex-1 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-sm font-semibold text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingName}
                className="btn-chunky rounded-2xl border-b-[#432BB0] bg-[var(--brand)] px-4 py-2 text-sm font-bold text-white hover:bg-[#4E34C4] disabled:opacity-50 cursor-pointer"
              >
                {savingName ? 'Saving...' : 'Save'}
              </button>
            </form>
          </div>

          <div className="border-t border-[var(--line)] pt-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-[var(--ink)]">
                  Public Correct Ledger
                </h3>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  Off by default. Turn on so friends can view your Correct Ledger, league, accuracy, and True Prophet count via your display name.
                </p>
              </div>
              <input
                type="checkbox"
                id="public-ledger-toggle"
                aria-label="Make my Correct Ledger public"
                checked={profile.publicLedger}
                onChange={(e) => void handleTogglePublic(e.target.checked)}
                className="mt-1 h-5 w-5 accent-[var(--brand)] cursor-pointer"
              />
            </div>
            {profile.publicLedger && (
              <p className="mt-2 rounded-xl bg-[var(--brand-soft)] px-3 py-2 text-xs font-mono text-[var(--brand)] break-all">
                {typeof window !== 'undefined' ? window.location.origin : ''}/?view=ledger&amp;u=
                {encodeURIComponent(profile.displayName)}
              </p>
            )}
          </div>
        </section>

        {/* Top 3 Favorite Sectors */}
        <section className="prophet-card p-6">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">Top 3 sectors</h2>
          <p className="text-xs text-[var(--muted)]">
            Controls which questions show up first on your Home “For you” board.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {SECTORS.map((s) => {
              const active = sectors.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSector(s)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 rounded-2xl border-2 px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    active
                      ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                      : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--bg)]'
                  }`}
                >
                  {active && <Check className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />}
                  {s}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => void handleSaveSectors()}
            disabled={savingSectors}
            className="btn-chunky mt-4 rounded-2xl border-b-[#075C4E] bg-[var(--yes)] px-4 py-2 text-sm font-bold text-white hover:bg-[#096859] disabled:opacity-50 cursor-pointer"
          >
            {savingSectors ? 'Saving...' : 'Save sectors'}
          </button>
        </section>
      </div>

      {/* Go Ad-Free Card + Danger Zone */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="prophet-card p-6 flex flex-col justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--brand)]">
              <Sparkles className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
              Go ad-free
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-[var(--ink)]">
              {profile.adFree ? 'Ad-free is active' : 'Clean, zero-ad boards'}
            </h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {profile.adFree
                ? 'All static advertisement spaces are hidden across your account.'
                : 'Prophet is 100% free to play. Optional ad-free support is on the way — never required to climb leagues.'}
            </p>
          </div>
          <div className="mt-4">
            <button
              type="button"
              disabled
              className="w-full sm:w-auto rounded-2xl border-2 border-[var(--line)] bg-[var(--bg)] px-5 py-2.5 text-sm font-bold text-[var(--muted)] cursor-not-allowed"
            >
              {profile.adFree ? 'Active' : 'Coming soon'}
            </button>
          </div>
        </section>

        <section className="prophet-card border-[var(--no)]/35 p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--no)]">Delete account</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Permanently deletes your profile, calls, Correct Ledger, Time Machine history, and league record. This cannot be undone.
            </p>
          </div>

          <div className="mt-4">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="btn-chunky inline-flex items-center gap-1.5 rounded-2xl border-2 border-[var(--no)]/40 border-b-[var(--no)]/60 bg-[var(--surface)] px-4 py-2 text-xs font-bold text-[var(--no)] hover:bg-[var(--no-soft)] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete my account
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onDeleteAccount()}
                  className="btn-chunky rounded-2xl border-b-[#85211D] bg-[var(--no)] px-4 py-2 text-xs font-bold text-white hover:bg-[#9D2925] cursor-pointer"
                >
                  Yes, permanently delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--muted)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Discreet Admin Link — ONLY shown when UID is listed in ADMIN_UIDS */}
      {profile.isAdmin && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onNavigate('house')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--muted)] hover:text-[var(--brand)] cursor-pointer"
          >
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            Open House (Admin)
          </button>
        </div>
      )}
    </div>
  );
};
