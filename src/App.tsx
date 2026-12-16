import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { LogIn, Sparkles } from 'lucide-react';
import { BoardView, type BoardSectorTab } from './components/BoardView';
import { CallConfirmModal } from './components/CallConfirmModal';
import { CallsView } from './components/CallsView';
import {
  ResultsMomentModal,
  TrueProphetModal,
  WeeklyNoticeModal,
} from './components/CelebrationModals';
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
  deleteAccount,
  fetchHouseHealth,
  fetchPublicLedger,
  fetchQuestions,
  fetchSessionBootstrap,
  fetchTimeMachineToday,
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
} from './lib/api';
import { auth, googleProvider } from './lib/firebase';
import { deletePlayerFromFirestore, syncPlayerSettingsToFirestore } from './lib/firestoreRepo';
import {
  buildGuestDailyCall,
  buildGuestLedgerEntries,
  loadGuestDailyCalls,
  reconcileGuestDailyCalls,
  saveGuestDailyCalls,
} from './lib/guestDaily';
import {
  getSettlingSoonQuestions,
  isOverADayQuestion,
  isQuestionOpenForCall,
} from './lib/rules';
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

const GUIDE_DONE_KEY = 'prophet_first_call_guide_done_v1';
const SEEN_SETTLED_KEY = 'prophet_seen_settled_v1';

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

function readSeenSettledIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_SETTLED_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    if (Array.isArray(arr)) {
      return new Set(arr.filter((x): x is string => typeof x === 'string'));
    }
  } catch {
    // ignore storage failures
  }
  return new Set();
}

function writeSeenSettledIds(ids: Set<string>): void {
  try {
    window.localStorage.setItem(SEEN_SETTLED_KEY, JSON.stringify(Array.from(ids).slice(-400)));
  } catch {
    // ignore
  }
}

function readGuideDone(): boolean {
  try {
    return window.localStorage.getItem(GUIDE_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

function parseInitialUrl(): {
  view: AppView;
  publicUser: string | null;
  autostart: boolean;
  sector?: BoardSectorTab;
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
  const sectorParam = params.get('sector') as BoardSectorTab | null;

  return { view, publicUser, autostart, sector: sectorParam ?? undefined, when };
}

export function App() {
  const initialUrl = useMemo(() => parseInitialUrl(), []);

  const [view, setView] = useState<AppView>(initialUrl.view);
  const [boardTargetSector, setBoardTargetSector] = useState<BoardSectorTab>(
    initialUrl.sector ?? 'Trending',
  );
  const [boardInstanceKey, setBoardInstanceKey] = useState(0);

  // Firebase Auth state (null = signed-out daily visitor; zero 401s!)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [serverCalls, setServerCalls] = useState<PlayerCall[]>([]);
  const [serverLedger, setServerLedger] = useState<LedgerEntry[]>([]);
  const [guestCalls, setGuestCalls] = useState<PlayerCall[]>(() => loadGuestDailyCalls());
  const [league, setLeague] = useState<LeagueGroupSnapshot | null>(null);
  const [recaps, setRecaps] = useState<{ today: RecapSummary | null; week: RecapSummary | null }>({
    today: null,
    week: null,
  });

  const [loadingQuestions, setLoadingQuestions] = useState(true);
  const [loadingSession, setLoadingSession] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Onboarding modal (signed-in first visit)
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [savingOnboarding, setSavingOnboarding] = useState(false);

  // Part D #4: First-call guide state
  const [guideDismissed, setGuideDismissed] = useState<boolean>(() => readGuideDone());
  const [guideStep, setGuideStep] = useState<1 | 2 | 3>(1);
  const [guideLockedQuestionId, setGuideLockedQuestionId] = useState<string | null>(null);

  // Call Confirm Sheet
  const [pendingCall, setPendingCall] = useState<{ question: QuestionItem; side: CallSide } | null>(
    null,
  );
  const [submittingCall, setSubmittingCall] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);

  // Part D #2: Results Moment + True Prophet Celebrations
  const [resultsMomentCalls, setResultsMomentCalls] = useState<PlayerCall[] | null>(null);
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

  // Live countdown ticker: 1s on Home so "Settling soon" ticks live, 30s elsewhere
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const intervalMs = view === 'home' ? 1000 : 30000;
    const t = setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [view]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Active calls & ledger seamlessly switch between verified Google account and local daily guest
  const activeCalls = firebaseUser ? serverCalls : guestCalls;
  const activeLedger = useMemo(
    () => (firebaseUser ? serverLedger : buildGuestLedgerEntries(guestCalls)),
    [firebaseUser, serverLedger, guestCalls],
  );

  // Load public questions immediately on mount (never requires auth)
  const refreshQuestions = useCallback(async (forceRefresh = false) => {
    try {
      const localGuest = loadGuestDailyCalls();
      const hasOpenGuest = localGuest.some((c) => c.status === 'open');
      const qList = await fetchQuestions(forceRefresh, hasOpenGuest);
      setQuestions(qList.filter((q) => q.outcome === null));
      setLoadError(null);

      // Reconcile any finished daily guest calls against settled outcomes
      if (hasOpenGuest) {
        const reconciled = reconcileGuestDailyCalls(localGuest, qList);
        if (reconciled.changed) {
          saveGuestDailyCalls(reconciled.calls);
          setGuestCalls(reconciled.calls);
          const seenSettled = readSeenSettledIds();
          const unseen = reconciled.newlySettled.filter((c) => !seenSettled.has(c.questionId));
          if (unseen.length > 0) {
            setResultsMomentCalls(unseen);
          }
        }
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'The future is cloudy, try again soon',
      );
    } finally {
      setLoadingQuestions(false);
    }
  }, []);

  useEffect(() => {
    void refreshQuestions(false);
  }, [refreshQuestions]);

  // Load signed-in session ONLY when firebaseUser is present (zero 401s when signed out)
  const refreshSession = useCallback(async () => {
    if (!firebaseUser) {
      setProfile(null);
      setServerCalls([]);
      setServerLedger([]);
      setLeague(null);
      setRecaps({ today: null, week: null });
      setLoadingSession(false);
      return;
    }

    setLoadingSession(true);
    try {
      let boot = await fetchSessionBootstrap();

      // Seamlessly migrate any open local daily guest calls into the signed-in Google account
      const localGuest = loadGuestDailyCalls();
      const openToMigrate = localGuest.filter(
        (gc) =>
          gc.status === 'open' &&
          !boot.calls.some((sc) => sc.questionId === gc.questionId),
      );
      if (openToMigrate.length > 0) {
        let migratedAny = false;
        const remaining: PlayerCall[] = [];
        for (const gc of localGuest) {
          const shouldMigrate = openToMigrate.some((m) => m.questionId === gc.questionId);
          if (!shouldMigrate) {
            if (gc.status !== 'open') remaining.push(gc);
            continue;
          }
          try {
            await submitCall({
              questionId: gc.questionId,
              side: gc.side,
              seal: true,
            });
            migratedAny = true;
          } catch {
            // Question may have locked or already been called; drop from pending migration
          }
        }
        saveGuestDailyCalls(remaining);
        setGuestCalls(remaining);
        if (migratedAny) {
          boot = await fetchSessionBootstrap();
        }
      }

      setProfile(boot.profile);
      setServerCalls(boot.calls);
      setServerLedger(boot.ledger);
      setRecaps(boot.recaps);
      setLeague(boot.league);
      setLoadError(null);

      // Open first-visit sector onboarding unless completed, autostarted, or viewing a public ledger
      if (
        !boot.profile.onboardingCompleted &&
        !initialUrl.autostart &&
        !initialUrl.publicUser &&
        view === 'home'
      ) {
        setShowOnboarding(true);
      }

      // Part D #2: Queue newly settled calls into Results Moment
      const seenSettled = readSeenSettledIds();
      const newlySettled = boot.calls.filter(
        (c) =>
          (c.status === 'won' || c.status === 'lost' || c.status === 'void') &&
          !seenSettled.has(c.questionId),
      );
      if (newlySettled.length > 0) {
        setResultsMomentCalls(newlySettled);
      } else {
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
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Could not load your Prophet session.',
      );
    } finally {
      setLoadingSession(false);
    }
  }, [firebaseUser, initialUrl.autostart, initialUrl.publicUser, view]);

  useEffect(() => {
    if (!authReady) return;
    void refreshSession();
  }, [authReady, refreshSession]);

  const refreshAll = useCallback(
    async (forceQuestions = false) => {
      await Promise.all([
        refreshQuestions(forceQuestions),
        firebaseUser ? refreshSession() : Promise.resolve(),
      ]);
    },
    [firebaseUser, refreshQuestions, refreshSession],
  );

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

  // Load Time Machine ONLY when signed in and viewing Time Machine
  useEffect(() => {
    if (view !== 'time-machine' || !firebaseUser) {
      if (!firebaseUser) setTmState(null);
      return;
    }
    setTmLoading(true);
    fetchTimeMachineToday()
      .then((data) => setTmState(data))
      .catch(() => {})
      .finally(() => setTmLoading(false));
  }, [view, firebaseUser]);

  const callsMap = useMemo(() => {
    const m: Record<string, PlayerCall> = {};
    for (const c of activeCalls) m[c.questionId] = c;
    return m;
  }, [activeCalls]);

  // Part D #4: First-call guide target question (prefers a settling-soon open question)
  const guideTargetQuestionId = useMemo(() => {
    if (guideStep === 3 && guideLockedQuestionId) return guideLockedQuestionId;
    const soon = getSettlingSoonQuestions(questions, nowMs, 6).find((q) => !callsMap[q.id]);
    if (soon) return soon.id;
    const anyOpen = questions.find(
      (q) => !q.hidden && !callsMap[q.id] && isQuestionOpenForCall(q.ends, q.outcome, nowMs),
    );
    return anyOpen?.id ?? null;
  }, [questions, callsMap, nowMs, guideStep, guideLockedQuestionId]);

  const totalUserCalls = profile ? profile.totalCalls : guestCalls.length;
  const guideActive =
    !guideDismissed &&
    !showOnboarding &&
    Boolean(guideTargetQuestionId) &&
    (guideStep === 3 || totalUserCalls === 0);

  const dismissGuide = useCallback(() => {
    setGuideDismissed(true);
    setGuideStep(1);
    setGuideLockedQuestionId(null);
    try {
      window.localStorage.setItem(GUIDE_DONE_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const handleNavigate = (nextView: AppView, opts?: { sector?: 'Long shots' }) => {
    soundFx.playTap();
    if (nextView === 'board' && opts?.sector) {
      setBoardTargetSector(opts.sector);
      setBoardInstanceKey((k) => k + 1);
    }
    setView(nextView);
    if (nextView !== 'ledger') {
      setPublicUser(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Onboarding save / skip
  const handleSaveOnboarding = async (sectors: Sector[]) => {
    if (!firebaseUser) {
      setShowOnboarding(false);
      return;
    }
    setSavingOnboarding(true);
    try {
      const updated = await patchProfileSettings({
        favoriteSectors: sectors,
        onboardingCompleted: true,
      });
      setProfile(updated);
      setShowOnboarding(false);
      void syncPlayerSettingsToFirestore(updated);
      soundFx.playLockCall();
    } finally {
      setSavingOnboarding(false);
    }
  };

  const handleSkipOnboarding = async () => {
    setShowOnboarding(false);
    if (!firebaseUser) return;
    try {
      const updated = await patchProfileSettings({ onboardingCompleted: true });
      setProfile(updated);
      void syncPlayerSettingsToFirestore(updated);
    } catch {
      // ignore
    }
  };

  // Selecting Yes or No on a card
  const handleSelectSide = (question: QuestionItem, side: CallSide) => {
    soundFx.playTap();
    setCallError(null);
    setPendingCall({ question, side });
    if (guideActive && guideStep === 1) {
      setGuideStep(2);
    }
  };

  // Confirming a call: daily picks (<=24h) work with NO account; multi-day picks (>24h) require Google sign-in
  const handleConfirmCall = async () => {
    if (!pendingCall) return;

    if (!firebaseUser) {
      if (isOverADayQuestion(pendingCall.question, nowMs)) {
        setCallError('Multi-day picks require a free Google account so we can track your pick.');
        return;
      }
      if (callsMap[pendingCall.question.id]) {
        setCallError('You already called this question.');
        return;
      }

      const built = buildGuestDailyCall(pendingCall.question, pendingCall.side, nowMs);
      if (!built.ok) {
        setCallError(built.error);
        return;
      }

      const nextGuestCalls = [
        built.call,
        ...guestCalls.filter((c) => c.questionId !== built.call.questionId),
      ];
      saveGuestDailyCalls(nextGuestCalls);
      setGuestCalls(nextGuestCalls);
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
      soundFx.playSealLock();
      if (guideActive) {
        setGuideLockedQuestionId(pendingCall.question.id);
        setGuideStep(3);
      }
      setPendingCall(null);
      return;
    }

    setSubmittingCall(true);
    setCallError(null);
    try {
      const res = await submitCall({
        questionId: pendingCall.question.id,
        side: pendingCall.side,
        seal: true,
      });
      setProfile(res.profile);
      setLeague(res.league);
      setServerCalls((prev) => [
        res.call,
        ...prev.filter((c) => c.questionId !== res.call.questionId),
      ]);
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
      soundFx.playSealLock();
      if (guideActive) {
        setGuideLockedQuestionId(pendingCall.question.id);
        setGuideStep(3);
      }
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
    const updated = await patchProfileSettings(updates);
    setProfile(updated);
    void syncPlayerSettingsToFirestore(updated);
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      // User closed popup or blocked popup
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await firebaseSignOut(auth);
      setProfile(null);
      setServerCalls([]);
      setServerLedger([]);
      setLeague(null);
      setTmState(null);
      setHouseHealth(null);
      setView('home');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    const uid = firebaseUser?.uid;
    await deleteAccount();
    if (uid) {
      await deletePlayerFromFirestore(uid);
      await firebaseSignOut(auth).catch(() => {});
    }
    setProfile(null);
    setServerCalls([]);
    setServerLedger([]);
    setLeague(null);
    setView('home');
  };

  // Time Machine guess
  const handleSubmitTmGuess = async (promptId: string, guess: string) => {
    const out = await submitTimeMachineGuess(promptId, guess);
    setTmState(out.dayState);
    if (out.result.matched) soundFx.playLockCall();
  };

  // Dismiss Results Moment and mark all shown calls seen
  const handleCloseResultsMoment = () => {
    if (resultsMomentCalls) {
      const seen = readSeenSettledIds();
      for (const c of resultsMomentCalls) {
        seen.add(c.questionId);
        if (c.trueProphet) {
          try {
            window.localStorage.setItem(`prophet_tp_seen_${c.questionId}`, '1');
          } catch {
            // ignore
          }
        }
      }
      writeSeenSettledIds(seen);
    }
    setResultsMomentCalls(null);
  };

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
      const updated = await patchProfileSettings({ dismissWeeklyNotice: true });
      setProfile(updated);
    } catch {
      if (profile?.weeklyNotice) {
        setProfile({ ...profile, weeklyNotice: { ...profile.weeklyNotice, dismissed: true } });
      }
    }
  };

  // House admin handlers
  const handleLoadHouse = useCallback(async () => {
    if (!firebaseUser) return;
    setHouseLoading(true);
    setHouseError(null);
    try {
      const data = await fetchHouseHealth();
      setHouseHealth(data);
    } catch (err) {
      setHouseError(err instanceof Error ? err.message : 'House access denied.');
    } finally {
      setHouseLoading(false);
    }
  }, [firebaseUser]);

  const handleHouseRefresh = async () => {
    const h = await houseTriggerRefresh();
    setHouseHealth(h);
    await refreshAll(true);
  };

  const handleHouseSettleSweep = async () => {
    const h = await houseTriggerSettleSweep();
    setHouseHealth(h);
    await refreshAll(true);
  };

  const handleHouseOutcome = async (qId: string, outcome: 'yes' | 'no' | 'void') => {
    const h = await houseSetQuestionOutcome(qId, outcome);
    setHouseHealth(h);
    await refreshAll(true);
  };

  const handleHouseHideQuestion = async (qId: string, hidden: boolean) => {
    const h = await houseToggleQuestionHidden(qId, hidden);
    setHouseHealth(h);
    await refreshAll(true);
  };

  const handleHouseHidePlayer = async (uid: string, hidden: boolean) => {
    const h = await houseTogglePlayerHidden(uid, hidden);
    setHouseHealth(h);
    await refreshAll(false);
  };

  const handleHouseRenamePlayer = async (uid: string, name: string) => {
    const h = await houseRenamePlayer(uid, name);
    setHouseHealth(h);
    await refreshAll(false);
  };

  const handleHouseWeeklyRollover = async () => {
    const h = await houseRunWeeklyRollover();
    setHouseHealth(h);
    await refreshAll(false);
  };

  const myLeagueRank = useMemo(() => {
    if (!league || !profile) return 1;
    const idx = league.members.findIndex((m) => m.uid === profile.uid);
    return idx >= 0 ? idx + 1 : 1;
  }, [league, profile]);

  const renderSignInRequired = (title: string, subtitle: string) => (
    <section className="prophet-card mx-auto max-w-lg p-8 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]">
        <Sparkles className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 font-display text-2xl font-bold text-[var(--ink)]">{title}</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">{subtitle}</p>
      <button
        type="button"
        onClick={() => void handleGoogleSignIn()}
        disabled={authBusy}
        className="btn-chunky mt-5 inline-flex items-center gap-2 rounded-2xl border-b-[#432BB0] bg-[var(--brand)] px-6 py-3 text-sm font-bold text-white hover:bg-[#4E34C4] disabled:opacity-50 cursor-pointer"
      >
        <LogIn className="h-4 w-4" aria-hidden="true" />
        {authBusy ? 'Signing in...' : 'Sign in with Google'}
      </button>
    </section>
  );

  const isBootLoading = loadingQuestions || (Boolean(firebaseUser) && loadingSession && !profile);

  return (
    <div className="prophet-bg min-h-screen flex flex-col text-[var(--ink)]">
      <Header
        currentView={view}
        profile={profile}
        authBusy={authBusy}
        onNavigate={handleNavigate}
        onGoogleSignIn={() => void handleGoogleSignIn()}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        {isBootLoading ? (
          <div className="prophet-card p-10 text-center">
            <p className="font-display text-xl font-bold text-[var(--ink)]">
              Loading Prophet...
            </p>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Checking today’s questions and live boards.
            </p>
          </div>
        ) : loadError && questions.length === 0 ? (
          <div className="prophet-card p-10 text-center">
            <p className="font-display text-xl font-bold text-[var(--ink)]">
              The future is cloudy, try again soon
            </p>
            <button
              type="button"
              onClick={() => void refreshAll(true)}
              className="btn-chunky mt-4 rounded-2xl border-b-[#432BB0] bg-[var(--brand)] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {view === 'home' && (
              <HomeView
                profile={profile}
                questions={questions}
                callsMap={callsMap}
                ledger={activeLedger}
                league={league}
                recaps={recaps}
                nowMs={nowMs}
                pendingCallQuestionId={pendingCall?.question.id ?? null}
                pendingCallSide={pendingCall?.side ?? null}
                guideActive={guideActive}
                guideStep={guideStep}
                guideTargetQuestionId={guideTargetQuestionId}
                onSkipGuide={dismissGuide}
                onFinishGuide={dismissGuide}
                onSelectSide={handleSelectSide}
                onNavigate={handleNavigate}
                onEditSectors={() => setShowOnboarding(true)}
                onGoogleSignIn={() => void handleGoogleSignIn()}
              />
            )}

            {view === 'board' && (
              <BoardView
                key={boardInstanceKey}
                profile={profile}
                questions={questions}
                callsMap={callsMap}
                nowMs={nowMs}
                initialSector={boardTargetSector}
                initialWhen={initialUrl.when}
                pendingCallQuestionId={pendingCall?.question.id ?? null}
                pendingCallSide={pendingCall?.side ?? null}
                onSelectSide={handleSelectSide}
              />
            )}

            {view === 'ledger' &&
              (profile || publicUser || activeLedger.length > 0 ? (
                <LedgerView
                  profile={profile}
                  entries={activeLedger}
                  publicLedgerUsername={publicUser}
                  publicLedgerData={publicLedgerData}
                  publicLedgerError={publicLedgerError}
                  onExitPublicView={() => setPublicUser(null)}
                />
              ) : (
                renderSignInRequired(
                  'Your Correct Ledger',
                  'Every winning call you make lives here forever — with its odds, tier, and share card. Sign in with Google to save yours permanently, or play daily picks right now.',
                )
              ))}

            {view === 'calls' && (
              <CallsView
                calls={activeCalls}
                nowMs={nowMs}
                isGuest={!profile}
                onGoogleSignIn={() => void handleGoogleSignIn()}
                onNavigate={handleNavigate}
              />
            )}

            {view === 'league' &&
              (profile && league ? (
                <LeagueView profile={profile} league={league} nowMs={nowMs} />
              ) : (
                renderSignInRequired(
                  'Weekly Leagues',
                  'Compete in 30-player weekly groups from Novice to Prophet. Sign in with Google to join this week’s group.',
                )
              ))}

            {view === 'time-machine' &&
              (profile ? (
                <TimeMachineView
                  dayState={tmState}
                  loading={tmLoading}
                  onSubmitGuess={handleSubmitTmGuess}
                />
              ) : (
                renderSignInRequired(
                  'Time Machine',
                  'Test your memory on 5 historical events each day. Sign in with Google to play today’s set and track your streak.',
                )
              ))}

            {view === 'profile' &&
              (profile ? (
                <ProfileView
                  profile={profile}
                  authBusy={authBusy}
                  onUpdateSettings={handleUpdateSettings}
                  onSignOut={handleSignOut}
                  onDeleteAccount={handleDeleteAccount}
                  onNavigate={handleNavigate}
                />
              ) : (
                renderSignInRequired(
                  'Your Prophet Profile',
                  'Sign in with Google to customize your display name, make multi-day picks, and manage your public Ledger.',
                )
              ))}

            {view === 'house' &&
              (profile ? (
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
              ) : (
                renderSignInRequired(
                  'House (Admin only)',
                  'Sign in with your authorized admin account to access Prophet Operations.',
                )
              ))}

            {(view === 'how-it-works' ||
              view === 'about' ||
              view === 'contact' ||
              view === 'privacy' ||
              view === 'disclosure') && (
              <InfoPagesView
                page={view}
                adFree={profile?.adFree ?? false}
                onNavigate={handleNavigate}
              />
            )}
          </>
        )}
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
      {pendingCall && (
        <CallConfirmModal
          question={pendingCall.question}
          side={pendingCall.side}
          isSignedIn={Boolean(firebaseUser)}
          nowMs={nowMs}
          submitting={submittingCall}
          error={callError}
          showGuideStep2={guideActive && guideStep === 2}
          onSkipGuide={dismissGuide}
          onConfirm={() => void handleConfirmCall()}
          onSignIn={() => void handleGoogleSignIn()}
          onClose={() => {
            if (!submittingCall) {
              setPendingCall(null);
              setCallError(null);
              if (guideActive && guideStep === 2) {
                setGuideStep(1);
              }
            }
          }}
        />
      )}

      {/* Part D #2: Results Moment (never shows ads) */}
      {resultsMomentCalls && resultsMomentCalls.length > 0 && (
        <ResultsMomentModal
          calls={resultsMomentCalls}
          leagueName={profile?.league ?? 'Novice'}
          leagueRank={myLeagueRank}
          onClose={handleCloseResultsMoment}
        />
      )}

      {/* True Prophet celebration burst (never shows ads) */}
      {!resultsMomentCalls && celebrateTrueProphet && (
        <TrueProphetModal call={celebrateTrueProphet} onClose={handleCloseTrueProphet} />
      )}

      {/* Weekly League Promotion / Demotion modal (never shows ads) */}
      {!resultsMomentCalls &&
        !celebrateTrueProphet &&
        profile?.weeklyNotice &&
        !profile.weeklyNotice.dismissed && (
          <WeeklyNoticeModal
            notice={profile.weeklyNotice}
            onDismiss={() => void handleDismissWeeklyNotice()}
          />
        )}
    </div>
  );
}

export default App;
