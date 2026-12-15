import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { BoardView } from './components/BoardView';
import { CallConfirmModal } from './components/CallConfirmModal';
import { CallsView } from './components/CallsView';
import { TrueProphetModal, WeeklyNoticeModal } from './components/CelebrationModals';
import { Footer } from './components/Footer';
import { Header, type AppView } from './components/Header';
import { HomeView } from './components/HomeView';
import { HouseView } from './components/HouseView';
import { InfoPagesView } from './components/InfoPagesView';
import { LeagueView } from './components/LeagueView';
import { LedgerView } from './components/LedgerView';
import { OnboardingModal } from './components/OnboardingModal';
import { ProfileView } from './components/ProfileView';
import { TimeMachineView } from './components/TimeMachineView';
import {
  clearGuestUid,
  deleteAccount,
  fetchHouseHealth,
  fetchPublicLedger,
  fetchQuestions,
  fetchSessionBootstrap,
  fetchTimeMachineToday,
  getOrCreateGuestUid,
  houseRenamePlayer,
  houseRunWeeklyRollover,
  houseSetQuestionOutcome,
  houseTogglePlayerHidden,
  houseToggleQuestionHidden,
  houseTriggerRefresh,
  houseTriggerSettleSweep,
  patchProfileSettings,
  submitCall,
  submitTimeMachineGuess,
  type SessionIdentity,
} from './lib/api';
import { auth, googleProvider } from './lib/firebase';
import { deletePlayerFromFirestore, syncPlayerSettingsToFirestore } from './lib/firestoreRepo';
import { soundFx } from './lib/soundFx';
import type {
  BoardWhen,
  CallSide,
  HouseHealthData,
  LeagueGroupSnapshot,
  LedgerEntry,
  PlayerCall,
  PlayerProfile,
  PublicLedgerResponse,
  QuestionItem,
  RecapSummary,
  Sector,
  TimeMachineDayState,
} from './types/prophet';

const VALID_VIEWS: AppView[] = [
  'home',
  'board',
  'ledger',
  'calls',
  'league',
  'time-machine',
  'profile',
  'house',
  'how-it-works',
  'about',
  'contact',
  'privacy',
  'disclosure',
];

function parseInitialUrl(): {
  view: AppView;
  publicUser: string | null;
  autostart: boolean;
  sector?: Sector | 'Trending';
  when?: BoardWhen | 'all';
} {
  if (typeof window === 'undefined') {
    return { view: 'home', publicUser: null, autostart: false };
  }
  const params = new URLSearchParams(window.location.search);
  const pathClean = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  const rawView = (params.get('view') || pathClean || 'home') as AppView;
  const publicUser = params.get('u')?.trim() || null;
  const autostart = params.get('autostart') === '1';

  let view: AppView = VALID_VIEWS.includes(rawView) ? rawView : 'home';
  if (publicUser && !params.get('view')) {
    view = 'ledger';
  }
  const whenParam = params.get('when');
  const when: BoardWhen | 'all' | undefined =
    whenParam === 'today' || whenParam === 'week' ? whenParam : undefined;
  const sectorParam = params.get('sector') as Sector | 'Trending' | null;

  return { view, publicUser, autostart, sector: sectorParam ?? undefined, when };
}

export function App() {
  const initialUrl = useMemo(() => parseInitialUrl(), []);

  const [view, setView] = useState<AppView>(initialUrl.view);
  const [identity, setIdentity] = useState<SessionIdentity>(() => ({
    uid: getOrCreateGuestUid(),
    email: null,
    emailVerified: false,
    isAnonymous: true,
    preferredName: null,
  }));

  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [calls, setCalls] = useState<PlayerCall[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [league, setLeague] = useState<LeagueGroupSnapshot | null>(null);
  const [recaps, setRecaps] = useState<{ today: RecapSummary | null; week: RecapSummary | null }>({
    today: null,
    week: null,
  });

  const [loadingApp, setLoadingApp] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Onboarding modal
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [savingOnboarding, setSavingOnboarding] = useState(false);

  // Call Confirm Sheet
  const [pendingCall, setPendingCall] = useState<{ question: QuestionItem; side: CallSide } | null>(
    null,
  );
  const [submittingCall, setSubmittingCall] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);

  // Celebrations
  const [celebrateTrueProphet, setCelebrateTrueProphet] = useState<PlayerCall | null>(null);

  // Public Ledger (?u=username)
  const [publicUser, setPublicUser] = useState<string | null>(initialUrl.publicUser);
  const [publicLedgerData, setPublicLedgerData] = useState<PublicLedgerResponse | null>(null);
  const [publicLedgerError, setPublicLedgerError] = useState<string | null>(null);

  // Time Machine
  const [tmState, setTmState] = useState<TimeMachineDayState | null>(null);
  const [tmLoading, setTmLoading] = useState(false);

  // House (Admin)
  const [houseHealth, setHouseHealth] = useState<HouseHealthData | null>(null);
  const [houseLoading, setHouseLoading] = useState(false);
  const [houseError, setHouseError] = useState<string | null>(null);

  // Live countdown ticker (every 30s)
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  // Listen to Firebase Auth state (supports Google sign-in; falls back seamlessly to guest session)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        setIdentity({
          uid: user.uid,
          email: user.email,
          emailVerified: user.emailVerified,
          isAnonymous: user.isAnonymous,
          preferredName: user.displayName,
        });
      } else {
        setIdentity({
          uid: getOrCreateGuestUid(),
          email: null,
          emailVerified: false,
          isAnonymous: true,
          preferredName: null,
        });
      }
    });
    return () => unsub();
  }, []);

  const refreshAll = useCallback(
    async (forceQuestions = false) => {
      try {
        const [boot, qList] = await Promise.all([
          fetchSessionBootstrap(identity),
          fetchQuestions(forceQuestions),
        ]);
        setProfile(boot.profile);
        setCalls(boot.calls);
        setLedger(boot.ledger);
        setRecaps(boot.recaps);
        setLeague(boot.league);
        setQuestions(qList);
        setLoadError(null);

        // Open first-visit onboarding unless already completed, skipped via ?autostart=1, or viewing a public ledger
        if (
          !boot.profile.onboardingCompleted &&
          !initialUrl.autostart &&
          !initialUrl.publicUser &&
          view === 'home'
        ) {
          setShowOnboarding(true);
        }

        // Check if any newly settled call earned True Prophet (show once per questionId)
        const unseenTp = boot.calls.find((c) => {
          if (!c.trueProphet) return false;
          try {
            return window.localStorage.getItem(`prophet_tp_seen_${c.questionId}`) !== '1';
          } catch {
            return false;
          }
        });
        if (unseenTp) {
          setCelebrateTrueProphet(unseenTp);
          soundFx.playTrueProphet();
        }
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : 'The future is cloudy, try again soon',
        );
      } finally {
        setLoadingApp(false);
      }
    },
    [identity, initialUrl.autostart, initialUrl.publicUser, view],
  );

  useEffect(() => {
    void refreshAll(false);
  }, [refreshAll]);

  // Load public ledger when ?u=username is active
  useEffect(() => {
    if (!publicUser) {
      setPublicLedgerData(null);
      setPublicLedgerError(null);
      return;
    }
    fetchPublicLedger(publicUser)
      .then((data) => {
        setPublicLedgerData(data);
        setPublicLedgerError(null);
      })
      .catch((err) => {
        setPublicLedgerData(null);
        setPublicLedgerError(
          err instanceof Error ? err.message : 'This ledger is private or does not exist.',
        );
      });
  }, [publicUser]);

  // Load Time Machine when navigating to it
  useEffect(() => {
    if (view !== 'time-machine') return;
    setTmLoading(true);
    fetchTimeMachineToday(identity)
      .then((data) => setTmState(data))
      .catch(() => {})
      .finally(() => setTmLoading(false));
  }, [view, identity]);

  const callsMap = useMemo(() => {
    const m: Record<string, PlayerCall> = {};
    for (const c of calls) m[c.questionId] = c;
    return m;
  }, [calls]);

  const handleNavigate = (nextView: AppView) => {
    soundFx.playTap();
    setView(nextView);
    if (nextView !== 'ledger') {
      setPublicUser(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Onboarding save / skip
  const handleSaveOnboarding = async (sectors: Sector[]) => {
    setSavingOnboarding(true);
    try {
      const updated = await patchProfileSettings(identity, {
        favoriteSectors: sectors,
        onboardingCompleted: true,
      });
      setProfile(updated);
      setShowOnboarding(false);
      if (!identity.isAnonymous) void syncPlayerSettingsToFirestore(updated);
      soundFx.playLockCall();
    } finally {
      setSavingOnboarding(false);
    }
  };

  const handleSkipOnboarding = async () => {
    setShowOnboarding(false);
    try {
      const updated = await patchProfileSettings(identity, { onboardingCompleted: true });
      setProfile(updated);
      if (!identity.isAnonymous) void syncPlayerSettingsToFirestore(updated);
    } catch {
      // ignore
    }
  };

  // Making a call
  const handleSelectSide = (question: QuestionItem, side: CallSide) => {
    soundFx.playTap();
    setCallError(null);
    setPendingCall({ question, side });
  };

  const handleConfirmCall = async (seal: boolean) => {
    if (!pendingCall) return;
    setSubmittingCall(true);
    setCallError(null);
    try {
      const res = await submitCall(identity, {
        questionId: pendingCall.question.id,
        side: pendingCall.side,
        seal,
      });
      setProfile(res.profile);
      setLeague(res.league);
      setCalls((prev) => [res.call, ...prev.filter((c) => c.questionId !== res.call.questionId)]);
      // Increment local question counter immediately so crowd card updates cleanly
      setQuestions((prev) =>
        prev.map((q) => {
          if (q.id !== pendingCall.question.id) return q;
          return {
            ...q,
            calls_yes: q.calls_yes + (pendingCall.side === 'yes' ? 1 : 0),
            calls_no: q.calls_no + (pendingCall.side === 'no' ? 1 : 0),
          };
        }),
      );
      if (seal) soundFx.playSealLock();
      else soundFx.playLockCall();
      setPendingCall(null);
    } catch (err) {
      setCallError(
        err instanceof Error ? err.message : 'The future is cloudy, try again soon',
      );
    } finally {
      setSubmittingCall(false);
    }
  };

  // Profile Settings
  const handleUpdateSettings = async (updates: {
    displayName?: string;
    favoriteSectors?: Sector[];
    publicLedger?: boolean;
  }) => {
    const updated = await patchProfileSettings(identity, updates);
    setProfile(updated);
    if (!identity.isAnonymous) void syncPlayerSettingsToFirestore(updated);
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await firebaseSignOut(auth);
      setView('home');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    await deleteAccount(identity);
    if (!identity.isAnonymous) {
      await deletePlayerFromFirestore(identity.uid);
      await firebaseSignOut(auth).catch(() => {});
    }
    clearGuestUid();
    const freshUid = getOrCreateGuestUid();
    setIdentity({
      uid: freshUid,
      email: null,
      emailVerified: false,
      isAnonymous: true,
      preferredName: null,
    });
    setView('home');
  };

  // Time Machine guess
  const handleSubmitTmGuess = async (promptId: string, guess: string) => {
    const out = await submitTimeMachineGuess(identity, promptId, guess);
    setTmState(out.dayState);
    if (out.result.matched) soundFx.playLockCall();
  };

  // Dismiss celebrations
  const handleCloseTrueProphet = () => {
    if (celebrateTrueProphet) {
      try {
        window.localStorage.setItem(`prophet_tp_seen_${celebrateTrueProphet.questionId}`, '1');
      } catch {
        // ignore
      }
    }
    setCelebrateTrueProphet(null);
  };

  const handleDismissWeeklyNotice = async () => {
    try {
      const updated = await patchProfileSettings(identity, { dismissWeeklyNotice: true });
      setProfile(updated);
    } catch {
      if (profile?.weeklyNotice) {
        setProfile({ ...profile, weeklyNotice: { ...profile.weeklyNotice, dismissed: true } });
      }
    }
  };

  // House admin handlers
  const handleLoadHouse = useCallback(async () => {
    setHouseLoading(true);
    setHouseError(null);
    try {
      const data = await fetchHouseHealth(identity);
      setHouseHealth(data);
    } catch (err) {
      setHouseError(err instanceof Error ? err.message : 'House access denied.');
    } finally {
      setHouseLoading(false);
    }
  }, [identity]);

  const handleHouseRefresh = async () => {
    const h = await houseTriggerRefresh(identity);
    setHouseHealth(h);
    await refreshAll(true);
  };

  const handleHouseSettleSweep = async () => {
    const h = await houseTriggerSettleSweep(identity);
    setHouseHealth(h);
    await refreshAll(true);
  };

  const handleHouseOutcome = async (qId: string, outcome: 'yes' | 'no' | 'void') => {
    const h = await houseSetQuestionOutcome(identity, qId, outcome);
    setHouseHealth(h);
    await refreshAll(true);
  };

  const handleHouseHideQuestion = async (qId: string, hidden: boolean) => {
    const h = await houseToggleQuestionHidden(identity, qId, hidden);
    setHouseHealth(h);
    await refreshAll(true);
  };

  const handleHouseHidePlayer = async (uid: string, hidden: boolean) => {
    const h = await houseTogglePlayerHidden(identity, uid, hidden);
    setHouseHealth(h);
    await refreshAll(false);
  };

  const handleHouseRenamePlayer = async (uid: string, name: string) => {
    const h = await houseRenamePlayer(identity, uid, name);
    setHouseHealth(h);
    await refreshAll(false);
  };

  const handleHouseWeeklyRollover = async () => {
    const h = await houseRunWeeklyRollover(identity);
    setHouseHealth(h);
    await refreshAll(false);
  };

  return (
    <div className="prophet-bg min-h-screen flex flex-col text-[#0C2538]">
      <Header currentView={view} profile={profile} onNavigate={handleNavigate} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        {loadingApp && !profile ? (
          <div className="prophet-card p-10 text-center">
            <p className="font-display text-xl font-bold text-[#0C2538]">
              Loading Prophet...
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Checking today’s questions and your Correct Ledger.
            </p>
          </div>
        ) : loadError && !profile ? (
          <div className="prophet-card p-10 text-center">
            <p className="font-display text-xl font-bold text-[#0C2538]">
              The future is cloudy, try again soon
            </p>
            <button
              type="button"
              onClick={() => void refreshAll(true)}
              className="btn-chunky mt-4 rounded-2xl border-b-[#0369A1] bg-[#0284C7] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              Try again
            </button>
          </div>
        ) : profile && league ? (
          <>
            {view === 'home' && (
              <HomeView
                profile={profile}
                questions={questions}
                callsMap={callsMap}
                ledger={ledger}
                league={league}
                recaps={recaps}
                nowMs={nowMs}
                onSelectSide={handleSelectSide}
                onNavigate={handleNavigate}
                onEditSectors={() => setShowOnboarding(true)}
              />
            )}

            {view === 'board' && (
              <BoardView
                profile={profile}
                questions={questions}
                callsMap={callsMap}
                nowMs={nowMs}
                initialSector={initialUrl.sector}
                initialWhen={initialUrl.when}
                onSelectSide={handleSelectSide}
              />
            )}

            {view === 'ledger' && (
              <LedgerView
                profile={profile}
                entries={ledger}
                publicLedgerUsername={publicUser}
                publicLedgerData={publicLedgerData}
                publicLedgerError={publicLedgerError}
                onExitPublicView={() => setPublicUser(null)}
              />
            )}

            {view === 'calls' && (
              <CallsView calls={calls} nowMs={nowMs} onNavigate={handleNavigate} />
            )}

            {view === 'league' && (
              <LeagueView profile={profile} league={league} nowMs={nowMs} />
            )}

            {view === 'time-machine' && (
              <TimeMachineView
                dayState={tmState}
                loading={tmLoading}
                onSubmitGuess={handleSubmitTmGuess}
              />
            )}

            {view === 'profile' && (
              <ProfileView
                profile={profile}
                authBusy={authBusy}
                onUpdateSettings={handleUpdateSettings}
                onGoogleSignIn={handleGoogleSignIn}
                onSignOut={handleSignOut}
                onDeleteAccount={handleDeleteAccount}
                onNavigate={handleNavigate}
              />
            )}

            {view === 'house' && (
              <HouseView
                profile={profile}
                health={houseHealth}
                loading={houseLoading}
                error={houseError}
                onLoadHealth={handleLoadHouse}
                onGoogleSignIn={handleGoogleSignIn}
                onRefreshQuestions={handleHouseRefresh}
                onSettleSweep={handleHouseSettleSweep}
                onSetOutcome={handleHouseOutcome}
                onToggleQuestionHidden={handleHouseHideQuestion}
                onTogglePlayerHidden={handleHouseHidePlayer}
                onRenamePlayer={handleHouseRenamePlayer}
                onWeeklyRollover={handleHouseWeeklyRollover}
              />
            )}

            {(view === 'how-it-works' ||
              view === 'about' ||
              view === 'contact' ||
              view === 'privacy' ||
              view === 'disclosure') && (
              <InfoPagesView
                page={view}
                adFree={profile.adFree}
                onNavigate={handleNavigate}
              />
            )}
          </>
        ) : null}
      </main>

      <Footer onNavigate={handleNavigate} />

      {/* First-visit skippable sector onboarding */}
      {showOnboarding && profile && (
        <OnboardingModal
          initialSectors={profile.favoriteSectors}
          saving={savingOnboarding}
          onSave={(sectors) => void handleSaveOnboarding(sectors)}
          onSkip={() => void handleSkipOnboarding()}
        />
      )}

      {/* Confirm call sheet (never shows ads) */}
      {pendingCall && profile && (
        <CallConfirmModal
          question={pendingCall.question}
          side={pendingCall.side}
          profile={profile}
          submitting={submittingCall}
          error={callError}
          onConfirm={(seal) => void handleConfirmCall(seal)}
          onClose={() => {
            if (!submittingCall) {
              setPendingCall(null);
              setCallError(null);
            }
          }}
        />
      )}

      {/* True Prophet celebration burst (never shows ads) */}
      {celebrateTrueProphet && (
        <TrueProphetModal call={celebrateTrueProphet} onClose={handleCloseTrueProphet} />
      )}

      {/* Weekly League Promotion / Demotion modal (never shows ads) */}
      {!celebrateTrueProphet && profile?.weeklyNotice && !profile.weeklyNotice.dismissed && (
        <WeeklyNoticeModal
          notice={profile.weeklyNotice}
          onDismiss={() => void handleDismissWeeklyNotice()}
        />
      )}
    </div>
  );
}

export default App;
