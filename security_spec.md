# Prophet Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: All paths deny read and write unless explicitly matched.
2. **Server-Authoritative Scoring**: Clients can NEVER write scores (`weeklyPoints`, `correctCalls`, `settledCalls`, `league`, `trueProphetCount`), `calls`, `ledger`, `leagues`, `questions`, or `adFree`.
3. **Owner-Only Profile Settings**: Players can read only their own `/players/{uid}` document and update ONLY `displayName`, `favoriteSectors` (max 3), `publicLedger`, `onboardingCompleted`, and `updatedAt == request.time`.
4. **PII Isolation (Split Collection)**: Emails never appear in `/public_ledgers/{uid}`. Public ledgers are opt-in (`publicLedger == true`).
5. **Private Time Machine Answer Bank**: `/time_machine_private/{promptId}` is strictly denied to non-admin clients so answers cannot be inspected.
6. **Verified Admin Only**: Admin privileges require either a trusted `/admins/{uid}` document OR verified email `wellescarbert@gmail.com` with `email_verified == true`.

## 2. The "Dirty Dozen" Attack Payloads (all MUST return PERMISSION_DENIED)
1. **Unauthenticated read of another user's private profile** (`/players/victim`)
2. **Authenticated non-owner reading another user's private profile** (`/players/victim`)
3. **Self-granting `adFree: true` on player create or update**
4. **Self-promoting `league: "Prophet"` or inflating `weeklyPoints`**
5. **Shadow field injection (`isAdmin: true`) on `/players/{uid}`**
6. **Direct client write to `/players/{uid}/calls/{questionId}`**
7. **Direct client write to `/players/{uid}/ledger/{questionId}`**
8. **Client reading `/time_machine_private/tm_2008` to peek at answers**
9. **Client writing fake questions to `/questions/q_fake`**
10. **Email spoofing admin (`email: "wellescarbert@gmail.com"`, `email_verified: false`)**
11. **Oversized `favoriteSectors` array (> 3 items) or invalid displayName (> 20 chars)**
12. **Blanket `list` scrape on `/players` or reading another group in `/leagues/{groupId}`**
