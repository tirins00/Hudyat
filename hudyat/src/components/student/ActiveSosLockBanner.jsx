import Card from '../ui/Card.jsx';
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
      className="border-2 border-red-800 bg-red-50 space-y-1.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-extrabold text-red-950">
          Active SOS Pending — Safety confirmation is paused until a coordinator
          or marshal resolves your SOS alert.
        </p>
        <StatusBadge
          status={normalizedStatus === 'acknowledged' ? 'acknowledged' : 'active'}
        >
          SOS: {statusLabel}
        </StatusBadge>
      </div>

      {activeSos.message && (
        <p className="text-xs font-bold text-red-900">
          Reported alert: {activeSos.message}
          {activeSos.zoneLabel ? ` · Zone: ${activeSos.zoneLabel}` : ''}
        </p>
      )}
    </Card>
  );
}
