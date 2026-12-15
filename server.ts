import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { isAdminIdentity, prophetEngine } from './server/prophetEngine';
import type { CallSide, QuestionOutcome, Sector } from './src/types/prophet';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getRequestIdentity(req: Request): {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
  preferredName: string | null;
} {
  const uidHeader = String(req.header('x-prophet-uid') ?? '').trim();
  const safeUid = /^[a-zA-Z0-9_-]{4,128}$/.test(uidHeader) ? uidHeader : '';
  const emailRaw = String(req.header('x-prophet-email') ?? '').trim();
  const email = emailRaw && emailRaw.includes('@') ? emailRaw.slice(0, 120) : null;
  const emailVerified = req.header('x-prophet-email-verified') === 'true';
  const isAnonymous = req.header('x-prophet-anonymous') !== 'false';
  const preferredNameRaw = String(req.header('x-prophet-name') ?? '').trim();
  const preferredName = preferredNameRaw ? preferredNameRaw.slice(0, 30) : null;

  return { uid: safeUid, email, emailVerified, isAnonymous, preferredName };
}

function requireUid(req: Request, res: Response): ReturnType<typeof getRequestIdentity> | null {
  const id = getRequestIdentity(req);
  if (!id.uid) {
    res.status(401).json({ error: 'Session required.' });
    return null;
  }
  prophetEngine.ensurePlayer(id);
  return id;
}

function requireAdmin(req: Request, res: Response): ReturnType<typeof getRequestIdentity> | null {
  const id = requireUid(req, res);
  if (!id) return null;
  if (!isAdminIdentity(id.uid, id.email, id.emailVerified)) {
    res.status(403).json({ error: 'House access is restricted to Prophet admins.' });
    return null;
  }
  return id;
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
  // Bootstrap Player Session
  // --------------------------------------------------------------------------
  app.get('/api/me', (req, res) => {
    const id = requireUid(req, res);
    if (!id) return;
    const profile = prophetEngine.ensurePlayer(id);
    const calls = prophetEngine.getPlayerCalls(id.uid);
    const ledger = prophetEngine.getPlayerLedger(id.uid);
    const recaps = prophetEngine.getPlayerRecaps(id.uid);
    const league = prophetEngine.getLeagueGroupForPlayer(id.uid);
    res.json({ profile, calls, ledger, recaps, league });
  });

  app.patch('/api/me', (req, res) => {
    const id = requireUid(req, res);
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

  app.delete('/api/me', (req, res) => {
    const id = requireUid(req, res);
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
  app.post('/api/calls', (req, res) => {
    const id = requireUid(req, res);
    if (!id) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const questionId = typeof body.questionId === 'string' ? body.questionId.trim() : '';
    const side = body.side === 'yes' || body.side === 'no' ? (body.side as CallSide) : null;
    const seal = body.seal === true;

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
  app.get('/api/time-machine/today', (req, res) => {
    const id = requireUid(req, res);
    if (!id) return;
    res.json(prophetEngine.getTimeMachineToday(id.uid));
  });

  app.post('/api/time-machine/answer', (req, res) => {
    const id = requireUid(req, res);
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
  // House (Admin-Only Endpoints — Welles / ADMIN_UIDS only)
  // --------------------------------------------------------------------------
  app.get('/api/house/health', (req, res) => {
    if (!requireAdmin(req, res)) return;
    res.json(prophetEngine.getHouseHealth());
  });

  app.post('/api/house/refresh', async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const summary = await prophetEngine.refreshQuestions();
    res.json({ summary, health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/settle-sweep', async (req, res) => {
    if (!requireAdmin(req, res)) return;
    const summary = await prophetEngine.settleAndScore();
    res.json({ summary, health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/questions/:id/hide', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const hidden = (req.body as Record<string, unknown>)?.hidden !== false;
    const ok = prophetEngine.adminSetQuestionHidden(req.params.id, hidden);
    if (!ok) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    res.json({ health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/questions/:id/outcome', (req, res) => {
    if (!requireAdmin(req, res)) return;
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

  app.post('/api/house/players/:uid/hide', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const hidden = (req.body as Record<string, unknown>)?.hidden !== false;
    const ok = prophetEngine.adminHidePlayerFromLeagues(req.params.uid, hidden);
    if (!ok) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    res.json({ health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/players/:uid/rename', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const newName = String((req.body as Record<string, unknown>)?.displayName ?? '');
    const out = prophetEngine.adminRenamePlayer(req.params.uid, newName);
    if (!out.ok) {
      res.status(400).json({ error: out.error });
      return;
    }
    res.json({ health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/players/:uid/ad-free', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const adFree = (req.body as Record<string, unknown>)?.adFree === true;
    const ok = prophetEngine.adminSetAdFree(req.params.uid, adFree);
    if (!ok) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    res.json({ health: prophetEngine.getHouseHealth() });
  });

  app.post('/api/house/leagues/rollover', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const out = prophetEngine.runWeeklyLeagues(true);
    res.json({ rollover: out, health: prophetEngine.getHouseHealth() });
  });

  // --------------------------------------------------------------------------
  // Exactly 3 Scheduled Jobs (refreshQuestions 30m, settleAndScore 15m, weeklyLeagues Monday 6am CT)
  // --------------------------------------------------------------------------
  void prophetEngine.refreshQuestions().catch(() => {});
  setInterval(() => {
    void prophetEngine.refreshQuestions().catch(() => {});
  }, 30 * 60 * 1000);

  setInterval(() => {
    void prophetEngine.settleAndScore().catch(() => {});
  }, 15 * 60 * 1000);

  setInterval(() => {
    try {
      prophetEngine.runWeeklyLeagues(false);
    } catch {
      // Non-fatal
    }
  }, 10 * 60 * 1000);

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
