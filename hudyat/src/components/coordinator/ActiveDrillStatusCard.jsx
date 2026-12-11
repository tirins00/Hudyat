import { DRILL_PHASES } from '../../types/models.js';
import Card from '../ui/Card.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Active drill summary banner card for DrillDashboard.
 */
export default function ActiveDrillStatusCard({
  drill,
  phaseLabel,
  isLive,
  countedResponsesCount,
  expectedCount,
  requiresQrVerification,
}) {
  if (!drill) return null;

  const tone =
    drill.phase === DRILL_PHASES.EVACUATE
      ? 'evacuate'
      : drill.phase === DRILL_PHASES.DCH
        ? 'warning'
        : 'success';

  return (
    <Card tone={tone} padding="compact">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#475569]">
              CIT-University ({drill.campusId})
            </span>
            <StatusBadge status={drill.phase} pulse={isLive}>
              {phaseLabel}
            </StatusBadge>
          </div>
          <h2 className="text-lg font-extrabold text-[#0F172A]">
            {drill.title}
          </h2>
          <p className="text-sm font-medium text-[#334155] tabular-nums hudyat-tabular">
            Scenario: {drill.scenario} · DCH: {drill.dchDurationSec}s
          </p>
        </div>

        <StatusBadge status="safe" className="tabular-nums hudyat-tabular">
          {countedResponsesCount}/{expectedCount}{' '}
          {requiresQrVerification ? 'Verified Evacuations' : 'Responded'}
        </StatusBadge>
      </div>
    </Card>
  );
}
