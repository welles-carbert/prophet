import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLedgerShareText,
  buildTimeMachineShareText,
  clampChance,
  cleanQuestionText,
  classifySectorAndSub,
  computeOneInN,
  computeWeeklyLeagueRollover,
  computeWinWorth,
  formatCrowdSummary,
  formatOneInN,
  getSideChance,
  getWinTier,
  isBlockedQuestion,
  isLongShot,
  isQuestionOpenForCall,
  isQuestionPastAutoVoid,
  isSealEligible,
  matchTimeMachineAnswer,
  pickDailyPromptIndices,
  scoreCallOutcome,
  validateDisplayName,
} from './rules';
import type { LeagueMemberRow } from '../types/prophet';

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
