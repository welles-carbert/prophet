# Prophet Scheduled Jobs (Cloud Scheduler Setup)

Prophet's three background jobs do **not** rely on in-process `setInterval` timers (which stop whenever a serverless container scales to zero). Instead, trigger them from Google Cloud Scheduler using your configured `JOBS_SECRET` header.

Each job acquires an exclusive lock in `meta/jobs` (TTL 5 minutes) so overlapping invocations never collide.

## Environment Variables

- `JOBS_SECRET`: High-entropy random string configured in your server environment.
- `ADMIN_UIDS`: Comma-separated Firebase Auth UIDs allowed to access `/api/house/*`.

## Cloud Scheduler Jobs

All requests must pass header `x-jobs-secret: <JOBS_SECRET>` (or `Authorization: Bearer <JOBS_SECRET>`).

### 1. Refresh Questions (Every 30 minutes)
- **Schedule**: `*/30 * * * *`
- **Time zone**: `America/Chicago`
- **HTTP Method**: `POST`
- **URL**: `https://<YOUR_APP_URL>/api/jobs/refresh`
- **Headers**: `x-jobs-secret: <JOBS_SECRET>`

### 2. Settle & Score Outcomes (Every 15 minutes)
- **Schedule**: `*/15 * * * *`
- **Time zone**: `America/Chicago`
- **HTTP Method**: `POST`
- **URL**: `https://<YOUR_APP_URL>/api/jobs/settle`
- **Headers**: `x-jobs-secret: <JOBS_SECRET>`

### 3. Weekly League Rollover (Mondays at 6:00 AM US Central)
- **Schedule**: `0 6 * * 1`
- **Time zone**: `America/Chicago`
- **HTTP Method**: `POST`
- **URL**: `https://<YOUR_APP_URL>/api/jobs/leagues`
- **Headers**: `x-jobs-secret: <JOBS_SECRET>`
