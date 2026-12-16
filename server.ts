import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  isAdminUid,
  verifyBearerToken,
  verifyJobsSecret,
  type VerifiedIdentity,
} from './server/auth';
import { prophetEngine } from './server/prophetEngine';
import type { CallSide, QuestionOutcome, Sector } from './src/types/prophet';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function requireAuth(req: Request, res: Response): Promise<VerifiedIdentity | null> {
  const id = await verifyBearerToken(req.header('authorization'));
  if (!id) {
    res.status(401).json({ error: 'Sign in required.' });
    return null;
  }
  prophetEngine.ensurePlayer(id);
  return id;
}

async function requireAdmin(req: Request, res: Response): Promise<VerifiedIdentity | null> {
  const id = await requireAuth(req, res);
  if (!id) return null;
  if (!isAdminUid(id.uid)) {
    res.status(403).json({ error: 'House access is restricted to Prophet admins.' });
    return null;
  }
  return id;
}

function requireJobsSecret(req: Request, res: Response): boolean {
  if (!(process.env.JOBS_SECRET ?? '').trim()) {
    res.status(503).json({ error: 'JOBS_SECRET is not configured on the server.' });
    return false;
  }
  const ok = verifyJobsSecret({
    jobsSecret: req.header('x-jobs-secret'),
    authorization: req.header('authorization'),
  });
  if (!ok) {
    res.status(401).json({ error: 'Invalid or missing jobs secret.' });
    return false;
  }
  return true;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  // --------------------------------------------------------------------------
  // Health Check
  // --------------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'prophet', timestamp: new Date().toISOString() });
  });

  // --------------------------------------------------------------------------
  // Protected Scheduled Job Endpoints (Cloud Scheduler — no setInterval)
  // --------------------------------------------------------------------------
  app.post('/api/jobs/refresh', async (req, res) => {
    if (!requireJobsSecret(req, res)) return;
    const summary = await prophetEngine.refreshQuestions();
    if (summary.skipped) {
      res.status(409).json({ error: 'Refresh job already running.', summary });
      return;
    }
    res.json({ ok: true, job: 'refresh', summary });
  });

  app.post('/api/jobs/settle', async (req, res) => {
    if (!requireJobsSecret(req, res)) return;
    const summary = await prophetEngine.settleAndScore();
    if (summary.skipped) {
      res.status(409).json({ error: 'Settle job already running.', summary });
      return;
    }
    res.json({ ok: true, job: 'settle', summary });
  });

  app.post('/api/jobs/leagues', (req, res) => {
    if (!requireJobsSecret(req, res)) return;
    const force = (req.body as Record<string, unknown> | undefined)?.force === true;
    const summary = prophetEngine.runWeeklyLeagues(force);
    if (summary.skipped) {
      res.status(409).json({ error: 'Leagues job already running.', summary });
      return;
    }
    res.json({ ok: true, job: 'leagues', summary });
  });

  // --------------------------------------------------------------------------
  // Bootstrap Player Session (requires verified Firebase ID token)
  // --------------------------------------------------------------------------
  app.get('/api/me', async (req, res) => {
    const id = await requireAuth(req, res);
    if (!id) return;
    const profile = prophetEngine.ensurePlayer(id);
    const calls = prophetEngine.getPlayerCalls(id.uid);
    const ledger = prophetEngine.getPlayerLedger(id.uid);
    const recaps = prophetEngine.getPlayerRecaps(id.uid);
    const league = prophetEngine.getLeagueGroupForPlayer(id.uid);
    res.json({ profile, calls, ledger, recaps, league });
  });

  app.patch('/api/me', async (req, res) => {
    const id = await requireAuth(req, res);
    if (!id) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = prophetEngine.updatePlayerSettings(id.uid, {
      displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
      favoriteSectors: Array.isArray(body.favoriteSectors)
        ? (body.favoriteSectors as Sector[])
        : undefined,
      publicLedger: typeof body.publicLedger === 'boolean' ? body.publicLedger : undefined,
      onboardingCompleted:
        typeof body.onboardingCompleted === 'boolean' ? body.onboardingCompleted : undefined,
      dismissWeeklyNotice: body.dismissWeeklyNotice === true,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ profile: result.profile });
  });

  app.delete('/api/me', async (req, res) => {
    const id = await requireAuth(req, res);
    if (!id) return;
    prophetEngine.deletePlayerAccount(id.uid);
    res.json({ deleted: true });
  });

  // --------------------------------------------------------------------------
  // Questions (public, cacheable 60s, zero source name/prices/links)
  // --------------------------------------------------------------------------
  app.get('/api/questions', (req, res) => {
    const includeSettled = req.query.includeSettled === 'true';
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({
      questions: prophetEngine.getPublicQuestions(includeSettled),
      fetchedAt: new Date().toISOString(),
    });
  });

  // --------------------------------------------------------------------------
  // Making a Call (server-authoritative scoring, Seal, rate limit, crowd card)
  // --------------------------------------------------------------------------
  app.post('/api/calls', async (req, res) => {
    const id = await requireAuth(req, res);
    if (!id) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const questionId = typeof body.questionId === 'string' ? body.questionId.trim() : '';
    const side = body.side === 'yes' || body.side === 'no' ? (body.side as CallSide) : null;
    const seal = true;

    if (!questionId || !side) {
      res.status(400).json({ error: 'The future is cloudy, try again soon' });
      return;
    }

    const result = prophetEngine.makeCall({ uid: id.uid, questionId, side, seal });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.status(201).json({
      call: result.call,
      crowd: result.crowd,
      profile: result.profile,
      league: prophetEngine.getLeagueGroupForPlayer(id.uid),
    });
  });

  // --------------------------------------------------------------------------
  // Public Opt-In Ledger (?u=username) — display name only, never email
  // --------------------------------------------------------------------------
  app.get('/api/public-ledger', (req, res) => {
    const username = typeof req.query.u === 'string' ? req.query.u : '';
    const data = prophetEngine.getPublicLedgerByUsername(username);
    if (!data) {
      res.status(404).json({ error: 'This ledger is private or does not exist.' });
      return;
    }
    res.json(data);
  });

  // --------------------------------------------------------------------------
  // Time Machine (5 daily prompts by date seed, server-side answer bank)
  // --------------------------------------------------------------------------
  app.get('/api/time-machine/today', async (req, res) => {
    const id = await requireAuth(req, res);
    if (!id) return;
    res.json(prophetEngine.getTimeMachineToday(id.uid));
  });

  app.post('/api/time-machine/answer', async (req, res) => {
    const id = await requireAuth(req, res);
    if (!id) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const promptId = typeof body.promptId === 'string' ? body.promptId.trim() : '';
    const guess = typeof body.guess === 'string' ? body.guess : '';

    const out = prophetEngine.answerTimeMachine(id.uid, promptId, guess);
    if (!out.ok) {
      res.status(400).json({ error: out.error });
      return;
    }
    res.json({ result: out.result, dayState: out.dayState });
  });

  // --------------------------------------------------------------------------
  // House (Admin-Only Endpoints — strictly UID listed in ADMIN_UIDS env var)
  // --------------------------------------------------------------------------
  app.get('/api/house/health', async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    res.json(prophetEngine.getHouseHealth());
  });

  app.post('/api/house/refresh', async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    const summary = await prophetEngine.refreshQuestions();
    res.json({ summary, health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/settle-sweep', async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    const summary = await prophetEngine.settleAndScore();
    res.json({ summary, health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/questions/:id/hide', async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    const hidden = (req.body as Record<string, unknown>)?.hidden !== false;
    const ok = prophetEngine.adminSetQuestionHidden(req.params.id, hidden);
    if (!ok) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    res.json({ health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/questions/:id/outcome', async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    const raw = (req.body as Record<string, unknown>)?.outcome;
    let outcome: Exclude<QuestionOutcome, null> | null = null;
    if (raw === true || raw === 'yes') outcome = true;
    else if (raw === false || raw === 'no') outcome = false;
    else if (raw === 'void') outcome = 'void';

    if (outcome === null) {
      res.status(400).json({ error: 'Outcome must be yes, no, or void.' });
      return;
    }

    const result = prophetEngine.applyQuestionOutcome(req.params.id, outcome, true);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ affectedCalls: result.affectedCalls, health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/players/:uid/hide', async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    const hidden = (req.body as Record<string, unknown>)?.hidden !== false;
    const ok = prophetEngine.adminHidePlayerFromLeagues(req.params.uid, hidden);
    if (!ok) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    res.json({ health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/players/:uid/rename', async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    const newName = String((req.body as Record<string, unknown>)?.displayName ?? '');
    const out = prophetEngine.adminRenamePlayer(req.params.uid, newName);
    if (!out.ok) {
      res.status(400).json({ error: out.error });
      return;
    }
    res.json({ health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/players/:uid/ad-free', async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    const adFree = (req.body as Record<string, unknown>)?.adFree === true;
    const ok = prophetEngine.adminSetAdFree(req.params.uid, adFree);
    if (!ok) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    res.json({ health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/leagues/rollover', async (req, res) => {
    if (!(await requireAdmin(req, res))) return;
    const out = prophetEngine.runWeeklyLeagues(true);
    res.json({ rollover: out, health: prophetEngine.getHouseHealth() });
  });

  // One-time warm fetch on cold start (scheduled refreshes run via Cloud Scheduler -> /api/jobs/*)
  void prophetEngine.refreshQuestions().catch(() => {});

  // --------------------------------------------------------------------------
  // Vite Middleware (Dev) or Static Assets (Prod)
  // --------------------------------------------------------------------------
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Prophet server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Prophet server:', err);
  process.exit(1);
});
