import type {
  CallSide,
  HouseHealthData,
  LeagueGroupSnapshot,
  LedgerEntry,
  PlayerCall,
  PlayerProfile,
  PublicLedgerResponse,
  QuestionItem,
  RecapSummary,
  Sector,
  TimeMachineDayState,
  TimeMachineGuessResult,
} from '../types/prophet';

export interface SessionIdentity {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
  preferredName: string | null;
}

const GUEST_UID_KEY = 'prophet_guest_uid_v2';

export function getOrCreateGuestUid(): string {
  try {
    const existing = window.localStorage.getItem(GUEST_UID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const next = `guest_${rand}`;
    window.localStorage.setItem(GUEST_UID_KEY, next);
    return next;
  } catch {
    return `guest_${Date.now().toString(36)}`;
  }
}

export function clearGuestUid(): void {
  try {
    window.localStorage.removeItem(GUEST_UID_KEY);
  } catch {
    // ignore
  }
}

function buildHeaders(identity: SessionIdentity): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-prophet-uid': identity.uid,
    'x-prophet-anonymous': identity.isAnonymous ? 'true' : 'false',
    'x-prophet-email-verified': identity.emailVerified ? 'true' : 'false',
  };
  if (identity.email) headers['x-prophet-email'] = identity.email;
  if (identity.preferredName) headers['x-prophet-name'] = identity.preferredName;
  return headers;
}

// 60-second client-side cache for question list (per Cost Guard)
let cachedQuestions: { data: QuestionItem[]; expiresAt: number } | null = null;

export function invalidateQuestionsCache(): void {
  cachedQuestions = null;
}

export async function fetchQuestions(forceRefresh = false): Promise<QuestionItem[]> {
  if (!forceRefresh && cachedQuestions && Date.now() < cachedQuestions.expiresAt) {
    return cachedQuestions.data;
  }
  const res = await fetch('/api/questions');
  if (!res.ok) {
    throw new Error('The future is cloudy, try again soon');
  }
  const json = (await res.json()) as { questions: QuestionItem[] };
  cachedQuestions = {
    data: json.questions ?? [],
    expiresAt: Date.now() + 60 * 1000,
  };
  return cachedQuestions.data;
}

export interface BootstrapPayload {
  profile: PlayerProfile;
  calls: PlayerCall[];
  ledger: LedgerEntry[];
  recaps: { today: RecapSummary | null; week: RecapSummary | null };
  league: LeagueGroupSnapshot;
}

export async function fetchSessionBootstrap(identity: SessionIdentity): Promise<BootstrapPayload> {
  const res = await fetch('/api/me', {
    headers: buildHeaders(identity),
  });
  if (!res.ok) {
    throw new Error('Could not load your Prophet session.');
  }
  return (await res.json()) as BootstrapPayload;
}

export async function patchProfileSettings(
  identity: SessionIdentity,
  updates: {
    displayName?: string;
    favoriteSectors?: Sector[];
    publicLedger?: boolean;
    onboardingCompleted?: boolean;
    dismissWeeklyNotice?: boolean;
  },
): Promise<PlayerProfile> {
  const res = await fetch('/api/me', {
    method: 'PATCH',
    headers: buildHeaders(identity),
    body: JSON.stringify(updates),
  });
  const json = (await res.json()) as { profile?: PlayerProfile; error?: string };
  if (!res.ok || !json.profile) {
    throw new Error(json.error || 'Could not save settings.');
  }
  return json.profile;
}

export async function deleteAccount(identity: SessionIdentity): Promise<void> {
  const res = await fetch('/api/me', {
    method: 'DELETE',
    headers: buildHeaders(identity),
  });
  if (!res.ok) {
    throw new Error('Could not delete account right now.');
  }
}

export async function submitCall(
  identity: SessionIdentity,
  payload: { questionId: string; side: CallSide; seal: boolean },
): Promise<{
  call: PlayerCall;
  crowd: { revealedPct: number | null; text: string };
  profile: PlayerProfile;
  league: LeagueGroupSnapshot;
}> {
  let res: Response;
  try {
    res = await fetch('/api/calls', {
      method: 'POST',
      headers: buildHeaders(identity),
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('The future is cloudy, try again soon');
  }
  const json = (await res.json().catch(() => ({}))) as {
    call?: PlayerCall;
    crowd?: { revealedPct: number | null; text: string };
    profile?: PlayerProfile;
    league?: LeagueGroupSnapshot;
    error?: string;
  };
  if (!res.ok || !json.call || !json.crowd || !json.profile || !json.league) {
    throw new Error(json.error || 'The future is cloudy, try again soon');
  }
  invalidateQuestionsCache();
  return {
    call: json.call,
    crowd: json.crowd,
    profile: json.profile,
    league: json.league,
  };
}

export async function fetchPublicLedger(username: string): Promise<PublicLedgerResponse> {
  const res = await fetch(`/api/public-ledger?u=${encodeURIComponent(username)}`);
  const json = (await res.json().catch(() => ({}))) as PublicLedgerResponse & { error?: string };
  if (!res.ok) {
    throw new Error(json.error || 'Ledger not found.');
  }
  return json;
}

export async function fetchTimeMachineToday(identity: SessionIdentity): Promise<TimeMachineDayState> {
  const res = await fetch('/api/time-machine/today', {
    headers: buildHeaders(identity),
  });
  if (!res.ok) throw new Error('Could not load today’s Time Machine.');
  return (await res.json()) as TimeMachineDayState;
}

export async function submitTimeMachineGuess(
  identity: SessionIdentity,
  promptId: string,
  guess: string,
): Promise<{ result: TimeMachineGuessResult; dayState: TimeMachineDayState }> {
  const res = await fetch('/api/time-machine/answer', {
    method: 'POST',
    headers: buildHeaders(identity),
    body: JSON.stringify({ promptId, guess }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    result?: TimeMachineGuessResult;
    dayState?: TimeMachineDayState;
    error?: string;
  };
  if (!res.ok || !json.result || !json.dayState) {
    throw new Error(json.error || 'Could not check your answer.');
  }
  return { result: json.result, dayState: json.dayState };
}

// ---------------------------------------------------------------------------
// House (Admin Only)
// ---------------------------------------------------------------------------

export async function fetchHouseHealth(identity: SessionIdentity): Promise<HouseHealthData> {
  const res = await fetch('/api/house/health', { headers: buildHeaders(identity) });
  const json = (await res.json().catch(() => ({}))) as HouseHealthData & { error?: string };
  if (!res.ok) throw new Error(json.error || 'House access denied.');
  return json;
}

export async function houseTriggerRefresh(identity: SessionIdentity): Promise<HouseHealthData> {
  const res = await fetch('/api/house/refresh', {
    method: 'POST',
    headers: buildHeaders(identity),
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Refresh failed.');
  invalidateQuestionsCache();
  return json.health;
}

export async function houseTriggerSettleSweep(identity: SessionIdentity): Promise<HouseHealthData> {
  const res = await fetch('/api/house/settle-sweep', {
    method: 'POST',
    headers: buildHeaders(identity),
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Settle sweep failed.');
  invalidateQuestionsCache();
  return json.health;
}

export async function houseSetQuestionOutcome(
  identity: SessionIdentity,
  questionId: string,
  outcome: 'yes' | 'no' | 'void',
): Promise<HouseHealthData> {
  const res = await fetch(`/api/house/questions/${encodeURIComponent(questionId)}/outcome`, {
    method: 'POST',
    headers: buildHeaders(identity),
    body: JSON.stringify({ outcome }),
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Could not update outcome.');
  invalidateQuestionsCache();
  return json.health;
}

export async function houseToggleQuestionHidden(
  identity: SessionIdentity,
  questionId: string,
  hidden: boolean,
): Promise<HouseHealthData> {
  const res = await fetch(`/api/house/questions/${encodeURIComponent(questionId)}/hide`, {
    method: 'POST',
    headers: buildHeaders(identity),
    body: JSON.stringify({ hidden }),
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Could not update visibility.');
  invalidateQuestionsCache();
  return json.health;
}

export async function houseTogglePlayerHidden(
  identity: SessionIdentity,
  targetUid: string,
  hidden: boolean,
): Promise<HouseHealthData> {
  const res = await fetch(`/api/house/players/${encodeURIComponent(targetUid)}/hide`, {
    method: 'POST',
    headers: buildHeaders(identity),
    body: JSON.stringify({ hidden }),
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Could not update player.');
  return json.health;
}

export async function houseRenamePlayer(
  identity: SessionIdentity,
  targetUid: string,
  displayName: string,
): Promise<HouseHealthData> {
  const res = await fetch(`/api/house/players/${encodeURIComponent(targetUid)}/rename`, {
    method: 'POST',
    headers: buildHeaders(identity),
    body: JSON.stringify({ displayName }),
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Could not rename player.');
  return json.health;
}

export async function houseRunWeeklyRollover(identity: SessionIdentity): Promise<HouseHealthData> {
  const res = await fetch('/api/house/leagues/rollover', {
    method: 'POST',
    headers: buildHeaders(identity),
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Weekly rollover failed.');
  return json.health;
}
