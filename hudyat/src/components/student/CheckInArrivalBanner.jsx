import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * High-contrast green (#15803D) arrival confirmation banner for CheckInScreen.
 */
export default function CheckInArrivalBanner({ nodeLabel, arrivalTime }) {
  if (!nodeLabel || !arrivalTime) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2.5 bg-[#15803D] text-white border border-[#166534] rounded-xl px-5 py-4 text-center text-lg font-extrabold tracking-wide shadow-sm tabular-nums hudyat-tabular"
    >
      <HudyatIcon name="check-circle" className="h-6 w-6 shrink-0" />
      <span>
        ARRIVED - {nodeLabel} - {arrivalTime}
      </span>
    </div>
  );
}
