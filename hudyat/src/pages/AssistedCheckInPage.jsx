import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query } from 'firebase/firestore';
import AppShell from '../components/AppShell.jsx';
import AssistedHeaderActions from '../components/teacher/AssistedHeaderActions.jsx';
import AssistedLiveContextCard from '../components/teacher/AssistedLiveContextCard.jsx';
import AssistedRosterTable from '../components/teacher/AssistedRosterTable.jsx';
import AssistedSearchCard from '../components/teacher/AssistedSearchCard.jsx';
import ErrorBanner from '../components/ui/ErrorBanner.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import StatusBanner from '../components/ui/StatusBanner.jsx';
import {
  DEMO_ASSISTED_CAMPUS_ID,
  DEMO_ASSISTED_DRILL_ID,
  DEMO_ASSISTED_PEER_UID,
  DEMO_ASSISTED_TEACHER_UID,
  createDemoRoster,
} from '../data/assistedDemoData.js';
import { usePreferences } from '../context/preferencesStore.js';
import { getHeadcountFirestore } from '../firebase/headcountClient.js';
import { useHudyatSession } from '../routes/useHudyatSession.js';
import {
  CheckInService,
  NO_ACTIVE_DRILL_ERROR,
  createFirestoreCheckInStore,
  createMemoryCheckInStore,
} from '../services/CheckInService.js';
import { DrillService } from '../services/DrillService.js';
import {
  isDrillActive,
  resolveHeadcountDrillSelection,
  subscribeActiveHeadcountDrill,
} from '../services/HeadcountService.js';
import { QrCodeParser } from '../services/QrCodeParser.js';

export function AssistedCheckInPage({ drillService = DrillService } = {}) {
  const {
    authUser,
    activeDrillId: campusActiveDrillId,
    firebaseReady,
  } = useHudyatSession();
  const { showDemoControls } = usePreferences();
  const [demoOverride, setDemoOverride] = useState(null);
  const useDemoMode =
    (showDemoControls ? demoOverride : null) ?? (!firebaseReady || !authUser);

  const [manualCampusId, setManualCampusId] = useState('');
  const [manualDrillId, setManualDrillId] = useState('');
  const [manualTeacherUid, setManualTeacherUid] = useState('');

  const campusId =
    manualCampusId.trim() || authUser?.campusId || DEMO_ASSISTED_CAMPUS_ID;

  const [autoActiveState, setAutoActiveState] = useState({
    campusId: '',
    drill: null,
  });

  useEffect(() => {
    if (useDemoMode) return undefined;
    return subscribeActiveHeadcountDrill({
      campusId,
      drillService,
      onActiveDrill: (drill) => {
        setAutoActiveState({ campusId, drill });
      },
    });
  }, [useDemoMode, campusId, drillService]);

  const autoActiveDrill =
    !useDemoMode && autoActiveState.campusId === campusId
      ? autoActiveState.drill
      : null;

  const { effectiveDrillId: resolvedLiveDrillId } = useMemo(
    () =>
      resolveHeadcountDrillSelection({
        manualDrillId: showDemoControls ? manualDrillId : '',
        activeDrill: autoActiveDrill,
        campusActiveDrillId,
      }),
    [showDemoControls, manualDrillId, autoActiveDrill, campusActiveDrillId],
  );

  const liveDrillId =
    resolvedLiveDrillId && resolvedLiveDrillId !== 'active-drill'
      ? resolvedLiveDrillId
      : '';

  const teacherUid =
    manualTeacherUid.trim() || authUser?.uid || DEMO_ASSISTED_TEACHER_UID;
  const peerActorUid = authUser?.uid || DEMO_ASSISTED_PEER_UID;
  const canVerifyOrMarkPresent =
    useDemoMode || !authUser || authUser.role !== 'student';

  const [searchQuery, setSearchQuery] = useState('');
  const [searchPage, setSearchPage] = useState(1);
  const [actionError, setActionError] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);

  const handleSearchChange = (nextValue) => {
    setSearchQuery(nextValue);
    setSearchPage(1);
  };

  const [liveUsers, setLiveUsers] = useState([]);
  const [liveNodes, setLiveNodes] = useState([]);
  const [liveDrillDocState, setLiveDrillDocState] = useState({
    drillId: '',
    loaded: false,
    drill: null,
  });
  const [liveCheckInsState, setLiveCheckInsState] = useState({
    drillId: '',
    items: [],
  });

  const initialDemo = useMemo(() => createDemoRoster(), []);
  const [demoCheckIns, setDemoCheckIns] = useState(initialDemo.initialCheckIns);
  const demoStore = useMemo(
    () =>
      createMemoryCheckInStore(initialDemo.initialCheckIns, {
        onChange: (all) => setDemoCheckIns(all),
      }),
    [initialDemo.initialCheckIns],
  );

  useEffect(() => {
    if (useDemoMode) return undefined;
    const db = getHeadcountFirestore();
    if (!db) return undefined;

    const unsubs = [
      onSnapshot(
        query(collection(db, 'users')),
        (snap) => {
          setLiveUsers(snap.docs.map((d) => ({ ...d.data(), uid: d.id })));
        },
        (err) => setActionError(err.message),
      ),
      onSnapshot(
        query(collection(db, 'campuses', campusId, 'mapNodes')),
        (snap) => {
          setLiveNodes(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
        },
      ),
    ];

    if (liveDrillId) {
      unsubs.push(
        onSnapshot(
          doc(db, 'drills', liveDrillId),
          (snap) => {
            setLiveDrillDocState({
              drillId: liveDrillId,
              loaded: true,
              drill: snap.exists() ? { ...snap.data(), id: snap.id } : null,
            });
          },
          (err) => setActionError(err.message),
        ),
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'drills', liveDrillId, 'checkIns')),
          (snap) => {
            setLiveCheckInsState({
              drillId: liveDrillId,
              items: snap.docs.map((d) => ({ ...d.data(), studentUid: d.id })),
            });
          },
          (err) => setActionError(err.message),
        ),
      );
    }

    return () => {
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [useDemoMode, campusId, liveDrillId]);

  const activeCampusId = useDemoMode ? DEMO_ASSISTED_CAMPUS_ID : campusId;
  const activeDrillId = useDemoMode ? DEMO_ASSISTED_DRILL_ID : liveDrillId;
  const activeUsers = useDemoMode ? initialDemo.users : liveUsers;
  const activeNodes = useDemoMode ? initialDemo.mapNodes : liveNodes;
  const liveCheckIns = useMemo(
    () =>
      liveDrillId && liveCheckInsState.drillId === liveDrillId
        ? liveCheckInsState.items
        : [],
    [liveDrillId, liveCheckInsState],
  );
  const activeCheckIns = useDemoMode ? demoCheckIns : liveCheckIns;

  const liveDrillDoc =
    !useDemoMode &&
    liveDrillId &&
    liveDrillDocState.loaded &&
    liveDrillDocState.drillId === liveDrillId
      ? liveDrillDocState.drill
      : null;

  const activeDrillMeta = useMemo(() => {
    if (useDemoMode) {
      return { id: DEMO_ASSISTED_DRILL_ID, phase: 'evacuate' };
    }
    if (!liveDrillId) return null;
    if (liveDrillDocState.loaded && liveDrillDocState.drillId === liveDrillId) {
      return liveDrillDoc;
    }
    if (autoActiveDrill?.id === liveDrillId) {
      return autoActiveDrill;
    }
    return { id: liveDrillId };
  }, [
    useDemoMode,
    liveDrillId,
    liveDrillDocState.loaded,
    liveDrillDocState.drillId,
    liveDrillDoc,
    autoActiveDrill,
  ]);

  const hasActiveDrill = useDemoMode || isDrillActive(activeDrillMeta);

  const defaultAssemblyNodeId = useMemo(
    () => activeNodes.find((n) => n.type === 'assembly')?.id ?? 'ASM-QUAD',
    [activeNodes],
  );

  const checkInByStudent = useMemo(() => {
    const map = new Map();
    for (const c of activeCheckIns) {
      map.set(c.studentUid, c);
    }
    return map;
  }, [activeCheckIns]);

  const createServiceForActor = useCallback(
    (actorUid) => {
      const db = useDemoMode ? null : getHeadcountFirestore();
      const store =
        !useDemoMode && db && activeDrillId
          ? createFirestoreCheckInStore(db, activeDrillId)
          : demoStore;
      return new CheckInService({
        drillId: activeDrillId,
        drill: activeDrillMeta,
        actorUid,
        defaultAssemblyNodeId,
        qrCodeParser: new QrCodeParser(activeCampusId, activeNodes),
        store,
        onDuplicate: () => {
          setActionNotice(
            'Student already has a check-in recorded; original timestamp kept.',
          );
        },
      });
    },
    [
      useDemoMode,
      activeDrillId,
      activeDrillMeta,
      activeCampusId,
      activeNodes,
      defaultAssemblyNodeId,
      demoStore,
    ],
  );

  const teacherService = useMemo(
    () => createServiceForActor(teacherUid),
    [createServiceForActor, teacherUid],
  );

  const peerService = useMemo(
    () => createServiceForActor(peerActorUid),
    [createServiceForActor, peerActorUid],
  );

  const students = useMemo(
    () => activeUsers.filter((u) => u.role === 'student' && u.active !== false),
    [activeUsers],
  );

  const trimmedSearchQuery = searchQuery.trim();
  const hasSearchQuery = trimmedSearchQuery.length > 0;

  const filteredStudents = useMemo(() => {
    if (!hasSearchQuery) return [];
    const q = trimmedSearchQuery.toLowerCase();
    return students.filter((s) => {
      const name = String(s.displayName ?? '').toLowerCase();
      const num = String(s.studentNumber ?? s.studentNo ?? '').toLowerCase();
      return name.includes(q) || num.includes(q);
    });
  }, [students, hasSearchQuery, trimmedSearchQuery]);

  const handleMarkPresent = async (student) => {
    setActionError(null);
    setActionNotice(null);
    if (!hasActiveDrill) {
      setActionError(NO_ACTIVE_DRILL_ERROR);
      return;
    }
    try {
      await teacherService.markPresent(student.uid);
      setActionNotice(`${student.displayName} marked present (Teacher).`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to mark present.',
      );
    }
  };

  const handleConfirmPeer = async (student) => {
    setActionError(null);
    setActionNotice(null);
    if (!hasActiveDrill) {
      setActionError(NO_ACTIVE_DRILL_ERROR);
      return;
    }
    try {
      await teacherService.verify(student.uid);
      setActionNotice(`Verified peer check-in for ${student.displayName}.`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to verify peer check-in.',
      );
    }
  };

  const handleRejectPeer = async (student) => {
    setActionError(null);
    setActionNotice(null);
    if (!hasActiveDrill) {
      setActionError(NO_ACTIVE_DRILL_ERROR);
      return;
    }
    try {
      await teacherService.rejectPeerCheckIn(student.uid);
      setActionNotice(
        `Rejected peer check-in for ${student.displayName}; returned to Unaccounted.`,
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to reject peer check-in.',
      );
    }
  };

  const handleSubmitPeerCheckIn = async (student) => {
    setActionError(null);
    setActionNotice(null);
    if (!hasActiveDrill) {
      setActionError(NO_ACTIVE_DRILL_ERROR);
      return;
    }
    try {
      await peerService.peerCheckIn(student.uid);
      setActionNotice(
        `Peer check-in submitted for ${student.displayName} (Pending teacher verification).`,
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to submit peer check-in.',
      );
    }
  };

  return (
    <AppShell
      title="Assisted Check-In"
      subtitle="Mark students without phones present or verify peer check-ins"
      actions={
        <AssistedHeaderActions
          useDemoMode={useDemoMode}
          showDemoControls={showDemoControls}
          onToggleMode={() => {
            setActionError(null);
            setActionNotice(null);
            setDemoOverride(!useDemoMode);
          }}
        />
      }
    >
      <PageStack gap="lg">
        {!useDemoMode && showDemoControls && (
          <AssistedLiveContextCard
            campusIdValue={
              manualCampusId || authUser?.campusId || DEMO_ASSISTED_CAMPUS_ID
            }
            onCampusIdChange={setManualCampusId}
            drillIdValue={manualDrillId || liveDrillId || ''}
            onDrillIdChange={setManualDrillId}
            actorUidValue={
              manualTeacherUid || authUser?.uid || DEMO_ASSISTED_TEACHER_UID
            }
            onActorUidChange={setManualTeacherUid}
          />
        )}

        {!hasActiveDrill && (
          <StatusBanner tone="warning" message={NO_ACTIVE_DRILL_ERROR} />
        )}

        <AssistedSearchCard value={searchQuery} onChange={handleSearchChange} />

        <StatusBanner tone="success" message={actionNotice} />

        <ErrorBanner message={actionError} />

        <AssistedRosterTable
          students={filteredStudents}
          hasSearchQuery={hasSearchQuery}
          page={searchPage}
          onPageChange={setSearchPage}
          checkInByStudent={checkInByStudent}
          canVerifyOrMarkPresent={canVerifyOrMarkPresent}
          actionsDisabled={!hasActiveDrill}
          onMarkPresent={handleMarkPresent}
          onSubmitPeerCheckIn={handleSubmitPeerCheckIn}
          onConfirmPeer={handleConfirmPeer}
          onRejectPeer={handleRejectPeer}
        />
      </PageStack>
    </AppShell>
  );
}

export default AssistedCheckInPage;
