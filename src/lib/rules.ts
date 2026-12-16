import type {
  BoardWhen,
  CallSide,
  LeagueMemberRow,
  LeagueName,
  QuestionItem,
  QuestionOutcome,
  Sector,
  SportsSub,
  TimeMachineTier,
  WinTier,
} from '../types/prophet';

export const SECTORS: Sector[] = [
  'Politics',
  'Sports',
  'Pop Culture',
  'Tech',
  'Business',
  'World',
  'Science',
];

export const SPORTS_SUBS: SportsSub[] = [
  'NFL',
  'NBA',
  'MLB',
  'NHL',
  'Soccer',
  'College',
  'Other',
];

export const LEAGUES: LeagueName[] = [
  'Novice',
  'Seer',
  'Mystic',
  'Augur',
  'Visionary',
  'Oracle',
  'Grand Oracle',
  'Prophet',
];

export interface LeagueTheme {
  name: LeagueName;
  bg: string;
  text: string;
  border: string;
  badgeBg: string;
  accentHex: string;
}

export const LEAGUE_THEMES: Record<LeagueName, LeagueTheme> = {
  Novice: {
    name: 'Novice',
    bg: 'bg-[#F1F0F6]',
    text: 'text-[#474560]',
    border: 'border-[#D5D1E4]',
    badgeBg: 'bg-[#64607E]',
    accentHex: '#64607E',
  },
  Seer: {
    name: 'Seer',
    bg: 'bg-[#EEF1F8]',
    text: 'text-[#394875]',
    border: 'border-[#CCD4E8]',
    badgeBg: 'bg-[#4E6196]',
    accentHex: '#4E6196',
  },
  Mystic: {
    name: 'Mystic',
    bg: 'bg-[#ECEFFA]',
    text: 'text-[#36418A]',
    border: 'border-[#C5CEEE]',
    badgeBg: 'bg-[#4B58B0]',
    accentHex: '#4B58B0',
  },
  Augur: {
    name: 'Augur',
    bg: 'bg-[#EDEBFB]',
    text: 'text-[#433A99]',
    border: 'border-[#CBC5F0]',
    badgeBg: 'bg-[#5447C4]',
    accentHex: '#5447C4',
  },
  Visionary: {
    name: 'Visionary',
    bg: 'bg-[#EEE9FF]',
    text: 'text-[#4930B8]',
    border: 'border-[#CFC2FA]',
    badgeBg: 'bg-[#5B3FD9]',
    accentHex: '#5B3FD9',
  },
  Oracle: {
    name: 'Oracle',
    bg: 'bg-[#F3E8FF]',
    text: 'text-[#5E28A8]',
    border: 'border-[#D9BDF8]',
    badgeBg: 'bg-[#7334C9]',
    accentHex: '#7334C9',
  },
  'Grand Oracle': {
    name: 'Grand Oracle',
    bg: 'bg-[#F7E8FA]',
    text: 'text-[#732387]',
    border: 'border-[#E2BCEB]',
    badgeBg: 'bg-[#8E2EA6]',
    accentHex: '#8E2EA6',
  },
  Prophet: {
    name: 'Prophet',
    bg: 'bg-[#FFF4DB]',
    text: 'text-[#875605]',
    border: 'border-[#E8A317]',
    badgeBg: 'bg-[#B87708]',
    accentHex: '#E8A317',
  },
};

export const LOSS_PENALTY = -100;
export const LOCK_MINUTES_BEFORE_END = 15;
export const AUTO_VOID_HOURS = 48;
export const MIN_CROWD_DISPLAY_CALLS = 20;
export const MAX_CALLS_PER_HOUR = 120;
export const SEAL_MIN_N = 10;
export const TRUE_PROPHET_MIN_N = 20;
export const LONE_PROPHET_MAX_SHARE = 0.1;

/**
 * Clamp probability to [0.02, 0.98] per Prophet fair scoring rule.
 */
export function clampChance(p: number): number {
  if (!Number.isFinite(p)) return 0.5;
  return Math.min(0.98, Math.max(0.02, p));
}

export function getSideChance(pFrozen: number, side: CallSide): number {
  const clampedYes = clampChance(pFrozen);
  return side === 'yes' ? clampedYes : clampChance(1 - clampedYes);
}

/**
 * "1 in N" = 1 / c (rounded cleanly to 2 decimals internally).
 */
export function computeOneInN(sideChance: number): number {
  const c = clampChance(sideChance);
  return Math.round((1 / c) * 100) / 100;
}

/**
 * Right: +round(100 * (N - 1)). Wrong: -100.
 */
export function computeWinWorth(sideChance: number): number {
  const c = clampChance(sideChance);
  const n = 1 / c;
  return Math.round(100 * (n - 1));
}

export function formatOneInN(n: number): string {
  if (!Number.isFinite(n) || n <= 1) return '1 in 1';
  if (n >= 10) return `1 in ${Math.round(n)}`;
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? `1 in ${rounded}` : `1 in ${rounded.toFixed(1)}`;
}

export function getWinTier(oneInN: number): WinTier {
  if (oneInN >= 10) return "Oracle's Eye";
  if (oneInN >= 5) return 'Second Sight';
  if (oneInN >= 2) return 'Foresight';
  return 'Glimpse';
}

export function isLongShot(oneInN: number): boolean {
  return oneInN >= SEAL_MIN_N;
}

/**
 * Every pick on Prophet is automatically Sealed.
 */
export function isSealEligible(_oneInN: number): boolean {
  return true;
}

export function isTrueProphetWin(sealed: boolean, oneInN: number, won: boolean): boolean {
  return Boolean(sealed && won && oneInN >= TRUE_PROPHET_MIN_N);
}

export function isLoneProphetWin(totalCalls: number, sideCalls: number, won: boolean): boolean {
  if (!won || totalCalls < MIN_CROWD_DISPLAY_CALLS) return false;
  return sideCalls / totalCalls < LONE_PROPHET_MAX_SHARE;
}

export interface ScoredCallOutcome {
  status: 'won' | 'lost' | 'void';
  pointsDelta: number;
  winTier: WinTier | null;
  loneProphet: boolean;
  trueProphet: boolean;
  crowdAgreePct: number | null;
}

export function scoreCallOutcome(params: {
  side: CallSide;
  oneInN: number;
  worth: number;
  sealed: boolean;
  outcome: Exclude<QuestionOutcome, null>;
  callsYes: number;
  callsNo: number;
}): ScoredCallOutcome {
  const totalCalls = Math.max(0, params.callsYes) + Math.max(0, params.callsNo);
  const sideCalls = params.side === 'yes' ? Math.max(0, params.callsYes) : Math.max(0, params.callsNo);
  const crowdAgreePct =
    totalCalls >= MIN_CROWD_DISPLAY_CALLS ? Math.round((sideCalls / totalCalls) * 100) : null;

  if (params.outcome === 'void') {
    return {
      status: 'void',
      pointsDelta: 0,
      winTier: null,
      loneProphet: false,
      trueProphet: false,
      crowdAgreePct,
    };
  }

  const won =
    (params.outcome === true && params.side === 'yes') ||
    (params.outcome === false && params.side === 'no');

  if (won) {
    return {
      status: 'won',
      pointsDelta: params.worth,
      winTier: getWinTier(params.oneInN),
      loneProphet: isLoneProphetWin(totalCalls, sideCalls, true),
      trueProphet: isTrueProphetWin(params.sealed, params.oneInN, true),
      crowdAgreePct,
    };
  }

  return {
    status: 'lost',
    pointsDelta: LOSS_PENALTY,
    winTier: null,
    loneProphet: false,
    trueProphet: false,
    crowdAgreePct,
  };
}

/**
 * Lock check: question must have outcome === null and be > 15 minutes before ends.
 */
export function isQuestionOpenForCall(
  endsIso: string,
  outcome: QuestionOutcome,
  nowMs: number = Date.now(),
): boolean {
  if (outcome !== null) return false;
  const endsMs = new Date(endsIso).getTime();
  if (!Number.isFinite(endsMs)) return false;
  return endsMs - nowMs > LOCK_MINUTES_BEFORE_END * 60 * 1000;
}

export function isQuestionPastAutoVoid(
  endsIso: string,
  outcome: QuestionOutcome,
  nowMs: number = Date.now(),
): boolean {
  if (outcome !== null) return false;
  const endsMs = new Date(endsIso).getTime();
  if (!Number.isFinite(endsMs)) return false;
  return nowMs - endsMs >= AUTO_VOID_HOURS * 60 * 60 * 1000;
}

export function formatCrowdSummary(
  side: CallSide,
  callsYes: number,
  callsNo: number,
): { revealedPct: number | null; text: string } {
  const total = Math.max(0, callsYes) + Math.max(0, callsNo);
  if (total < MIN_CROWD_DISPLAY_CALLS) {
    return {
      revealedPct: null,
      text: "You're one of the first to call this",
    };
  }
  const yesPct = Math.round((callsYes / total) * 100);
  const noPct = 100 - yesPct;
  const pct = side === 'yes' ? yesPct : noPct;
  const sideLabel = side === 'yes' ? 'Yes' : 'No';
  return {
    revealedPct: pct,
    text: `${pct}% of Prophets said ${sideLabel}`,
  };
}

// ============================================================================
// US Central (America/Chicago) Date & Schedule Helpers
// ============================================================================

interface CentralParts {
  year: number;
  month: number;
  day: number;
  weekday: number; // 0 = Sun, 1 = Mon, ... 6 = Sat
  hour: number;
  minute: number;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getCentralParts(date: Date = new Date()): CentralParts {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const byType: Record<string, string> = {};
  for (const p of parts) {
    byType[p.type] = p.value;
  }
  const hourRaw = Number(byType.hour ?? '0');
  return {
    year: Number(byType.year ?? '2026'),
    month: Number(byType.month ?? '1'),
    day: Number(byType.day ?? '1'),
    weekday: WEEKDAY_MAP[byType.weekday ?? 'Mon'] ?? 1,
    hour: hourRaw === 24 ? 0 : hourRaw,
    minute: Number(byType.minute ?? '0'),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getCentralDateKey(date: Date = new Date()): string {
  const p = getCentralParts(date);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/**
 * League week starts Monday 6:00am US Central.
 */
export function getCentralWeekKey(date: Date = new Date()): string {
  const p = getCentralParts(date);
  // Compute UTC midnight for the Central calendar date, then rewind to Monday
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day));
  let daysSinceMonday = (p.weekday + 6) % 7; // Mon=0, Tue=1 ... Sun=6
  if (daysSinceMonday === 0 && p.hour < 6) {
    daysSinceMonday = 7;
  }
  d.setUTCDate(d.getUTCDate() - daysSinceMonday);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function isAfterDailyFreezeCentral(date: Date = new Date()): boolean {
  const p = getCentralParts(date);
  return p.hour >= 6;
}

export function isAfterDailyRecapCentral(date: Date = new Date()): boolean {
  const p = getCentralParts(date);
  return p.hour >= 18;
}

export function isSundayRecapCentral(date: Date = new Date()): boolean {
  const p = getCentralParts(date);
  return p.weekday === 0 && p.hour >= 18;
}

/**
 * Convert a US Central wall-clock date/time into a UTC Date (handles CST/CDT cleanly).
 */
export function centralWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
): Date {
  // Initial guess: UTC-6 (CST)
  let guess = new Date(Date.UTC(year, month - 1, day, hour + 6, minute, 0, 0));
  const check = getCentralParts(guess);
  const diffHours = check.hour - hour;
  if (diffHours === 1 || diffHours === -23) {
    // DST (CDT = UTC-5)
    guess = new Date(Date.UTC(year, month - 1, day, hour + 5, minute, 0, 0));
  }
  return guess;
}

export function getTodayCutoffUtc(now: Date = new Date()): Date {
  const p = getCentralParts(now);
  return centralWallTimeToUtc(p.year, p.month, p.day, 18, 0);
}

export function getSundayCutoffUtc(now: Date = new Date()): Date {
  const p = getCentralParts(now);
  const base = new Date(Date.UTC(p.year, p.month - 1, p.day));
  let daysUntilSunday = (7 - p.weekday) % 7;
  if (daysUntilSunday === 0 && p.hour >= 18) {
    daysUntilSunday = 7;
  }
  base.setUTCDate(base.getUTCDate() + daysUntilSunday);
  return centralWallTimeToUtc(
    base.getUTCFullYear(),
    base.getUTCMonth() + 1,
    base.getUTCDate(),
    18,
    0,
  );
}

export function getNextMondayResetUtc(now: Date = new Date()): Date {
  const p = getCentralParts(now);
  const base = new Date(Date.UTC(p.year, p.month - 1, p.day));
  let daysUntilMonday = (8 - p.weekday) % 7;
  if (daysUntilMonday === 0 && p.hour >= 6) {
    daysUntilMonday = 7;
  }
  base.setUTCDate(base.getUTCDate() + daysUntilMonday);
  return centralWallTimeToUtc(
    base.getUTCFullYear(),
    base.getUTCMonth() + 1,
    base.getUTCDate(),
    6,
    0,
  );
}

export function classifyBoardWhen(endsIso: string, now: Date = new Date()): BoardWhen {
  const endsMs = new Date(endsIso).getTime();
  const todayCutoffMs = getTodayCutoffUtc(now).getTime();
  // If ends by today 6pm Central (or within 24h if we're already past 6pm Central), place on 'today'
  if (endsMs <= todayCutoffMs) return 'today';
  const nowParts = getCentralParts(now);
  if (nowParts.hour >= 18) {
    const tomorrow = new Date(Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day + 1));
    const tomorrowCutoff = centralWallTimeToUtc(
      tomorrow.getUTCFullYear(),
      tomorrow.getUTCMonth() + 1,
      tomorrow.getUTCDate(),
      18,
      0,
    ).getTime();
    if (endsMs <= tomorrowCutoff) return 'today';
  }
  return 'week';
}

// ============================================================================
// Content Blocklist, Plain-Word Question Cleanup, and Sector Classifier
// ============================================================================

const BLOCKLIST_PATTERNS: RegExp[] = [
  /\b(death|deaths|die|dies|died|dead|killed|killing|murder|homicide|suicide)\b/i,
  /\b(war|airstrike|airstrikes|missile|bombing|invasion|shooting|assassination|terror|terrorist|hostage|casualties|genocide)\b/i,
  /\b(plane crash|fatal crash|disaster casualties|disease deaths|pandemic deaths)\b/i,
  /\b(arrest|arrested|indictment|indicted|prison|jail|convicted|sentenced)\b/i,
  /\b(porn|nsfw|onlyfans|nude|nudity|explicit|sex tape|adult content)\b/i,
  /\b(bitcoin|btc|ethereum|eth|solana|sol|dogecoin|doge|xrp|crypto|s&p\s*500|nasdaq|dow jones|nvda|tsla|aapl|msft|amzn|stock price|share price)\b.*\b(above|below|over|under|hit \$|reach \$|close above|close below)\b/i,
  /\b(above|below|over|under)\s+\$[\d,]+/i,
];

export function isBlockedQuestion(title: string, description = ''): boolean {
  const combined = `${title} ${description}`.trim();
  return BLOCKLIST_PATTERNS.some((rx) => rx.test(combined));
}

/**
 * Clean question title into plain, friendly language:
 * - Drop redundant trailing dates already shown by countdown
 * - Keep natural grammar (don't strip "Will " when it leaves broken base verbs like "Anna win" or "temp be")
 */
export function cleanQuestionText(rawTitle: string): string {
  let text = rawTitle.replace(/\s+/g, ' ').trim();
  if (!text) return '';

  // Remove redundant trailing date clauses like "on December 14, 2026?", "on 2026-12-15?", or "by Sunday?"
  text = text.replace(
    /\s+(?:on|by)\s+(?:\d{4}-\d{2}-\d{2}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?|(?:today|tonight|tomorrow|Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday))\??$/i,
    '?',
  );

  // Normalize spacing before question mark and ensure "Will ..." ends with "?"
  text = text.replace(/\s+\?+$/, '?');
  if (/^Will\s+/i.test(text) && !text.endsWith('?')) {
    text = `${text}?`;
  }

  return text.slice(0, 140);
}


// ============================================================================
// Free Plain-English Summary Generator (Part B — zero AI, zero source leakage)
// ============================================================================

export const DEFAULT_QUESTION_SUMMARY = 'Yes if this happens before the timer ends.';

function capAtWordBoundary(text: string, maxLen = 220): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = (lastSpace > 40 ? slice.slice(0, lastSpace) : slice)
    .replace(/[,;:\s]+$/, '')
    .replace(/\s+(?:at|on|in|for|by|of|to|the|a|an|and|or)$/i, '')
    .replace(/[,;:\s]+$/, '');
  return `${cut}…`;
}

function scrubSourceAndPrices(input: string): string {
  let text = input;
  // Convert markdown links [label](url) -> label before stripping URLs/brackets
  text = text.replace(/\[([^\]]+)\]\((?:https?:\/\/|www\.)[^)]+\)/gi, '$1');
  // Strip raw URLs & bare domains without swallowing sentence-ending punctuation
  text = text.replace(/https?:\/\/[^\s]+?(?=[.!?;,]*(?:\s|$))/gi, ' ');
  text = text.replace(/\bwww\.[^\s]+?(?=[.!?;,]*(?:\s|$))/gi, ' ');
  text = text.replace(/\b[a-z0-9-]+\.(?:com|org|gov|io|net|co)(?:\/[^\s]*?)?(?=[.!?;,]*(?:\s|$))/gi, ' ');
  // Clean dangling prepositions left right before a period after URL removal
  text = text.replace(/\s+(?:on|at|via)\s+([.!?])/gi, '$1');
  text = text.replace(/\s+([.!?,;:])/g, '$1');
  // Strip markdown emphasis/headings/code ticks
  text = text.replace(/[*_`~#>]+/g, ' ');
  // Strip bracketed or parenthetical notes
  text = text.replace(/\[[^\]]*\]/g, ' ');
  text = text.replace(/\([^)]*\)/g, ' ');
  text = text.replace(/\{[^}]*\}/g, ' ');
  // Strip prediction-market source names & oracle boilerplate
  text = text.replace(
    /\b(?:Polymarket|Kalshi|Manifold|PredictIt|Metaculus|UMA\s+Optimistic\s+Oracle|UMA\s+oracle|UMA|CLOB|Gamma\s+API)\b/gi,
    ' ',
  );
  // Strip market trading prices / cents / odds / implied probabilities
  text = text.replace(/\b(?:currently\s+trading\s+at|trading\s+at|priced\s+at|implied\s+(?:odds|probability)\s+of)\s+[^.,;]+/gi, ' ');
  text = text.replace(/\b\d{1,2}(?:\.\d+)?\s*(?:¢|cents?)\b/gi, ' ');
  text = text.replace(/\$\s*0?\.\d{1,2}\b/g, ' ');
  text = text.replace(/\b(?:yes|no)\s*(?:shares?|price|odds)?\s*[:=]?\s*\d{1,2}(?:\.\d+)?%/gi, ' ');
  text = text.replace(/\b\d{1,2}(?:\.\d+)?%\s*(?:chance|odds|implied|probability)\b/gi, ' ');
  return text.replace(/\s+/g, ' ').trim();
}

function splitSentences(text: string): string[] {
  // Temporarily protect dotted abbreviations (e.g. U.S., U.K., Dr., vs., St.) from sentence splitting
  const SENTINEL = '\uE000';
  const protectedText = text
    .replace(/\b([A-Z])\.([A-Z])\./g, `$1${SENTINEL}$2${SENTINEL}`)
    .replace(/\b(Dr|Mr|Mrs|Ms|St|vs|No|Inc|Co|Ltd|Jr|Sr)\./gi, `$1${SENTINEL}`);
  return protectedText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replaceAll(SENTINEL, '.').trim())
    .filter((s) => s.length > 0);
}

function limitWords(text: string, maxWords: number): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length <= maxWords) return words.join(' ');
  return words.slice(0, maxWords).join(' ').replace(/[,;:\s]+$/, '');
}

/**
 * Turns a raw market/event description into a crisp <=220-char plain-English summary:
 * 1. Strips URLs, markdown, brackets, source names, prices, and source percentages.
 * 2. Finds the Yes resolution condition and rewrites it as "Yes if ...".
 * 3. Extracts a concise deadline or source check (<12 words) as "Checked: ...".
 * 4. Caps at 220 characters ending on a full word with "…" if cut.
 * 5. Falls back to "Yes if this happens before the timer ends."
 */
export function makeSummary(rawText: string | null | undefined): string {
  if (!rawText || typeof rawText !== 'string') return DEFAULT_QUESTION_SUMMARY;
  const cleaned = scrubSourceAndPrices(rawText);
  if (!cleaned || cleaned.length < 12) return DEFAULT_QUESTION_SUMMARY;

  const sentences = splitSentences(cleaned);
  let yesCondition = '';

  const yesPatterns: RegExp[] = [
    /(?:this\s+(?:market|contract)\s+)?(?:will\s+)?resolv(?:e|es|ed)\s+(?:to\s+)?["'“”]?yes["'“”]?\s+if\s+(.+)/i,
    /(?:this\s+question\s+)?(?:will\s+)?settl(?:e|es)\s+(?:to\s+|as\s+)?["'“”]?yes["'“”]?\s+if\s+(.+)/i,
    /\bif\s+([^.;!?]{8,}?),\s*(?:this\s+(?:market|contract|question)\s+)?(?:will\s+)?resolv(?:e|es)\s+(?:to\s+)?["'“”]?yes["'“”]?/i,
    /["'“”]?yes["'“”]?\s+if\s+(.+)/i,
    /resolv(?:e|es)\s+to\s+["'“”]?yes["'“”]?\s+(?:when|in\s+the\s+event\s+that)\s+(.+)/i,
  ];

  for (const s of sentences) {
    for (const rx of yesPatterns) {
      const m = s.match(rx);
      if (m && m[1]) {
        yesCondition = m[1].trim();
        break;
      }
    }
    if (yesCondition) break;
  }

  // Strip trailing "Otherwise, this market resolves to No" boilerplate inside the condition
  if (yesCondition) {
    yesCondition = yesCondition
      .replace(/\s*[,;.]?\s*(?:otherwise|if\s+not)[,;]?.*$/i, '')
      .replace(/\s*\.\s*$/, '')
      .trim();
  }

  // Extract a short Checked: clause (deadline or authoritative source, < 12 words)
  let checkedPart = '';
  for (const s of sentences) {
    const sourceMatch = s.match(
      /(?:(?:the\s+)?(?:primary\s+)?resolution\s+source(?:\s+for\s+this\s+market)?(?:\s+(?:will\s+be|is)|:)|(?:^|\b)source\s*:|according\s+to|verified\s+by|based\s+on|per\s+official)\s+([^.;!?]+)/i,
    );
    if (sourceMatch && sourceMatch[1]) {
      const candidate = sourceMatch[1]
        .replace(/\s+(?:and|or)\s+consensus\s+of\s+credible\s+reporting.*$/i, '')
        .replace(/^[:\s-]+/, '')
        .trim();
      const wordCount = candidate.split(/\s+/).filter(Boolean).length;
      if (candidate.length >= 3 && wordCount < 12) {
        checkedPart = candidate;
        break;
      }
    }
  }

  if (!checkedPart) {
    const deadlineMatch = cleaned.match(
      /\b(by\s+(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?(?:,?\s+\d{1,2}:\d{2}\s*(?:AM|PM)\s*(?:ET|EST|EDT|CT|CST|CDT|PT|UTC))?))/i,
    );
    if (deadlineMatch && deadlineMatch[1]) {
      checkedPart = limitWords(deadlineMatch[1], 11);
    }
  }

  // Fallback if no explicit "resolves Yes if" sentence existed, use the first clean declarative sentence if informative
  if (!yesCondition) {
    const usable = sentences.find(
      (s) =>
        s.length >= 16 &&
        !/^(?:this\s+market\s+will\s+resolve|resolution\s+source|otherwise\b|if\s+no\s+consensus)/i.test(
          s,
        ),
    );
    if (!usable) return DEFAULT_QUESTION_SUMMARY;
    const stripped = usable
      .replace(/^(?:yes\s+if\s+)/i, '')
      .replace(/\s*\.\s*$/, '')
      .trim();
    if (stripped.length < 10) return DEFAULT_QUESTION_SUMMARY;
    yesCondition = stripped.charAt(0).toLowerCase() + stripped.slice(1);
  }

  // Ensure condition doesn't end awkwardly or stay empty
  yesCondition = yesCondition.replace(/^[,\s:;]+/, '').replace(/[.!?\s]+$/, '');
  if (yesCondition.length < 6) return DEFAULT_QUESTION_SUMMARY;

  const mainClause = `Yes if ${yesCondition}.`;
  if (checkedPart) {
    const cleanChecked = checkedPart.replace(/[.!?\s]+$/, '');
    // Avoid repeating identical deadline phrase already verbatim in mainClause
    if (cleanChecked && !mainClause.toLowerCase().includes(cleanChecked.toLowerCase())) {
      const checkedSentence = ` Checked: ${cleanChecked}.`;
      if (mainClause.length + checkedSentence.length <= 220) {
        return `${mainClause}${checkedSentence}`;
      }
      // Trim mainClause slightly so both fit neatly inside 220 chars
      const budget = 220 - checkedSentence.length;
      if (budget >= 75) {
        return `${capAtWordBoundary(mainClause, budget)}${checkedSentence}`;
      }
    }
  }

  return capAtWordBoundary(mainClause, 220);
}

// ============================================================================
// Part D Helpers: Settling Soon (next 3 hours) & League Nudge
// ============================================================================

export const SETTLING_SOON_WINDOW_MS = 3 * 60 * 60 * 1000;
export const OVER_A_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns true when a question settles more than 24 hours from now ("over a day").
 * Daily picks (<= 24h) can be made without an account; over-a-day picks require an account
 * so Prophet can track the player and score the pick across days.
 */
export function isOverADayQuestion(
  question: Pick<QuestionItem, 'ends'>,
  nowMs: number = Date.now(),
): boolean {
  const endsMs = new Date(question.ends).getTime();
  if (!Number.isFinite(endsMs)) return true;
  return endsMs - nowMs > OVER_A_DAY_MS;
}

export function getSettlingSoonQuestions(
  questions: QuestionItem[],
  nowMs: number = Date.now(),
  maxCount = 6,
): QuestionItem[] {
  return questions
    .filter((q) => {
      if (q.hidden || q.outcome !== null) return false;
      if (!isQuestionOpenForCall(q.ends, q.outcome, nowMs)) return false;
      const endsMs = new Date(q.ends).getTime();
      return endsMs - nowMs <= SETTLING_SOON_WINDOW_MS;
    })
    .sort((a, b) => new Date(a.ends).getTime() - new Date(b.ends).getTime())
    .slice(0, maxCount);
}

export function computeLeagueNudge(
  members: LeagueMemberRow[],
  uid: string,
): { text: string; targetName: string | null; callsNeeded: number | null } {
  if (!members || members.length === 0) {
    return {
      text: 'Make a call to jump onto this week’s league board.',
      targetName: null,
      callsNeeded: null,
    };
  }
  const idx = members.findIndex((m) => m.uid === uid);
  if (idx < 0) {
    return {
      text: 'Lock your first call this week to enter your league race.',
      targetName: null,
      callsNeeded: null,
    };
  }
  if (idx === 0) {
    if (members.length === 1) {
      return {
        text: 'You’re leading your league table — keep calling to build your margin.',
        targetName: null,
        callsNeeded: 0,
      };
    }
    const runnerUp = members[1];
    const lead = Math.max(0, members[0].weeklyPoints - runnerUp.weeklyPoints);
    return {
      text:
        lead > 0
          ? `#1 in your league by +${lead.toLocaleString()} pts over ${runnerUp.displayName}.`
          : `Tied for #1 with ${runnerUp.displayName} — 1 right call takes the solo lead.`,
      targetName: runnerUp.displayName,
      callsNeeded: lead > 0 ? 0 : 1,
    };
  }
  const me = members[idx];
  const above = members[idx - 1];
  const gap = Math.max(1, above.weeklyPoints - me.weeklyPoints + 1);
  // Typical call win is ~150-200 pts; estimate realistic right calls needed (>= 1)
  const callsNeeded = Math.max(1, Math.ceil(gap / 200));
  return {
    text: `${callsNeeded} more right ${callsNeeded === 1 ? 'call' : 'calls'} to pass ${above.displayName} in your league`,
    targetName: above.displayName,
    callsNeeded,
  };
}

export function classifySectorAndSub(
  title: string,
  tags: string[] = [],
): { sector: Sector; sub: SportsSub | null } {
  const combined = `${title} ${tags.join(' ')}`.toLowerCase();

  // Sports & sub-chips
  if (
    /\b(nfl|super bowl|touchdown|quarterback|chiefs|eagles|cowboys|49ers|ravens|bills|lions|packers)\b/.test(
      combined,
    )
  ) {
    return { sector: 'Sports', sub: 'NFL' };
  }
  if (
    /\b(nba|lakers|celtics|warriors|nuggets|knicks|bucks|thunder|mavericks|triple-double|playoffs|basketball)\b/.test(
      combined,
    )
  ) {
    return { sector: 'Sports', sub: 'NBA' };
  }
  if (/\b(mlb|yankees|dodgers|phillies|braves|astros|home run|world series|baseball)\b/.test(combined)) {
    return { sector: 'Sports', sub: 'MLB' };
  }
  if (/\b(nhl|stanley cup|hockey|oilers|panthers|rangers|maple leafs|bruins)\b/.test(combined)) {
    return { sector: 'Sports', sub: 'NHL' };
  }
  if (
    /\b(soccer|premier league|champions league|la liga|fifa|world cup|mls|arsenal|liverpool|real madrid|barcelona|man city|inter miami)\b/.test(
      combined,
    )
  ) {
    return { sector: 'Sports', sub: 'Soccer' };
  }
  if (/\b(ncaa|college football|college basketball|march madness|heisman|sec|big ten|bowl game)\b/.test(combined)) {
    return { sector: 'Sports', sub: 'College' };
  }
  if (/\b(tennis|golf|pga|formula 1|f1|ufc|boxing|olympics|marathon|sports|championship|grand slam)\b/.test(combined)) {
    return { sector: 'Sports', sub: 'Other' };
  }

  if (
    /\b(senate|congress|president|election|governor|mayor|white house|parliament|prime minister|bill|vote|ballot|supreme court|policy|tariff|politics)\b/.test(
      combined,
    )
  ) {
    return { sector: 'Politics', sub: null };
  }
  if (
    /\b(oscar|grammy|emmy|box office|movie|album|billboard|taylor swift|beyonce|netflix|spotify|disney|streaming|actor|singer|pop culture|celebrity|tv show|award|the voice|american idol|survivor|eurovision|bachelor|season \d+)\b/.test(
      combined,
    )
  ) {
    return { sector: 'Pop Culture', sub: null };
  }
  if (
    /\b(ai|openai|google|apple|microsoft|meta|anthropic|iphone|android|chip|software|app store|robot|autonomous|tech|silicon valley|github)\b/.test(
      combined,
    )
  ) {
    return { sector: 'Tech', sub: null };
  }
  if (
    /\b(fed|federal reserve|inflation|cpi|jobs report|gdp|interest rate|merger|acquisition|ipo|earnings|retail|business|economy|airline|oil|housing)\b/.test(
      combined,
    )
  ) {
    return { sector: 'Business', sub: null };
  }
  if (
    /\b(nasa|spacex|starship|mars|moon|rocket|orbit|climate|hurricane|earthquake|fusion|vaccine|fda|science|telescope|jwst|solar|weather|record temperature)\b/.test(
      combined,
    )
  ) {
    return { sector: 'Science', sub: null };
  }
  return { sector: 'World', sub: null };
}

// ============================================================================
// Weekly Leagues (8 Tiers, Top 7 Promote, Bottom 5 Demote)
// ============================================================================

export function getLeagueIndex(league: LeagueName): number {
  const idx = LEAGUES.indexOf(league);
  return idx >= 0 ? idx : 0;
}

export function getHigherLeague(a: LeagueName, b: LeagueName): LeagueName {
  return getLeagueIndex(a) >= getLeagueIndex(b) ? a : b;
}

export interface LeagueRolloverOutcome {
  uid: string;
  fromLeague: LeagueName;
  toLeague: LeagueName;
  direction: 'promoted' | 'demoted' | 'stayed';
  finalRank: number;
  groupSize: number;
  weeklyPoints: number;
  earnedWeeksProphet: boolean;
}

export function computeWeeklyLeagueRollover(
  members: LeagueMemberRow[],
  currentLeague: LeagueName,
): LeagueRolloverOutcome[] {
  const leagueIdx = getLeagueIndex(currentLeague);
  const canPromote = leagueIdx < LEAGUES.length - 1;
  const canDemote = leagueIdx > 0;

  const sorted = [...members].sort((a, b) => {
    if (b.weeklyPoints !== a.weeklyPoints) return b.weeklyPoints - a.weeklyPoints;
    if (b.correctCalls !== a.correctCalls) return b.correctCalls - a.correctCalls;
    return a.uid.localeCompare(b.uid);
  });

  const activeMembers = sorted.filter((m) => m.weeklyCallsCount > 0);
  const activeCount = activeMembers.length;

  const promoteRankMax = canPromote ? Math.min(7, activeCount) : 0;
  // Demote bottom 5 among active players, never overlapping promote zone (or top 3 in Prophet)
  const protectedTop = currentLeague === 'Prophet' ? Math.min(3, activeCount) : promoteRankMax;
  const demoteCount = canDemote ? Math.min(5, Math.max(0, activeCount - protectedTop)) : 0;
  const demoteRankStart = demoteCount > 0 ? activeCount - demoteCount + 1 : activeCount + 1;

  const activeRankMap = new Map<string, number>();
  activeMembers.forEach((m, i) => activeRankMap.set(m.uid, i + 1));

  return sorted.map((m, idx) => {
    const finalRank = idx + 1;
    if (m.weeklyCallsCount <= 0) {
      return {
        uid: m.uid,
        fromLeague: currentLeague,
        toLeague: currentLeague,
        direction: 'stayed',
        finalRank,
        groupSize: sorted.length,
        weeklyPoints: m.weeklyPoints,
        earnedWeeksProphet: false,
      };
    }

    const activeRank = activeRankMap.get(m.uid) ?? finalRank;

    if (currentLeague === 'Prophet' && activeRank <= 3) {
      return {
        uid: m.uid,
        fromLeague: currentLeague,
        toLeague: currentLeague,
        direction: 'stayed',
        finalRank,
        groupSize: sorted.length,
        weeklyPoints: m.weeklyPoints,
        earnedWeeksProphet: true,
      };
    }

    if (canPromote && activeRank <= promoteRankMax) {
      return {
        uid: m.uid,
        fromLeague: currentLeague,
        toLeague: LEAGUES[leagueIdx + 1],
        direction: 'promoted',
        finalRank,
        groupSize: sorted.length,
        weeklyPoints: m.weeklyPoints,
        earnedWeeksProphet: false,
      };
    }

    if (canDemote && activeRank >= demoteRankStart) {
      return {
        uid: m.uid,
        fromLeague: currentLeague,
        toLeague: LEAGUES[leagueIdx - 1],
        direction: 'demoted',
        finalRank,
        groupSize: sorted.length,
        weeklyPoints: m.weeklyPoints,
        earnedWeeksProphet: false,
      };
    }

    return {
      uid: m.uid,
      fromLeague: currentLeague,
      toLeague: currentLeague,
      direction: 'stayed',
      finalRank,
      groupSize: sorted.length,
      weeklyPoints: m.weeklyPoints,
      earnedWeeksProphet: false,
    };
  });
}

// ============================================================================
// Display Name Validation (3-20 chars + rude-word filter)
// ============================================================================

const RUDE_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'dick',
  'cock',
  'pussy',
  'slut',
  'whore',
  'nigger',
  'nigga',
  'faggot',
  'retard',
  'kike',
  'chink',
  'spic',
  'nazi',
  'hitler',
  'rape',
  'porn',
  'admin',
  'moderator',
  'official',
];

export function validateDisplayName(raw: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned.length < 3 || cleaned.length > 20) {
    return { valid: false, cleaned, error: 'Name must be 3 to 20 characters.' };
  }
  if (!/^[a-zA-Z0-9 _-]+$/.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: 'Use letters, numbers, spaces, hyphens, or underscores only.',
    };
  }
  const normalized = cleaned.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (RUDE_WORDS.some((word) => normalized.includes(word))) {
    return { valid: false, cleaned, error: 'Please pick a cleaner display name.' };
  }
  return { valid: true, cleaned };
}

// ============================================================================
// Ledger Share String Builder
// ============================================================================

export function buildLedgerShareText(params: {
  text: string;
  oneInN: number;
  agreePct: number | null;
  dateIso: string;
  displayName: string;
  siteUrl: string;
}): string {
  const d = new Date(params.dateIso);
  const monthDay = Number.isFinite(d.getTime())
    ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' })
    : 'Today';
  const crowdPart =
    params.agreePct !== null ? `only ${params.agreePct}% agreed` : 'early call';
  const cleanUrl = params.siteUrl.replace(/\/+$/, '');
  const encodedName = encodeURIComponent(params.displayName);
  return `🔮 I called it. "${params.text}" · ${formatOneInN(params.oneInN)} · ${crowdPart} · ${monthDay} · ${cleanUrl}/?view=ledger&u=${encodedName}`;
}

// ============================================================================
// Time Machine Pure Helpers
// ============================================================================

export const TIME_MACHINE_POINTS: Record<TimeMachineTier, number> = {
  common: 100,
  uncommon: 300,
  rare: 700,
  deep: 1500,
  miss: 0,
};

export const TIME_MACHINE_EMOJI: Record<TimeMachineTier, string> = {
  common: '🟢',
  uncommon: '🔵',
  rare: '🟣',
  deep: '🟡',
  miss: '⚪',
};

export function hashStringToUint32(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministically picks `count` distinct indices from [0..total-1] for a given dateKey.
 */
export function pickDailyPromptIndices(dateKey: string, total: number, count = 5): number[] {
  if (total <= 0) return [];
  const target = Math.min(count, total);
  const indices = Array.from({ length: total }, (_, i) => i);
  let seed = hashStringToUint32(`prophet-tm-${dateKey}`);

  // Fisher-Yates using deterministic LCG
  for (let i = indices.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }
  return indices.slice(0, target);
}

export function computeTimeMachinePuzzleNumber(dateKey: string): number {
  const epochMs = Date.UTC(2026, 11, 1); // Dec 1, 2026
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return 1;
  const targetMs = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((targetMs - epochMs) / (24 * 60 * 60 * 1000)) + 1;
  return Math.max(1, diffDays);
}

export function normalizeAnswerText(input: string): string {
  return input
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(the|a|an|in|of|at|on|to|for|by|was|were|is)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface TimeMachineBankEntry {
  answer: string;
  aliases: string[];
  tier: Exclude<TimeMachineTier, 'miss'>;
  fact: string;
  sourceUrl: string;
  sample: boolean;
  needs_check: boolean;
}

export function matchTimeMachineAnswer(
  guess: string,
  bank: TimeMachineBankEntry[],
): TimeMachineBankEntry | null {
  const normGuess = normalizeAnswerText(guess);
  if (normGuess.length < 2) return null;

  const guessTokens = new Set(normGuess.split(' ').filter((t) => t.length >= 2));

  // Pass 1: exact canonical or alias match
  for (const entry of bank) {
    const candidates = [entry.answer, ...entry.aliases].map(normalizeAnswerText);
    if (candidates.some((c) => c === normGuess)) {
      return entry;
    }
  }

  // Pass 2: strong substring or token overlap match (>= 2 matching tokens or full containment of >= 4 chars)
  let bestEntry: TimeMachineBankEntry | null = null;
  let bestScore = 0;

  for (const entry of bank) {
    const candidates = [entry.answer, ...entry.aliases].map(normalizeAnswerText);
    for (const c of candidates) {
      if (!c) continue;
      if (normGuess.length >= 4 && (c.includes(normGuess) || normGuess.includes(c))) {
        const ratio = Math.min(normGuess.length, c.length) / Math.max(normGuess.length, c.length);
        if (ratio >= 0.48 && ratio > bestScore) {
          bestScore = ratio;
          bestEntry = entry;
        }
      }
      const cTokens = c.split(' ').filter((t) => t.length >= 2);
      if (cTokens.length > 0 && guessTokens.size > 0) {
        let overlap = 0;
        for (const t of cTokens) {
          if (guessTokens.has(t)) overlap += 1;
        }
        const coverage = overlap / Math.max(cTokens.length, guessTokens.size);
        if ((overlap >= 2 && coverage >= 0.5) || (cTokens.length === 1 && overlap === 1 && cTokens[0].length >= 4)) {
          if (coverage > bestScore) {
            bestScore = coverage;
            bestEntry = entry;
          }
        }
      }
    }
  }

  return bestEntry;
}

export function buildTimeMachineShareText(
  puzzleNumber: number,
  totalScore: number,
  tiers: TimeMachineTier[],
): string {
  const emojis = tiers.map((t) => TIME_MACHINE_EMOJI[t]).join('');
  return `🔮 Time Machine #${puzzleNumber} · ${totalScore.toLocaleString()}\n${emojis}`;
}
