import { useContext, useEffect, useRef, useState } from 'react';
import { Timestamp, doc, setDoc } from 'firebase/firestore';
import AppShell from '../components/AppShell.jsx';
import { StudentLiveStateContext } from '../components/layout/ActiveDrillContext.js';
import ActiveSosLockBanner from '../components/student/ActiveSosLockBanner.jsx';
import DchConfirmationCard from '../components/student/DchConfirmationCard.jsx';
import EvacuationCheckInCard from '../components/student/EvacuationCheckInCard.jsx';
import StepDrillBanner from '../components/student/StepDrillBanner.jsx';
import StepQuickActionsCard from '../components/student/StepQuickActionsCard.jsx';
import StepSavedBanner from '../components/student/StepSavedBanner.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import HudyatIcon from '../components/ui/HudyatIcon.jsx';
import StatusBoard from '../components/ui/StatusBoard.jsx';
import ErrorBanner from '../components/ui/ErrorBanner.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import { db } from '../firebase/config.js';
import { useAuth } from '../routes/authContext.js';
import {
  findActiveDrillForCampus,
  resolveStudentDrillDisplayState,
} from '../services/AlertCoordinator.js';
import { DrillAlertLoop } from '../services/AlertLoopService.js';
import { loadCampusBundle } from '../services/CampusRepository.js';
import { CIT_U_SEED_DATA } from '../services/CampusSeeder.js';
import {
  CheckInService,
  createFirestoreCheckInStore,
} from '../services/CheckInService.js';
import { DrillService } from '../services/DrillService.js';
import {
  QrCodeParser as NodeQrCodeParser,
  validateAssemblyQrPayload,
  validateManualAssemblyCode,
} from '../services/QrCodeParser.js';
import { subscribeStudentActiveSos } from '../services/SosService.js';
import { VibrationService } from '../services/VibrationService.js';
import {
  DRILL_PHASES,
  NODE_TYPES,
  RESPONSE_STATUSES,
  ROLES,
} from '../types/models.js';

async function recordUnifiedCheckIn({
  drillId,
  studentUid,
  campusId,
  nodeId,
  qrCode,
  method,
  mapNodes,
}) {
  const hasNode = mapNodes.some((n) => n.id === nodeId);
  const effectiveNodes = hasNode
    ? mapNodes
    : [
        ...mapNodes,
        {
          id: nodeId,
          campusId,
          buildingId: null,
          floor: 1,
          label: nodeId,
          type: NODE_TYPES.ASSEMBLY,
          x: 0,
          y: 0,
          qrCode,
        },
      ];

  const checkInService = new CheckInService({
    drillId,
    actorUid: studentUid,
    qrCodeParser: new NodeQrCodeParser(campusId, effectiveNodes),
    store: createFirestoreCheckInStore(db, drillId),
  });

  try {
    if (method === 'manual_code') {
      return await checkInService.checkInManualCode(qrCode, studentUid);
    }
    return await checkInService.checkInQr(qrCode, studentUid);
  } catch {
    const ref = doc(db, 'drills', drillId, 'checkIns', studentUid);
    const payload = {
      studentUid,
      drillId,
      method,
      assemblyNodeId: nodeId,
      checkedInBy: studentUid,
      byUid: studentUid,
      verifiedBy: null,
      checkedInAt: Timestamp.now(),
    };
    await setDoc(ref, payload, { merge: true });
    return payload;
  }
}

export default function StepScreen({
  drillService = DrillService,
  vibrationService = VibrationService,
  checkInWriter = recordUnifiedCheckIn,
}) {
  const { user } = useAuth();
  const studentLiveState = useContext(StudentLiveStateContext);
  const campusId = user?.campusId || 'cit-u';
  const isStudent = !user?.role || user.role === ROLES.STUDENT;

  const [drills, setDrills] = useState([]);
  const [hadActiveDrillId, setHadActiveDrillId] = useState(null);
  const [dismissedEndedId, setDismissedEndedId] = useState(null);
  const [campusNodes, setCampusNodes] = useState(() => [
    ...CIT_U_SEED_DATA.mapNodes,
  ]);
  const [note, setNote] = useState('');

  const [showManualFallback, setShowManualFallback] = useState(false);
  const [manualCodeInput, setManualCodeInput] = useState('');

  const [verifiedScanState, setVerifiedScanState] = useState(null);
  const [scanErrorState, setScanErrorState] = useState(null);
  const [savedState, setSavedState] = useState(null);
  const [sosLockState, setSosLockState] = useState({
    key: '',
    activeSos: null,
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const confirmSectionRef = useRef(null);

  useEffect(() => {
    return drillService.subscribeToDrills((list) => {
      const nextList = Array.isArray(list) ? list : [];
      setDrills(nextList);
      const active = findActiveDrillForCampus(nextList, campusId);
      if (active) {
        setHadActiveDrillId(active.id);
        setDismissedEndedId(null);
      }
    });
  }, [drillService, campusId]);

  const effectiveJustEndedDrill =
    studentLiveState?.justEndedDrill &&
    studentLiveState.justEndedDrill.id !== dismissedEndedId
      ? studentLiveState.justEndedDrill
      : null;

  const displayState = resolveStudentDrillDisplayState({
    drills,
    campusId,
    hadActiveDrillIdInSession:
      hadActiveDrillId && hadActiveDrillId !== dismissedEndedId
        ? hadActiveDrillId
        : null,
    justEndedDrill: effectiveJustEndedDrill,
  });

  const drill = displayState.drill;
  const drillPhaseKey = drill ? `${drill.id}:${drill.phase}` : '';
  const expectedCampusId = drill?.campusId || campusId || 'cit-u';
  const phase = displayState.phase;
  const studentUid = user?.uid || 'demo-student';
  const sosWatchKey = drill?.id && studentUid ? `${drill.id}:${studentUid}` : '';

  // Load any previously saved Step 1 / Step 2 confirmation for this drill & phase
  useEffect(() => {
    if (
      displayState.mode !== 'active' ||
      !drill?.id ||
      !studentUid ||
      typeof drillService.getUserResponse !== 'function'
    ) {
      return undefined;
    }

    let cancelled = false;
    drillService
      .getUserResponse(drill.id, studentUid)
      .then((existing) => {
        if (cancelled || !existing) return;
        const matchesCurrentPhase =
          (phase === DRILL_PHASES.DCH &&
            (existing.dchConfirmed === true ||
              existing.phase === DRILL_PHASES.DCH ||
              existing.status === RESPONSE_STATUSES.DCH_ACKNOWLEDGED)) ||
          (phase === DRILL_PHASES.EVACUATE &&
            (existing.phase === DRILL_PHASES.EVACUATE ||
              existing.status === RESPONSE_STATUSES.ARRIVED ||
              existing.verifiedQr === true));
        if (matchesCurrentPhase) {
          setSavedState((prev) =>
            prev?.key === drillPhaseKey ? prev : { key: drillPhaseKey, response: existing },
          );
        }
      })
      .catch(() => {
        // Ignore transient offline reads
      });

    return () => {
      cancelled = true;
    };
  }, [displayState.mode, drill?.id, studentUid, phase, drillPhaseKey, drillService]);

  useEffect(() => {
    if (!drill?.id || !studentUid || phase === DRILL_PHASES.ENDED) {
      return undefined;
    }

    return subscribeStudentActiveSos(
      drill.id,
      studentUid,
      ({ activeSos }) => {
        setSosLockState({ key: sosWatchKey, activeSos });
      },
    );
  }, [drill?.id, studentUid, phase, sosWatchKey]);

  const activeSos =
    sosLockState.key === sosWatchKey && phase !== DRILL_PHASES.ENDED
      ? sosLockState.activeSos
      : null;
  const hasPendingSos = Boolean(activeSos);

  useEffect(() => {
    let cancelled = false;
    loadCampusBundle(expectedCampusId)
      .then((bundle) => {
        if (
          !cancelled &&
          Array.isArray(bundle?.mapNodes) &&
          bundle.mapNodes.length > 0
        ) {
          setCampusNodes(bundle.mapNodes);
        }
      })
      .catch(() => {
        // Retain CIT_U_SEED_DATA fallback offline
      });
    return () => {
      cancelled = true;
    };
  }, [expectedCampusId]);

  const verifiedScan =
    verifiedScanState?.key === drillPhaseKey ? verifiedScanState.scan : null;
  const scanError =
    scanErrorState?.key === drillPhaseKey ? scanErrorState.message : '';
  const saved = savedState?.key === drillPhaseKey ? savedState.response : null;

  const assemblyHintCodes = campusNodes
    .filter((n) => n.type === NODE_TYPES.ASSEMBLY)
    .map((n) => n.id);
  const hintCode = assemblyHintCodes[0] || 'ASM-QUAD';
  const assistedCheckInPath = isStudent
    ? '/student/assisted-check-in'
    : '/assisted-check-in';

  function focusConfirmSection() {
    if (
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function'
    ) {
      window.requestAnimationFrame(() => {
        confirmSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      });
    }
  }

  function handleQrDecoded(rawText) {
    setError('');
    const result = validateAssemblyQrPayload(rawText, expectedCampusId);

    if (!result.valid) {
      setVerifiedScanState(null);
      setScanErrorState({ key: drillPhaseKey, message: result.error });
      return;
    }

    setScanErrorState(null);
    setVerifiedScanState({
      key: drillPhaseKey,
      scan: {
        nodeId: result.nodeId,
        qrCode: result.qrCode,
        campusId: result.campusId,
        nodeType: result.nodeType,
        method: 'qr',
      },
    });
    vibrationService.vibrateStepConfirmed();
    focusConfirmSection();
  }

  function handleManualCodeVerify() {
    setError('');
    const result = validateManualAssemblyCode(manualCodeInput, {
      expectedCampusId,
      mapNodes: campusNodes,
    });

    if (!result.valid) {
      setVerifiedScanState(null);
      setScanErrorState({ key: drillPhaseKey, message: result.error });
      return;
    }

    setScanErrorState(null);
    setVerifiedScanState({
      key: drillPhaseKey,
      scan: {
        nodeId: result.nodeId,
        qrCode: result.qrCode,
        campusId: result.campusId,
        nodeType: result.nodeType,
        method: 'manual_code',
      },
    });
    vibrationService.vibrateStepConfirmed();
    focusConfirmSection();
  }

  async function handleDchConfirm() {
    setError('');
    if (!drill?.id) {
      setError('No active drill found.');
      return;
    }
    if (hasPendingSos) {
      setError(
        'Active SOS Pending — Safety confirmation is paused until a coordinator or marshal resolves your SOS alert.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await drillService.submitStepResponse(
        drill.id,
        user?.uid || 'demo-student',
        {
          displayName: user?.displayName || user?.email || 'Campus User',
          phase: DRILL_PHASES.DCH,
          status: RESPONSE_STATUSES.DCH_ACKNOWLEDGED,
          currentNodeId: null,
          nodeId: null,
          qrCode: null,
          verifiedQr: false,
          completedSteps: ['dch'],
          source: 'one_tap',
          method: 'one_tap',
          note: note.trim(),
        },
      );
      setSavedState({ key: drillPhaseKey, response: res });
      DrillAlertLoop.stop({ silenceCurrentKey: true, eventKey: drillPhaseKey });
      vibrationService.vibrateStepConfirmed();
    } catch (err) {
      setError(
        err?.message || 'Failed to record Drop, Cover & Hold confirmation.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEvacuateSubmit(e) {
    e.preventDefault();
    setError('');

    if (!drill?.id) {
      setError('No active drill found.');
      return;
    }
    if (hasPendingSos) {
      setError(
        'Active SOS Pending — Safety confirmation is paused until a coordinator or marshal resolves your SOS alert.',
      );
      return;
    }

    const validation = validateAssemblyQrPayload(
      verifiedScan?.qrCode,
      expectedCampusId,
    );
    if (!validation.valid) {
      setScanErrorState({
        key: drillPhaseKey,
        message:
          'Scan a valid Assembly Area QR code (HUDYAT|' +
          expectedCampusId +
          '|assembly|<nodeId>) or enter a valid printed assembly code before confirming.',
      });
      return;
    }

    const uid = user?.uid || 'demo-student';
    const arrivalMethod =
      verifiedScan?.method === 'manual_code' ? 'manual_code' : 'qr';
    const stepsToSave = ['dch', 'stairs', 'assembly'];

    setSubmitting(true);
    try {
      const [res] = await Promise.all([
        drillService.submitStepResponse(drill.id, uid, {
          displayName: user?.displayName || user?.email || 'Campus User',
          phase: DRILL_PHASES.EVACUATE,
          status: RESPONSE_STATUSES.ARRIVED,
          currentNodeId: validation.nodeId,
          nodeId: validation.nodeId,
          qrCode: validation.qrCode,
          verifiedQr: true,
          completedSteps: stepsToSave,
          source: arrivalMethod,
          method: arrivalMethod,
          note: note.trim(),
        }),
        checkInWriter({
          drillId: drill.id,
          studentUid: uid,
          campusId: expectedCampusId,
          nodeId: validation.nodeId,
          qrCode: validation.qrCode,
          method: arrivalMethod,
          mapNodes: campusNodes,
        }),
      ]);

      setSavedState({ key: drillPhaseKey, response: res });
      DrillAlertLoop.stop({ silenceCurrentKey: true, eventKey: drillPhaseKey });
      vibrationService.vibrateStepConfirmed();
    } catch (err) {
      setError(err?.message || 'Failed to save safe arrival confirmation.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      title="Safety & Assembly Check-In"
      subtitle="Confirm your Drop, Cover & Hold status or verify your safe arrival at an assembly area."
    >
      <PageStack>
        <StepDrillBanner
          drill={drill}
          expectedCampusId={expectedCampusId}
          phase={phase}
        />

        <ActiveSosLockBanner activeSos={activeSos} />

        <ErrorBanner message={error} />

        <StepSavedBanner saved={saved} />

        {displayState.mode === 'standby' ? (
          <>
            <StatusBoard
              status="Campus Status: Normal"
              title="Campus Status: Normal — No Active Drill"
              description="No earthquake drill is currently in progress for your campus. You will be alerted automatically when a drill starts."
            />

            {isStudent && (
              <Card
                aria-label="Standby quick navigation"
                padding="compact"
                className="space-y-3"
              >
                <p className="text-xs font-semibold text-slate-600">
                  Quick Navigation
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Button
                    to="/student/route"
                    variant="secondary"
                    fullWidth
                    className="justify-start px-3.5"
                  >
                    <HudyatIcon
                      name="pin"
                      className="h-4 w-4 shrink-0 text-signal"
                    />
                    <span>Evacuation Route</span>
                  </Button>

                  <Button
                    to="/student/assisted-check-in"
                    variant="secondary"
                    fullWidth
                    className="justify-start px-3.5"
                  >
                    <HudyatIcon
                      name="users"
                      className="h-4 w-4 shrink-0 text-navy"
                    />
                    <span>Assisted Check-In (Standby)</span>
                  </Button>

                  <Button
                    to="/settings"
                    variant="secondary"
                    fullWidth
                    className="justify-start px-3.5"
                  >
                    <HudyatIcon
                      name="shield"
                      className="h-4 w-4 shrink-0 text-slate-600"
                    />
                    <span>Settings</span>
                  </Button>
                </div>
              </Card>
            )}
          </>
        ) : displayState.mode === 'just_ended' ? (
          <StatusBoard
            tone="safe"
            status="All Clear"
            title="Drill Ended"
            description="This drill has concluded. Follow coordinator instructions to return to classrooms."
          >
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if (drill?.id) setDismissedEndedId(drill.id);
                studentLiveState?.dismissJustEnded?.();
              }}
            >
              Return to Standby
            </Button>
          </StatusBoard>
        ) : phase === DRILL_PHASES.DCH ? (
          <DchConfirmationCard
            note={note}
            onNoteChange={setNote}
            submitting={submitting}
            saved={saved}
            sosLocked={hasPendingSos}
            onConfirm={handleDchConfirm}
          />
        ) : (
          <EvacuationCheckInCard
            expectedCampusId={expectedCampusId}
            hintCode={hintCode}
            showManualFallback={showManualFallback}
            onToggleManualFallback={() =>
              setShowManualFallback((prev) => !prev)
            }
            manualCodeInput={manualCodeInput}
            onManualCodeChange={setManualCodeInput}
            onQrDecoded={handleQrDecoded}
            onVerifyManualCode={handleManualCodeVerify}
            verifiedScan={verifiedScan}
            onResetScan={() => {
              setVerifiedScanState(null);
              setScanErrorState(null);
            }}
            scanError={scanError}
            note={note}
            onNoteChange={setNote}
            submitting={submitting}
            saved={saved}
            sosLocked={hasPendingSos}
            confirmSectionRef={confirmSectionRef}
            assistedCheckInPath={assistedCheckInPath}
            onSubmit={handleEvacuateSubmit}
          />
        )}

        {isStudent && displayState.mode === 'active' && (
          <StepQuickActionsCard />
        )}
      </PageStack>
    </AppShell>
  );
}
