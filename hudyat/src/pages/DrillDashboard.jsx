import { useEffect, useMemo, useState } from 'react';
import AppShell from '../components/AppShell.jsx';
import ActiveDrillStatusCard from '../components/coordinator/ActiveDrillStatusCard.jsx';
import DrillControlBar from '../components/coordinator/DrillControlBar.jsx';
import DrillHeaderActions from '../components/coordinator/DrillHeaderActions.jsx';
import DrillMetricsSummary from '../components/coordinator/DrillMetricsSummary.jsx';
import DrillPhaseTracker from '../components/coordinator/DrillPhaseTracker.jsx';
import HeadcountSosAlertList from '../components/teacher/HeadcountSosAlertList.jsx';
import ErrorBanner from '../components/ui/ErrorBanner.jsx';
import PageGrid from '../components/ui/PageGrid.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import { useAuth } from '../routes/authContext.js';
import {
  canViewTotalStudents,
  getMapNodes,
  subscribeCampusStudentCount,
} from '../services/CampusRepository.js';
import {
  DRILL_PHASE_ORDER,
  DrillService,
  buildVerifiedDrillConfirmations,
} from '../services/DrillService.js';
import {
  acknowledgeSos,
  resolveSos,
  subscribeToSosAlerts,
} from '../services/SosService.js';
import {
  DRILL_PHASES,
  DRILL_SCENARIOS,
  ROLES,
} from '../types/models.js';

const PHASE_LABELS = Object.freeze({
  [DRILL_PHASES.DCH]: 'Drop, Cover & Hold',
  [DRILL_PHASES.EVACUATE]: 'Evacuate',
  [DRILL_PHASES.ENDED]: 'Ended',
});

export default function DrillDashboard({
  drillService = DrillService,
  sosStore = null,
}) {
  const { user } = useAuth();
  const [drills, setDrills] = useState([]);
  const [selectedDrillId, setSelectedDrillId] = useState('');
  const [expectedEntries, setExpectedEntries] = useState([]);
  const [responses, setResponses] = useState([]);
  const [checkInsState, setCheckInsState] = useState({
    drillId: '',
    items: [],
  });
  const [sosState, setSosState] = useState({ drillId: '', items: [] });
  const [sosActionError, setSosActionError] = useState('');
  const [mapNodesState, setMapNodesState] = useState({
    campusId: '',
    items: [],
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [campusId, setCampusId] = useState(user?.campusId || 'cit-u');
  const [scenario, setScenario] = useState(DRILL_SCENARIOS.NORMAL);
  const [dchDurationSec, setDchDurationSec] = useState(60);

  useEffect(() => {
    const unsub = drillService.subscribeToDrills((list) => {
      setDrills(list);
      setSelectedDrillId((prev) => prev || list[0]?.id || '');
    });
    return unsub;
  }, [drillService]);

  const activeDrill =
    drills.find((d) => d.id === selectedDrillId) || drills[0] || null;

  useEffect(() => {
    if (!activeDrill?.id) {
      return;
    }
    const drillId = activeDrill.id;
    const unsubExp = drillService.subscribeToExpectedEntries(
      drillId,
      setExpectedEntries,
    );
    const unsubResp = drillService.subscribeToResponses(drillId, setResponses);
    const unsubCheckIns =
      typeof drillService.subscribeToCheckIns === 'function'
        ? drillService.subscribeToCheckIns(drillId, (items) => {
            setCheckInsState({ drillId, items });
          })
        : () => {};
    const unsubSos = subscribeToSosAlerts(
      drillId,
      (alerts) => {
        setSosState({ drillId, items: alerts });
      },
      {
        ...(sosStore ? { store: sosStore } : {}),
        onError: (err) => {
          setSosActionError(err?.message || 'Unable to load live SOS alerts.');
        },
      },
    );
    return () => {
      unsubExp();
      unsubResp();
      unsubCheckIns();
      unsubSos();
    };
  }, [drillService, activeDrill?.id, sosStore]);

  const activeDrillCampusId = activeDrill?.campusId || user?.campusId || 'cit-u';

  useEffect(() => {
    if (!activeDrillCampusId) {
      return undefined;
    }
    let cancelled = false;
    getMapNodes(activeDrillCampusId)
      .then((nodes) => {
        if (!cancelled) {
          setMapNodesState({ campusId: activeDrillCampusId, items: nodes });
        }
      })
      .catch(() => {
        // Ignore transient map node lookup errors; zoneId/zoneLabel still render cleanly.
      });
    return () => {
      cancelled = true;
    };
  }, [activeDrillCampusId]);

  const isCoordinator =
    user?.role === ROLES.COORDINATOR || user?.role === ROLES.ADMIN;
  const showTotalStudents = canViewTotalStudents(user?.role);
  const userCampusId = user?.campusId || 'cit-u';
  const [studentCountState, setStudentCountState] = useState({
    campusId: '',
    count: null,
  });

  useEffect(() => {
    if (!showTotalStudents || !userCampusId) {
      return undefined;
    }
    return subscribeCampusStudentCount(userCampusId, (count) => {
      setStudentCountState({ campusId: userCampusId, count });
    });
  }, [showTotalStudents, userCampusId]);

  const totalStudentsCount =
    showTotalStudents && studentCountState.campusId === userCampusId
      ? studentCountState.count
      : null;

  async function runAction(fn) {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(err?.message || 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStartNewDrill(e) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Drill title is required.');
      return;
    }
    await runAction(async () => {
      const created = await drillService.startDrill({
        title: title.trim(),
        campusId: campusId.trim() || 'cit-u',
        scenario,
        dchDurationSec: Number(dchDurationSec) || 60,
        createdBy: user?.uid || 'coordinator',
      });
      setTitle('');
      setShowCreate(false);
      setSelectedDrillId(created.id);
    });
  }

  const currentIdx = activeDrill
    ? DRILL_PHASE_ORDER.indexOf(activeDrill.phase)
    : -1;
  const nextPhase =
    currentIdx >= 0 && currentIdx < DRILL_PHASE_ORDER.length - 1
      ? DRILL_PHASE_ORDER[currentIdx + 1]
      : null;

  const activeDrillId = activeDrill?.id || '';
  const activeCheckIns = useMemo(
    () =>
      activeDrillId && checkInsState.drillId === activeDrillId
        ? checkInsState.items
        : [],
    [activeDrillId, checkInsState],
  );

  const requiresQrVerification = Boolean(
    activeDrill &&
      (activeDrill.phase === DRILL_PHASES.EVACUATE ||
        activeDrill.phase === DRILL_PHASES.ENDED),
  );
  const countedResponses = useMemo(
    () =>
      buildVerifiedDrillConfirmations({
        checkIns: activeCheckIns,
        responses,
        expectedEntries,
        campusId: activeDrillCampusId,
        requiresQrVerification,
      }),
    [
      activeCheckIns,
      responses,
      expectedEntries,
      activeDrillCampusId,
      requiresQrVerification,
    ],
  );

  const isLive =
    activeDrill?.phase === DRILL_PHASES.DCH ||
    activeDrill?.phase === DRILL_PHASES.EVACUATE;

  const sosAlerts = useMemo(
    () => (activeDrillId && sosState.drillId === activeDrillId ? sosState.items : []),
    [activeDrillId, sosState],
  );
  const incomingSosAlerts = useMemo(
    () => sosAlerts.filter((s) => s.status !== 'resolved'),
    [sosAlerts],
  );
  const resolvedSosCount = sosAlerts.length - incomingSosAlerts.length;

  const sosUsersList = useMemo(() => {
    const byUid = new Map();
    for (const entry of expectedEntries) {
      const uid = entry.studentUid || entry.id;
      if (uid && !byUid.has(uid)) {
        byUid.set(uid, { uid, displayName: entry.displayName || uid });
      }
    }
    for (const resp of responses) {
      const uid = resp.uid || resp.id;
      if (uid && !byUid.has(uid)) {
        byUid.set(uid, { uid, displayName: resp.displayName || uid });
      }
    }
    return Array.from(byUid.values());
  }, [expectedEntries, responses]);

  const activeNodesList = useMemo(
    () =>
      mapNodesState.campusId === activeDrillCampusId ? mapNodesState.items : [],
    [mapNodesState, activeDrillCampusId],
  );

  const actorUid = user?.uid || 'coordinator';

  async function handleAcknowledgeSos(sosId) {
    if (!activeDrill?.id) return;
    setSosActionError('');
    try {
      await acknowledgeSos(
        activeDrill.id,
        sosId,
        actorUid,
        sosStore ? { store: sosStore } : undefined,
      );
    } catch (err) {
      setSosActionError(
        err instanceof Error ? err.message : 'Failed to acknowledge SOS.',
      );
    }
  }

  async function handleResolveSos(sosId) {
    if (!activeDrill?.id) return;
    setSosActionError('');
    try {
      await resolveSos(
        activeDrill.id,
        sosId,
        actorUid,
        sosStore ? { store: sosStore } : undefined,
      );
    } catch (err) {
      setSosActionError(
        err instanceof Error ? err.message : 'Failed to resolve SOS.',
      );
    }
  }

  return (
    <AppShell
      title="Drill Dashboard"
      subtitle="Start, advance, and monitor campus earthquake drills."
      actions={<DrillHeaderActions />}
    >
      <PageStack>
        <ErrorBanner message={error} />

        <DrillControlBar
          drills={drills}
          activeDrill={activeDrill}
          phaseLabels={PHASE_LABELS}
          onSelectDrill={setSelectedDrillId}
          isCoordinator={isCoordinator}
          showCreate={showCreate}
          onToggleCreate={() => setShowCreate((prev) => !prev)}
          nextPhase={nextPhase}
          busy={busy}
          onAdvancePhase={() =>
            runAction(() => drillService.advanceDrillPhase(activeDrill.id))
          }
          onEndDrill={() =>
            runAction(() => drillService.endDrill(activeDrill.id))
          }
          formProps={{
            title,
            onTitleChange: setTitle,
            campusId,
            onCampusIdChange: setCampusId,
            dchDurationSec,
            onDchDurationChange: setDchDurationSec,
            scenario,
            onScenarioChange: setScenario,
            onSubmit: handleStartNewDrill,
          }}
        />

        {activeDrill && (
          <PageStack>
            <ActiveDrillStatusCard
              drill={activeDrill}
              phaseLabel={PHASE_LABELS[activeDrill.phase] || activeDrill.phase}
              isLive={isLive}
              countedResponsesCount={countedResponses.length}
              expectedCount={expectedEntries.length}
              requiresQrVerification={Boolean(requiresQrVerification)}
            />

            <HeadcountSosAlertList
              incomingSosAlerts={incomingSosAlerts}
              resolvedSosCount={resolvedSosCount}
              sosActionError={sosActionError}
              activeUsersList={sosUsersList}
              activeNodesList={activeNodesList}
              activeResponsesList={responses}
              onAcknowledgeSos={handleAcknowledgeSos}
              onResolveSos={handleResolveSos}
            />

            <PageGrid cols={2}>
              <DrillPhaseTracker
                phaseOrder={DRILL_PHASE_ORDER}
                currentIdx={currentIdx}
                phaseLabels={PHASE_LABELS}
              />

              <DrillMetricsSummary
                totalStudentsCount={totalStudentsCount}
                expectedCount={expectedEntries.length}
                countedResponses={countedResponses}
                requiresQrVerification={Boolean(requiresQrVerification)}
              />
            </PageGrid>
          </PageStack>
        )}
      </PageStack>
    </AppShell>
  );
}
