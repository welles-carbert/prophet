# Prophet — final AI Studio prompt (Chat mode, not Build)

Paste everything below the line into a new AI Studio **Chat**. Upload `site-kit/site-kit.zip` with it. Push the result to a new public repo `prophet`; the GitHub Action in the output deploys it to Firebase.
Backups of earlier versions: `prophet-v5-static-boards.md`, `prophet-v4-typed-picks.md`, `prophet-v3-backend.md`, `prophet-v2-static.md`, `prophet-v1-yesno.md`.

Assumptions (change any in one word): times are US Central. Today board = settles by 6pm today, Week board = settles by Sunday 6pm. Leagues reset Monday 6am. Typed prophecies are parked. Time Machine stays as a small side game. Ad-free payments come in a later step.

---

## THE VISION
**Prophet** is a free prediction game: a for-fun prediction market about real-world events, built around the feeling of being right. Players browse live questions by sector (Politics, Sports, Pop Culture, Tech, Business, World, Science), make as many calls as they like, and win points when they're right. Underdog calls pay more. Every correct call goes into their **Correct Ledger**, a permanent record of everything they called before it happened. Players climb weekly **leagues** from Novice to Prophet, and once a day they can **Seal** one underdog call as their prophecy. If a sealed long shot lands, they earn the rare **True Prophet** tag. It's about hubris: "I called that." Points only. Nothing is bought, wagered or won.

## STACK (cheap by design)
- One **Firebase project**: Hosting (site), Authentication (Anonymous + Google + email), Firestore, Cloud Functions (Node 20, TypeScript, 2nd gen, `us-central1`), App Check (reCAPTCHA v3). Needs the Blaze plan; everything is built to stay inside free usage at small scale.
- **Exactly 3 scheduled jobs** (Cloud Scheduler gives 3 free per billing account): `refreshQuestions` (every 30 min), `settleAndScore` (every 15 min), `weeklyLeagues` (Monday 6am Central). No other schedules.
- No paid APIs, no AI calls.
- **Frontend:** plain HTML, CSS, vanilla JS in `/public`, Firebase JS SDK from the gstatic CDN. No React, no frontend build step.
- **Backend:** `/functions` using only `firebase-functions` and `firebase-admin`.
- Everyone is signed in: first visit uses Anonymous Auth automatically so guests play instantly; "Save your progress" links to Google or email/password (`linkWithCredential`), nothing lost.
- **The client never calculates or writes scores.** All rules run in Functions. Firestore rules: clients read public data and their own docs, and write only their profile settings.
- `.github/workflows/deploy.yml` deploys Hosting, Functions, rules and indexes on push to `main` using a `FIREBASE_SERVICE_ACCOUNT` secret. `SETUP.md` walks Welles through it, starting with a $5 budget alert.

## FILES
```
public/index.html          Home: "For you" board, league card, accuracy, today's Seal, Ledger highlights
public/onboarding.html     First visit: pick your top 3 sectors
public/board.html          Browse all questions (?sector=...&when=today|week)
public/ledger.html         Correct Ledger (own) and public ledgers (?u=username)
public/calls.html          All my calls: open, settled, missed
public/league.html         This week's league group
public/time-machine.html   Daily side game
public/profile.html        Account, sectors, public toggle, stats, ad-free card, delete account
public/house.html          Admin (Welles only), noindex, not in nav
public/how-it-works.html   Rules in plain words
public/about.html contact.html privacy.html disclosure.html   (from the kit)
public/assets/style.css app.js api.js firebase-config.js
public/sitemap.xml robots.txt
functions/src/index.ts questions.ts calls.ts settle.ts leagues.ts ledger.ts timeMachine.ts admin.ts rules.ts
functions/src/rules.test.ts      (scoring, worth, tiers, leagues, lock times)
functions/seed/history.json      Time Machine prompts + answer banks
functions/seed/questions.sample.json  40 fake questions across sectors for local testing
firestore.rules  firestore.indexes.json  firebase.json  .firebaserc
.github/workflows/deploy.yml
SETUP.md  NOTES-before-launch.md
```

## 1. Questions (`questions.ts`, job `refreshQuestions`)
- Reads Polymarket's public Gamma API (`https://gamma-api.polymarket.com/events?active=true&closed=false&limit=100&order=volume24hr&ascending=false&end_date_max=<Sunday 6pm Central ISO>`, paging, max 15 pages; `.../markets?id=` for outcomes of listed questions). Under 60 requests per run. Header `User-Agent: prophet-questions`.
- Keep binary Yes/No markets settling by Sunday 6pm Central. Multi-option events become one Yes/No per option ("Will X win?"). `when: "today"` if it ends by 6pm Central today, else `"week"`.
- **Sectors** (map from the source's tags, fallback keywords): Politics, Sports (sub-chips: NFL, NBA, MLB, NHL, Soccer, College, Other), Pop Culture, Tech, Business, World, Science. 
- **Blocklist** (never shown): death, die, dead, killed, war, airstrike, attack, shooting, assassination, terror, hostage, crash, disaster casualties, disease deaths, arrest, indictment, prison, adult content; crypto or stock price above/below markets.
- Store `questions/{id}`: `text` (plain words: drop leading "Will" when natural, drop dates the countdown shows), `sector`, `sub`, `ends`, `when`, `p`, `p_frozen`, `outcome` (null / true / false / "void"), `settled_at`, `calls_yes`, `calls_no`.
- **Frozen worth:** the first run after 6am Central copies `p` to `p_frozen`; questions added later freeze at first appearance. Everyone sees the same worth all day.
- No outcome 48 hours after `ends` → void. Keep settled questions 60 days (Ledger copies what it needs).
- Never show the source name, its prices or links. How it works says: "Questions and results come from public prediction data, checked automatically."

## 2. Making calls (`calls.ts`)
- Each question card: sector icon, question, countdown, crowd split hidden until you call, and two big buttons with what each side pays if right: **Yes · +300** / **No · +50**.
- **Scoring (fair, simple, unlimited calls):** side chance `c` = p_frozen for Yes or 1 − p_frozen for No, clamped 0.02–0.98. "1 in N" = 1 / c. **Right: +round(100 × (N − 1)). Wrong: −100.** So a 1-in-4 underdog pays +300, a heavy favourite pays little, and every miss costs 100. Calling everything doesn't help: only calling better than the crowd climbs. Show both numbers on the confirm sheet: "Right: +300 · Wrong: −100".
- Callable `makeCall({questionId, side, seal})`: App Check + auth, question open (locks 15 minutes before `ends`), no existing call on it. Saves `players/{uid}/calls/{questionId}` with side, N, worth, sealed flag, time; increments the question's crowd counter in the same transaction. Returns the crowd card: "**68% of Prophets said Yes**" (under 20 calls: "You're one of the first to call this").
- **The Seal:** 1 per day for Today questions and 1 per week for Week questions. Only on calls of 1 in 10 or longer. Sealed cards glow. No extra points.
- Rate limit 120 calls per hour per player.

## 3. Settling (`settle.ts`, job `settleAndScore`)
- For each newly settled question: score every call (idempotent, never twice), update the player's league points, accuracy, streak, sector stats, and the Correct Ledger. Void = 0, removed from accuracy.
- Win tiers shown on the "Called it!" flip: Glimpse (under 1 in 2), Foresight (1 in 2 to under 5), Second Sight (1 in 5 to under 10), Oracle's Eye (1 in 10+).
- **Lone Prophet** badge on a win when under 10% of callers took that side (min 20 calls).
- **True Prophet:** a **sealed** call of **1 in 20 or longer** that comes true. Gold burst, pinned to the top of the Ledger, a gold mark next to their name in leagues for 7 days, and a count on their profile.
- After 6pm Central the home page shows the **Daily recap**: "You called 7 of 10 right today · +1,450 · rarest 1 in 12". Sunday 6pm: Weekly recap.

## 4. The Correct Ledger (`ledger.ts`, `ledger.html`)
- Every correct call becomes a permanent entry in `players/{uid}/ledger/{questionId}`: date, question text, side, "1 in N", points, how many agreed ("only 22% of Prophets saw it"), sector, sealed / Lone Prophet / True Prophet marks. Entries are copied so they survive question cleanup.
- Page header: "**You've called it 143 times.** Correct 61% of the time." Filters: sector, month, sealed only. Sort: newest, rarest, most against the crowd. True Prophet entries are gold and pinned.
- Each entry has a **Share** button: `🔮 I called it. "Lakers beat the Celtics" · 1 in 4 · only 22% agreed · Dec 14 · {{SITE_URL}}/ledger.html?u=name`.
- **Public ledger** (opt-in toggle on Profile, off by default): `ledger.html?u=name` shows that player's ledger, league, accuracy and True Prophet count. Only display names, never emails.

## 5. Leagues (`leagues.ts`, job `weeklyLeagues`)
- Eight leagues: **Novice → Seer → Mystic → Augur → Visionary → Oracle → Grand Oracle → Prophet**. Your league is your title.
- Each week players who make at least one call are placed in a group of up to 30 in their league. Group score = league points earned this week (sum of +/− from calls settled this week). `league.html` shows the group table, your position, and the promotion/demotion lines.
- Monday 6am Central: top 7 promote, bottom 5 demote (no demotion out of Novice, no promotion past Prophet; in Prophet league, top 3 get a "Week's Prophet" badge). Players who didn't play stay put. Show a promotion or demotion screen on next visit.
- Groups and results are server-written; clients read only their own group.
- Badges only. No prizes, nothing of value.

## 6. Home, onboarding, sectors
- **Onboarding** (first visit, skippable): "What do you love calling?" pick your **top 3 sectors** (big tappable tiles). Editable on Profile.
- **Home "For you"**: tabs **Today** / **This week**; questions from your 3 sectors first, then Trending (most called). Above it: league card (league, group rank, points this week), "You are correct X% of the time!" (shown after 5 settled calls), today's Seal status ("Seal unused, find your long shot"), and the latest 3 Ledger entries.
- `board.html`: every question with sector tabs like a market site (Trending, Politics, Sports, Pop Culture, Tech, Business, World, Science), Today/Week toggle, search, sort (ending soonest / most called / long shots first). Long shots (1 in 10+) get a small "Long shot" label. Render 30 at a time with "Show more".
- `calls.html`: open calls with countdowns, settled calls with results.

## 7. Time Machine (small side game)
- 5 prompts a day from `history.json` by date seed, the same for everyone ("Name something that happened in 2008"). Answer banks private in Firestore; callable `answerTimeMachine` returns tier (common / uncommon / rare / deep → 100 / 300 / 700 / 1,500), the one-line fact and source link, or "Not in the records". Shows "4% of players named this" (hidden under 20).
- Own daily score, streak and share line (`🔮 Time Machine #12 · 2,600` + 🟢🔵🟣🟡⚪). Does not count toward leagues.
- Write 20 SAMPLE prompts with 25+ answers each, every answer `"sample": true, "needs_check": true` with a real source URL. If unsure of a fact, leave it out.

## 8. Stats and streaks (Profile)
- Calls made, correct %, by-sector accuracy ("Sports 71% · Politics 58%"), best week, highest league reached, rarest call ever, True Prophet count, Seals kept / used, Lone Prophet count.
- Streak: days in a row with at least one call.

## 9. House (admin)
- Admin = uid in `ADMIN_UIDS` config. Callables: question health (counts per sector and board, last refresh), hide a question, override or void an outcome (re-scores safely), hide a player from leagues, rename an abusive display name, seed Time Machine.

## 10. Accounts, privacy, ads
- Display names 3–20 chars, rude-word filter in a function, unique.
- Profile: sectors, public ledger toggle, link account, sign out, delete account (callable deletes everything). **Go ad-free** card with a disabled "Coming soon" button; if `players/{uid}.adFree` is true (server-set only), hide all ads.
- `<!-- AD SPOT: name -->` grey "Advertisement" boxes: home below the league card, boards after every 8th card as a full-width row with 150px space above and below, Ledger after every 10th entry, league page below the table, How it works mid-page. At least **150px** from any Yes/No, Lock it or Seal button. No ads in confirm sheets, recaps, promotion screens or the True Prophet moment. No moving or refreshing ads.
- Footer: About, Contact, Privacy, Disclosure, How it works, "Points only. Nothing to buy, bet or win."
- Contact: straight.up.biz@outlook.com. Privacy: anonymous and linked Firebase accounts, what's stored (email if linked, display name, calls, ledger, league), public ledger is opt-in, App Check / reCAPTCHA, delete-account, ads may use cookies once added (kit wording), 13+ only. Disclosure: no affiliate links yet; a free game for entertainment, not betting or financial advice.
- `{{SITE_URL}}` = the Firebase Hosting URL for now. Sitemap: public pages only.

## CONSTRAINTS
- Look: bright, bubbly, rounded **blue-and-green game** feel. Background soft sky-to-mint (`#EBF7FF` to `#E6FAF3`), white rounded cards (radius 20–24px), soft blue borders (`#CBE4F6`). Accents: ocean blue `#0284C7`, emerald `#10B981` (Yes, wins, progress), coral `#F43F5E` (No, misses), gold `#F59E0B` (True Prophet, Seals, streaks). Each league has its own badge colour. Chunky buttons with a 4px bottom lip that presses 2px on tap. Bouncy animations under 220ms except result flips and the True Prophet moment; respect `prefers-reduced-motion`. Fredoka (Google Fonts) for headings, system font for body. No casino look, no chips, no coins. Works on a 360px phone with no sideways scroll; desktop gets a two-column layout.
- UI words: call, pick, lock it, worth, points, Seal, Ledger. Never bet, odds, wager, stake or payout.
- Don't copy another site's name, logo or look. Sector tabs are a common pattern; style them our own way.
- Don't invent stats, player counts or facts; never show fake players. Mark unchecked content `needs_check`.
- **Cost guard:** only the 3 scheduled jobs, no paid APIs, batch Firestore writes, cache question lists on the client for 60 seconds, paginate everything. List in SETUP.md every service used and that Blaze needs a card.
- If a call fails, show "The future is cloudy, try again soon" and keep the player's place.

## EXPECTED OUTPUT
Every file above, complete, each in its own code block with its path as the heading. Then the exact SETUP.md steps, and a short list of anything you were unsure of.
