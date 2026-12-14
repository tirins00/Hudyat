import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * High-contrast alert banner displayed on StepScreen and CheckInScreen while
 * the student has an unresolved SOS alert in the active drill.
 */
export default function ActiveSosLockBanner({ activeSos }) {
  if (!activeSos) {
    return null;
  }

  const normalizedStatus = String(activeSos.status || 'active').toLowerCase();
  const statusLabel =
    normalizedStatus === 'acknowledged' ? 'Acknowledged' : 'Open';

  return (
    <Card
      as="div"
      role="alert"
      aria-live="assertive"
      tone="danger"
      padding="compact"
      className="border-2 border-[#B91C1C] bg-[#FEF2F2] space-y-1.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-start gap-2 text-sm font-semibold text-[#7F1D1D]">
          <HudyatIcon
            name="sos-bell"
            className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]"
          />
          <span>
            Active SOS Pending — Safety confirmation is paused until a
            coordinator or marshal resolves your SOS alert.
          </span>
        </p>
        <StatusBadge
          status={normalizedStatus === 'acknowledged' ? 'acknowledged' : 'active'}
        >
          SOS: {statusLabel}
        </StatusBadge>
      </div>

      {activeSos.message && (
        <p className="text-xs font-semibold text-[#991B1B] pl-7">
          Reported alert: {activeSos.message}
          {activeSos.zoneLabel ? ` · Zone: ${activeSos.zoneLabel}` : ''}
        </p>
      )}
    </Card>
  );
}
