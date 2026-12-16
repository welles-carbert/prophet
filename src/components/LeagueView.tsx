import React from 'react';
import { ArrowDown, ArrowUp, Award, Clock, Crown, Trophy } from 'lucide-react';
import { LEAGUE_THEMES, LEAGUES } from '../lib/rules';
import type { LeagueGroupSnapshot, PlayerProfile } from '../types/prophet';
import { AdSpot } from './AdSpot';
import { formatCountdown } from './SectorMeta';

interface LeagueViewProps {
  profile: PlayerProfile;
  league: LeagueGroupSnapshot;
  nowMs: number;
}

export const LeagueView: React.FC<LeagueViewProps> = ({ profile, league, nowMs }) => {
  const theme = LEAGUE_THEMES[league.league];
  const resetCountdown = formatCountdown(league.nextResetIso, nowMs);
  const memberCount = league.members.length;
  const promoteEnd = league.promoteCount;
  const demoteStart = league.demoteCount > 0 ? memberCount - league.demoteCount + 1 : memberCount + 1;

  return (
    <div className="space-y-6">
      {/* League Header */}
      <div className="prophet-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Weekly League · Group of up to 30
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex items-center gap-2 rounded-2xl px-4 py-1.5 font-display text-xl font-bold text-white ${theme.badgeBg}`}
              >
                <Trophy className="h-5 w-5" aria-hidden="true" />
                {league.league}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--muted)] tabular-nums">
                <Clock className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
                Resets Monday 6am Central ({resetCountdown.label})
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Your league is your title. Top 7 promote each Monday; bottom 5 demote (no demotion out of Novice). Badges only — no prizes, nothing of value.
            </p>
          </div>
        </div>

        {/* Eight Leagues Ladder (Slate Novice -> Violet -> Gold Prophet) */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {LEAGUES.map((name) => {
            const t = LEAGUE_THEMES[name];
            const isCurrent = name === league.league;
            return (
              <div
                key={name}
                className={`rounded-2xl border-2 px-2.5 py-2 text-center ${
                  isCurrent
                    ? `${t.border} ${t.bg} ring-2 ring-[var(--brand)]/25`
                    : 'border-[var(--line)] bg-[var(--bg)]/60 opacity-80'
                }`}
              >
                <span
                  className={`mx-auto block h-2.5 w-2.5 rounded-full ${t.badgeBg}`}
                  aria-hidden="true"
                />
                <p className="mt-1 font-display text-xs font-bold text-[var(--ink)] truncate">
                  {name}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Group Table */}
      <section aria-label="League group standings" className="prophet-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--line)] bg-[var(--bg)]/70 px-5 py-3.5 text-xs font-bold text-[var(--muted)]">
          <span>
            Week of {league.weekKey} · {memberCount} active{' '}
            {memberCount === 1 ? 'Prophet' : 'Prophets'} in your group
          </span>
          <div className="flex items-center gap-3">
            {league.league !== 'Prophet' ? (
              <span className="inline-flex items-center gap-1 text-[var(--yes)]">
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                Top 7 promote
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[#7D5200]">
                <Crown className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
                Top 3 earn Week’s Prophet
              </span>
            )}
            {league.league !== 'Novice' && (
              <span className="inline-flex items-center gap-1 text-[var(--no)]">
                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                Bottom 5 demote
              </span>
            )}
          </div>
        </div>

        <div className="divide-y divide-[var(--line)]">
          {league.members.map((member, index) => {
            const rank = index + 1;
            const inPromote = league.league !== 'Prophet' && rank <= promoteEnd;
            const inProphetTop3 = league.league === 'Prophet' && rank <= 3;
            const inDemote = league.league !== 'Novice' && rank >= demoteStart;
            const showPromoteDivider = promoteEnd > 0 && rank === promoteEnd && rank < memberCount;
            const showDemoteDivider =
              league.demoteCount > 0 && rank === demoteStart - 1 && rank > promoteEnd;

            return (
              <React.Fragment key={member.uid}>
                <div
                  className={`flex items-center justify-between gap-3 px-5 py-3.5 ${
                    member.isCurrentUser ? 'bg-[var(--brand-soft)]/45' : 'bg-[var(--surface)]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold tabular-nums ${
                        inProphetTop3
                          ? 'bg-[var(--gold)] text-[var(--ink)]'
                          : inPromote
                            ? 'bg-[var(--yes-soft)] text-[var(--yes)]'
                            : inDemote
                              ? 'bg-[var(--no-soft)] text-[var(--no)]'
                              : 'bg-[var(--bg)] text-[var(--muted)]'
                      }`}
                    >
                      {rank}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-sm text-[var(--ink)] truncate">
                          {member.displayName}
                        </span>
                        {member.isCurrentUser && (
                          <span className="rounded-lg bg-[var(--brand)] px-2 py-0.5 text-[10px] font-bold text-white">
                            You
                          </span>
                        )}
                        {member.trueProphetActive && (
                          <span
                            title="True Prophet gold mark (7 days)"
                            className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--gold)] bg-[var(--gold-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[#7D5200]"
                          >
                            <Award className="h-3 w-3 text-[var(--gold)]" aria-hidden="true" />
                            True Prophet
                          </span>
                        )}
                        {member.weeksProphetBadges > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded-lg bg-[var(--gold-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[#7D5200]">
                            <Crown className="h-3 w-3 text-[var(--gold)]" aria-hidden="true" />
                            ×{member.weeksProphetBadges}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        {member.weeklyCallsCount}{' '}
                        {member.weeklyCallsCount === 1 ? 'call' : 'calls'} this week
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <p
                      className={`font-display text-base font-bold ${
                        member.weeklyPoints >= 0 ? 'text-[var(--yes)]' : 'text-[var(--no)]'
                      }`}
                    >
                      {member.weeklyPoints >= 0 ? '+' : ''}
                      {member.weeklyPoints.toLocaleString()} pts
                    </p>
                  </div>
                </div>

                {showPromoteDivider && (
                  <div className="bg-[var(--yes-soft)] px-5 py-1.5 text-center text-[11px] font-bold uppercase tracking-wider text-[var(--yes)]">
                    ▲ Promotion line (Top 7 advance) ▲
                  </div>
                )}

                {showDemoteDivider && (
                  <div className="bg-[var(--no-soft)] px-5 py-1.5 text-center text-[11px] font-bold uppercase tracking-wider text-[var(--no)]">
                    ▼ Demotion zone (Bottom 5 step down) ▼
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </section>

      <AdSpot name="league" adFree={profile.adFree} />
    </div>
  );
};
