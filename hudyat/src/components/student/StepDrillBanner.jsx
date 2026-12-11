import { DRILL_PHASES } from '../../types/models.js';
import Card from '../ui/Card.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Compact active drill context banner displayed at the top of StepScreen.
 */
export default function StepDrillBanner({ drill, expectedCampusId, phase }) {
  if (!drill) return null;

  const isLive =
    phase === DRILL_PHASES.DCH || phase === DRILL_PHASES.EVACUATE;

  return (
    <Card padding="compact">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#475569]">
            Active Drill · Campus: {expectedCampusId}
          </p>
          <p className="text-base font-bold text-[#0F172A]">{drill.title}</p>
        </div>
        <StatusBadge status={phase || 'idle'} pulse={isLive}>
          Phase: {phase?.toUpperCase()}
        </StatusBadge>
      </div>
    </Card>
  );
}
