import {
  computeOneInN,
  computeWinWorth,
  getSideChance,
  isOverADayQuestion,
  isQuestionOpenForCall,
  scoreCallOutcome,
} from './rules';
import type { CallSide, LedgerEntry, PlayerCall, QuestionItem } from '../types/prophet';

export const GUEST_DAILY_CALLS_KEY = 'prophet_guest_daily_calls_v1';

/**
 * Pure builder for an account-free daily call (questions settling within 24 hours).
 */
export function buildGuestDailyCall(
  question: QuestionItem,
  side: CallSide,
  nowMs: number = Date.now(),
): { ok: true; call: PlayerCall } | { ok: false; error: string } {
  if (isOverADayQuestion(question, nowMs)) {
    return {
      ok: false,
      error: 'Multi-day picks require a free Google account so we can track your pick.',
    };
  }
  if (!isQuestionOpenForCall(question.ends, question.outcome, nowMs)) {
    return {
      ok: false,
      error: 'Calls are locked for this question (locks 15 min before end).',
    };
  }

  const sideChance = getSideChance(question.p_frozen, side);
  const oneInN = computeOneInN(sideChance);
  const worth = computeWinWorth(sideChance);

  const call: PlayerCall = {
    questionId: question.id,
    questionText: question.text,
    sector: question.sector,
    sub: question.sub,
    when: question.when,
    ends: question.ends,
    side,
    oneInN,
    worth,
    sealed: true,
    createdAt: new Date(nowMs).toISOString(),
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

  return { ok: true, call };
}

/**
 * Reconciles open guest daily calls against settled question outcomes (idempotent via call.scored).
 * Returns updated calls list and any newly settled calls for Results Moment.
 */
export function reconcileGuestDailyCalls(
  calls: PlayerCall[],
  questions: QuestionItem[],
  nowIso: string = new Date().toISOString(),
): { calls: PlayerCall[]; newlySettled: PlayerCall[]; changed: boolean } {
  if (calls.length === 0 || questions.length === 0) {
    return { calls, newlySettled: [], changed: false };
  }

  const byId = new Map<string, QuestionItem>();
  for (const q of questions) byId.set(q.id, q);

  let changed = false;
  const newlySettled: PlayerCall[] = [];

  const updated = calls.map((call) => {
    if (call.scored || call.status !== 'open') return call;
    const q = byId.get(call.questionId);
    if (!q || q.outcome === null) return call;

    const scored = scoreCallOutcome({
      side: call.side,
      oneInN: call.oneInN,
      worth: call.worth,
      sealed: call.sealed,
      outcome: q.outcome,
      callsYes: q.calls_yes,
      callsNo: q.calls_no,
    });

    const settledCall: PlayerCall = {
      ...call,
      status: scored.status,
      scored: true,
      pointsDelta: scored.pointsDelta,
      settledAt: q.settled_at ?? nowIso,
      winTier: scored.winTier,
      loneProphet: scored.loneProphet,
      trueProphet: scored.trueProphet,
      crowdAgreePct: scored.crowdAgreePct,
      totalCallsAtSettle: q.calls_yes + q.calls_no,
    };

    changed = true;
    newlySettled.push(settledCall);
    return settledCall;
  });

  return { calls: updated, newlySettled, changed };
}

/**
 * Derives local LedgerEntry items from won guest daily calls.
 */
export function buildGuestLedgerEntries(calls: PlayerCall[]): LedgerEntry[] {
  return calls
    .filter((c) => c.status === 'won' && c.winTier)
    .map((c) => ({
      questionId: c.questionId,
      text: c.questionText,
      sector: c.sector,
      sub: c.sub,
      side: c.side,
      oneInN: c.oneInN,
      points: c.pointsDelta ?? c.worth,
      winTier: c.winTier!,
      sealed: c.sealed,
      trueProphet: c.trueProphet,
      loneProphet: c.loneProphet,
      agreePct: c.crowdAgreePct,
      totalCalls: c.totalCallsAtSettle ?? 1,
      date: c.settledAt ?? c.createdAt,
    }))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function loadGuestDailyCalls(): PlayerCall[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_DAILY_CALLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PlayerCall =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as PlayerCall).questionId === 'string' &&
        ((item as PlayerCall).side === 'yes' || (item as PlayerCall).side === 'no'),
    );
  } catch {
    return [];
  }
}

export function saveGuestDailyCalls(calls: PlayerCall[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_DAILY_CALLS_KEY, JSON.stringify(calls.slice(0, 150)));
  } catch {
    // ignore storage quota errors
  }
}
