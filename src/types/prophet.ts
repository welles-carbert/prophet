export type Sector =
  | 'Politics'
  | 'Sports'
  | 'Pop Culture'
  | 'Tech'
  | 'Business'
  | 'World'
  | 'Science';

export type SportsSub = 'NFL' | 'NBA' | 'MLB' | 'NHL' | 'Soccer' | 'College' | 'Other';

export type BoardWhen = 'today' | 'week';

export type CallSide = 'yes' | 'no';

export type QuestionOutcome = null | true | false | 'void';

export type WinTier = 'Glimpse' | 'Foresight' | 'Second Sight' | "Oracle's Eye";

export type LeagueName =
  | 'Novice'
  | 'Seer'
  | 'Mystic'
  | 'Augur'
  | 'Visionary'
  | 'Oracle'
  | 'Grand Oracle'
  | 'Prophet';

export interface QuestionItem {
  id: string;
  text: string;
  summary: string;
  sector: Sector;
  sub: SportsSub | null;
  ends: string; // ISO timestamp
  when: BoardWhen;
  p: number; // latest probability (never shown directly as price/odds)
  p_frozen: number; // frozen daily probability used for worth
  frozen_date: string; // YYYY-MM-DD US Central
  outcome: QuestionOutcome;
  settled_at: string | null;
  calls_yes: number;
  calls_no: number;
  hidden?: boolean;
  needs_check?: boolean;
  sample?: boolean;
}

export interface PlayerCall {
  questionId: string;
  questionText: string;
  sector: Sector;
  sub: SportsSub | null;
  when: BoardWhen;
  ends: string;
  side: CallSide;
  oneInN: number;
  worth: number;
  sealed: boolean;
  createdAt: string;
  // Settlement fields
  status: 'open' | 'won' | 'lost' | 'void';
  scored?: boolean;
  pointsDelta: number | null;
  settledAt: string | null;
  winTier: WinTier | null;
  loneProphet: boolean;
  trueProphet: boolean;
  crowdAgreePct: number | null; // null if total calls < 20
  totalCallsAtSettle: number | null;
}

export type JobName = 'refresh' | 'settle' | 'leagues';

export interface JobLockRecord {
  lockedUntil: number;
  lastRunAt: string | null;
}

export interface LedgerEntry {
  questionId: string;
  date: string; // ISO settledAt
  text: string;
  side: CallSide;
  oneInN: number;
  points: number;
  agreePct: number | null; // null when < 20 callers
  totalCalls: number;
  sector: Sector;
  sub: SportsSub | null;
  winTier: WinTier;
  sealed: boolean;
  loneProphet: boolean;
  trueProphet: boolean;
}

export interface SectorStat {
  correct: number;
  settled: number;
}

export interface WeeklyRolloverNotice {
  weekKey: string;
  fromLeague: LeagueName;
  toLeague: LeagueName;
  direction: 'promoted' | 'demoted' | 'stayed';
  finalRank: number;
  groupSize: number;
  weeklyPoints: number;
  earnedWeeksProphet: boolean;
  dismissed: boolean;
}

export interface PlayerProfile {
  uid: string;
  displayName: string;
  email: string | null;
  isAnonymous: boolean;
  isAdmin: boolean;
  adFree: boolean;
  hiddenFromLeagues: boolean;
  onboardingCompleted: boolean;
  favoriteSectors: Sector[];
  publicLedger: boolean;
  league: LeagueName;
  highestLeague: LeagueName;
  weeklyPoints: number;
  weeklyCallsCount: number;
  bestWeekPoints: number;
  totalCalls: number;
  settledCalls: number;
  correctCalls: number;
  rarestCallN: number;
  trueProphetCount: number;
  trueProphetBadgeUntil: string | null;
  weeksProphetBadges: number;
  loneProphetCount: number;
  sealsUsed: number;
  sealsKept: number;
  lastTodaySealDate: string | null; // YYYY-MM-DD Central
  lastWeekSealKey: string | null; // YYYY-MM-DD Monday Central
  currentStreak: number;
  bestStreak: number;
  lastCallDate: string | null; // YYYY-MM-DD Central
  sectorStats: Partial<Record<Sector, SectorStat>>;
  weeklyNotice: WeeklyRolloverNotice | null;
  createdAt: string;
}

export interface LeagueMemberRow {
  uid: string;
  displayName: string;
  league: LeagueName;
  weeklyPoints: number;
  weeklyCallsCount: number;
  correctCalls: number;
  settledCalls: number;
  trueProphetActive: boolean;
  weeksProphetBadges: number;
  isCurrentUser?: boolean;
}

export interface LeagueGroupSnapshot {
  weekKey: string;
  league: LeagueName;
  groupId: string;
  members: LeagueMemberRow[];
  promoteCount: number;
  demoteCount: number;
  nextResetIso: string;
}

export type TimeMachineTier = 'common' | 'uncommon' | 'rare' | 'deep' | 'miss';

export interface TimeMachinePromptPublic {
  id: string;
  prompt: string;
  hint: string;
  yearOrEra: string;
  sample: boolean;
  needs_check: boolean;
}

export interface TimeMachineGuessResult {
  promptId: string;
  guess: string;
  matched: boolean;
  tier: TimeMachineTier;
  points: number;
  canonicalAnswer: string | null;
  fact: string | null;
  sourceUrl: string | null;
  rarityPct: number | null; // null if < 20 plays
  totalPlays: number;
  emoji: string;
}

export interface TimeMachineDayState {
  dateKey: string;
  puzzleNumber: number;
  prompts: TimeMachinePromptPublic[];
  results: Record<string, TimeMachineGuessResult>;
  totalScore: number;
  streak: number;
  shareText: string;
}

export interface PublicLedgerResponse {
  displayName: string;
  league: LeagueName;
  accuracyPct: number | null;
  correctCount: number;
  settledCount: number;
  trueProphetCount: number;
  trueProphetActive: boolean;
  entries: LedgerEntry[];
}

export interface RecapSummary {
  period: 'today' | 'week';
  correctCount: number;
  totalSettled: number;
  netPoints: number;
  rarestN: number | null;
}

export interface HouseHealthData {
  lastRefreshAt: string | null;
  lastSettleAt: string | null;
  lastLeagueResetAt: string | null;
  totalQuestions: number;
  openQuestions: number;
  settledQuestions: number;
  hiddenQuestions: number;
  bySector: Record<Sector, { today: number; week: number; total: number }>;
  players: Array<{
    uid: string;
    displayName: string;
    league: LeagueName;
    weeklyPoints: number;
    totalCalls: number;
    hiddenFromLeagues: boolean;
    adFree: boolean;
  }>;
  questions: QuestionItem[];
}
