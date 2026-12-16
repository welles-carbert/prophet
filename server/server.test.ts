import test from 'node:test';
import assert from 'node:assert/strict';
import { extractBearerToken, isAdminUid, verifyBearerToken, verifyJobsSecret } from './auth';
import { ProphetEngine } from './prophetEngine';

test('token verification rejects missing, malformed, and forged Bearer tokens', async () => {
  assert.equal(extractBearerToken(undefined), null);
  assert.equal(extractBearerToken(''), null);
  assert.equal(extractBearerToken('Basic abc.def.ghi'), null);
  assert.equal(extractBearerToken('Bearer not-a-jwt'), null);

  // Missing header
  assert.equal(await verifyBearerToken(undefined), null);
  // Malformed token
  assert.equal(await verifyBearerToken('Bearer only.two'), null);
  // Forged JWT rejected by verifier
  const forgedJwt = 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJmYWtlIn0.forgedSignature123';
  const forgedResult = await verifyBearerToken(`Bearer ${forgedJwt}`, async () => {
    throw new Error('auth/argument-error: invalid signature');
  });
  assert.equal(forgedResult, null);

  // Valid verified claims accepted
  const validResult = await verifyBearerToken(`Bearer ${forgedJwt}`, async () => ({
    uid: 'uid_verified_123',
    email: 'player@example.com',
    email_verified: true,
    name: 'SkyWatcher',
    firebase: { sign_in_provider: 'google.com', identities: {} },
  }));
  assert.ok(validResult);
  assert.equal(validResult.uid, 'uid_verified_123');
  assert.equal(validResult.email, 'player@example.com');
  assert.equal(validResult.emailVerified, true);
  assert.equal(validResult.isAnonymous, false);
  assert.equal(validResult.preferredName, 'SkyWatcher');
});

test('isAdminUid relies strictly on ADMIN_UIDS env var and never hardcoded emails', () => {
  assert.equal(isAdminUid('uid_admin_1', ''), false);
  assert.equal(isAdminUid('wellescarbert@gmail.com', 'uid_admin_1'), false);
  assert.equal(isAdminUid('uid_other', 'uid_admin_1,uid_admin_2'), false);
  assert.equal(isAdminUid('uid_admin_1', 'uid_admin_1, uid_admin_2'), true);
  assert.equal(isAdminUid('uid_admin_2', 'uid_admin_1, uid_admin_2'), true);
});

test('verifyJobsSecret rejects unset/missing/wrong secrets and accepts exact secret', () => {
  assert.equal(verifyJobsSecret({ jobsSecret: 'secret-123' }, ''), false);
  assert.equal(verifyJobsSecret({}, 'secret-123'), false);
  assert.equal(verifyJobsSecret({ jobsSecret: 'wrong-secret' }, 'secret-123'), false);
  assert.equal(verifyJobsSecret({ jobsSecret: 'short' }, 'secret-123'), false);
  assert.equal(verifyJobsSecret({ jobsSecret: 'secret-123' }, 'secret-123'), true);
  assert.equal(verifyJobsSecret({ authorization: 'Bearer secret-123' }, 'secret-123'), true);
});

test('ProphetEngine job lock prevents overlapping runs and unlocks on release or TTL expiry', () => {
  const engine = new ProphetEngine({ stateFile: null, includeSamples: false });
  const t0 = 1_750_000_000_000;

  assert.equal(engine.acquireJobLock('settle', 60_000, t0), true);
  // Overlapping attempt within TTL is rejected
  assert.equal(engine.acquireJobLock('settle', 60_000, t0 + 10_000), false);
  // Different job lock is independent
  assert.equal(engine.acquireJobLock('refresh', 60_000, t0 + 10_000), true);

  // Release frees lock immediately
  engine.releaseJobLock('settle');
  assert.equal(engine.acquireJobLock('settle', 60_000, t0 + 15_000), true);

  // Expired TTL allows new acquisition
  assert.equal(engine.acquireJobLock('settle', 60_000, t0 + 90_000), true);
});

test('production engine mode excludes sample questions while dev mode tags them sample: true', () => {
  const prodEngine = new ProphetEngine({ stateFile: null, includeSamples: false });
  assert.equal(prodEngine.getPublicQuestions(true).length, 0);

  const devEngine = new ProphetEngine({ stateFile: null, includeSamples: true });
  const devQuestions = devEngine.getPublicQuestions(false);
  assert.ok(devQuestions.length > 0);
  assert.ok(devQuestions.every((q) => q.sample === true));
  assert.ok(devQuestions.every((q) => typeof q.summary === 'string' && q.summary.length > 0));
});

test('call scoring is strictly idempotent: settling twice scores a call only once', () => {
  const engine = new ProphetEngine({ stateFile: null, includeSamples: true });
  const uid = 'uid_idempotent_player';
  engine.ensurePlayer({
    uid,
    email: 'player@example.com',
    emailVerified: true,
    isAnonymous: false,
    preferredName: 'IdempotentSeer',
  });

  const openQuestions = engine.getPublicQuestions(false);
  assert.ok(openQuestions.length > 0);
  const target = openQuestions[0];

  const placed = engine.makeCall({
    uid,
    questionId: target.id,
    side: 'yes',
    seal: true,
  });
  assert.equal(placed.ok, true);
  if (!placed.ok) return;

  // First settlement: scores the call and awards points once
  const firstSettle = engine.applyQuestionOutcome(target.id, true, false);
  assert.equal(firstSettle.ok, true);
  if (firstSettle.ok) {
    assert.equal(firstSettle.affectedCalls, 1);
  }

  const afterFirst = engine.ensurePlayer({
    uid,
    email: 'player@example.com',
    emailVerified: true,
    isAnonymous: false,
    preferredName: 'IdempotentSeer',
  });
  const expectedWorth = placed.call.worth;
  assert.equal(afterFirst.weeklyPoints, expectedWorth);
  assert.equal(afterFirst.correctCalls, 1);
  assert.equal(afterFirst.settledCalls, 1);

  // Second settlement attempt (duplicate job trigger): must NOT double-score!
  const secondSettle = engine.applyQuestionOutcome(target.id, true, false);
  assert.equal(secondSettle.ok, true);
  if (secondSettle.ok) {
    assert.equal(secondSettle.affectedCalls, 0);
  }

  const afterSecond = engine.ensurePlayer({
    uid,
    email: 'player@example.com',
    emailVerified: true,
    isAnonymous: false,
    preferredName: 'IdempotentSeer',
  });
  assert.equal(afterSecond.weeklyPoints, expectedWorth);
  assert.equal(afterSecond.correctCalls, 1);
  assert.equal(afterSecond.settledCalls, 1);
});
