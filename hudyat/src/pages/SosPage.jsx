import { useEffect, useMemo, useState } from 'react';
import AppShell from '../components/AppShell.jsx';
import SosSheet from '../components/SosSheet.jsx';
import ActiveSosLockBanner from '../components/student/ActiveSosLockBanner.jsx';
import SosHeaderActions from '../components/student/SosHeaderActions.jsx';
import SosLiveContextCard from '../components/student/SosLiveContextCard.jsx';
import StatusBoard from '../components/ui/StatusBoard.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import StatusBanner from '../components/ui/StatusBanner.jsx';
import { usePreferences } from '../context/preferencesStore.js';
import { useHudyatSession } from '../routes/useHudyatSession.js';
import { getMapNodes } from '../services/CampusRepository.js';
import { DrillService } from '../services/DrillService.js';
import { subscribeActiveHeadcountDrill } from '../services/HeadcountService.js';
import {
  buildSosZoneOptions,
  resolveSosDrillSelection,
  subscribeStudentActiveSos,
} from '../services/SosService.js';

const DEMO_DRILL_ID = 'demo-drill-2026-12-03';
const DEMO_STUDENT_UID = 'stu-ben-lim';

export function SosPage({ drillService = DrillService } = {}) {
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

  const [queryDrillId] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('drillId') ?? '';
    }
    return '';
  });
  const [manualDrillId, setManualDrillId] = useState('');
  const [manualStudentUid, setManualStudentUid] = useState('');

  const [autoActiveState, setAutoActiveState] = useState({
    campusId: '',
    drill: null,
  });
  const [mapNodesState, setMapNodesState] = useState({
    campusId: '',
    items: [],
  });
  const [sosWatchState, setSosWatchState] = useState({
    key: '',
    activeSos: null,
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

  useEffect(() => {
    if (useDemoMode || !userCampusId) return undefined;
    let cancelled = false;
    getMapNodes(userCampusId)
      .then((nodes) => {
        if (!cancelled) {
          setMapNodesState({
            campusId: userCampusId,
            items: Array.isArray(nodes) ? nodes : [],
          });
        }
      })
      .catch(() => {
        // Keep fallback zones if campus mapNodes fail to load offline
      });
    return () => {
      cancelled = true;
    };
  }, [useDemoMode, userCampusId]);

  const campusMapNodes = useMemo(
    () =>
      !useDemoMode && mapNodesState.campusId === userCampusId
        ? mapNodesState.items
        : [],
    [useDemoMode, mapNodesState, userCampusId],
  );

  const zoneOptions = useMemo(
    () => buildSosZoneOptions(campusMapNodes),
    [campusMapNodes],
  );

  const autoActiveDrill =
    !useDemoMode && autoActiveState.campusId === userCampusId
      ? autoActiveState.drill
      : null;

  const { effectiveDrillId, hasActiveDrill } = useMemo(
    () =>
      resolveSosDrillSelection({
        queryDrillId,
        manualDrillId: showDemoControls && useDemoMode ? manualDrillId : '',
        activeDrill: autoActiveDrill,
        campusActiveDrillId,
        useDemoMode,
        demoDrillId: DEMO_DRILL_ID,
      }),
    [
      queryDrillId,
      manualDrillId,
      showDemoControls,
      useDemoMode,
      autoActiveDrill,
      campusActiveDrillId,
    ],
  );

  const studentUid =
    (showDemoControls && useDemoMode ? manualStudentUid.trim() : '') ||
    authUser?.uid ||
    DEMO_STUDENT_UID;
  const studentName =
    authUser?.displayName ||
    authUser?.email ||
    (studentUid === DEMO_STUDENT_UID ? 'Ben Lim' : undefined);

  const sosWatchKey =
    effectiveDrillId && studentUid
      ? `${useDemoMode ? 'demo' : 'live'}:${effectiveDrillId}:${studentUid}`
      : '';

  useEffect(() => {
    if (!effectiveDrillId || !studentUid) {
      return undefined;
    }
    return subscribeStudentActiveSos(
      effectiveDrillId,
      studentUid,
      ({ activeSos }) => {
        setSosWatchState({ key: sosWatchKey, activeSos });
      },
      { useDemoMode },
    );
  }, [effectiveDrillId, studentUid, useDemoMode, sosWatchKey]);

  const activeSos =
    sosWatchState.key === sosWatchKey ? sosWatchState.activeSos : null;

  const activeDrillSummary = autoActiveDrill
    ? `Linked to active drill: ${autoActiveDrill.title || autoActiveDrill.id} • Phase: ${String(autoActiveDrill.phase || '').toUpperCase()}`
    : queryDrillId.trim()
      ? `Linked to drill: ${queryDrillId.trim()}`
      : '';

  return (
    <AppShell
      title="SOS"
      subtitle="Send a silent emergency alert with your last known campus zone"
      maxWidth="max-w-3xl"
      actions={
        <SosHeaderActions
          useDemoMode={useDemoMode}
          showDemoControls={showDemoControls}
          onToggleMode={() => setDemoOverride(!useDemoMode)}
        />
      }
    >
      <PageStack gap="lg">
        <ActiveSosLockBanner activeSos={activeSos} />

        {showDemoControls && useDemoMode && (
          <SosLiveContextCard
            drillIdValue={manualDrillId || DEMO_DRILL_ID}
            onDrillIdChange={setManualDrillId}
            studentUidValue={manualStudentUid || studentUid}
            onStudentUidChange={setManualStudentUid}
          />
        )}

        {!useDemoMode && activeDrillSummary && (
          <StatusBanner tone="info" message={activeDrillSummary} />
        )}

        {!useDemoMode && !hasActiveDrill ? (
          <StatusBoard
            status="Standby"
            title="No Active Drill"
            description="SOS alerts attach to the active campus drill so coordinators see them on the Headcount Board right away. Nothing is running for your campus at the moment."
          />
        ) : (
          <SosSheet
            drillId={effectiveDrillId}
            studentUid={studentUid}
            studentName={studentName}
            zoneOptions={zoneOptions}
            useDemoMode={useDemoMode}
          />
        )}
      </PageStack>
    </AppShell>
  );
}

export default SosPage;
