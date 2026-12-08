import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import AlertActionGrid from '../components/student/AlertActionGrid.jsx';
import AlertPhaseCard from '../components/student/AlertPhaseCard.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import { useAuth } from '../routes/authContext.js';
import {
  claimPhaseAlertTrigger,
  findLatestDrillForCampus,
  getDrillPhaseEventKey,
  isActiveDrillPhase,
} from '../services/AlertCoordinator.js';
import { DrillAlertLoop } from '../services/AlertLoopService.js';
import { DrillService } from '../services/DrillService.js';
import { SoundService } from '../services/SoundService.js';
import { VibrationService } from '../services/VibrationService.js';
import { DRILL_PHASES, ROLES } from '../types/models.js';

const PHASE_ALERT_COPY = Object.freeze({
  [DRILL_PHASES.DCH]: {
    badge: 'DROP • COVER • HOLD ON',
    badgeStatus: 'dch',
    cardTone: 'warning',
    title: 'EARTHQUAKE DRILL ALERT',
    instructions:
      'Drop to the floor, take cover under a sturdy desk or table, and hold on until the shaking stops.',
  },
  [DRILL_PHASES.EVACUATE]: {
    badge: 'EVACUATE NOW • NO ELEVATORS',
    badgeStatus: 'evacuate',
    cardTone: 'danger',
    title: 'EVACUATION PHASE ACTIVE',
    instructions:
      'Proceed calmly to your designated assembly area using stairwells only. Do not use elevators.',
  },
  [DRILL_PHASES.ENDED]: {
    badge: 'ALL CLEAR',
    badgeStatus: 'ended',
    cardTone: 'success',
    title: 'DRILL ENDED',
    instructions:
      'The drill has concluded. Follow coordinator instructions to return to rooms.',
  },
});

export default function AlertScreen({
  drillService = DrillService,
  vibrationService = VibrationService,
  soundService = SoundService,
  alertLoop = DrillAlertLoop,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const campusId = user?.campusId || 'cit-u';
  const isStudent = !user?.role || user.role === ROLES.STUDENT;

  const [drill, setDrill] = useState(null);
  const [alertLoopState, setAlertLoopState] = useState(() =>
    alertLoop.getState(),
  );
  const [soundMuted, setSoundMuted] = useState(() => soundService.isMuted());

  const vibrationSupported = vibrationService.isSupported();
  const audioSupported = soundService.isSupported();
  const lastHandledKeyRef = useRef(null);

  useEffect(() => {
    return drillService.subscribeToDrills((list) => {
      setDrill(findLatestDrillForCampus(list, campusId));
    });
  }, [drillService, campusId]);

  useEffect(() => {
    return soundService.subscribeMute((muted) => {
      setSoundMuted(muted);
    });
  }, [soundService]);

  // Subscribe to shared DrillAlertLoop state. Do NOT stop the global loop on
  // unmount — ActiveDrillWatcher owns app-wide loop teardown so navigating to
  // Route/Step screens or React StrictMode remounts never kill active alarms.
  useEffect(() => {
    return alertLoop.subscribe((nextState) => {
      setAlertLoopState(nextState);
    });
  }, [alertLoop]);

  const phase = drill?.phase || DRILL_PHASES.DCH;
  const isLive = isActiveDrillPhase(phase);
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

  return (
    <AppShell
      title="Emergency Alert"
      subtitle="Visual, haptic, and audio alert with direct drill actions."
    >
      <PageStack>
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
        />

        <AlertActionGrid
          isStudent={isStudent}
          stepPath={stepPath}
          routePath={routePath}
          peerCheckInPath={peerCheckInPath}
          sosPath={sosPath}
          onNavigate={(path) => navigate(path)}
        />
      </PageStack>
    </AppShell>
  );
}
