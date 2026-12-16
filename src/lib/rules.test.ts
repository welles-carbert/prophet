import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLedgerShareText,
  buildTimeMachineShareText,
  clampChance,
  cleanQuestionText,
  classifySectorAndSub,
  computeLeagueNudge,
  computeOneInN,
  computeWeeklyLeagueRollover,
  computeWinWorth,
  DEFAULT_QUESTION_SUMMARY,
  formatCrowdSummary,
  formatOneInN,
  getSettlingSoonQuestions,
  getSideChance,
  getWinTier,
  isBlockedQuestion,
  isLongShot,
  isOverADayQuestion,
  isQuestionOpenForCall,
  isQuestionPastAutoVoid,
  isSealEligible,
  makeSummary,
  matchTimeMachineAnswer,
  pickDailyPromptIndices,
  scoreCallOutcome,
  validateDisplayName,
} from './rules';
import {
  buildGuestDailyCall,
  buildGuestLedgerEntries,
  reconcileGuestDailyCalls,
} from './guestDaily';
import type { LeagueMemberRow, QuestionItem } from '../types/prophet';

test('fair scoring formula: 1-in-4 underdog pays +300, miss costs -100, clamped 0.02..0.98', () => {
  assert.equal(clampChance(0.001), 0.02);
  assert.equal(clampChance(0.999), 0.98);

  const yesChance = getSideChance(0.25, 'yes');
  assert.equal(yesChance, 0.25);
  assert.equal(computeOneInN(yesChance), 4);
  assert.equal(computeWinWorth(yesChance), 300);
  assert.equal(formatOneInN(4), '1 in 4');

  const noChance = getSideChance(0.25, 'no');
  assert.equal(noChance, 0.75);
  assert.equal(computeWinWorth(noChance), 33);

  // Heavy underdog clamped at 0.02 => 1 in 50 => +4900
  assert.equal(computeWinWorth(0.01), 4900);
  // Heavy favorite clamped at 0.98 => +2
  assert.equal(computeWinWorth(0.99), 2);
});

test('win tiers, Long shot, every pick is a Seal, Lone Prophet, True Prophet, and Void scoring', () => {
  assert.equal(getWinTier(1.5), 'Glimpse');
  assert.equal(getWinTier(2), 'Foresight');
  assert.equal(getWinTier(4.9), 'Foresight');
  assert.equal(getWinTier(5), 'Second Sight');
  assert.equal(getWinTier(9.9), 'Second Sight');
  assert.equal(getWinTier(10), "Oracle's Eye");
  assert.equal(isLongShot(9.9), false);
  assert.equal(isLongShot(10), true);

  // Every pick is eligible to be Sealed regardless of odds
  assert.equal(isSealEligible(1.2), true);
  assert.equal(isSealEligible(4), true);
  assert.equal(isSealEligible(10), true);
  assert.equal(isSealEligible(25), true);

  // Sealed 1-in-20 win with <10% crowd agreement => True Prophet + Lone Prophet
  const tpWin = scoreCallOutcome({
    side: 'yes',
    oneInN: 20,
    worth: 1900,
    sealed: true,
    outcome: true,
    callsYes: 2,
    callsNo: 28,
  });
  assert.equal(tpWin.status, 'won');
  assert.equal(tpWin.pointsDelta, 1900);
  assert.equal(tpWin.winTier, "Oracle's Eye");
  assert.equal(tpWin.trueProphet, true);
  assert.equal(tpWin.loneProphet, true);
  assert.equal(tpWin.crowdAgreePct, 7);

  // Unsealed 1-in-25 win is NOT True Prophet
  const unsealed = scoreCallOutcome({
    side: 'yes',
    oneInN: 25,
    worth: 2400,
    sealed: false,
    outcome: true,
    callsYes: 5,
    callsNo: 10,
  });
  assert.equal(unsealed.trueProphet, false);
  assert.equal(unsealed.loneProphet, false);
  assert.equal(unsealed.crowdAgreePct, null); // under 20 callers hidden

  // Loss => -100
  const loss = scoreCallOutcome({
    side: 'yes',
    oneInN: 4,
    worth: 300,
    sealed: false,
    outcome: false,
    callsYes: 15,
    callsNo: 15,
  });
  assert.equal(loss.status, 'lost');
  assert.equal(loss.pointsDelta, -100);
  assert.equal(loss.winTier, null);

  // Void => 0
  const voided = scoreCallOutcome({
    side: 'no',
    oneInN: 2,
    worth: 100,
    sealed: false,
    outcome: 'void',
    callsYes: 10,
    callsNo: 10,
  });
  assert.equal(voided.status, 'void');
  assert.equal(voided.pointsDelta, 0);
});

test('crowd summary hides split under 20 calls and reveals at 20+', () => {
  const early = formatCrowdSummary('yes', 10, 9);
  assert.equal(early.revealedPct, null);
  assert.equal(early.text, "You're one of the first to call this");

  const revealed = formatCrowdSummary('yes', 17, 8);
  assert.equal(revealed.revealedPct, 68);
  assert.equal(revealed.text, '68% of Prophets said Yes');
});

test('lock time is 15 minutes before ends and auto-void after 48 hours', () => {
  const now = Date.UTC(2026, 11, 14, 18, 0, 0);
  const in20Min = new Date(now + 20 * 60 * 1000).toISOString();
  const in10Min = new Date(now + 10 * 60 * 1000).toISOString();
  const ago49Hrs = new Date(now - 49 * 60 * 60 * 1000).toISOString();
  const ago24Hrs = new Date(now - 24 * 60 * 60 * 1000).toISOString();

  assert.equal(isQuestionOpenForCall(in20Min, null, now), true);
  assert.equal(isQuestionOpenForCall(in10Min, null, now), false);
  assert.equal(isQuestionOpenForCall(in20Min, true, now), false);
  assert.equal(isQuestionPastAutoVoid(ago49Hrs, null, now), true);
  assert.equal(isQuestionPastAutoVoid(ago24Hrs, null, now), false);
  assert.equal(isQuestionPastAutoVoid(ago49Hrs, true, now), false);
});

test('blocklist filters unsafe/crypto-price markets and cleaner simplifies titles', () => {
  assert.equal(isBlockedQuestion('Will Bitcoin close above $120,000 by Friday?'), true);
  assert.equal(isBlockedQuestion('Will there be an airstrike this week?'), true);
  assert.equal(isBlockedQuestion('Will the CEO be indicted before Sunday?'), true);
  assert.equal(isBlockedQuestion('Will the Lakers beat the Celtics?'), false);

  assert.equal(cleanQuestionText('Will the Lakers beat the Celtics on December 14, 2026?'), 'Will the Lakers beat the Celtics?');
  const sec = classifySectorAndSub('Will the Lakers beat the Celtics?');
  assert.equal(sec.sector, 'Sports');
  assert.equal(sec.sub, 'NBA');
  assert.equal(classifySectorAndSub('Will Anna McElroy win The Voice: Season 30?').sector, 'Pop Culture');
});

test('weekly leagues promote top 7, demote bottom 5, protect Novice & crown Prophet top 3', () => {
  const makeMembers = (count: number, league: LeagueMemberRow['league']): LeagueMemberRow[] =>
    Array.from({ length: count }, (_, i) => ({
      uid: `u_${String(i + 1).padStart(2, '0')}`,
      displayName: `Player${i + 1}`,
      league,
      weeklyPoints: (count - i) * 100,
      weeklyCallsCount: 3,
      correctCalls: 2,
      settledCalls: 3,
      trueProphetActive: false,
      weeksProphetBadges: 0,
    }));

  // Seer group of 15: top 7 promote to Mystic, bottom 5 demote to Novice, middle 3 stay
  const seerOut = computeWeeklyLeagueRollover(makeMembers(15, 'Seer'), 'Seer');
  assert.equal(seerOut.filter((r) => r.direction === 'promoted').length, 7);
  assert.equal(seerOut.filter((r) => r.direction === 'demoted').length, 5);
  assert.equal(seerOut.filter((r) => r.direction === 'stayed').length, 3);
  assert.equal(seerOut[0].toLeague, 'Mystic');
  assert.equal(seerOut[14].toLeague, 'Novice');

  // Novice never demotes
  const noviceOut = computeWeeklyLeagueRollover(makeMembers(15, 'Novice'), 'Novice');
  assert.equal(noviceOut.filter((r) => r.direction === 'demoted').length, 0);
  assert.equal(noviceOut.filter((r) => r.direction === 'promoted').length, 7);

  // Prophet never promotes; top 3 earn Week's Prophet; bottom 5 demote to Grand Oracle
  const prophetOut = computeWeeklyLeagueRollover(makeMembers(10, 'Prophet'), 'Prophet');
  assert.equal(prophetOut.filter((r) => r.direction === 'promoted').length, 0);
  assert.equal(prophetOut.filter((r) => r.earnedWeeksProphet).length, 3);
  assert.equal(prophetOut.filter((r) => r.direction === 'demoted').length, 5);
  assert.equal(prophetOut[9].toLeague, 'Grand Oracle');
});

test('display name validation enforces length, charset, and rude-word filter', () => {
  assert.equal(validateDisplayName('ab').valid, false);
  assert.equal(validateDisplayName('WayTooLongDisplayNameHere123').valid, false);
  assert.equal(validateDisplayName('SkySeer_99').valid, true);
  assert.equal(validateDisplayName('AdminBoss').valid, false);
  assert.equal(validateDisplayName('bad_fuck_name').valid, false);
});

test('Time Machine deterministic daily picker, answer matching, and share strings', () => {
  const p1 = pickDailyPromptIndices('2026-12-14', 20, 5);
  const p2 = pickDailyPromptIndices('2026-12-14', 20, 5);
  assert.deepEqual(p1, p2);
  assert.equal(new Set(p1).size, 5);

  const bank = [
    {
      answer: 'Lehman Brothers collapse',
      aliases: ['Lehman Brothers', 'Lehman bankruptcy'],
      tier: 'common' as const,
      fact: 'Lehman Brothers filed for Chapter 11 bankruptcy on September 15, 2008.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Bankruptcy_of_Lehman_Brothers',
      sample: true,
      needs_check: true,
    },
  ];
  assert.equal(matchTimeMachineAnswer('Lehman Brothers', bank)?.tier, 'common');
  assert.equal(matchTimeMachineAnswer('something unrelated', bank), null);

  const tmShare = buildTimeMachineShareText(12, 2600, ['common', 'uncommon', 'rare', 'deep', 'miss']);
  assert.equal(tmShare, '🔮 Time Machine #12 · 2,600\n🟢🔵🟣🟡⚪');

  const ledgerShare = buildLedgerShareText({
    text: 'Lakers beat the Celtics',
    oneInN: 4,
    agreePct: 22,
    dateIso: '2026-12-14T20:00:00Z',
    displayName: 'Welles',
    siteUrl: 'https://prophet.example.com',
  });
  assert.ok(ledgerShare.includes('🔮 I called it. "Lakers beat the Celtics" · 1 in 4 · only 22% agreed'));
  assert.ok(ledgerShare.includes('u=Welles'));
});

test('makeSummary cleans 8 real-looking market descriptions into concise plain English', () => {
  // 1. Standard Polymarket sports market with URL, markdown, and UMA resolution
  const s1 = makeSummary(
    'This market will resolve to "Yes" if the **Los Angeles Lakers** defeat the Boston Celtics in regulation or overtime on https://nba.com/games. Resolution source: Official NBA box score. Trading on Polymarket at 42¢.',
  );
  assert.ok(s1.startsWith('Yes if '));
  assert.ok(s1.includes('Checked: Official NBA box score'));
  assert.ok(!/polymarket|https?:|42¢|\*\*/i.test(s1));
  assert.ok(s1.length <= 220);

  // 2. Federal Reserve rate cut with brackets, odds, and Kalshi reference
  const s2 = makeSummary(
    'This contract resolves to Yes if the Federal Reserve announces a target federal funds rate cut of at least 25 basis points at its scheduled FOMC meeting [see federalreserve.gov]. Currently trading at 73% on Kalshi. Primary resolution source: FOMC official statement.',
  );
  assert.ok(s2.startsWith('Yes if '));
  assert.ok(s2.includes('Checked: FOMC official statement'));
  assert.ok(!/kalshi|73%|\[|\]/i.test(s2));
  assert.ok(s2.length <= 220);

  // 3. SpaceX launch with UMA oracle + long multi-paragraph text capped <= 220 chars on whole word
  const s3 = makeSummary(
    'This market resolves to "Yes" if SpaceX successfully completes an orbital Starship flight test that achieves controlled splashdown in the Indian Ocean before Sunday 6pm Central, including any rescheduled attempt within the same FAA launch window announced publicly by the company and verified by live telemetry feeds and official mission recap notices. Otherwise it resolves to "No". The UMA Optimistic Oracle will verify via SpaceX official X account.',
  );
  assert.ok(s3.startsWith('Yes if '));
  assert.ok(!/UMA|Optimistic Oracle/i.test(s3));
  assert.ok(s3.length <= 220);
  if (s3.endsWith('…')) {
    assert.ok(!s3.endsWith(' …'));
  }

  // 4. Senate bill with markdown links and source mention
  const s4 = makeSummary(
    'This market will resolve to Yes if the [U.S. Senate](https://senate.gov) passes the bipartisan funding bill by roll-call vote before Friday at 5pm ET. Resolution source: Official Senate roll call.',
  );
  assert.ok(s4.startsWith('Yes if '));
  assert.ok(s4.includes('U.S. Senate'));
  assert.ok(s4.includes('Checked: Official Senate roll call'));
  assert.ok(!/https?:|senate\.gov|\[|\]/i.test(s4));

  // 5. Box office weekend with share price / market odds stripped
  const s5 = makeSummary(
    'Resolves to "Yes" if the new animated feature opens above $85 million domestically over its 3-day weekend (currently $0.61 per share on Metaculus). Source: Box Office Mojo.',
  );
  assert.ok(s5.startsWith('Yes if '));
  assert.ok(s5.includes('Checked: Box Office Mojo'));
  assert.ok(!/metaculus|\$0\.61/i.test(s5));

  // 6. Weather temperature check without explicit "if" clause
  const s6 = makeSummary(
    'The official daily high temperature recorded at Central Park reaches 80 degrees Fahrenheit or warmer before midnight local time. Resolution source: National Weather Service.',
  );
  assert.ok(s6.startsWith('Yes if '));
  assert.ok(s6.includes('Checked: National Weather Service'));
  assert.ok(s6.length <= 220);

  // 7. Empty / null / tiny input falls back cleanly
  assert.equal(makeSummary(''), DEFAULT_QUESTION_SUMMARY);
  assert.equal(makeSummary(null), DEFAULT_QUESTION_SUMMARY);
  assert.equal(makeSummary('   https://polymarket.com   '), DEFAULT_QUESTION_SUMMARY);

  // 8. Very long "Resolution source" (>12 words) is omitted rather than cluttering the card
  const s8 = makeSummary(
    'This market will resolve to "Yes" if the European Central Bank keeps its deposit facility rate unchanged at Thursday meeting. Resolution source: The official press release published on the European Central Bank website and confirmed by three independent wire services.',
  );
  assert.ok(s8.startsWith('Yes if '));
  assert.ok(!s8.includes('Checked:'));
  assert.ok(s8.length <= 220);
});

test('getSettlingSoonQuestions returns open questions within 3h sorted soonest first', () => {
  const now = Date.UTC(2026, 11, 14, 15, 0, 0);
  const mk = (id: string, minsFromNow: number, hidden = false): QuestionItem => ({
    id,
    text: `Q ${id}?`,
    summary: DEFAULT_QUESTION_SUMMARY,
    sector: 'Sports',
    sub: 'NBA',
    when: 'today',
    ends: new Date(now + minsFromNow * 60 * 1000).toISOString(),
    p: 0.5,
    p_frozen: 0.5,
    frozen_date: '2026-12-14',
    outcome: null,
    settled_at: null,
    calls_yes: 0,
    calls_no: 0,
    hidden,
  });

  const list = [
    mk('locked_soon', 10), // inside 15-min lock window -> excluded
    mk('later_5h', 300), // > 3h -> excluded
    mk('hidden_1h', 60, true), // hidden -> excluded
    mk('in_2h', 120),
    mk('in_45m', 45),
    mk('in_2h50m', 170),
  ];

  const soon = getSettlingSoonQuestions(list, now, 6);
  assert.deepEqual(
    soon.map((q) => q.id),
    ['in_45m', 'in_2h', 'in_2h50m'],
  );
});

test('computeLeagueNudge calculates right calls needed to pass the player ahead', () => {
  const members: LeagueMemberRow[] = [
    {
      uid: 'u1',
      displayName: 'StarGazer',
      league: 'Mystic',
      weeklyPoints: 450,
      weeklyCallsCount: 5,
      correctCalls: 4,
      settledCalls: 5,
      trueProphetActive: false,
      weeksProphetBadges: 0,
    },
    {
      uid: 'u2',
      displayName: 'MePlayer',
      league: 'Mystic',
      weeklyPoints: 200,
      weeklyCallsCount: 4,
      correctCalls: 2,
      settledCalls: 4,
      trueProphetActive: false,
      weeksProphetBadges: 0,
    },
  ];

  // Gap is 250 pts -> need 251 pts -> ceil(251/200) = 2 right calls
  const nudge = computeLeagueNudge(members, 'u2');
  assert.ok(nudge);
  assert.equal(nudge.targetName, 'StarGazer');
  assert.equal(nudge.callsNeeded, 2);
  assert.equal(nudge.text, '2 more right calls to pass StarGazer in your league');

  // Leader gets #1 message showing lead over runner-up
  const leaderNudge = computeLeagueNudge(members, 'u1');
  assert.ok(leaderNudge);
  assert.equal(leaderNudge.targetName, 'MePlayer');
  assert.equal(leaderNudge.callsNeeded, 0);
  assert.ok(leaderNudge.text.includes('#1 in your league'));
});

test('isOverADayQuestion allows daily picks (<=24h) without an account and gates multi-day picks (>24h)', () => {
  const now = Date.UTC(2026, 11, 15, 18, 0, 0);
  const in2Hours = new Date(now + 2 * 60 * 60 * 1000).toISOString();
  const inExactly24Hours = new Date(now + 24 * 60 * 60 * 1000).toISOString();
  const in24Hours1Min = new Date(now + (24 * 60 + 1) * 60 * 1000).toISOString();
  const in3Days = new Date(now + 72 * 60 * 60 * 1000).toISOString();

  assert.equal(isOverADayQuestion({ ends: in2Hours }, now), false);
  assert.equal(isOverADayQuestion({ ends: inExactly24Hours }, now), false);
  assert.equal(isOverADayQuestion({ ends: in24Hours1Min }, now), true);
  assert.equal(isOverADayQuestion({ ends: in3Days }, now), true);
});

test('guest daily picks build cleanly for <=24h, reject >24h, and reconcile outcomes idempotently', () => {
  const now = Date.UTC(2026, 11, 15, 18, 0, 0);
  const dailyQ: QuestionItem = {
    id: 'q_daily_1',
    text: 'Will the Lakers beat the Celtics?',
    summary: DEFAULT_QUESTION_SUMMARY,
    sector: 'Sports',
    sub: 'NBA',
    when: 'today',
    ends: new Date(now + 3 * 60 * 60 * 1000).toISOString(),
    p: 0.25,
    p_frozen: 0.25,
    frozen_date: '2026-12-15',
    outcome: null,
    settled_at: null,
    calls_yes: 10,
    calls_no: 20,
    hidden: false,
  };
  const multiDayQ: QuestionItem = {
    ...dailyQ,
    id: 'q_week_1',
    when: 'week',
    ends: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
  };

  // Multi-day (>24h) is rejected for guest play
  const rejected = buildGuestDailyCall(multiDayQ, 'yes', now);
  assert.equal(rejected.ok, false);

  // Daily (<=24h) builds a Sealed call immediately
  const created = buildGuestDailyCall(dailyQ, 'yes', now);
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.call.sealed, true);
  assert.equal(created.call.worth, 300);
  assert.equal(created.call.oneInN, 4);

  // Settling the question reconciles the guest daily call once and adds a Ledger entry
  const settledQ: QuestionItem = {
    ...dailyQ,
    outcome: true,
    settled_at: new Date(now + 4 * 60 * 60 * 1000).toISOString(),
  };
  const firstPass = reconcileGuestDailyCalls([created.call], [settledQ]);
  assert.equal(firstPass.changed, true);
  assert.equal(firstPass.newlySettled.length, 1);
  assert.equal(firstPass.calls[0].status, 'won');
  assert.equal(firstPass.calls[0].pointsDelta, 300);
  assert.equal(firstPass.calls[0].scored, true);

  // Re-running reconciliation is idempotent (no duplicate settlement)
  const secondPass = reconcileGuestDailyCalls(firstPass.calls, [settledQ]);
  assert.equal(secondPass.changed, false);
  assert.equal(secondPass.newlySettled.length, 0);

  const ledger = buildGuestLedgerEntries(firstPass.calls);
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].points, 300);
});

