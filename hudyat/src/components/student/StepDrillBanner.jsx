import { DRILL_PHASES } from '../../types/models.js';
import Card from '../ui/Card.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Compact active drill context strip displayed at the top of StepScreen.
 */
export default function StepDrillBanner({ drill, expectedCampusId, phase }) {
  if (!drill) return null;

  const isLive =
    phase === DRILL_PHASES.DCH || phase === DRILL_PHASES.EVACUATE;

  return (
    <Card padding="none" className="px-3.5 py-2.5 sm:px-4 sm:py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-600">
            Drill · {expectedCampusId}
          </p>
          <p className="text-sm sm:text-base font-semibold text-slate-900 truncate">
            {drill.title}
          </p>
        </div>
        <StatusBadge status={phase || 'idle'} pulse={isLive}>
          Phase: {phase?.toUpperCase()}
        </StatusBadge>
      </div>
    </Card>
  );
}
