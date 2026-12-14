import { DRILL_PHASES, RESPONSE_STATUSES } from '../../types/models.js';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import {
  formatConfirmationMethod,
  formatConfirmationTime,
} from './stepConfirmationFormatters.js';

/**
 * High-contrast green confirmation banner rendered on StepScreen once
 * Step 1 (DCH) or Step 2 (Evacuate / Assembly Check-In) is saved.
 */
export default function StepSavedBanner({ saved }) {
  if (!saved) return null;

  const isStep1Dch =
    saved.phase === DRILL_PHASES.DCH ||
    saved.status === RESPONSE_STATUSES.DCH_ACKNOWLEDGED;
  const zoneLabel = saved.nodeId || saved.currentNodeId || '';
  const timeText = formatConfirmationTime(saved);
  const methodLabel = formatConfirmationMethod(saved);

  return (
    <Card
      as="div"
      role="status"
      aria-live="polite"
      tone="success"
      padding="compact"
      className="border-2 border-[#15803D] bg-[#F0FDF4] flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#15803D] text-white"
        >
          <HudyatIcon name="check-circle" className="h-6 w-6" />
        </span>
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[#15803D]">
            {isStep1Dch
              ? 'Step 1 Confirmed — Drop, Cover & Hold'
              : 'Step 2 Confirmed — Safe Arrival & Check-In Recorded'}
          </p>
          <p className="text-base font-bold text-[#14532D]">
            {isStep1Dch
              ? 'Drop, Cover & Hold Confirmed'
              : zoneLabel
                ? `Checked in at ${zoneLabel}`
                : 'Safe Arrival Confirmed'}
          </p>
          <p className="text-xs font-semibold text-[#166534] tabular-nums hudyat-tabular">
            Method: {methodLabel}
            {timeText ? ` · Confirmed at ${timeText}` : ''}
          </p>
          {saved.qrCode && (
            <p className="text-xs font-mono font-semibold text-[#166534]">
              Verified Code: {saved.qrCode}
            </p>
          )}
        </div>
      </div>
      <StatusBadge status="safe">
        {isStep1Dch ? 'STEP 1 CONFIRMED' : 'CHECKED IN'}
      </StatusBadge>
    </Card>
  );
}
