import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

export interface VerifiedIdentity {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
  preferredName: string | null;
}

export type TokenVerifierFn = (token: string) => Promise<Partial<DecodedIdToken>>;

function loadProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const cfgPath = path.resolve(__dirname, '../firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId) return parsed.projectId;
    }
  } catch {
    // Fallback below
  }
  return 'spiritual-music-tg33w';
}

let cachedAdminApp: App | null = null;

/**
 * Initialize firebase-admin strictly for stateless Firebase ID token verification
 * (verifyIdToken without checkRevoked). Never uses Admin Firestore on Starter Tier.
 */
function getAdminApp(): App {
  if (cachedAdminApp) return cachedAdminApp;
  const projectId = loadProjectId();
  cachedAdminApp = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  return cachedAdminApp;
}

export function extractBearerToken(authHeader: string | undefined | null): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = authHeader.trim().match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/i);
  if (!match) return null;
  return match[1];
}

/**
 * Verify a Firebase ID token from Authorization: Bearer <token>.
 * Returns null if missing, malformed, expired, or forged.
 */
export async function verifyBearerToken(
  authHeader: string | undefined | null,
  verifierOverride?: TokenVerifierFn,
): Promise<VerifiedIdentity | null> {
  const token = extractBearerToken(authHeader);
  if (!token) return null;

  try {
    const decoded = verifierOverride
      ? await verifierOverride(token)
      : await getAuth(getAdminApp()).verifyIdToken(token);

    const uid = typeof decoded.uid === 'string' && decoded.uid.trim().length > 0 ? decoded.uid.trim() : '';
    if (!uid) return null;

    const email =
      typeof decoded.email === 'string' && decoded.email.includes('@')
        ? decoded.email.trim().slice(0, 120)
        : null;
    const emailVerified = decoded.email_verified === true;
    const signInProvider =
      decoded.firebase && typeof decoded.firebase === 'object'
        ? (decoded.firebase as { sign_in_provider?: string }).sign_in_provider
        : undefined;
    const isAnonymous = signInProvider === 'anonymous' || !email;
    const preferredName =
      typeof decoded.name === 'string' && decoded.name.trim().length > 0
        ? decoded.name.trim().slice(0, 30)
        : null;

    return {
      uid,
      email,
      emailVerified,
      isAnonymous,
      preferredName,
    };
  } catch {
    return null;
  }
}

/**
 * Admin access is granted strictly by UID listed in ADMIN_UIDS env var.
 * No hardcoded email addresses.
 */
export function isAdminUid(uid: string | undefined | null, envOverride?: string): boolean {
  if (!uid || typeof uid !== 'string') return false;
  const raw = envOverride !== undefined ? envOverride : (process.env.ADMIN_UIDS ?? '');
  const allowed = new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  return allowed.has(uid.trim());
}

/**
 * Constant-time verification of the JOBS_SECRET header for scheduled Cloud Scheduler endpoints.
 * Accepts either `x-jobs-secret: <secret>` or `Authorization: Bearer <secret>`.
 */
export function verifyJobsSecret(
  headers: {
    jobsSecret?: string | null;
    authorization?: string | null;
  },
  secretEnvOverride?: string,
): boolean {
  const expected = (secretEnvOverride !== undefined ? secretEnvOverride : (process.env.JOBS_SECRET ?? '')).trim();
  if (!expected) return false;

  let provided = (headers.jobsSecret ?? '').trim();
  if (!provided && headers.authorization) {
    const bearerMatch = headers.authorization.trim().match(/^Bearer\s+(.+)$/i);
    if (bearerMatch) {
      provided = bearerMatch[1].trim();
    }
  }
  if (!provided) return false;

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    // Still execute timingSafeEqual on equal-length buffers to avoid length-timing leak
    crypto.timingSafeEqual(expectedBuf, expectedBuf);
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
