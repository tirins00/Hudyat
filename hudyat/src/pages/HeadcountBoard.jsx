import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  query,
} from 'firebase/firestore';
import AppShell from '../components/AppShell.jsx';
import HeadcountDemoBanner from '../components/teacher/HeadcountDemoBanner.jsx';
import HeadcountGroupTable from '../components/teacher/HeadcountGroupTable.jsx';
import HeadcountHeaderActions from '../components/teacher/HeadcountHeaderActions.jsx';
import HeadcountMissingTable from '../components/teacher/HeadcountMissingTable.jsx';
import HeadcountRosterTable from '../components/teacher/HeadcountRosterTable.jsx';
import HeadcountSosAlertList from '../components/teacher/HeadcountSosAlertList.jsx';
import HeadcountSummaryCards from '../components/teacher/HeadcountSummaryCards.jsx';
import ErrorBanner from '../components/ui/ErrorBanner.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import { createInitialDemoData } from '../data/headcountDemoData.js';
import { getHeadcountFirestore } from '../firebase/headcountClient.js';
import { useHudyatSession } from '../routes/useHudyatSession.js';
import { DrillService } from '../services/DrillService.js';
import {
  HEADCOUNT_SCOPES,
  HeadcountService,
  filterExpectedEntriesByTeacherScope,
  isAssemblyDeadlinePassed,
  resolveHeadcountDrillSelection,
  subscribeActiveHeadcountDrill,
  toMillis,
} from '../services/HeadcountService.js';
import { MissingMonitor } from '../services/MissingMonitor.js';
import {
  SOS_PRESETS,
  acknowledgeSos,
  demoSosStore,
  resolveSos,
  sendSos,
  subscribeToSosAlerts,
} from '../services/SosService.js';
import { ROLES } from '../types/models.js';

export function HeadcountBoard({ drillService = DrillService } = {}) {
  const {
    authUser,
    activeDrillId: campusActiveDrillId,
    firebaseReady,
  } = useHudyatSession();
  const [demoOverride, setDemoOverride] = useState(null);
  const useDemoMode = demoOverride ?? (!firebaseReady || !authUser);
  const userCampusId = authUser?.campusId?.trim() || 'cit-u';
  const isTeacherRole = authUser?.role === ROLES.TEACHER;

  const [scopeOverride, setScopeOverride] = useState(null);
  const headcountScope =
    scopeOverride ??
    (isTeacherRole
      ? HEADCOUNT_SCOPES.MY_SECTIONS
      : HEADCOUNT_SCOPES.ALL_CAMPUS);
  const [selectedGroupKey, setSelectedGroupKey] = useState(null);

  const [manualDrillId, setManualDrillId] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('drillId') ?? '';
    }
    return '';
  });

  const [autoActiveState, setAutoActiveState] = useState({
    campusId: '',
    drill: null,
  });

  useEffect(() => {
    if (useDemoMode) return;

    return subscribeActiveHeadcountDrill({
      campusId: userCampusId,
      drillService,
      onActiveDrill: (drill) => {
        setAutoActiveState({ campusId: userCampusId, drill });
      },
    });
  }, [useDemoMode, userCampusId, drillService]);

  const autoActiveDrill =
    !useDemoMode && autoActiveState.campusId === userCampusId
      ? autoActiveState.drill
      : null;

  const { effectiveDrillId: drillIdInput, drillIdInputValue } = useMemo(
    () =>
      resolveHeadcountDrillSelection({
        manualDrillId,
        activeDrill: autoActiveDrill,
        campusActiveDrillId,
      }),
    [manualDrillId, autoActiveDrill, campusActiveDrillId],
  );

  const [liveDrillState, setLiveDrillState] = useState({
    drillId: '',
    drill: null,
  });
  const [liveExpectedState, setLiveExpectedState] = useState({
    drillId: '',
    items: [],
  });
  const [liveCheckInsState, setLiveCheckInsState] = useState({
    drillId: '',
    items: [],
  });
  const [liveResponsesState, setLiveResponsesState] = useState({
    drillId: '',
    items: [],
  });
  const [liveAlertsState, setLiveAlertsState] = useState({
    drillId: '',
    items: [],
  });
  const [liveUsers, setLiveUsers] = useState([]);
  const [liveSections, setLiveSections] = useState([]);
  const [liveNodes, setLiveNodes] = useState([]);
  const [firestoreError, setFirestoreError] = useState(null);

  const [pastDeadline, setPastDeadline] = useState(true);
  const [demoData, setDemoData] = useState(() => createInitialDemoData(true));
  const [nowTick, setNowTick] = useState(() => new Date());
  const [sosState, setSosState] = useState({ drillId: '', items: [] });
  const [sosActionError, setSosActionError] = useState(null);
  const demoSosCounterRef = useRef(0);

  const monitorRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => {
      setNowTick(new Date());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (useDemoMode) return;

    const db = getHeadcountFirestore();
    if (!db) return;

    const drillId = drillIdInput.trim();
    if (!drillId) return;

    const unsubscribers = [];

    unsubscribers.push(
      onSnapshot(
        doc(db, 'drills', drillId),
        (snap) => {
          setFirestoreError(null);
          if (snap.exists()) {
            setLiveDrillState({
              drillId,
              drill: { ...snap.data(), id: snap.id },
            });
          } else {
            setLiveDrillState({ drillId, drill: null });
          }
        },
        (err) => setFirestoreError(err.message),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'drills', drillId, 'expectedEntries')),
        (snap) => {
          setLiveExpectedState({
            drillId,
            items: snap.docs.map((d) => ({ ...d.data(), id: d.id })),
          });
        },
        (err) => setFirestoreError(err.message),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'drills', drillId, 'checkIns')),
        (snap) => {
          setLiveCheckInsState({
            drillId,
            items: snap.docs.map((d) => ({ ...d.data(), studentUid: d.id })),
          });
        },
        (err) => setFirestoreError(err.message),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'drills', drillId, 'responses')),
        (snap) => {
          setLiveResponsesState({
            drillId,
            items: snap.docs.map((d) => ({ ...d.data(), id: d.id })),
          });
        },
        (err) => setFirestoreError(err.message),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'drills', drillId, 'alerts')),
        (snap) => {
          setLiveAlertsState({
            drillId,
            items: snap.docs.map((d) => ({ ...d.data(), id: d.id })),
          });
        },
        (err) => setFirestoreError(err.message),
      ),
    );

    unsubscribers.push(
      onSnapshot(query(collection(db, 'users')), (snap) => {
        setLiveUsers(snap.docs.map((d) => ({ ...d.data(), uid: d.id })));
      }),
    );

    unsubscribers.push(
      onSnapshot(query(collection(db, 'sections')), (snap) => {
        setLiveSections(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
      }),
    );

    return () => {
      for (const unsub of unsubscribers) {
        unsub();
      }
    };
  }, [useDemoMode, drillIdInput]);

  const liveDrill = useMemo(() => {
    if (useDemoMode || !drillIdInput) return null;
    if (liveDrillState.drillId === drillIdInput) {
      return liveDrillState.drill;
    }
    if (autoActiveDrill?.id === drillIdInput) {
      return autoActiveDrill;
    }
    return null;
  }, [useDemoMode, drillIdInput, liveDrillState, autoActiveDrill]);

  const liveExpected = useMemo(
    () =>
      liveExpectedState.drillId === drillIdInput ? liveExpectedState.items : [],
    [liveExpectedState, drillIdInput],
  );
  const liveCheckIns = useMemo(
    () =>
      liveCheckInsState.drillId === drillIdInput ? liveCheckInsState.items : [],
    [liveCheckInsState, drillIdInput],
  );
  const liveResponses = useMemo(
    () =>
      liveResponsesState.drillId === drillIdInput
        ? liveResponsesState.items
        : [],
    [liveResponsesState, drillIdInput],
  );
  const liveAlerts = useMemo(
    () =>
      liveAlertsState.drillId === drillIdInput ? liveAlertsState.items : [],
    [liveAlertsState, drillIdInput],
  );

  useEffect(() => {
    if (useDemoMode || !liveDrill?.campusId) return;
    const db = getHeadcountFirestore();
    if (!db) return;

    const unsub = onSnapshot(
      query(collection(db, 'campuses', liveDrill.campusId, 'mapNodes')),
      (snap) => {
        setLiveNodes(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
      },
    );
    return () => unsub();
  }, [useDemoMode, liveDrill?.campusId]);

  const handleDemoWriteAlert = useCallback((alert) => {
    setDemoData((prev) => {
      const exists = prev.alerts.some((a) => a.id === alert.id);
      if (exists) return prev;
      return { ...prev, alerts: [...prev.alerts, alert] };
    });
  }, []);

  const rawExpectedEntries = useDemoMode
    ? demoData.expectedEntries
    : liveExpected;
  const rawSections = useDemoMode ? demoData.sections : liveSections;

  const scopedExpectedEntries = useMemo(
    () =>
      filterExpectedEntriesByTeacherScope({
        expectedEntries: rawExpectedEntries,
        sections: rawSections,
        teacherUid: authUser?.uid || '',
        scope: headcountScope,
      }),
    [rawExpectedEntries, rawSections, authUser?.uid, headcountScope],
  );

  const assignedSectionCount = useMemo(() => {
    const uid = String(authUser?.uid || '').trim();
    if (!uid) return 0;
    return rawSections.filter(
      (section) => String(section?.teacherUid || '').trim() === uid,
    ).length;
  }, [rawSections, authUser?.uid]);

  const headcountService = useMemo(() => {
    if (useDemoMode) {
      return new HeadcountService({
        drill: demoData.drill,
        expectedEntries: scopedExpectedEntries,
        checkIns: demoData.checkIns,
        responses: demoData.responses,
        alerts: demoData.alerts,
        users: demoData.users,
        sections: demoData.sections,
        mapNodes: demoData.mapNodes,
        onWriteAlert: handleDemoWriteAlert,
      });
    }

    if (!liveDrill) return null;
    return new HeadcountService({
      drill: liveDrill,
      expectedEntries: scopedExpectedEntries,
      checkIns: liveCheckIns,
      responses: liveResponses,
      alerts: liveAlerts,
      users: liveUsers,
      sections: liveSections,
      mapNodes: liveNodes,
      db: getHeadcountFirestore(),
      coordinatorUid: authUser?.uid,
    });
  }, [
    useDemoMode,
    demoData,
    scopedExpectedEntries,
    handleDemoWriteAlert,
    liveDrill,
    liveCheckIns,
    liveResponses,
    liveAlerts,
    liveUsers,
    liveSections,
    liveNodes,
    authUser?.uid,
  ]);

  const serviceRef = useRef(null);
  useEffect(() => {
    serviceRef.current = headcountService;
  }, [headcountService]);

  useEffect(() => {
    const monitor = new MissingMonitor({
      service: () => serviceRef.current,
      intervalMs: 5000,
    });
    monitorRef.current = monitor;
    monitor.start();
    return () => {
      monitor.stop();
      monitorRef.current = null;
    };
  }, [useDemoMode, drillIdInput]);

  const groupCounts = useMemo(
    () => (headcountService ? headcountService.counts(nowTick) : []),
    [headcountService, nowTick],
  );

  const totals = useMemo(
    () =>
      headcountService
        ? headcountService.totals(nowTick)
        : {
            expected: 0,
            accounted: 0,
            pending: 0,
            unaccounted: 0,
            missing: 0,
            late: 0,
          },
    [headcountService, nowTick],
  );

  const missingRows = useMemo(
    () => (headcountService ? headcountService.missing(nowTick) : []),
    [headcountService, nowTick],
  );

  const activeDrill = useDemoMode ? demoData.drill : liveDrill;
  const activeDrillId = useDemoMode ? demoData.drill.id : drillIdInput.trim();
  const sosAlerts = useMemo(
    () => (sosState.drillId === activeDrillId ? sosState.items : []),
    [sosState, activeDrillId],
  );

  const effectiveSelectedGroupKey = useMemo(() => {
    if (!selectedGroupKey) return null;
    return groupCounts.some((g) => g.key === selectedGroupKey)
      ? selectedGroupKey
      : null;
  }, [selectedGroupKey, groupCounts]);

  const rosterRows = useMemo(
    () =>
      headcountService
        ? headcountService.roster(nowTick, {
            sosAlerts,
            groupKey: effectiveSelectedGroupKey,
          })
        : [],
    [headcountService, nowTick, sosAlerts, effectiveSelectedGroupKey],
  );

  useEffect(() => {
    if (!activeDrillId) return;
    const unsub = subscribeToSosAlerts(
      activeDrillId,
      (alerts) => setSosState({ drillId: activeDrillId, items: alerts }),
      {
        useDemoMode,
        onError: (err) => setSosActionError(err.message),
      },
    );
    return () => unsub();
  }, [activeDrillId, useDemoMode]);

  const deadlineMs = toMillis(activeDrill?.deadlineAt);
  const isDeadlinePassed = isAssemblyDeadlinePassed(activeDrill, nowTick);

  const handleToggleDemoDeadline = () => {
    const nextPast = !pastDeadline;
    setPastDeadline(nextPast);
    const nowMs = Date.now();
    setDemoData((prev) => ({
      ...prev,
      drill: {
        ...prev.drill,
        deadlineAt: Timestamp.fromMillis(
          nextPast ? nowMs - 60 * 1000 : nowMs + 3 * 60 * 1000,
        ),
      },
      alerts: nextPast ? prev.alerts : [],
    }));
    monitorRef.current?.reset();
  };

  const handleVerifyPendingPeer = () => {
    setDemoData((prev) => ({
      ...prev,
      checkIns: prev.checkIns.map((c) =>
        c.method === 'peer' && !c.verifiedBy
          ? { ...c, verifiedBy: 'teacher-1' }
          : c,
      ),
    }));
  };

  const handleSimulateLateCheckIn = () => {
    const nextMissing = missingRows.find((r) => !r.pendingPeerCheckIn);
    if (!nextMissing) return;
    setDemoData((prev) => ({
      ...prev,
      checkIns: [
        ...prev.checkIns,
        {
          studentUid: nextMissing.studentUid,
          drillId: prev.drill.id,
          method: 'qr',
          assemblyNodeId: 'assembly-b',
          sectionId: nextMissing.sectionId ?? undefined,
          checkedInBy: nextMissing.studentUid,
          checkedInAt: Timestamp.fromMillis(Date.now()),
        },
      ],
    }));
  };

  const handleResetDemo = () => {
    setPastDeadline(true);
    setDemoData(createInitialDemoData(true));
    demoSosStore.clear(demoData.drill.id);
    setSosActionError(null);
    monitorRef.current?.reset();
  };

  const handleSimulateSos = async () => {
    setSosActionError(null);
    const idx = demoSosCounterRef.current;
    demoSosCounterRef.current += 1;
    const sampleScenarios = [
      {
        uid: 'stu-ben-lim',
        nodeId: 'stair-a',
        zoneLabel: 'Stairway A',
        message: SOS_PRESETS[1].label,
        note: 'Smoke near 2nd floor landing',
      },
      {
        uid: 'stu-eva-go',
        nodeId: 'canteen',
        zoneLabel: 'Canteen',
        message: SOS_PRESETS[0].label,
        note: 'Twisted ankle during evacuation',
      },
      {
        uid: 'stu-di-uy',
        nodeId: 'eng-402',
        zoneLabel: 'ENG 402',
        message: SOS_PRESETS[2].label,
      },
    ];
    const sample = sampleScenarios[idx % sampleScenarios.length];
    try {
      await sendSos(
        {
          drillId: demoData.drill.id,
          uid: sample.uid,
          nodeId: sample.nodeId,
          zoneLabel: sample.zoneLabel,
          message: sample.message,
          note: sample.note,
        },
        { useDemoMode: true },
      );
    } catch (err) {
      setSosActionError(
        err instanceof Error ? err.message : 'Failed to simulate SOS.',
      );
    }
  };

  const actorUid = authUser?.uid || 'coord-1';

  const handleAcknowledgeSos = async (sosId) => {
    setSosActionError(null);
    try {
      await acknowledgeSos(activeDrillId, sosId, actorUid, { useDemoMode });
    } catch (err) {
      setSosActionError(
        err instanceof Error ? err.message : 'Failed to acknowledge SOS.',
      );
    }
  };

  const handleResolveSos = async (sosId) => {
    setSosActionError(null);
    try {
      await resolveSos(activeDrillId, sosId, actorUid, { useDemoMode });
    } catch (err) {
      setSosActionError(
        err instanceof Error ? err.message : 'Failed to resolve SOS.',
      );
    }
  };

  const activeUsersList = useDemoMode ? demoData.users : liveUsers;
  const activeNodesList = useDemoMode ? demoData.mapNodes : liveNodes;
  const activeResponsesList = useDemoMode ? demoData.responses : liveResponses;
  const incomingSosAlerts = useMemo(
    () => sosAlerts.filter((s) => s.status !== 'resolved'),
    [sosAlerts],
  );
  const resolvedSosCount = sosAlerts.length - incomingSosAlerts.length;

  const hasPendingPeerInDemo = demoData.checkIns.some(
    (c) => c.method === 'peer' && !c.verifiedBy,
  );
  const liveErrorBanner =
    !useDemoMode && (!firebaseReady || firestoreError)
      ? firestoreError ??
        'Firebase .env keys are not configured. Switch to Demo Mode to preview.'
      : '';

  return (
    <AppShell
      title="Headcount Board"
      subtitle={
        activeDrill
          ? `${activeDrill.title} • Phase: ${activeDrill.phase.toUpperCase()}`
          : 'No active drill selected'
      }
      maxWidth="max-w-6xl"
      actions={
        <HeadcountHeaderActions
          useDemoMode={useDemoMode}
          drillIdValue={drillIdInputValue}
          onDrillIdChange={setManualDrillId}
          onToggleMode={() => {
            setFirestoreError(null);
            setDemoOverride(!useDemoMode);
          }}
        />
      }
    >
      <PageStack gap="lg">
        {useDemoMode ? (
          <HeadcountDemoBanner
            firebaseReady={firebaseReady}
            pastDeadline={pastDeadline}
            hasPendingPeerInDemo={hasPendingPeerInDemo}
            canSimulateLateCheckIn={isDeadlinePassed && missingRows.length > 0}
            onToggleDeadline={handleToggleDemoDeadline}
            onVerifyPendingPeer={handleVerifyPendingPeer}
            onSimulateLateCheckIn={handleSimulateLateCheckIn}
            onSimulateSos={handleSimulateSos}
            onResetDemo={handleResetDemo}
          />
        ) : (
          <ErrorBanner message={liveErrorBanner} />
        )}

        {isTeacherRole && (
          <section
            aria-label="Headcount scope filter"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs"
          >
            <div>
              <p className="text-sm font-extrabold text-slate-950">
                {headcountScope === HEADCOUNT_SCOPES.MY_SECTIONS
                  ? 'Viewing My Sections'
                  : 'Viewing All Campus'}
              </p>
              <p className="text-xs font-semibold text-slate-700">
                {headcountScope === HEADCOUNT_SCOPES.MY_SECTIONS
                  ? `Showing expected students from your ${assignedSectionCount} assigned ${assignedSectionCount === 1 ? 'section' : 'sections'}.`
                  : 'Showing campus-wide expected students across all sections and Not in class.'}
              </p>
            </div>
            <div
              role="group"
              aria-label="Switch between My Sections and All Campus"
              className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => {
                  setScopeOverride(HEADCOUNT_SCOPES.MY_SECTIONS);
                  setSelectedGroupKey(null);
                }}
                aria-pressed={headcountScope === HEADCOUNT_SCOPES.MY_SECTIONS}
                className={`min-h-12 px-4 rounded-lg text-sm font-extrabold transition ${
                  headcountScope === HEADCOUNT_SCOPES.MY_SECTIONS
                    ? 'bg-slate-950 text-white shadow-xs'
                    : 'text-slate-900 hover:bg-white/80'
                }`}
              >
                My Sections
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeOverride(HEADCOUNT_SCOPES.ALL_CAMPUS);
                  setSelectedGroupKey(null);
                }}
                aria-pressed={headcountScope === HEADCOUNT_SCOPES.ALL_CAMPUS}
                className={`min-h-12 px-4 rounded-lg text-sm font-extrabold transition ${
                  headcountScope === HEADCOUNT_SCOPES.ALL_CAMPUS
                    ? 'bg-slate-950 text-white shadow-xs'
                    : 'text-slate-900 hover:bg-white/80'
                }`}
              >
                All Campus
              </button>
            </div>
          </section>
        )}

        <HeadcountSosAlertList
          incomingSosAlerts={incomingSosAlerts}
          resolvedSosCount={resolvedSosCount}
          sosActionError={sosActionError}
          activeUsersList={activeUsersList}
          activeNodesList={activeNodesList}
          activeResponsesList={activeResponsesList}
          onAcknowledgeSos={handleAcknowledgeSos}
          onResolveSos={handleResolveSos}
        />

        <HeadcountSummaryCards
          totals={totals}
          isDeadlinePassed={isDeadlinePassed}
        />

        <HeadcountGroupTable
          groupCounts={groupCounts}
          isDeadlinePassed={isDeadlinePassed}
          selectedGroupKey={effectiveSelectedGroupKey}
          onSelectGroup={setSelectedGroupKey}
          emptyMessage={
            headcountScope === HEADCOUNT_SCOPES.MY_SECTIONS
              ? 'No expected entries found in your assigned sections for this drill. Switch to All Campus to inspect campus-wide totals.'
              : 'No expected entries recorded for this drill yet.'
          }
        />

        <HeadcountRosterTable
          rosterRows={rosterRows}
          groupCounts={groupCounts}
          selectedGroupKey={effectiveSelectedGroupKey}
          onSelectGroup={setSelectedGroupKey}
          emptyMessage={
            headcountScope === HEADCOUNT_SCOPES.MY_SECTIONS
              ? 'No students assigned to your sections for this drill yet.'
              : 'No expected students in the roster for this drill yet.'
          }
        />

        <HeadcountMissingTable
          isDeadlinePassed={isDeadlinePassed}
          deadlineMs={deadlineMs}
          missingRows={missingRows}
          onAlertNearest={(row) => headcountService?.alertNearest(row)}
        />
      </PageStack>
    </AppShell>
  );
}

export default HeadcountBoard;
