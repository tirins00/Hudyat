import { useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import { StudentLiveStateContext } from '../components/layout/ActiveDrillContext.js';
import AlertActionGrid from '../components/student/AlertActionGrid.jsx';
import AlertPhaseCard from '../components/student/AlertPhaseCard.jsx';
import Button from '../components/ui/Button.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import StatusBoard from '../components/ui/StatusBoard.jsx';
import { useAuth } from '../routes/authContext.js';
import {
  claimPhaseAlertTrigger,
  findActiveDrillForCampus,
  getDrillPhaseEventKey,
  isActiveDrillPhase,
  resolveStudentDrillDisplayState,
} from '../services/AlertCoordinator.js';
import { DrillAlertLoop } from '../services/AlertLoopService.js';
import { DrillService } from '../services/DrillService.js';
import { SoundService } from '../services/SoundService.js';
import { VibrationService } from '../services/VibrationService.js';
import { DRILL_PHASES, ROLES } from '../types/models.js';

const PHASE_ALERT_COPY = Object.freeze({
  [DRILL_PHASES.DCH]: {
    badge: 'DROP • COVER • HOLD',
    badgeStatus: 'dch',
    cardTone: 'warning',
    icon: 'shield',
    title: 'DROP. COVER. HOLD.',
    instructions:
      'Drop to the floor, take cover under a sturdy desk or table, and hold on until the shaking stops.',
    steps: [
      'Drop to your hands and knees immediately.',
      'Cover your head and neck under a sturdy desk or table.',
      'Hold on and stay put until the Evacuate signal sounds.',
    ],
    primaryCtaLabel: 'Confirm I Am Taking Cover',
    primaryTarget: 'step',
    floodClass: 'bg-[#F59E0B] text-[#111827]',
  },
  [DRILL_PHASES.EVACUATE]: {
    badge: 'EVACUATE • NO ELEVATORS',
    badgeStatus: 'evacuate',
    cardTone: 'evacuate',
    icon: 'running',
    title: 'EVACUATE NOW.',
    instructions:
      'Proceed calmly to your designated assembly area using stairwells only. Do not use elevators.',
    steps: [
      'Leave belongings behind and move calmly toward the nearest exit.',
      'Use stairwells only — never use elevators.',
      'Go to your Assembly Area and scan the posted QR code.',
    ],
    primaryCtaLabel: 'Open Assembly QR Check-In',
    primaryTarget: 'step',
    floodClass: 'bg-[#C2410C] text-white',
  },
  [DRILL_PHASES.ENDED]: {
    badge: 'ALL CLEAR',
    badgeStatus: 'safe',
    cardTone: 'success',
    icon: 'check-circle',
    title: 'ALL CLEAR.',
    instructions:
      'The drill has concluded. Follow coordinator instructions to return to rooms.',
    steps: [
      'Wait for your teacher or marshal to release your section.',
      'Return to classrooms calmly along normal walkways.',
      'Report any injuries or hazards to campus safety staff.',
    ],
    primaryCtaLabel: 'Return to Drill & Check-In',
    primaryTarget: 'step',
    floodClass: 'bg-[#15803D] text-white',
  },
});

export default function AlertScreen({
  drillService = DrillService,
  vibrationService = VibrationService,
  soundService = SoundService,
  alertLoop = DrillAlertLoop,
}) {
  const { user } = useAuth();
  const studentLiveState = useContext(StudentLiveStateContext);
  const navigate = useNavigate();
  const campusId = user?.campusId || 'cit-u';
  const isStudent = !user?.role || user.role === ROLES.STUDENT;

  const [drills, setDrills] = useState([]);
  const [hadActiveDrillId, setHadActiveDrillId] = useState(null);
  const [alertLoopState, setAlertLoopState] = useState(() =>
    alertLoop.getState(),
  );
  const [soundMuted, setSoundMuted] = useState(() => soundService.isMuted());

  const vibrationSupported = vibrationService.isSupported();
  const audioSupported = soundService.isSupported();
  const lastHandledKeyRef = useRef(null);

  useEffect(() => {
    return drillService.subscribeToDrills((list) => {
      const nextList = Array.isArray(list) ? list : [];
      setDrills(nextList);
      const active = findActiveDrillForCampus(nextList, campusId);
      if (active) {
        setHadActiveDrillId(active.id);
      }
    });
  }, [drillService, campusId]);

  const displayState = resolveStudentDrillDisplayState({
    drills,
    campusId,
    hadActiveDrillIdInSession: hadActiveDrillId,
    justEndedDrill: studentLiveState?.justEndedDrill || null,
  });
  const drill = displayState.drill;

  useEffect(() => {
    return soundService.subscribeMute((muted) => {
      setSoundMuted(muted);
    });
  }, [soundService]);

  useEffect(() => {
    return alertLoop.subscribe((nextState) => {
      setAlertLoopState(nextState);
    });
  }, [alertLoop]);

  const phase = displayState.phase || DRILL_PHASES.DCH;
  const isStandby = displayState.mode === 'standby';
  const isLive = !isStandby && isActiveDrillPhase(phase);
  const copy = PHASE_ALERT_COPY[phase] || PHASE_ALERT_COPY[DRILL_PHASES.DCH];
  const alertActive = alertLoopState.active;

  useEffect(() => {
    if (!drill?.id) {
      return;
    }

    if (!isLive) {
      if (alertLoop.isActive()) {
        alertLoop.stop({ silenceCurrentKey: false });
      }
      return;
    }

    const eventKey = getDrillPhaseEventKey(drill);
    if (!eventKey || lastHandledKeyRef.current === eventKey) {
      return;
    }
    lastHandledKeyRef.current = eventKey;

    claimPhaseAlertTrigger(eventKey);
    if (typeof alertLoop.updatePhase === 'function') {
      alertLoop.updatePhase({ phase, eventKey, reAlertIfSilenced: true });
    } else {
      alertLoop.start({ phase, eventKey });
    }
  }, [drill, phase, isLive, alertLoop]);

  function handleEnableAudio() {
    soundService.unlockAudio();
    if (typeof alertLoop.unlockAudio === 'function') {
      alertLoop.unlockAudio();
    } else if (isLive && alertLoop.isActive()) {
      void soundService.playAlertPulse(phase);
    }
  }

  function handleToggleSoundMute() {
    soundService.unlockAudio();
    const nextMuted = soundService.toggleMuted();
    setSoundMuted(nextMuted);
    if (!nextMuted && isLive && alertLoop.isActive()) {
      if (typeof alertLoop.unlockAudio === 'function') {
        alertLoop.unlockAudio();
      } else {
        void soundService.playAlertPulse(phase);
      }
    }
  }

  function handleStopOrReplayAlert() {
    soundService.unlockAudio();
    if (alertActive) {
      alertLoop.stop({ silenceCurrentKey: true });
      return;
    }

    const eventKey = drill ? getDrillPhaseEventKey(drill) : `manual:${phase}`;
    if (isLive) {
      alertLoop.start({ phase, eventKey, force: true });
    } else {
      if (vibrationSupported) {
        vibrationService.vibratePhase(phase);
      }
      if (!soundService.isMuted()) {
        void soundService.playPhaseAlertSound(phase);
      }
    }
  }

  const stepPath = isStudent ? '/student/step' : '/steps';
  const routePath = isStudent
    ? '/student/route'
    : `/${user?.role || 'student'}/route`;
  const peerCheckInPath = isStudent
    ? '/student/assisted-check-in'
    : '/assisted-check-in';
  const sosPath = isStudent ? '/student/sos' : '/headcount';
  const primaryPath = copy.primaryTarget === 'route' ? routePath : stepPath;

  if (isStandby) {
    return (
      <AppShell
        title="Campus Status"
        subtitle="Real-time earthquake drill alert monitor"
      >
        <PageStack gap="lg">
          <StatusBoard
            status="Campus Status: Normal"
            title="Campus Status: Normal — No Active Drill"
            description="No earthquake drill is currently active on your campus. Emergency alerts will appear here automatically if a drill begins."
          >
            <div className="flex flex-wrap gap-2">
              <Button to={routePath} variant="secondary" size="sm">
                Evacuation Route
              </Button>
              <Button to="/settings" variant="secondary" size="sm">
                Settings
              </Button>
            </div>
          </StatusBoard>
        </PageStack>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Emergency Alert"
      fullBleedClassName={copy.floodClass}
      hidePageHeader
    >
      <div className="mx-auto flex min-h-[calc(100dvh-9.25rem-var(--hudyat-sat)-var(--hudyat-sab))] max-w-2xl flex-col justify-between px-3 py-3.5 sm:px-6 sm:py-8 gap-3 sm:gap-6">
        <AlertPhaseCard
          drill={drill}
          phase={phase}
          isLive={isLive}
          copy={copy}
          soundMuted={soundMuted}
          alertActive={alertActive}
          awaitingAudioUnlock={alertLoopState.awaitingAudioUnlock}
          audioSupported={audioSupported}
          vibrationSupported={vibrationSupported}
          onToggleSoundMute={handleToggleSoundMute}
          onStopOrReplayAlert={handleStopOrReplayAlert}
          onEnableAudio={handleEnableAudio}
          primaryCtaLabel={copy.primaryCtaLabel}
          onPrimaryAction={() => navigate(primaryPath)}
        />

        <AlertActionGrid
          isStudent={isStudent}
          phase={phase}
          stepPath={stepPath}
          routePath={routePath}
          peerCheckInPath={peerCheckInPath}
          sosPath={sosPath}
          onNavigate={(path) => navigate(path)}
        />
      </div>
    </AppShell>
  );
}
