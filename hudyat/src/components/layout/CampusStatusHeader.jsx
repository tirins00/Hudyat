import { useEffect, useState } from 'react';
import { useAuth } from '../../routes/authContext.js';
import {
  findLatestDrillForCampus,
  isActiveDrillPhase,
} from '../../services/AlertCoordinator.js';
import { DrillService } from '../../services/DrillService.js';
import { DRILL_PHASES } from '../../types/models.js';
import StatusBoard from '../ui/StatusBoard.jsx';

const PHASE_BOARD_TONES = Object.freeze({
  [DRILL_PHASES.DCH]: 'dch',
  [DRILL_PHASES.EVACUATE]: 'evacuate',
});

const CAMPUS_DISPLAY_NAMES = Object.freeze({
  'cit-u': 'CIT-University',
  'citu-main': 'CIT-University',
});

/**
 * Campus status board shared by role home views: navy on standby, the phase
 * color while a drill is live.
 */
export default function CampusStatusHeader({
  action,
  helperText,
  drillService = DrillService,
}) {
  const { user } = useAuth();
  const campusId = user?.campusId || 'cit-u';
  const campusName = CAMPUS_DISPLAY_NAMES[campusId] || campusId;
  const [latestDrill, setLatestDrill] = useState(null);

  useEffect(() => {
    return drillService.subscribeToDrills((list) => {
      setLatestDrill(findLatestDrillForCampus(list, campusId));
    });
  }, [drillService, campusId]);

  const phase = latestDrill?.phase || null;
  const isLive = isActiveDrillPhase(phase);

  const boardTone = isLive ? PHASE_BOARD_TONES[phase] || 'standby' : 'standby';
  const boardWord = !isLive
    ? 'Standby'
    : phase === DRILL_PHASES.EVACUATE
      ? 'Evacuate'
      : 'Drop, Cover, Hold';

  return (
    <StatusBoard
      aria-label="Campus drill status"
      tone={boardTone}
      label={`Campus status · ${campusName}`}
      status={boardWord}
      description={
        latestDrill && isLive
          ? `Live drill in progress: ${latestDrill.title}`
          : helperText ||
            'All campus drill tools are ready. Live alerts and phase updates sync automatically.'
      }
      aside={action}
    />
  );
}
