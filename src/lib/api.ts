import { auth } from './firebase';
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

/**
 * Fetches a verified Firebase ID token from the signed-in Firebase Auth user
 * and returns Authorization: Bearer <token> headers. Never sends spoofable x-prophet-* headers.
 */
async function buildAuthHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google to continue.');
  }
  const idToken = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
}

// 60-second client-side cache for question list (per Cost Guard)
let cachedQuestions: { data: QuestionItem[]; expiresAt: number } | null = null;

export function invalidateQuestionsCache(): void {
  cachedQuestions = null;
}

export async function fetchQuestions(
  forceRefresh = false,
  includeSettled = false,
): Promise<QuestionItem[]> {
  if (!includeSettled && !forceRefresh && cachedQuestions && Date.now() < cachedQuestions.expiresAt) {
    return cachedQuestions.data;
  }
  const url = includeSettled ? '/api/questions?includeSettled=true' : '/api/questions';
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('The future is cloudy, try again soon');
  }
  const json = (await res.json()) as { questions: QuestionItem[] };
  const list = json.questions ?? [];
  if (!includeSettled) {
    cachedQuestions = {
      data: list,
      expiresAt: Date.now() + 60 * 1000,
    };
  }
  return list;
}

export interface BootstrapPayload {
  profile: PlayerProfile;
  calls: PlayerCall[];
  ledger: LedgerEntry[];
  recaps: { today: RecapSummary | null; week: RecapSummary | null };
  league: LeagueGroupSnapshot;
}

export async function fetchSessionBootstrap(): Promise<BootstrapPayload> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/me', { headers });
  if (!res.ok) {
    throw new Error('Could not load your Prophet session.');
  }
  return (await res.json()) as BootstrapPayload;
}

export async function patchProfileSettings(updates: {
  displayName?: string;
  favoriteSectors?: Sector[];
  publicLedger?: boolean;
  onboardingCompleted?: boolean;
  dismissWeeklyNotice?: boolean;
}): Promise<PlayerProfile> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/me', {
    method: 'PATCH',
    headers,
    body: JSON.stringify(updates),
  });
  const json = (await res.json()) as { profile?: PlayerProfile; error?: string };
  if (!res.ok || !json.profile) {
    throw new Error(json.error || 'Could not save settings.');
  }
  return json.profile;
}

export async function deleteAccount(): Promise<void> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/me', {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    throw new Error('Could not delete account right now.');
  }
}

export async function submitCall(payload: {
  questionId: string;
  side: CallSide;
  seal: boolean;
}): Promise<{
  call: PlayerCall;
  crowd: { revealedPct: number | null; text: string };
  profile: PlayerProfile;
  league: LeagueGroupSnapshot;
}> {
  const headers = await buildAuthHeaders();
  let res: Response;
  try {
    res = await fetch('/api/calls', {
      method: 'POST',
      headers,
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

export async function fetchTimeMachineToday(): Promise<TimeMachineDayState> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/time-machine/today', { headers });
  if (!res.ok) throw new Error('Could not load today’s Time Machine.');
  return (await res.json()) as TimeMachineDayState;
}

export async function submitTimeMachineGuess(
  promptId: string,
  guess: string,
): Promise<{ result: TimeMachineGuessResult; dayState: TimeMachineDayState }> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/time-machine/answer', {
    method: 'POST',
    headers,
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

export async function fetchHouseHealth(): Promise<HouseHealthData> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/house/health', { headers });
  const json = (await res.json().catch(() => ({}))) as HouseHealthData & { error?: string };
  if (!res.ok) throw new Error(json.error || 'House access denied.');
  return json;
}

export async function houseTriggerRefresh(): Promise<HouseHealthData> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/house/refresh', {
    method: 'POST',
    headers,
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Refresh failed.');
  invalidateQuestionsCache();
  return json.health;
}

export async function houseTriggerSettleSweep(): Promise<HouseHealthData> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/house/settle-sweep', {
    method: 'POST',
    headers,
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Settle sweep failed.');
  invalidateQuestionsCache();
  return json.health;
}

export async function houseSetQuestionOutcome(
  questionId: string,
  outcome: 'yes' | 'no' | 'void',
): Promise<HouseHealthData> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`/api/house/questions/${encodeURIComponent(questionId)}/outcome`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ outcome }),
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Could not update outcome.');
  invalidateQuestionsCache();
  return json.health;
}

export async function houseToggleQuestionHidden(
  questionId: string,
  hidden: boolean,
): Promise<HouseHealthData> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`/api/house/questions/${encodeURIComponent(questionId)}/hide`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ hidden }),
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Could not update visibility.');
  invalidateQuestionsCache();
  return json.health;
}

export async function houseTogglePlayerHidden(
  targetUid: string,
  hidden: boolean,
): Promise<HouseHealthData> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`/api/house/players/${encodeURIComponent(targetUid)}/hide`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ hidden }),
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Could not update player.');
  return json.health;
}

export async function houseRenamePlayer(
  targetUid: string,
  displayName: string,
): Promise<HouseHealthData> {
  const headers = await buildAuthHeaders();
  const res = await fetch(`/api/house/players/${encodeURIComponent(targetUid)}/rename`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ displayName }),
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Could not rename player.');
  return json.health;
}

export async function houseRunWeeklyRollover(): Promise<HouseHealthData> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/house/leagues/rollover', {
    method: 'POST',
    headers,
  });
  const json = (await res.json().catch(() => ({}))) as { health?: HouseHealthData; error?: string };
  if (!res.ok || !json.health) throw new Error(json.error || 'Weekly rollover failed.');
  return json.health;
}
