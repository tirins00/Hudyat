import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ActiveDrillBannerContext,
  StudentLiveStateContext,
} from './layout/ActiveDrillContext.js';
import { useAuth } from '../routes/authContext.js';
import {
  createDrillAlertCoordinator,
  findActiveDrillForCampus,
  getDrillPhaseEventKey,
} from '../services/AlertCoordinator.js';
import { DrillAlertLoop } from '../services/AlertLoopService.js';
import { DrillService } from '../services/DrillService.js';
import { LocalNotificationService } from '../services/LocalNotificationService.js';
import { subscribeStudentActiveSos } from '../services/SosService.js';
import { DRILL_PHASES, ROLES } from '../types/models.js';

const PHASE_BANNER_LABELS = Object.freeze({
  [DRILL_PHASES.DCH]: 'DROP, COVER & HOLD',
  [DRILL_PHASES.EVACUATE]: 'EVACUATE NOW',
});

function isAlertRoute(pathname) {
  return pathname === '/student/alert' || pathname === '/alert';
}

function isNativeApp() {
  try {
    return Boolean(
      Capacitor &&
        typeof Capacitor.isNativePlatform === 'function' &&
        Capacitor.isNativePlatform(),
    );
  } catch {
    return false;
  }
}

export default function ActiveDrillWatcher({
  drillService = DrillService,
  alertLoop = DrillAlertLoop,
  localNotificationService = LocalNotificationService,
  capacitorApp = CapacitorApp,
  children,
}) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drills, setDrills] = useState([]);
  const [justEndedDrill, setJustEndedDrill] = useState(null);
  const [sosState, setSosState] = useState({ key: '', activeSos: null });
  const [foregroundResumeTick, setForegroundResumeTick] = useState(0);
  const [alertLoopState, setAlertLoopState] = useState(() =>
    typeof alertLoop.getState === 'function'
      ? alertLoop.getState()
      : { active: Boolean(alertLoop.isActive?.()), awaitingAudioUnlock: false },
  );

  const isStudent = !loading && user?.role === ROLES.STUDENT;
  const campusId = user?.campusId || 'cit-u';
  const studentUid = user?.uid || '';
  const onAlertPage = isAlertRoute(location.pathname);

  const isAppActiveRef = useRef(
    typeof document === 'undefined' ? true : !document.hidden,
  );
  const campusIdRef = useRef(campusId);
  const lastRedirectedKeyRef = useRef(null);
  const coordinatorRef = useRef(null);
  const seenActiveDrillIdRef = useRef(null);

  useEffect(() => {
    campusIdRef.current = campusId;
  }, [campusId]);

  // Sync repeating alert loop state and guarantee full cleanup on app unmount.
  useEffect(() => {
    const unsubscribe = alertLoop.subscribe((state) => {
      setAlertLoopState(state);
    });
    return () => {
      unsubscribe();
      alertLoop.stop({ silenceCurrentKey: false });
    };
  }, [alertLoop]);

  const handleStopAlert = useCallback(() => {
    alertLoop.stop({ silenceCurrentKey: true });
  }, [alertLoop]);

  const handleEnableAudio = useCallback(() => {
    if (typeof alertLoop.unlockAudio === 'function') {
      alertLoop.unlockAudio();
    }
  }, [alertLoop]);

  // Initialize native local notifications & listen for notification tap actions.
  useEffect(() => {
    if (!isStudent) {
      return undefined;
    }

    void localNotificationService.initLocalNotifications();

    const cleanupTap = localNotificationService.subscribeNotificationTap(
      (extra) => {
        const targetRoute = extra?.route || '/student/alert';
        navigate(targetRoute, {
          state: {
            drillId: extra?.drillId,
            phase: extra?.phase,
            fromNotification: true,
          },
        });
      },
    );

    return () => {
      void cleanupTap();
    };
  }, [isStudent, localNotificationService, navigate]);

  // Track native Capacitor app background/foreground state and document visibility.
  useEffect(() => {
    if (!isStudent) {
      return undefined;
    }

    let cancelled = false;
    let removed = false;
    let appListenerHandle = null;

    const removeAppListener = (handle) => {
      if (removed || !handle || typeof handle.remove !== 'function') {
        return undefined;
      }
      removed = true;
      return Promise.resolve(handle.remove()).catch(() => {});
    };

    const onForeground = () => {
      coordinatorRef.current?.handleForegroundResume();
      setForegroundResumeTick((tick) => tick + 1);
    };

    if (
      isNativeApp() &&
      capacitorApp &&
      typeof capacitorApp.addListener === 'function'
    ) {
      Promise.resolve(
        capacitorApp.addListener('appStateChange', ({ isActive }) => {
          if (cancelled) {
            return;
          }
          const active = Boolean(isActive);
          isAppActiveRef.current = active;
          if (active) {
            onForeground();
          }
        }),
      )
        .then((handle) => {
          appListenerHandle = handle;
          if (cancelled) {
            return removeAppListener(handle);
          }
          return undefined;
        })
        .catch(() => undefined);
    }

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') {
        return;
      }
      const active = !document.hidden;
      isAppActiveRef.current = active;
      if (active) {
        onForeground();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      cancelled = true;
      void removeAppListener(appListenerHandle);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [isStudent, capacitorApp]);

  // Subscribe to Firestore drills and trigger alerts directly inside the snapshot
  // callback so backgrounded Android/WebView sessions fire haptics, audio, and
  // native local notifications immediately without waiting for foreground paint.
  useEffect(() => {
    if (!isStudent) {
      lastRedirectedKeyRef.current = null;
      coordinatorRef.current?.reset({ stopLoop: true });
      coordinatorRef.current = null;
      alertLoop.stop({ silenceCurrentKey: false });
      return undefined;
    }

    const coordinator = createDrillAlertCoordinator({
      alertLoop,
      localNotificationService,
      getCampusId: () => campusIdRef.current,
      isBackgrounded: () =>
        !isAppActiveRef.current ||
        (typeof document !== 'undefined' && Boolean(document.hidden)),
    });
    coordinatorRef.current = coordinator;

    const unsubscribe = drillService.subscribeToDrills((list) => {
      const nextDrills = Array.isArray(list) ? list : [];
      const currentCampusId = campusIdRef.current || 'cit-u';
      const nextActive = findActiveDrillForCampus(nextDrills, currentCampusId);

      if (nextActive) {
        seenActiveDrillIdRef.current = nextActive.id;
        setJustEndedDrill(null);
      } else if (seenActiveDrillIdRef.current) {
        const endedMatch = nextDrills.find(
          (d) =>
            d?.id === seenActiveDrillIdRef.current &&
            d.phase === DRILL_PHASES.ENDED,
        );
        seenActiveDrillIdRef.current = null;
        if (endedMatch) {
          setJustEndedDrill(endedMatch);
        }
      }

      coordinator.handleDrillsSnapshot(nextDrills);
      setDrills(nextDrills);
    });

    return () => {
      unsubscribe();
      coordinator.reset({ stopLoop: false });
      if (coordinatorRef.current === coordinator) {
        coordinatorRef.current = null;
      }
    };
  }, [isStudent, drillService, alertLoop, localNotificationService]);

  const activeDrill = isStudent
    ? findActiveDrillForCampus(drills, campusId)
    : null;

  const activeDrillId = activeDrill?.id || '';
  const sosWatchKey =
    isStudent && activeDrillId && studentUid
      ? `${activeDrillId}:${studentUid}`
      : '';

  // Subscribe to student's active SOS alert so AppShell immediately displays
  // coordinator/teacher SOS acknowledgement on every tab without scrolling.
  useEffect(() => {
    if (!sosWatchKey || !activeDrillId || !studentUid) {
      return undefined;
    }
    return subscribeStudentActiveSos(
      activeDrillId,
      studentUid,
      ({ activeSos }) => {
        setSosState({ key: sosWatchKey, activeSos });
      },
    );
  }, [sosWatchKey, activeDrillId, studentUid]);

  const activeSos =
    sosWatchKey && sosState.key === sosWatchKey ? sosState.activeSos : null;

  const dismissJustEnded = useCallback(() => {
    setJustEndedDrill(null);
  }, []);

  // Handle foreground navigation to AlertScreen (initial arrival OR resumed from background)
  // and re-evaluate snapshots if the user's campusId changes after subscription.
  useEffect(() => {
    if (!isStudent) {
      return;
    }

    const isBackgrounded =
      !isAppActiveRef.current ||
      (typeof document !== 'undefined' && Boolean(document.hidden));

    if (!activeDrill) {
      // If a drill that WAS active in this session just ended, transition to All Clear
      // once so the student sees the live Drill Ended confirmation.
      if (justEndedDrill && !isBackgrounded) {
        const endedKey = getDrillPhaseEventKey(justEndedDrill);
        if (endedKey && lastRedirectedKeyRef.current !== endedKey) {
          lastRedirectedKeyRef.current = endedKey;
          if (!onAlertPage) {
            navigate('/student/alert', {
              state: {
                drillId: justEndedDrill.id,
                phase: DRILL_PHASES.ENDED,
                autoAlert: true,
              },
            });
          }
        }
      }
      return;
    }

    const eventKey = getDrillPhaseEventKey(activeDrill);
    if (!eventKey || isBackgrounded) {
      return;
    }

    coordinatorRef.current?.handleForegroundResume(drills);

    if (lastRedirectedKeyRef.current !== eventKey) {
      lastRedirectedKeyRef.current = eventKey;
      if (!onAlertPage) {
        navigate('/student/alert', {
          state: {
            drillId: activeDrill.id,
            phase: activeDrill.phase,
            autoAlert: true,
          },
        });
      }
    }
  }, [
    isStudent,
    activeDrill,
    justEndedDrill,
    drills,
    onAlertPage,
    foregroundResumeTick,
    navigate,
  ]);

  const alertLoopActive = Boolean(alertLoopState?.active);
  const awaitingAudioUnlock = Boolean(alertLoopState?.awaitingAudioUnlock);

  const bannerInfo = useMemo(() => {
    if (!isStudent || !activeDrill || onAlertPage) {
      return null;
    }
    const phaseLabel =
      PHASE_BANNER_LABELS[activeDrill.phase] || activeDrill.phase.toUpperCase();
    return {
      drillId: activeDrill.id,
      phase: activeDrill.phase,
      phaseLabel,
      isEvacuate: activeDrill.phase === DRILL_PHASES.EVACUATE,
      alertActive: alertLoopActive,
      awaitingAudioUnlock,
      onStopAlert: handleStopAlert,
      onEnableAudio: handleEnableAudio,
    };
  }, [
    isStudent,
    activeDrill,
    onAlertPage,
    alertLoopActive,
    awaitingAudioUnlock,
    handleStopAlert,
    handleEnableAudio,
  ]);

  const studentLiveState = useMemo(
    () =>
      isStudent
        ? {
            activeDrill,
            justEndedDrill,
            activeSos,
            dismissJustEnded,
          }
        : null,
    [isStudent, activeDrill, justEndedDrill, activeSos, dismissJustEnded],
  );

  // When wrapping routes, expose banner state via context so AppShell stacks it
  // cleanly below the sticky top bar and beside the desktop sidebar.
  if (children !== undefined) {
    return (
      <StudentLiveStateContext.Provider value={studentLiveState}>
        <ActiveDrillBannerContext.Provider value={bannerInfo}>
          {children}
        </ActiveDrillBannerContext.Provider>
      </StudentLiveStateContext.Provider>
    );
  }

  if (!bannerInfo) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="assertive"
      className={`sticky top-0 z-50 border-b-2 pt-[var(--hudyat-sat)] ${
        bannerInfo.isEvacuate
          ? 'border-[#9A3412] bg-[#C2410C] text-white'
          : 'border-[#D97706] bg-[#F59E0B] text-[#111827]'
      }`}
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <span
            aria-hidden="true"
            className={`hudyat-alert-pulse inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
              bannerInfo.isEvacuate ? 'bg-white' : 'bg-[#111827]'
            }`}
          />
          <span>ACTIVE DRILL: {bannerInfo.phaseLabel}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {bannerInfo.alertActive && bannerInfo.awaitingAudioUnlock && (
            <button
              type="button"
              onClick={bannerInfo.onEnableAudio}
              className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-[#111827] bg-white px-4 py-2 text-sm font-semibold text-[#111827] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy cursor-pointer"
            >
              Tap to enable alert sound
            </button>
          )}

          {bannerInfo.alertActive && (
            <button
              type="button"
              onClick={bannerInfo.onStopAlert}
              className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-[#111827]/20 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy cursor-pointer"
            >
              Stop Alert / Silence
            </button>
          )}

          <Link
            to="/student/alert"
            className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-white/25 bg-navy px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            ACTIVE DRILL — Return to Alert
          </Link>
        </div>
      </div>
    </div>
  );
}
