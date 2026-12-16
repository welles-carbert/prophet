# Prophet fixes, round 1 (review of welles-carbert/prophet, commit 3293f92, 2026-12-15)

Paste one part at a time into the same AI Studio session that built Prophet. Do Part A first: those are the bugs that break the game for real players.

---

## PART A: must fix before anyone plays (paste this first)

Fix these in the Prophet app. Do not change the game rules or the look in this step.

1. **Verify who the player is on the server.** Right now `server.ts` trusts `x-prophet-uid`, `x-prophet-email` and `x-prophet-email-verified` headers sent by the browser, so anyone can pretend to be any player or the admin. Change it to: the client sends `Authorization: Bearer <Firebase ID token>` (from `auth.currentUser.getIdToken()`), and the server verifies it with `firebase-admin` (`getAuth().verifyIdToken`). Take uid, email, email_verified and anonymous status only from the verified token. Remove all `x-prophet-*` identity headers.
2. **Admin by uid from an env var only.** Remove the hard-coded admin email from `server/prophetEngine.ts`. Admin = uid listed in the `ADMIN_UIDS` environment variable. Never put an email address in the code.
3. **Save the game in Firestore, not `/tmp`.** All state (questions, players, calls, ledger, leagues, Time Machine) is kept in `/tmp/prophet-engine-state-v2.json`, which is wiped whenever the server restarts or scales. Move it to Firestore using `firebase-admin` with these collections: `questions/{id}`, `players/{uid}`, `players/{uid}/calls/{questionId}`, `players/{uid}/ledger/{questionId}`, `leagueGroups/{weekKey}_{league}_{n}`, `crowd/{questionId}`, `tmDaily/{date}`, `tmPlayers/{uid}/days/{date}`, `meta/jobs`. Use transactions for making a call and for scoring, and make scoring idempotent (a call is scored once). Update `firestore.rules` so clients can only read their own player docs, public ledgers they opted into, and nothing else; all writes go through the server.
4. **Jobs must not depend on a running server.** The 3 jobs run on `setInterval`, which stops when the server sleeps. Expose them as protected endpoints (`POST /api/jobs/refresh`, `/api/jobs/settle`, `/api/jobs/leagues`) that require a `JOBS_SECRET` header, and document 3 Cloud Scheduler jobs that call them (every 30 min, every 15 min, Monday 6am America/Chicago). Keep a lock in `meta/jobs` so two runs never overlap. Remove the `setInterval` calls.
5. **No fake questions in the live game.** `ensureFreshSampleQuestions()` mixes sample questions into the real boards. Only load samples when `NODE_ENV !== 'production'`, and label them "SAMPLE" on the card.
6. **Clean leftovers.** Delete the unused images in `src/assets/images/` (casino chips, felt table, spotlights, banner, crest; about 9 MB). Remove `@google/genai` and `dotenv` if unused, and drop `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` from `metadata.json`. Change the `metadata.json` description to: "A free, for-fun prediction game about real-world events. Points only. Nothing to buy, bet or win." Rename the package from `react-example` to `prophet`.
7. Keep the existing 8 rules tests passing and add tests for: token verification rejecting a missing or forged token, scoring a call only once, and the jobs secret.

---

## PART B: a short free summary under each pick

Add a short plain-English summary to every question card, made from the source data (no AI, no paid API).

- In `refreshQuestions`, for each market keep the market's own `description` (fall back to the event `description`). Make a summary with a small function `makeSummary(text)`:
  1. Strip URLs, markdown, and anything in brackets.
  2. Find the sentence that says when it resolves Yes (patterns like "will resolve to "Yes" if …", "resolves Yes if …"). Rewrite it as **"Yes if …"** (keep the condition, drop the boilerplate).
  3. If there is a deadline or source sentence ("by December 15, 2026, 11:59 PM ET", "according to …"), add it as **"Checked: …"** in under 12 words.
  4. Cap the whole summary at 220 characters, end on a full word, add "…" if cut.
  5. If nothing usable is found, use: "Yes if this happens before the timer ends."
- Store it as `summary` on the question. Unit-test `makeSummary` with 8 real-looking examples.
- On each card, show the summary under the question in smaller grey text (2 lines, then "More" expands it). In the call confirm sheet show the full summary so players know exactly what they're calling.
- Never show the source name, links, prices or percentages from the source in the summary.

---

## PART C: new colours (replace the current palette)

The current look is generic: pale blue background, a bright blue nav pill, and solid green and red slabs for Yes and No that read like a trading app. Switch to a palette with its own identity: a night-sky "prophecy" feel on a warm light background.

Use these CSS variables everywhere and remove the old hex values:
```
--bg:        #F7F4EE   /* warm paper background */
--surface:   #FFFFFF   /* cards */
--ink:       #1B1838   /* main text, headings, nav */
--muted:     #6B6785   /* secondary text */
--line:      #E6E1F0   /* borders, dividers */
--brand:     #5B3FD9   /* Prophet violet: nav active, links, focus, league chips */
--brand-soft:#EEE9FF
--yes:       #0B7A68   /* Yes: deep teal (text, borders, solid fill) */
--yes-soft:  #E3F6F2
--no:        #B8332E   /* No: warm brick-coral (text, borders, solid fill) */
--no-soft:   #FDECEB
--gold:      #E8A317   /* True Prophet, Seals, streaks */
--gold-soft: #FFF4DB
```
- Header: `--ink` background with white text and a violet active tab, so the app has a strong top bar.
- Yes and No buttons: soft-filled (`--yes-soft` / `--no-soft`) with a 2px coloured border and coloured text, plus the points ("+72"). They fill solid only when selected or locked. No more big solid green and red slabs.
- Long-shot cards (1 in 10+): thin gold left border and a small gold "Long shot" chip.
- Leagues each get a badge colour stepping from slate (Novice) through violet to gold (Prophet).
- Keep the Fredoka headings, rounded cards and the 4px button lip. Check contrast is at least 4.5:1 for all text.

---

## PART D: the 5 changes that make it fun to play (one at a time)

1. **"Settling soon" row at the top of Home**: the 6 questions that settle in the next 3 hours, with a live countdown, so a new player gets a result the same evening.
2. **Results moment**: when you open the app after calls settled, play the results one by one (flip, points count up, a short sound, gold burst for a True Prophet), then show "You called 4 of 6 · +620 · Mystic league #3".
3. **Show the long shot clearly on the buttons**: "Yes · 1 in 6 · +500" instead of just the points, and sort a "Long shots" tab by biggest worth.
4. **First-call guide**: on the first visit after picking sectors, highlight one question settling soon and walk the player through Yes/No → Lock it → crowd reveal in 3 short tooltips.
5. **Streak and league nudge**: a small flame streak counter in the header, and on Home "2 more right calls to pass Prophet_1234 in your league".
