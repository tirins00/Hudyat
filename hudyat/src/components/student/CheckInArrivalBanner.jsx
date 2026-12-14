import HudyatIcon from '../ui/HudyatIcon.jsx';

function formatMethodLabel(method) {
  const m = String(method || '').trim().toLowerCase();
  if (m === 'manual_code') return 'Manual Assembly Code';
  if (m === 'teacher') return 'Teacher Verified';
  if (m === 'peer') return 'Peer Assisted';
  if (m === 'qr') return 'Assembly QR Scan';
  return '';
}

/**
 * High-contrast green (#15803D) arrival confirmation banner for CheckInScreen.
 */
export default function CheckInArrivalBanner({
  nodeLabel,
  arrivalTime,
  method = '',
}) {
  if (!nodeLabel || !arrivalTime) return null;

  const methodLabel = formatMethodLabel(method);

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col sm:flex-row items-center justify-center gap-2 bg-[#15803D] text-white border border-[#166534] rounded-xl px-5 py-4 text-center shadow-sm tabular-nums hudyat-tabular"
    >
      <div className="flex items-center gap-2.5 text-lg font-semibold tracking-wide">
        <HudyatIcon name="check-circle" className="h-6 w-6 shrink-0" />
        <span>
          ARRIVED - {nodeLabel} - {arrivalTime}
        </span>
      </div>
      {methodLabel && (
        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold text-white">
          {methodLabel}
        </span>
      )}
    </div>
  );
}
