import fs from 'node:fs';
import path from 'node:path';
import {
  buildTimeMachineShareText,
  clampChance,
  classifyBoardWhen,
  classifySectorAndSub,
  cleanQuestionText,
  computeOneInN,
  computeTimeMachinePuzzleNumber,
  computeWeeklyLeagueRollover,
  computeWinWorth,
  formatCrowdSummary,
  getCentralDateKey,
  getCentralWeekKey,
  getHigherLeague,
  getNextMondayResetUtc,
  getSideChance,
  getSundayCutoffUtc,
  isAfterDailyFreezeCentral,
  isBlockedQuestion,
  isQuestionOpenForCall,
  isQuestionPastAutoVoid,
  DEFAULT_QUESTION_SUMMARY,
  LEAGUES,
  MAX_CALLS_PER_HOUR,
  makeSummary,
  matchTimeMachineAnswer,
  MIN_CROWD_DISPLAY_CALLS,
  pickDailyPromptIndices,
  scoreCallOutcome,
  SECTORS,
  TIME_MACHINE_EMOJI,
  TIME_MACHINE_POINTS,
  validateDisplayName,
} from '../src/lib/rules';
import type {
  BoardWhen,
  CallSide,
  HouseHealthData,
  JobLockRecord,
  JobName,
  LeagueGroupSnapshot,
  LeagueMemberRow,
  LedgerEntry,
  PlayerCall,
  PlayerProfile,
  PublicLedgerResponse,
  QuestionItem,
  QuestionOutcome,
  RecapSummary,
  Sector,
  TimeMachineDayState,
  TimeMachineGuessResult,
  TimeMachineTier,
} from '../src/types/prophet';
import { isAdminUid } from './auth';
import { TIME_MACHINE_PROMPTS } from './history';
import { buildSampleQuestions } from './questionsSample';

const DEFAULT_STATE_FILE = path.join('/tmp', 'prophet-engine-state-v2.json');

interface StoredTimeMachinePlayer {
  byDate: Record<string, Record<string, TimeMachineGuessResult>>;
  streak: number;
  lastCompletedDate: string | null;
}

interface PersistedState {
  questions: QuestionItem[];
  sourceIdMap: Record<string, string>; // internal questionId -> source market id (never exposed to players)
  players: Record<string, PlayerProfile>;
  callsByPlayer: Record<string, Record<string, PlayerCall>>;
  ledgerByPlayer: Record<string, Record<string, LedgerEntry>>;
  callTimestampsByPlayer: Record<string, number[]>;
  timeMachineByPlayer: Record<string, StoredTimeMachinePlayer>;
  timeMachineCounts: Record<string, { total: number; byAnswer: Record<string, number> }>;
  metaJobs: Record<JobName, JobLockRecord>;
  lastRefreshAt: string | null;
  lastSettleAt: string | null;
  lastLeagueResetAt: string | null;
  lastLeagueWeekKey: string | null;
}

export interface ProphetEngineOptions {
  stateFile?: string | null;
  includeSamples?: boolean;
}

function defaultMetaJobs(): Record<JobName, JobLockRecord> {
  return {
    refresh: { lockedUntil: 0, lastRunAt: null },
    settle: { lockedUntil: 0, lastRunAt: null },
    leagues: { lockedUntil: 0, lastRunAt: null },
  };
}

export function isAdminIdentity(uid: string): boolean {
  return isAdminUid(uid);
}

function previousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'prophet-questions',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export class ProphetEngine {
  private state: PersistedState;
  private readonly stateFile: string | null;
  private readonly includeSamples: boolean;

  constructor(options: ProphetEngineOptions = {}) {
    this.stateFile = options.stateFile === undefined ? DEFAULT_STATE_FILE : options.stateFile;
    this.includeSamples =
      options.includeSamples === undefined
        ? process.env.NODE_ENV !== 'production'
        : options.includeSamples;
    this.state = this.loadState();
    if (this.includeSamples) {
      this.ensureFreshSampleQuestions();
    } else {
      // Never mix sample questions into production boards
      this.state.questions = this.state.questions.filter((q) => !q.sample && !q.id.startsWith('q_pol_') && !q.id.startsWith('q_spt_') && !q.id.startsWith('q_pop_') && !q.id.startsWith('q_tech_') && !q.id.startsWith('q_biz_') && !q.id.startsWith('q_wld_') && !q.id.startsWith('q_sci_'));
      this.saveState();
    }
  }

  private loadState(): PersistedState {
    try {
      if (this.stateFile && fs.existsSync(this.stateFile)) {
        const raw = fs.readFileSync(this.stateFile, 'utf8');
        const parsed = JSON.parse(raw) as PersistedState;
        if (parsed && Array.isArray(parsed.questions) && parsed.players) {
          // Backfill summary & metaJobs on older state files
          for (const q of parsed.questions) {
            if (typeof q.summary !== 'string' || !q.summary.trim()) {
              q.summary = DEFAULT_QUESTION_SUMMARY;
            }
          }
          if (!parsed.metaJobs) {
            parsed.metaJobs = defaultMetaJobs();
          }
          return parsed;
        }
      }
    } catch {
      // Ignore corrupt tmp file and re-initialize cleanly
    }
    return {
      questions: this.includeSamples ? buildSampleQuestions() : [],
      sourceIdMap: {},
      players: {},
      callsByPlayer: {},
      ledgerByPlayer: {},
      callTimestampsByPlayer: {},
      timeMachineByPlayer: {},
      timeMachineCounts: {},
      metaJobs: defaultMetaJobs(),
      lastRefreshAt: new Date().toISOString(),
      lastSettleAt: null,
      lastLeagueResetAt: null,
      lastLeagueWeekKey: getCentralWeekKey(),
    };
  }

  private saveState(): void {
    if (!this.stateFile) return;
    try {
      fs.writeFileSync(this.stateFile, JSON.stringify(this.state), 'utf8');
    } catch {
      // Non-fatal in read-only environments
    }
  }

  private ensureFreshSampleQuestions(): void {
    if (!this.includeSamples) return;
    const now = new Date();
    const samples = buildSampleQuestions(now);
    const existingMap = new Map(this.state.questions.map((q) => [q.id, q]));

    for (const s of samples) {
      const ex = existingMap.get(s.id);
      if (!ex) {
        this.state.questions.push(s);
      } else {
        ex.sample = true;
        if (!ex.summary || ex.summary === DEFAULT_QUESTION_SUMMARY) {
          ex.summary = s.summary;
        }
        if (ex.outcome === null && new Date(ex.ends).getTime() < now.getTime() + 20 * 60 * 1000) {
          // Keep sample questions open for fresh testing if not yet settled
          ex.ends = s.ends;
          ex.when = s.when;
        }
      }
    }
    this.saveState();
  }

  // --------------------------------------------------------------------------
  // Job Lock Coordination (meta/jobs) so concurrent runs never overlap
  // --------------------------------------------------------------------------

  acquireJobLock(job: JobName, ttlMs = 5 * 60 * 1000, nowMs: number = Date.now()): boolean {
    const rec = this.state.metaJobs[job] ?? { lockedUntil: 0, lastRunAt: null };
    if (rec.lockedUntil > nowMs) {
      return false;
    }
    this.state.metaJobs[job] = {
      lockedUntil: nowMs + ttlMs,
      lastRunAt: rec.lastRunAt,
    };
    this.saveState();
    return true;
  }

  releaseJobLock(job: JobName, finishedAtIso: string = new Date().toISOString()): void {
    this.state.metaJobs[job] = {
      lockedUntil: 0,
      lastRunAt: finishedAtIso,
    };
    this.saveState();
  }

  getJobLocks(): Record<JobName, JobLockRecord> {
    return this.state.metaJobs;
  }

  // --------------------------------------------------------------------------
  // Player Profile Management
  // --------------------------------------------------------------------------

  private makeUniqueDefaultName(uid: string): string {
    const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(-5).toUpperCase() || '1001';
    const base = `Prophet_${suffix}`.slice(0, 20);
    const taken = new Set(
      Object.values(this.state.players).map((p) => p.displayName.toLowerCase()),
    );
    if (!taken.has(base.toLowerCase())) return base;
    for (let i = 2; i < 999; i += 1) {
      const candidate = `Prophet_${suffix.slice(0, 3)}${i}`.slice(0, 20);
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
    return `Prophet_${Date.now().toString().slice(-6)}`;
  }

  ensurePlayer(params: {
    uid: string;
    email: string | null;
    emailVerified: boolean;
    isAnonymous: boolean;
    preferredName?: string | null;
  }): PlayerProfile {
    const existing = this.state.players[params.uid];
    const adminFlag = isAdminIdentity(params.uid);

    if (existing) {
      let changed = false;
      if (params.email && existing.email !== params.email) {
        existing.email = params.email;
        existing.isAnonymous = params.isAnonymous;
        changed = true;
      }
      if (existing.isAdmin !== adminFlag) {
        existing.isAdmin = adminFlag;
        changed = true;
      }
      if (changed) this.saveState();
      return existing;
    }

    let displayName = this.makeUniqueDefaultName(params.uid);
    if (params.preferredName) {
      const v = validateDisplayName(params.preferredName);
      if (v.valid) {
        const taken = Object.values(this.state.players).some(
          (p) => p.displayName.toLowerCase() === v.cleaned.toLowerCase(),
        );
        if (!taken) displayName = v.cleaned;
      }
    }

    const profile: PlayerProfile = {
      uid: params.uid,
      displayName,
      email: params.email,
      isAnonymous: params.isAnonymous,
      isAdmin: adminFlag,
      adFree: false,
      hiddenFromLeagues: false,
      onboardingCompleted: false,
      favoriteSectors: [],
      publicLedger: false,
      league: 'Novice',
      highestLeague: 'Novice',
      weeklyPoints: 0,
      weeklyCallsCount: 0,
      bestWeekPoints: 0,
      totalCalls: 0,
      settledCalls: 0,
      correctCalls: 0,
      rarestCallN: 0,
      trueProphetCount: 0,
      trueProphetBadgeUntil: null,
      weeksProphetBadges: 0,
      loneProphetCount: 0,
      sealsUsed: 0,
      sealsKept: 0,
      lastTodaySealDate: null,
      lastWeekSealKey: null,
      currentStreak: 0,
      bestStreak: 0,
      lastCallDate: null,
      sectorStats: {},
      weeklyNotice: null,
      createdAt: new Date().toISOString(),
    };

    this.state.players[params.uid] = profile;
    this.saveState();
    return profile;
  }

  getPlayer(uid: string): PlayerProfile | null {
    return this.state.players[uid] ?? null;
  }

  updatePlayerSettings(
    uid: string,
    updates: {
      displayName?: string;
      favoriteSectors?: Sector[];
      publicLedger?: boolean;
      onboardingCompleted?: boolean;
      dismissWeeklyNotice?: boolean;
    },
  ): { ok: true; profile: PlayerProfile } | { ok: false; error: string } {
    const player = this.state.players[uid];
    if (!player) return { ok: false, error: 'Player not found.' };

    if (typeof updates.displayName === 'string') {
      const v = validateDisplayName(updates.displayName);
      if (!v.valid) {
        return { ok: false, error: v.error ?? 'Invalid display name.' };
      }
      const duplicate = Object.values(this.state.players).find(
        (p) => p.uid !== uid && p.displayName.toLowerCase() === v.cleaned.toLowerCase(),
      );
      if (duplicate) {
        return { ok: false, error: 'That display name is already taken.' };
      }
      player.displayName = v.cleaned;
    }

    if (Array.isArray(updates.favoriteSectors)) {
      const validSectors = Array.from(
        new Set(updates.favoriteSectors.filter((s): s is Sector => SECTORS.includes(s))),
      ).slice(0, 3);
      player.favoriteSectors = validSectors;
    }

    if (typeof updates.publicLedger === 'boolean') {
      player.publicLedger = updates.publicLedger;
    }

    if (typeof updates.onboardingCompleted === 'boolean') {
      player.onboardingCompleted = updates.onboardingCompleted;
    }

    if (updates.dismissWeeklyNotice && player.weeklyNotice) {
      player.weeklyNotice.dismissed = true;
    }

    this.saveState();
    return { ok: true, profile: player };
  }

  deletePlayerAccount(uid: string): void {
    delete this.state.players[uid];
    delete this.state.callsByPlayer[uid];
    delete this.state.ledgerByPlayer[uid];
    delete this.state.callTimestampsByPlayer[uid];
    delete this.state.timeMachineByPlayer[uid];
    this.saveState();
  }

  // --------------------------------------------------------------------------
  // Job 1: refreshQuestions (Polymarket Gamma API + Blocklist + Frozen Worth)
  // --------------------------------------------------------------------------

  async refreshQuestions(): Promise<{ fetched: number; added: number; frozenUpdated: number; skipped?: boolean }> {
    if (!this.acquireJobLock('refresh', 5 * 60 * 1000)) {
      return { fetched: 0, added: 0, frozenUpdated: 0, skipped: true };
    }
    const now = new Date();
    const todayKey = getCentralDateKey(now);
    const shouldFreezeToday = isAfterDailyFreezeCentral(now);
    let fetched = 0;
    let added = 0;
    let frozenUpdated = 0;

    try {
      // Freeze existing open questions once daily after 6am Central
      if (shouldFreezeToday) {
        for (const q of this.state.questions) {
          if (q.outcome === null && q.frozen_date !== todayKey) {
            q.p_frozen = clampChance(q.p);
            q.frozen_date = todayKey;
            frozenUpdated += 1;
          }
        }
      }

      const sundayIso = getSundayCutoffUtc(now).toISOString();
      const existingById = new Map(this.state.questions.map((q) => [q.id, q]));

      // Fetch up to 3 pages of active events settling by Sunday 6pm Central (keeps under 60 reqs & fast)
      for (let page = 0; page < 3; page += 1) {
        const offset = page * 100;
        const url = `https://gamma-api.polymarket.com/events?active=true&closed=false&limit=100&offset=${offset}&order=volume24hr&ascending=false&end_date_max=${encodeURIComponent(sundayIso)}`;
        let payload: unknown;
        try {
          payload = await fetchJsonWithTimeout(url, 4500);
        } catch {
          break;
        }
        if (!Array.isArray(payload) || payload.length === 0) break;

        for (const rawEvent of payload) {
          if (!rawEvent || typeof rawEvent !== 'object') continue;
          const ev = rawEvent as Record<string, unknown>;
          const eventTitle = typeof ev.title === 'string' ? ev.title : '';
          const eventDesc = typeof ev.description === 'string' ? ev.description : '';
          const tagsRaw = Array.isArray(ev.tags) ? ev.tags : [];
          const tags = tagsRaw
            .map((t) => (t && typeof t === 'object' ? String((t as Record<string, unknown>).label ?? '') : ''))
            .filter(Boolean);

          const markets = Array.isArray(ev.markets) ? ev.markets : [];
          for (const rawM of markets.slice(0, 4)) {
            if (!rawM || typeof rawM !== 'object') continue;
            const m = rawM as Record<string, unknown>;
            if (m.closed === true) continue;
            const mId = String(m.id ?? '').trim();
            if (!mId) continue;

            // Only binary Yes/No markets
            let outcomes: string[] = [];
            try {
              const parsed = typeof m.outcomes === 'string' ? JSON.parse(m.outcomes) : m.outcomes;
              if (Array.isArray(parsed)) outcomes = parsed.map(String);
            } catch {
              continue;
            }
            if (
              outcomes.length !== 2 ||
              outcomes[0].toLowerCase() !== 'yes' ||
              outcomes[1].toLowerCase() !== 'no'
            ) {
              continue;
            }

            let yesPrice = 0.5;
            try {
              const parsedPrices =
                typeof m.outcomePrices === 'string' ? JSON.parse(m.outcomePrices) : m.outcomePrices;
              if (Array.isArray(parsedPrices) && parsedPrices.length >= 1) {
                const num = Number(parsedPrices[0]);
                if (Number.isFinite(num) && num > 0 && num < 1) {
                  yesPrice = clampChance(num);
                }
              }
            } catch {
              continue;
            }

            const rawQText =
              typeof m.question === 'string' && m.question.trim()
                ? m.question.trim()
                : eventTitle;
            if (!rawQText) continue;
            const marketDesc = typeof m.description === 'string' && m.description.trim() ? m.description : eventDesc;
            if (isBlockedQuestion(rawQText, `${eventTitle} ${marketDesc}`)) continue;

            const endStr = String(m.endDate ?? ev.endDate ?? '').trim();
            const endDate = endStr ? new Date(endStr) : null;
            if (!endDate || !Number.isFinite(endDate.getTime())) continue;
            if (endDate.getTime() <= now.getTime() + 20 * 60 * 1000) continue;
            if (endDate.getTime() > getSundayCutoffUtc(now).getTime() + 1000) continue;

            fetched += 1;
            const qId = `q_live_${mId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
            const cleanedText = cleanQuestionText(rawQText);
            if (!cleanedText) continue;
            const summary = makeSummary(marketDesc);

            const { sector, sub } = classifySectorAndSub(`${rawQText} ${eventTitle}`, tags);
            const when: BoardWhen = classifyBoardWhen(endDate.toISOString(), now);

            const existing = existingById.get(qId);
            if (existing) {
              existing.p = yesPrice;
              existing.ends = endDate.toISOString();
              existing.when = when;
              existing.summary = summary;
              existing.sample = false;
              if (shouldFreezeToday && existing.frozen_date !== todayKey) {
                existing.p_frozen = yesPrice;
                existing.frozen_date = todayKey;
                frozenUpdated += 1;
              }
            } else {
              const newItem: QuestionItem = {
                id: qId,
                text: cleanedText,
                summary,
                sector,
                sub,
                ends: endDate.toISOString(),
                when,
                p: yesPrice,
                p_frozen: yesPrice, // freezes at first appearance
                frozen_date: todayKey,
                outcome: null,
                settled_at: null,
                calls_yes: 0,
                calls_no: 0,
                hidden: false,
                needs_check: false,
                sample: false,
              };
              this.state.questions.push(newItem);
              existingById.set(qId, newItem);
              this.state.sourceIdMap[qId] = mId;
              added += 1;
            }
          }
        }
        if (payload.length < 100) break;
      }

      // Clean up settled questions older than 60 days (Ledger keeps permanent copies)
      const sixtyDaysAgo = now.getTime() - 60 * 24 * 60 * 60 * 1000;
      this.state.questions = this.state.questions.filter((q) => {
        if (q.outcome === null || !q.settled_at) return true;
        return new Date(q.settled_at).getTime() >= sixtyDaysAgo;
      });

      const finishedIso = new Date().toISOString();
      this.state.lastRefreshAt = finishedIso;
      this.releaseJobLock('refresh', finishedIso);
      return { fetched, added, frozenUpdated };
    } finally {
      if (this.state.metaJobs.refresh.lockedUntil > 0) {
        this.releaseJobLock('refresh');
      }
    }
  }

  // --------------------------------------------------------------------------
  // Public Question Listing (never exposes source name, prices, or links)
  // --------------------------------------------------------------------------

  getPublicQuestions(includeSettled = false): QuestionItem[] {
    return this.state.questions.filter((q) => {
      if (q.hidden) return false;
      if (!includeSettled && q.outcome !== null) return false;
      return true;
    });
  }

  // --------------------------------------------------------------------------
  // Making Calls (server-authoritative rules, Seal, rate limit, crowd card)
  // --------------------------------------------------------------------------

  makeCall(params: {
    uid: string;
    questionId: string;
    side: CallSide;
    seal: boolean;
  }):
    | {
        ok: true;
        call: PlayerCall;
        crowd: { revealedPct: number | null; text: string };
        profile: PlayerProfile;
      }
    | { ok: false; error: string } {
    const player = this.state.players[params.uid];
    if (!player) return { ok: false, error: 'Player session not found.' };

    const question = this.state.questions.find((q) => q.id === params.questionId && !q.hidden);
    if (!question) return { ok: false, error: 'Question not found.' };

    const nowMs = Date.now();
    if (!isQuestionOpenForCall(question.ends, question.outcome, nowMs)) {
      return { ok: false, error: 'Calls are locked for this question (locks 15 min before end).' };
    }

    const playerCalls = this.state.callsByPlayer[params.uid] ?? {};
    if (playerCalls[question.id]) {
      return { ok: false, error: 'You already called this question.' };
    }

    // Rate limit: 120 calls per hour per player
    const oneHourAgo = nowMs - 60 * 60 * 1000;
    const recentTs = (this.state.callTimestampsByPlayer[params.uid] ?? []).filter(
      (t) => t > oneHourAgo,
    );
    if (recentTs.length >= MAX_CALLS_PER_HOUR) {
      return { ok: false, error: 'Hourly call limit reached (120 per hour). Take a breather!' };
    }

    const sideChance = getSideChance(question.p_frozen, params.side);
    const oneInN = computeOneInN(sideChance);
    const worth = computeWinWorth(sideChance);

    const now = new Date(nowMs);
    const todayKey = getCentralDateKey(now);
    const weekKey = getCentralWeekKey(now);

    // Every pick is automatically Sealed — no odds or daily/weekly Seal limits.
    const sealed = true;
    if (question.when === 'today') {
      player.lastTodaySealDate = todayKey;
    } else {
      player.lastWeekSealKey = weekKey;
    }
    player.sealsUsed += 1;

    const call: PlayerCall = {
      questionId: question.id,
      questionText: question.text,
      sector: question.sector,
      sub: question.sub,
      when: question.when,
      ends: question.ends,
      side: params.side,
      oneInN,
      worth,
      sealed,
      createdAt: now.toISOString(),
      status: 'open',
      scored: false,
      pointsDelta: null,
      settledAt: null,
      winTier: null,
      loneProphet: false,
      trueProphet: false,
      crowdAgreePct: null,
      totalCallsAtSettle: null,
    };

    // Save call & increment crowd counter atomically
    playerCalls[question.id] = call;
    this.state.callsByPlayer[params.uid] = playerCalls;
    recentTs.push(nowMs);
    this.state.callTimestampsByPlayer[params.uid] = recentTs;

    if (params.side === 'yes') {
      question.calls_yes += 1;
    } else {
      question.calls_no += 1;
    }

    // Update player totals & daily streak
    player.totalCalls += 1;
    player.weeklyCallsCount += 1;
    if (player.lastCallDate !== todayKey) {
      const yesterdayKey = previousDateKey(todayKey);
      if (player.lastCallDate === yesterdayKey) {
        player.currentStreak += 1;
      } else {
        player.currentStreak = 1;
      }
      if (player.currentStreak > player.bestStreak) {
        player.bestStreak = player.currentStreak;
      }
      player.lastCallDate = todayKey;
    }

    this.saveState();
    const crowd = formatCrowdSummary(params.side, question.calls_yes, question.calls_no);
    return { ok: true, call, crowd, profile: player };
  }

  // --------------------------------------------------------------------------
  // Job 2: settleAndScore + House override/void (idempotent & safe re-score)
  // --------------------------------------------------------------------------

  async settleAndScore(): Promise<{ settledCount: number; voidedCount: number; skipped?: boolean }> {
    if (!this.acquireJobLock('settle', 5 * 60 * 1000)) {
      return { settledCount: 0, voidedCount: 0, skipped: true };
    }
    const nowMs = Date.now();
    let settledCount = 0;
    let voidedCount = 0;

    try {
      // 1. Auto-void questions 48h past ends with no outcome
      for (const q of this.state.questions) {
        if (isQuestionPastAutoVoid(q.ends, q.outcome, nowMs)) {
          this.applyQuestionOutcome(q.id, 'void', false);
          voidedCount += 1;
        }
      }

      // 2. Check Polymarket Gamma outcomes for live past-end questions
      const pendingLive = this.state.questions.filter(
        (q) =>
          q.outcome === null &&
          new Date(q.ends).getTime() <= nowMs &&
          Boolean(this.state.sourceIdMap[q.id]),
      );

      for (const q of pendingLive.slice(0, 15)) {
        const marketId = this.state.sourceIdMap[q.id];
        try {
          const data = await fetchJsonWithTimeout(
            `https://gamma-api.polymarket.com/markets?id=${encodeURIComponent(marketId)}`,
            4000,
          );
          const item = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
          if (!item || item.closed !== true) continue;

          const parsedPrices =
            typeof item.outcomePrices === 'string'
              ? JSON.parse(item.outcomePrices)
              : item.outcomePrices;
          if (Array.isArray(parsedPrices) && parsedPrices.length >= 2) {
            const pYes = Number(parsedPrices[0]);
            const pNo = Number(parsedPrices[1]);
            if (pYes >= 0.99) {
              this.applyQuestionOutcome(q.id, true, false);
              settledCount += 1;
            } else if (pNo >= 0.99) {
              this.applyQuestionOutcome(q.id, false, false);
              settledCount += 1;
            }
          }
        } catch {
          // Retry on next 15-min sweep
        }
      }

      const finishedIso = new Date().toISOString();
      this.state.lastSettleAt = finishedIso;
      this.releaseJobLock('settle', finishedIso);
      return { settledCount, voidedCount };
    } finally {
      if (this.state.metaJobs.settle.lockedUntil > 0) {
        this.releaseJobLock('settle');
      }
    }
  }

  /**
   * Settle or override a question's outcome and safely (re-)score every affected player.
   * Strictly idempotent: each call is scored at most once unless allowOverride is explicitly true.
   */
  applyQuestionOutcome(
    questionId: string,
    outcome: Exclude<QuestionOutcome, null>,
    allowOverride: boolean,
  ): { ok: true; affectedCalls: number } | { ok: false; error: string } {
    const q = this.state.questions.find((item) => item.id === questionId);
    if (!q) return { ok: false, error: 'Question not found.' };
    if (q.outcome !== null && !allowOverride) {
      return { ok: true, affectedCalls: 0 };
    }

    const nowIso = new Date().toISOString();
    q.outcome = outcome;
    q.settled_at = nowIso;

    let affectedCalls = 0;

    for (const [uid, callsMap] of Object.entries(this.state.callsByPlayer)) {
      const call = callsMap[questionId];
      if (!call) continue;
      if (call.scored && !allowOverride) continue;
      const player = this.state.players[uid];
      if (!player) continue;

      const scored = scoreCallOutcome({
        side: call.side,
        oneInN: call.oneInN,
        worth: call.worth,
        sealed: call.sealed,
        outcome,
        callsYes: q.calls_yes,
        callsNo: q.calls_no,
      });

      call.status = scored.status;
      call.scored = true;
      call.pointsDelta = scored.pointsDelta;
      call.settledAt = nowIso;
      call.winTier = scored.winTier;
      call.loneProphet = scored.loneProphet;
      call.trueProphet = scored.trueProphet;
      call.crowdAgreePct = scored.crowdAgreePct;
      call.totalCallsAtSettle = q.calls_yes + q.calls_no;

      // Sync permanent Correct Ledger entry
      const ledger = this.state.ledgerByPlayer[uid] ?? {};
      if (scored.status === 'won' && scored.winTier) {
        ledger[questionId] = {
          questionId: q.id,
          date: nowIso,
          text: call.questionText,
          side: call.side,
          oneInN: call.oneInN,
          points: scored.pointsDelta,
          agreePct: scored.crowdAgreePct,
          totalCalls: q.calls_yes + q.calls_no,
          sector: call.sector,
          sub: call.sub,
          winTier: scored.winTier,
          sealed: call.sealed,
          loneProphet: scored.loneProphet,
          trueProphet: scored.trueProphet,
        };
      } else {
        // Remove if an admin override flipped a previous win to loss/void
        delete ledger[questionId];
      }
      this.state.ledgerByPlayer[uid] = ledger;

      this.recomputePlayerStatsFromRecords(uid);
      affectedCalls += 1;
    }

    this.saveState();
    return { ok: true, affectedCalls };
  }

  /**
   * Recomputes all derived player counters from their authoritative calls & ledger
   * so admin overrides/voids never double-score or corrupt totals!
   */
  private recomputePlayerStatsFromRecords(uid: string): void {
    const player = this.state.players[uid];
    if (!player) return;

    const allCalls = Object.values(this.state.callsByPlayer[uid] ?? {});
    const weekKey = getCentralWeekKey();

    let settledCalls = 0;
    let correctCalls = 0;
    let weeklyPoints = 0;
    let weeklyCallsCount = 0;
    let rarestCallN = 0;
    let trueProphetCount = 0;
    let latestTrueProphetMs = 0;
    let loneProphetCount = 0;
    let sealsKept = 0;
    const sectorStats: PlayerProfile['sectorStats'] = {};

    for (const c of allCalls) {
      if (getCentralWeekKey(new Date(c.createdAt)) === weekKey) {
        weeklyCallsCount += 1;
      }

      if (c.status === 'open' || c.status === 'void') continue;

      settledCalls += 1;
      const sStat = sectorStats[c.sector] ?? { correct: 0, settled: 0 };
      sStat.settled += 1;

      if (c.status === 'won') {
        correctCalls += 1;
        sStat.correct += 1;
        if (c.oneInN > rarestCallN) rarestCallN = c.oneInN;
        if (c.sealed) sealsKept += 1;
        if (c.loneProphet) loneProphetCount += 1;
        if (c.trueProphet) {
          trueProphetCount += 1;
          const settledMs = c.settledAt ? new Date(c.settledAt).getTime() : Date.now();
          if (settledMs > latestTrueProphetMs) latestTrueProphetMs = settledMs;
        }
      }

      sectorStats[c.sector] = sStat;

      if (c.settledAt && getCentralWeekKey(new Date(c.settledAt)) === weekKey) {
        weeklyPoints += c.pointsDelta ?? 0;
      }
    }

    player.totalCalls = allCalls.length;
    player.settledCalls = settledCalls;
    player.correctCalls = correctCalls;
    player.weeklyPoints = weeklyPoints;
    player.weeklyCallsCount = weeklyCallsCount;
    if (weeklyPoints > player.bestWeekPoints) {
      player.bestWeekPoints = weeklyPoints;
    }
    player.rarestCallN = rarestCallN;
    player.trueProphetCount = trueProphetCount;
    player.trueProphetBadgeUntil =
      latestTrueProphetMs > 0
        ? new Date(latestTrueProphetMs + 7 * 24 * 60 * 60 * 1000).toISOString()
        : null;
    player.loneProphetCount = loneProphetCount;
    player.sealsUsed = allCalls.filter((c) => c.sealed).length;
    player.sealsKept = sealsKept;
    player.sectorStats = sectorStats;
  }

  // --------------------------------------------------------------------------
  // Job 3: weeklyLeagues (Monday 6am Central rollover, groups of up to 30)
  // --------------------------------------------------------------------------

  runWeeklyLeagues(force = false): { rolledOver: boolean; processedPlayers: number; skipped?: boolean } {
    if (!this.acquireJobLock('leagues', 5 * 60 * 1000)) {
      return { rolledOver: false, processedPlayers: 0, skipped: true };
    }
    try {
      const currentWeekKey = getCentralWeekKey();
      if (!force && this.state.lastLeagueWeekKey === currentWeekKey) {
        this.releaseJobLock('leagues');
        return { rolledOver: false, processedPlayers: 0 };
      }

      const prevWeekKey = this.state.lastLeagueWeekKey ?? currentWeekKey;
      const nowMs = Date.now();
      let processedPlayers = 0;

      for (const league of LEAGUES) {
        const members = Object.values(this.state.players)
          .filter((p) => !p.hiddenFromLeagues && p.league === league)
          .map<LeagueMemberRow>((p) => ({
            uid: p.uid,
            displayName: p.displayName,
            league: p.league,
            weeklyPoints: p.weeklyPoints,
            weeklyCallsCount: p.weeklyCallsCount,
            correctCalls: p.correctCalls,
            settledCalls: p.settledCalls,
            trueProphetActive: Boolean(
              p.trueProphetBadgeUntil && new Date(p.trueProphetBadgeUntil).getTime() > nowMs,
            ),
            weeksProphetBadges: p.weeksProphetBadges,
          }));

        // Partition into groups of up to 30
        for (let i = 0; i < members.length; i += 30) {
          const chunk = members.slice(i, i + 30);
          const outcomes = computeWeeklyLeagueRollover(chunk, league);
          for (const out of outcomes) {
            const p = this.state.players[out.uid];
            if (!p) continue;
            p.league = out.toLeague;
            p.highestLeague = getHigherLeague(p.highestLeague, out.toLeague);
            if (out.earnedWeeksProphet) {
              p.weeksProphetBadges += 1;
            }
            if (out.weeklyPoints > p.bestWeekPoints) {
              p.bestWeekPoints = out.weeklyPoints;
            }
            if (p.weeklyCallsCount > 0) {
              p.weeklyNotice = {
                weekKey: prevWeekKey,
                fromLeague: out.fromLeague,
                toLeague: out.toLeague,
                direction: out.direction,
                finalRank: out.finalRank,
                groupSize: out.groupSize,
                weeklyPoints: out.weeklyPoints,
                earnedWeeksProphet: out.earnedWeeksProphet,
                dismissed: false,
              };
            }
            p.weeklyPoints = 0;
            p.weeklyCallsCount = 0;
            processedPlayers += 1;
          }
        }
      }

      const finishedIso = new Date().toISOString();
      this.state.lastLeagueWeekKey = currentWeekKey;
      this.state.lastLeagueResetAt = finishedIso;
      this.releaseJobLock('leagues', finishedIso);
      return { rolledOver: true, processedPlayers };
    } finally {
      if (this.state.metaJobs.leagues.lockedUntil > 0) {
        this.releaseJobLock('leagues');
      }
    }
  }

  getLeagueGroupForPlayer(uid: string): LeagueGroupSnapshot {
    const player = this.state.players[uid];
    const league = player?.league ?? 'Novice';
    const weekKey = getCentralWeekKey();
    const nowMs = Date.now();

    const eligible = Object.values(this.state.players)
      .filter(
        (p) =>
          !p.hiddenFromLeagues &&
          p.league === league &&
          (p.weeklyCallsCount > 0 || p.uid === uid),
      )
      .map<LeagueMemberRow>((p) => ({
        uid: p.uid,
        displayName: p.displayName,
        league: p.league,
        weeklyPoints: p.weeklyPoints,
        weeklyCallsCount: p.weeklyCallsCount,
        correctCalls: p.correctCalls,
        settledCalls: p.settledCalls,
        trueProphetActive: Boolean(
          p.trueProphetBadgeUntil && new Date(p.trueProphetBadgeUntil).getTime() > nowMs,
        ),
        weeksProphetBadges: p.weeksProphetBadges,
        isCurrentUser: p.uid === uid,
      }))
      .sort((a, b) => {
        if (b.weeklyPoints !== a.weeklyPoints) return b.weeklyPoints - a.weeklyPoints;
        if (b.correctCalls !== a.correctCalls) return b.correctCalls - a.correctCalls;
        return a.uid.localeCompare(b.uid);
      });

    // Slice the group of up to 30 containing the player
    const idx = Math.max(
      0,
      eligible.findIndex((m) => m.uid === uid),
    );
    const groupNumber = Math.floor(idx / 30);
    const groupMembers = eligible.slice(groupNumber * 30, groupNumber * 30 + 30);

    const canPromote = league !== 'Prophet';
    const canDemote = league !== 'Novice';

    return {
      weekKey,
      league,
      groupId: `${weekKey}-${league.toLowerCase().replace(/\s+/g, '-')}-g${groupNumber + 1}`,
      members: groupMembers,
      promoteCount: canPromote ? Math.min(7, groupMembers.length) : 0,
      demoteCount: canDemote
        ? Math.min(
            5,
            Math.max(
              0,
              groupMembers.length - (league === 'Prophet' ? 3 : Math.min(7, groupMembers.length)),
            ),
          )
        : 0,
      nextResetIso: getNextMondayResetUtc().toISOString(),
    };
  }

  // --------------------------------------------------------------------------
  // Calls, Correct Ledger, Recaps, and Public Ledger
  // --------------------------------------------------------------------------

  getPlayerCalls(uid: string): PlayerCall[] {
    return Object.values(this.state.callsByPlayer[uid] ?? {}).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  getPlayerLedger(uid: string): LedgerEntry[] {
    return Object.values(this.state.ledgerByPlayer[uid] ?? {}).sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }

  getPublicLedgerByUsername(username: string): PublicLedgerResponse | null {
    const clean = username.trim().toLowerCase();
    if (!clean) return null;
    const player = Object.values(this.state.players).find(
      (p) => p.publicLedger && p.displayName.toLowerCase() === clean,
    );
    if (!player) return null;

    const entries = this.getPlayerLedger(player.uid);
    const accuracyPct =
      player.settledCalls > 0 ? Math.round((player.correctCalls / player.settledCalls) * 100) : null;
    return {
      displayName: player.displayName,
      league: player.league,
      accuracyPct,
      correctCount: player.correctCalls,
      settledCount: player.settledCalls,
      trueProphetCount: player.trueProphetCount,
      trueProphetActive: Boolean(
        player.trueProphetBadgeUntil &&
          new Date(player.trueProphetBadgeUntil).getTime() > Date.now(),
      ),
      entries,
    };
  }

  getPlayerRecaps(uid: string): { today: RecapSummary | null; week: RecapSummary | null } {
    const calls = this.getPlayerCalls(uid);
    const todayKey = getCentralDateKey();
    const weekKey = getCentralWeekKey();

    const buildRecap = (period: 'today' | 'week'): RecapSummary | null => {
      const relevant = calls.filter((c) => {
        if (c.status !== 'won' && c.status !== 'lost') return false;
        if (!c.settledAt) return false;
        const dt = new Date(c.settledAt);
        return period === 'today'
          ? getCentralDateKey(dt) === todayKey
          : getCentralWeekKey(dt) === weekKey;
      });
      if (relevant.length === 0) return null;

      let correctCount = 0;
      let netPoints = 0;
      let rarestN: number | null = null;
      for (const c of relevant) {
        netPoints += c.pointsDelta ?? 0;
        if (c.status === 'won') {
          correctCount += 1;
          if (rarestN === null || c.oneInN > rarestN) rarestN = c.oneInN;
        }
      }
      return {
        period,
        correctCount,
        totalSettled: relevant.length,
        netPoints,
        rarestN,
      };
    };

    return {
      today: buildRecap('today'),
      week: buildRecap('week'),
    };
  }

  // --------------------------------------------------------------------------
  // Time Machine (5 daily prompts by date seed, server-side answer bank)
  // --------------------------------------------------------------------------

  getTimeMachineToday(uid: string): TimeMachineDayState {
    const dateKey = getCentralDateKey();
    const puzzleNumber = computeTimeMachinePuzzleNumber(dateKey);
    const indices = pickDailyPromptIndices(dateKey, TIME_MACHINE_PROMPTS.length, 5);
    const dailyRecords = indices.map((i) => TIME_MACHINE_PROMPTS[i]);

    const playerTm = this.state.timeMachineByPlayer[uid] ?? {
      byDate: {},
      streak: 0,
      lastCompletedDate: null,
    };
    const results = playerTm.byDate[dateKey] ?? {};

    const tiers: TimeMachineTier[] = dailyRecords.map((rec) => results[rec.id]?.tier ?? 'miss');
    const totalScore = dailyRecords.reduce((sum, rec) => sum + (results[rec.id]?.points ?? 0), 0);

    return {
      dateKey,
      puzzleNumber,
      prompts: dailyRecords.map((rec) => ({
        id: rec.id,
        prompt: rec.prompt,
        hint: rec.hint,
        yearOrEra: rec.yearOrEra,
        sample: rec.sample,
        needs_check: rec.needs_check,
      })),
      results,
      totalScore,
      streak: playerTm.streak,
      shareText: buildTimeMachineShareText(puzzleNumber, totalScore, tiers),
    };
  }

  answerTimeMachine(
    uid: string,
    promptId: string,
    guessRaw: string,
  ): { ok: true; result: TimeMachineGuessResult; dayState: TimeMachineDayState } | { ok: false; error: string } {
    const dateKey = getCentralDateKey();
    const indices = pickDailyPromptIndices(dateKey, TIME_MACHINE_PROMPTS.length, 5);
    const dailyRecords = indices.map((i) => TIME_MACHINE_PROMPTS[i]);
    const record = dailyRecords.find((r) => r.id === promptId);
    if (!record) {
      return { ok: false, error: 'That prompt is not on today’s Time Machine.' };
    }

    const guess = guessRaw.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (guess.length < 2) {
      return { ok: false, error: 'Type an answer first.' };
    }

    const playerTm = this.state.timeMachineByPlayer[uid] ?? {
      byDate: {},
      streak: 0,
      lastCompletedDate: null,
    };
    const dayResults = playerTm.byDate[dateKey] ?? {};
    if (dayResults[promptId]) {
      return { ok: false, error: 'You already answered this prompt today.' };
    }

    const matchedEntry = matchTimeMachineAnswer(guess, record.answers);
    const statsKey = `${dateKey}:${promptId}`;
    const counts = this.state.timeMachineCounts[statsKey] ?? { total: 0, byAnswer: {} };
    counts.total += 1;

    let result: TimeMachineGuessResult;
    if (matchedEntry) {
      counts.byAnswer[matchedEntry.answer] = (counts.byAnswer[matchedEntry.answer] ?? 0) + 1;
      const ansCount = counts.byAnswer[matchedEntry.answer];
      const rarityPct =
        counts.total >= MIN_CROWD_DISPLAY_CALLS
          ? Math.max(1, Math.round((ansCount / counts.total) * 100))
          : null;

      result = {
        promptId,
        guess,
        matched: true,
        tier: matchedEntry.tier,
        points: TIME_MACHINE_POINTS[matchedEntry.tier],
        canonicalAnswer: matchedEntry.answer,
        fact: matchedEntry.fact,
        sourceUrl: matchedEntry.sourceUrl,
        rarityPct,
        totalPlays: counts.total,
        emoji: TIME_MACHINE_EMOJI[matchedEntry.tier],
      };
    } else {
      result = {
        promptId,
        guess,
        matched: false,
        tier: 'miss',
        points: 0,
        canonicalAnswer: null,
        fact: null,
        sourceUrl: null,
        rarityPct: null,
        totalPlays: counts.total,
        emoji: TIME_MACHINE_EMOJI.miss,
      };
    }

    this.state.timeMachineCounts[statsKey] = counts;
    dayResults[promptId] = result;
    playerTm.byDate[dateKey] = dayResults;

    // Update Time Machine daily streak when player plays today
    if (playerTm.lastCompletedDate !== dateKey) {
      const yesterday = previousDateKey(dateKey);
      playerTm.streak = playerTm.lastCompletedDate === yesterday ? playerTm.streak + 1 : 1;
      playerTm.lastCompletedDate = dateKey;
    }

    this.state.timeMachineByPlayer[uid] = playerTm;
    this.saveState();

    return {
      ok: true,
      result,
      dayState: this.getTimeMachineToday(uid),
    };
  }

  // --------------------------------------------------------------------------
  // House (Admin-Only Tools)
  // --------------------------------------------------------------------------

  getHouseHealth(): HouseHealthData {
    const bySector = {} as HouseHealthData['bySector'];
    for (const s of SECTORS) {
      bySector[s] = { today: 0, week: 0, total: 0 };
    }

    let openQuestions = 0;
    let settledQuestions = 0;
    let hiddenQuestions = 0;

    for (const q of this.state.questions) {
      if (q.hidden) {
        hiddenQuestions += 1;
        continue;
      }
      if (q.outcome === null) {
        openQuestions += 1;
        bySector[q.sector].total += 1;
        if (q.when === 'today') bySector[q.sector].today += 1;
        else bySector[q.sector].week += 1;
      } else {
        settledQuestions += 1;
      }
    }

    const players = Object.values(this.state.players)
      .map((p) => ({
        uid: p.uid,
        displayName: p.displayName,
        league: p.league,
        weeklyPoints: p.weeklyPoints,
        totalCalls: p.totalCalls,
        hiddenFromLeagues: p.hiddenFromLeagues,
        adFree: p.adFree,
      }))
      .sort((a, b) => b.weeklyPoints - a.weeklyPoints);

    return {
      lastRefreshAt: this.state.lastRefreshAt,
      lastSettleAt: this.state.lastSettleAt,
      lastLeagueResetAt: this.state.lastLeagueResetAt,
      totalQuestions: this.state.questions.length,
      openQuestions,
      settledQuestions,
      hiddenQuestions,
      bySector,
      players,
      questions: [...this.state.questions].sort(
        (a, b) => new Date(a.ends).getTime() - new Date(b.ends).getTime(),
      ),
    };
  }

  adminSetQuestionHidden(questionId: string, hidden: boolean): boolean {
    const q = this.state.questions.find((item) => item.id === questionId);
    if (!q) return false;
    q.hidden = hidden;
    this.saveState();
    return true;
  }

  adminHidePlayerFromLeagues(targetUid: string, hidden: boolean): boolean {
    const p = this.state.players[targetUid];
    if (!p) return false;
    p.hiddenFromLeagues = hidden;
    this.saveState();
    return true;
  }

  adminRenamePlayer(
    targetUid: string,
    newName: string,
  ): { ok: true } | { ok: false; error: string } {
    const p = this.state.players[targetUid];
    if (!p) return { ok: false, error: 'Player not found.' };
    const v = validateDisplayName(newName);
    if (!v.valid) return { ok: false, error: v.error ?? 'Invalid name.' };
    p.displayName = v.cleaned;
    this.saveState();
    return { ok: true };
  }

  adminSetAdFree(targetUid: string, adFree: boolean): boolean {
    const p = this.state.players[targetUid];
    if (!p) return false;
    p.adFree = adFree;
    this.saveState();
    return true;
  }
}

export const prophetEngine = new ProphetEngine();
