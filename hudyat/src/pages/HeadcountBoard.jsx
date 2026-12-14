import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import AppShell from '../components/AppShell.jsx';
import HeadcountDemoBanner from '../components/teacher/HeadcountDemoBanner.jsx';
import HeadcountGroupTable from '../components/teacher/HeadcountGroupTable.jsx';
import HeadcountHeaderActions from '../components/teacher/HeadcountHeaderActions.jsx';
import HeadcountMissingTable from '../components/teacher/HeadcountMissingTable.jsx';
import HeadcountRosterTable from '../components/teacher/HeadcountRosterTable.jsx';
import HeadcountSosAlertList from '../components/teacher/HeadcountSosAlertList.jsx';
import HeadcountSummaryCards from '../components/teacher/HeadcountSummaryCards.jsx';
import Card from '../components/ui/Card.jsx';
import ErrorBanner from '../components/ui/ErrorBanner.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import StatusBanner from '../components/ui/StatusBanner.jsx';
import { createInitialDemoData } from '../data/headcountDemoData.js';
import { usePreferences } from '../context/preferencesStore.js';
import { getHeadcountFirestore } from '../firebase/headcountClient.js';
import { useHudyatSession } from '../routes/useHudyatSession.js';
import {
  canViewTotalStudents,
  countRegisteredStudents,
} from '../services/CampusRepository.js';
import {
  NO_ACTIVE_DRILL_ERROR,
  assertValidActiveDrillId,
} from '../services/CheckInService.js';
import { DrillService } from '../services/DrillService.js';
import {
  HEADCOUNT_SCOPES,
  HeadcountService,
  buildTeacherStandbyRoster,
  detectIncomingCheckInNotification,
  filterExpectedEntriesByTeacherScope,
  isAssemblyDeadlinePassed,
  isDrillActive,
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
import { DRILL_PHASES, ROLES } from '../types/models.js';

export function HeadcountBoard({ drillService = DrillService } = {}) {
  const {
    authUser,
    activeDrillId: campusActiveDrillId,
    firebaseReady,
  } = useHudyatSession();
  const { showDemoControls } = usePreferences();
  const [demoOverride, setDemoOverride] = useState(null);
  const useDemoMode =
    (showDemoControls ? demoOverride : null) ?? (!firebaseReady || !authUser);
  const userCampusId = authUser?.campusId?.trim() || 'cit-u';
  const isTeacherRole = authUser?.role === ROLES.TEACHER;

  // Teachers are strictly locked to their assigned sections; Admin/Coordinator view campus-wide totals.
  const headcountScope = isTeacherRole
    ? HEADCOUNT_SCOPES.MY_SECTIONS
    : HEADCOUNT_SCOPES.ALL_CAMPUS;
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
  const [liveEnrollments, setLiveEnrollments] = useState([]);
  const [liveNodes, setLiveNodes] = useState([]);
  const [firestoreError, setFirestoreError] = useState(null);

  const [pastDeadline, setPastDeadline] = useState(true);
  const [demoData, setDemoData] = useState(() => createInitialDemoData(true));
  const [deadlineTick, setDeadlineTick] = useState(() => Date.now());
  const [sosState, setSosState] = useState({ drillId: '', items: [] });
  const [sosActionError, setSosActionError] = useState(null);
  const [markingStudentUid, setMarkingStudentUid] = useState('');
  const [liveNotice, setLiveNotice] = useState(null);
  const demoSosCounterRef = useRef(0);
  const prevCheckInsRef = useRef({ drillId: '', initialized: false, items: [] });

  const monitorRef = useRef(null);

  // Subscribe to campus roster metadata even in standby (no active drill)
  // so teachers can view their assigned section roster before/after drills.
  useEffect(() => {
    if (useDemoMode) return;

    const db = getHeadcountFirestore();
    if (!db) return;

    const unsubscribers = [
      onSnapshot(
        query(collection(db, 'users')),
        (snap) => {
          setLiveUsers(snap.docs.map((d) => ({ ...d.data(), uid: d.id })));
        },
        (err) => setFirestoreError(err.message),
      ),
      onSnapshot(
        query(collection(db, 'sections')),
        (snap) => {
          setLiveSections(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
        },
        (err) => setFirestoreError(err.message),
      ),
      onSnapshot(
        query(collection(db, 'enrollments')),
        (snap) => {
          setLiveEnrollments(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
        },
        (err) => setFirestoreError(err.message),
      ),
    ];

    return () => {
      for (const unsub of unsubscribers) {
        unsub();
      }
    };
  }, [useDemoMode]);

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
            items: snap.docs.map((d) => ({
              ...d.data(),
              id: d.id,
              uid: d.data().uid || d.id,
            })),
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

  const activeDrill = useDemoMode ? demoData.drill : liveDrill;
  const activeDrillId = useDemoMode ? demoData.drill.id : drillIdInput.trim();
  const isDrillLive = isDrillActive(activeDrill);
  const deadlineMs = toMillis(activeDrill?.deadlineAt);

  // Schedule a single timer at the exact assembly deadline transition instead of
  // re-rendering the entire HeadcountBoard every 1 second (prevents mobile UI thrashing).
  useEffect(() => {
    if (deadlineMs === null || deadlineTick >= deadlineMs) {
      return undefined;
    }
    const remainingMs = Math.max(50, deadlineMs - Date.now() + 100);
    const timerId = setTimeout(() => {
      setDeadlineTick(Date.now());
    }, remainingMs);
    return () => clearTimeout(timerId);
  }, [deadlineMs, deadlineTick]);

  const nowTick = useMemo(() => new Date(deadlineTick), [deadlineTick]);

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

  const isDeadlinePassed = isAssemblyDeadlinePassed(activeDrill, nowTick);

  const activeUsersList = useMemo(
    () => (useDemoMode ? demoData.users : liveUsers),
    [useDemoMode, demoData.users, liveUsers],
  );
  const activeCheckInsList = useMemo(
    () => (useDemoMode ? demoData.checkIns : liveCheckIns),
    [useDemoMode, demoData.checkIns, liveCheckIns],
  );

  const scopedStudentUids = useMemo(() => {
    if (!isTeacherRole) return null;
    const set = new Set();
    for (const entry of scopedExpectedEntries) {
      if (entry?.studentUid) set.add(entry.studentUid);
    }
    return set;
  }, [isTeacherRole, scopedExpectedEntries]);

  const usersById = useMemo(() => {
    const map = new Map();
    for (const u of activeUsersList) {
      if (u?.uid) map.set(u.uid, u);
    }
    return map;
  }, [activeUsersList]);

  // Real-time incoming Assisted Check-In feedback banner for Teachers (Bug #4)
  useEffect(() => {
    if (!activeDrillId) {
      prevCheckInsRef.current = { drillId: '', initialized: false, items: [] };
      return;
    }

    const prev = prevCheckInsRef.current;
    if (prev.drillId !== activeDrillId || !prev.initialized) {
      prevCheckInsRef.current = {
        drillId: activeDrillId,
        initialized: true,
        items: activeCheckInsList,
      };
      return;
    }

    const notification = detectIncomingCheckInNotification({
      previousCheckIns: prev.items,
      nextCheckIns: activeCheckInsList,
      scopedStudentUids,
      usersById,
    });
    prevCheckInsRef.current = {
      drillId: activeDrillId,
      initialized: true,
      items: activeCheckInsList,
    };

    if (notification) {
      setLiveNotice(notification);
    }
  }, [activeDrillId, activeCheckInsList, scopedStudentUids, usersById]);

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

  const handleMarkPresent = async (row) => {
    if (!row?.studentUid) return;
    if (!isDrillLive || !activeDrillId) {
      setFirestoreError(NO_ACTIVE_DRILL_ERROR);
      return;
    }
    setFirestoreError(null);
    setMarkingStudentUid(row.studentUid);
    const defaultAssemblyNodeId =
      activeNodesList.find((n) => n.type === 'assembly')?.id || 'ASM-QUAD';
    try {
      const validDrillId = assertValidActiveDrillId(activeDrillId, activeDrill);
      if (useDemoMode) {
        setDemoData((prev) => {
          const filtered = prev.checkIns.filter(
            (c) => c.studentUid !== row.studentUid,
          );
          return {
            ...prev,
            checkIns: [
              ...filtered,
              {
                studentUid: row.studentUid,
                drillId: validDrillId,
                method: 'teacher',
                assemblyNodeId: defaultAssemblyNodeId,
                checkedInBy: actorUid,
                verifiedBy: actorUid,
                checkedInAt: Timestamp.now(),
              },
            ],
          };
        });
        setLiveNotice({
          tone: 'success',
          message: `${row.displayName} marked present (Accounted).`,
        });
        return;
      }

      const db = getHeadcountFirestore();
      if (!db) return;
      await setDoc(
        doc(db, 'drills', validDrillId, 'checkIns', row.studentUid),
        {
          studentUid: row.studentUid,
          drillId: validDrillId,
          method: 'teacher',
          assemblyNodeId: defaultAssemblyNodeId,
          checkedInBy: actorUid,
          byUid: actorUid,
          verifiedBy: actorUid,
          checkedInAt: Timestamp.now(),
        },
        { merge: true },
      );
      setLiveNotice({
        tone: 'success',
        message: `${row.displayName} marked present (Accounted).`,
      });
    } catch (err) {
      setFirestoreError(
        err instanceof Error ? err.message : 'Failed to mark student present.',
      );
    } finally {
      setMarkingStudentUid('');
    }
  };

  const handleVerifyPeerCheckIn = async (row) => {
    if (!row?.studentUid) return;
    if (!isDrillLive || !activeDrillId) {
      setFirestoreError(NO_ACTIVE_DRILL_ERROR);
      return;
    }
    setFirestoreError(null);
    setMarkingStudentUid(row.studentUid);
    try {
      const validDrillId = assertValidActiveDrillId(activeDrillId, activeDrill);
      if (useDemoMode) {
        setDemoData((prev) => ({
          ...prev,
          checkIns: prev.checkIns.map((c) =>
            c.studentUid === row.studentUid
              ? { ...c, verifiedBy: actorUid }
              : c,
          ),
        }));
        setLiveNotice({
          tone: 'success',
          message: `Approved peer check-in for ${row.displayName} (Accounted).`,
        });
        return;
      }

      const db = getHeadcountFirestore();
      if (!db) return;
      await updateDoc(
        doc(db, 'drills', validDrillId, 'checkIns', row.studentUid),
        {
          verifiedBy: actorUid,
          checkedInBy: actorUid,
        },
      );
      setLiveNotice({
        tone: 'success',
        message: `Approved peer check-in for ${row.displayName} (Accounted).`,
      });
    } catch (err) {
      setFirestoreError(
        err instanceof Error
          ? err.message
          : 'Failed to approve peer check-in.',
      );
    } finally {
      setMarkingStudentUid('');
    }
  };

  const handleRejectPeerCheckIn = async (row) => {
    if (!row?.studentUid) return;
    if (!isDrillLive || !activeDrillId) {
      setFirestoreError(NO_ACTIVE_DRILL_ERROR);
      return;
    }
    setFirestoreError(null);
    setMarkingStudentUid(row.studentUid);
    try {
      const validDrillId = assertValidActiveDrillId(activeDrillId, activeDrill);
      if (useDemoMode) {
        setDemoData((prev) => ({
          ...prev,
          checkIns: prev.checkIns.filter(
            (c) => c.studentUid !== row.studentUid,
          ),
        }));
        setLiveNotice({
          tone: 'warning',
          message: `Rejected peer check-in for ${row.displayName}; returned to Unaccounted.`,
        });
        return;
      }

      const db = getHeadcountFirestore();
      if (!db) return;
      await deleteDoc(
        doc(db, 'drills', validDrillId, 'checkIns', row.studentUid),
      );
      setLiveNotice({
        tone: 'warning',
        message: `Rejected peer check-in for ${row.displayName}; returned to Unaccounted.`,
      });
    } catch (err) {
      setFirestoreError(
        err instanceof Error
          ? err.message
          : 'Failed to reject peer check-in.',
      );
    } finally {
      setMarkingStudentUid('');
    }
  };

  const showTotalStudents =
    !isTeacherRole && canViewTotalStudents(authUser?.role);
  const totalStudentsCount = useMemo(
    () =>
      showTotalStudents
        ? countRegisteredStudents(activeUsersList, userCampusId)
        : null,
    [showTotalStudents, activeUsersList, userCampusId],
  );
  const activeNodesList = useDemoMode ? demoData.mapNodes : liveNodes;
  const activeResponsesList = useDemoMode ? demoData.responses : liveResponses;
  const incomingSosAlerts = useMemo(
    () => sosAlerts.filter((s) => s.status !== 'resolved'),
    [sosAlerts],
  );
  const resolvedSosCount = sosAlerts.length - incomingSosAlerts.length;

  const isStandby =
    !activeDrill ||
    (!manualDrillId.trim() && activeDrill.phase === DRILL_PHASES.ENDED);

  const standbyEnrollments = useMemo(() => {
    if (!useDemoMode) return liveEnrollments;
    return demoData.expectedEntries
      .filter((entry) => entry.sectionId)
      .map((entry) => ({
        id: `${entry.sectionId}__${entry.studentUid}`,
        sectionId: entry.sectionId,
        studentUid: entry.studentUid,
      }));
  }, [useDemoMode, liveEnrollments, demoData.expectedEntries]);

  const teacherStandbySummary = useMemo(
    () =>
      isTeacherRole
        ? buildTeacherStandbyRoster({
            teacherUid: authUser?.uid || '',
            sections: rawSections,
            enrollments: standbyEnrollments,
            users: activeUsersList,
          })
        : { assignedSections: [], groupCounts: [], rosterRows: [], totalStudents: 0 },
    [isTeacherRole, authUser?.uid, rawSections, standbyEnrollments, activeUsersList],
  );

  const effectiveStandbyGroupKey = useMemo(() => {
    if (!selectedGroupKey) return null;
    return teacherStandbySummary.groupCounts.some(
      (g) => g.key === selectedGroupKey,
    )
      ? selectedGroupKey
      : null;
  }, [selectedGroupKey, teacherStandbySummary.groupCounts]);

  const standbyRosterRows = useMemo(() => {
    if (!effectiveStandbyGroupKey) return teacherStandbySummary.rosterRows;
    return teacherStandbySummary.rosterRows.filter(
      (row) => row.groupKey === effectiveStandbyGroupKey,
    );
  }, [teacherStandbySummary.rosterRows, effectiveStandbyGroupKey]);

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
        activeDrill && !isStandby
          ? `${activeDrill.title} • Phase: ${activeDrill.phase.toUpperCase()}`
          : 'No active drill'
      }
      maxWidth="max-w-6xl"
      actions={
        <HeadcountHeaderActions
          useDemoMode={useDemoMode}
          showDemoControls={showDemoControls}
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

        {isTeacherRole && isStandby ? (
          <>
            <Card
              aria-label="Teacher headcount standby status"
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <StatusBadge status="idle">Standby</StatusBadge>
                  <h2 className="text-lg font-bold text-slate-950">
                    No active drill
                  </h2>
                </div>
                <p className="text-sm font-medium text-slate-700">
                  Your{' '}
                  {assignedSectionCount === 1
                    ? '1 assigned section is'
                    : `${assignedSectionCount} assigned sections are`}{' '}
                  shown below in standby. Live accountability tracking starts
                  automatically once a drill begins.
                </p>
              </div>
              <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-right">
                <p className="text-xs font-semibold text-slate-600">
                  Assigned Roster
                </p>
                <p className="text-lg font-semibold tabular-nums text-slate-950">
                  {teacherStandbySummary.totalStudents}{' '}
                  {teacherStandbySummary.totalStudents === 1
                    ? 'student'
                    : 'students'}
                </p>
              </div>
            </Card>

            <StatusBanner
              tone="warning"
              message={NO_ACTIVE_DRILL_ERROR}
            />

            <HeadcountRosterTable
              title="Assigned Section Roster"
              subtitle={
                teacherStandbySummary.totalStudents === 0
                  ? 'No students enrolled in your assigned sections yet'
                  : `${teacherStandbySummary.totalStudents} ${teacherStandbySummary.totalStudents === 1 ? 'student' : 'students'} in standby across your assigned ${assignedSectionCount === 1 ? 'section' : 'sections'}`
              }
              rosterRows={standbyRosterRows}
              groupCounts={teacherStandbySummary.groupCounts}
              selectedGroupKey={effectiveStandbyGroupKey}
              onSelectGroup={setSelectedGroupKey}
              onMarkPresent={handleMarkPresent}
              actionsDisabled
              emptyMessage="No active drill — no students are currently enrolled in your assigned sections."
            />
          </>
        ) : (
          <>
            {!isDrillLive && (
              <StatusBanner
                tone="warning"
                message={NO_ACTIVE_DRILL_ERROR}
              />
            )}

            {liveNotice && (
              <StatusBanner
                tone={liveNotice.tone}
                message={liveNotice.message}
              />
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
              totalStudentsCount={totalStudentsCount}
            />

            <HeadcountGroupTable
              groupCounts={groupCounts}
              isDeadlinePassed={isDeadlinePassed}
              selectedGroupKey={isTeacherRole ? effectiveSelectedGroupKey : null}
              onSelectGroup={isTeacherRole ? setSelectedGroupKey : undefined}
              emptyMessage={
                !activeDrill
                  ? 'No active drill'
                  : isTeacherRole
                    ? 'No expected students in your assigned sections for this drill.'
                    : 'No expected entries recorded for this drill yet.'
              }
            />

            {isTeacherRole && (
              <HeadcountRosterTable
                rosterRows={rosterRows}
                groupCounts={groupCounts}
                selectedGroupKey={effectiveSelectedGroupKey}
                onSelectGroup={setSelectedGroupKey}
                onMarkPresent={handleMarkPresent}
                onVerifyPeer={handleVerifyPeerCheckIn}
                onRejectPeer={handleRejectPeerCheckIn}
                actionsDisabled={!isDrillLive}
                markingStudentUid={markingStudentUid}
                emptyMessage="No students assigned to your sections for this drill yet."
              />
            )}

            <HeadcountMissingTable
              isDeadlinePassed={isDeadlinePassed}
              deadlineMs={deadlineMs}
              missingRows={missingRows}
              onAlertNearest={(row) => headcountService?.alertNearest(row)}
            />
          </>
        )}
      </PageStack>
    </AppShell>
  );
}

export default HeadcountBoard;
