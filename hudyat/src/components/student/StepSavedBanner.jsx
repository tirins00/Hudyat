import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Confirmation banner rendered on StepScreen once DCH or Assembly check-in is saved.
 */
export default function StepSavedBanner({ saved }) {
  if (!saved) return null;

  return (
    <Card
      as="div"
      role="status"
      tone="success"
      padding="compact"
      className="border-2 border-[#15803D] flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#15803D] text-white"
        >
          <HudyatIcon name="check-circle" className="h-6 w-6" />
        </span>
        <div>
          <p className="text-xs font-semibold text-[#15803D]">
            Safe Arrival &amp; Check-In Recorded
          </p>
          <p className="text-base font-semibold text-slate-900">
            Status: {saved.status}
            {saved.nodeId || saved.currentNodeId
              ? ` · Assembly Area: ${saved.nodeId || saved.currentNodeId}`
              : ' · Drop, Cover & Hold Confirmed'}
          </p>
          {saved.qrCode && (
            <p className="mt-0.5 text-xs font-mono font-semibold text-[#166534]">
              Verified Code: {saved.qrCode} (
              {saved.method === 'manual_code' ? 'Manual Code' : 'QR Scan'})
            </p>
          )}
        </div>
      </div>
      <StatusBadge status="safe">
        {saved.verifiedQr ? 'CHECKED IN' : 'CONFIRMED'}
      </StatusBadge>
    </Card>
  );
}
