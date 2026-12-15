import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(RULES_PATH, 'utf8');

test('Dirty Dozen static security audit on firestore.rules', () => {
  // 1. Default deny catch-all at top
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

  // 2. Owner-only private profile reads (no blanket isSignedIn read on /players/{uid})
  assert.match(rulesText, /match \/players\/\{uid\}[\s\S]*allow get: if isValidId\(uid\) && \(isOwner\(uid\) \|\| isAdmin\(\)\);/);
  assert.match(rulesText, /match \/players\/\{uid\}[\s\S]*allow list: if isAdmin\(\);/);

  // 3. adFree cannot be self-granted on create or modified on update
  assert.match(rulesText, /data\.adFree == false/);
  assert.match(rulesText, /incoming\(\)\.adFree == existing\(\)\.adFree/);

  // 4. Scores and league cannot be modified by clients on update
  assert.match(rulesText, /incoming\(\)\.league == existing\(\)\.league/);
  assert.match(rulesText, /incoming\(\)\.weeklyPoints == existing\(\)\.weeklyPoints/);
  assert.match(rulesText, /incoming\(\)\.correctCalls == existing\(\)\.correctCalls/);

  // 5. Shadow field injection blocked via hasOnly on create and affectedKeys().hasOnly on update
  assert.match(rulesText, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesText, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);

  // 6 & 7. Direct client writes to calls and ledger subcollections blocked (admin/server only)
  assert.match(rulesText, /match \/calls\/\{questionId\}[\s\S]*allow create, update, delete: if isAdmin\(\)/);
  assert.match(rulesText, /match \/ledger\/\{questionId\}[\s\S]*allow create, update, delete: if isAdmin\(\)/);

  // 8. Time Machine private answer bank strictly admin-only
  assert.match(rulesText, /match \/time_machine_private\/\{promptId\}[\s\S]*allow read, write: if isAdmin\(\)/);

  // 9. Questions cannot be created by regular clients
  assert.match(rulesText, /match \/questions\/\{questionId\}[\s\S]*allow create, update, delete: if isAdmin\(\)/);

  // 10. Email spoofing blocked (email_verified == true required for Welles admin email)
  assert.match(rulesText, /request\.auth\.token\.email == 'wellescarbert@gmail\.com' && request\.auth\.token\.email_verified == true/);

  // 11. favoriteSectors array strictly bounded to <= 3 and displayName bounded 3..20
  assert.match(rulesText, /sectors\.size\(\) <= 3/);
  assert.match(rulesText, /name\.size\(\) >= 3 &&[\s\S]*name\.size\(\) <= 20/);

  // 12. Leagues list/get restricted to memberUids or admin
  assert.match(rulesText, /request\.auth\.uid in resource\.data\.memberUids/);
});
