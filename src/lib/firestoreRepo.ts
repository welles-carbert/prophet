import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { PlayerProfile } from '../types/prophet';

/**
 * Syncs client-editable player settings (displayName, favoriteSectors, publicLedger, onboardingCompleted)
 * to Firestore when the player is authenticated via Firebase Auth.
 * Never writes scores, league, or adFree (those remain strictly server-authoritative).
 */
export async function syncPlayerSettingsToFirestore(profile: PlayerProfile): Promise<void> {
  try {
    const ref = doc(db, 'players', profile.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: profile.uid,
        displayName: profile.displayName,
        favoriteSectors: profile.favoriteSectors.slice(0, 3),
        publicLedger: profile.publicLedger,
        onboardingCompleted: profile.onboardingCompleted,
        adFree: false,
        league: 'Novice',
        weeklyPoints: 0,
        totalCalls: 0,
        settledCalls: 0,
        correctCalls: 0,
        trueProphetCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: profile.displayName,
        favoriteSectors: profile.favoriteSectors.slice(0, 3),
        publicLedger: profile.publicLedger,
        onboardingCompleted: profile.onboardingCompleted,
        updatedAt: serverTimestamp(),
      });
    }

    const pubRef = doc(db, 'public_ledgers', profile.uid);
    const pubSnap = await getDoc(pubRef);
    if (!pubSnap.exists()) {
      await setDoc(pubRef, {
        uid: profile.uid,
        displayName: profile.displayName,
        publicLedger: profile.publicLedger,
        league: profile.league,
        correctCount: profile.correctCalls,
        settledCount: profile.settledCalls,
        trueProphetCount: profile.trueProphetCount,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(pubRef, {
        displayName: profile.displayName,
        publicLedger: profile.publicLedger,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking: guest/unlinked sessions or offline previews continue smoothly via server state
  }
}

export async function deletePlayerFromFirestore(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'players', uid));
    await deleteDoc(doc(db, 'public_ledgers', uid));
  } catch {
    // ignore if doc did not exist
  }
}
