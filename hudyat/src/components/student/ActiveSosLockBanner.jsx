import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

function formatTimestamp(ts) {
  if (!ts) return '';
  if (typeof ts.toDate === 'function') {
    return ts.toDate().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
  if (ts instanceof Date && !Number.isNaN(ts.getTime())) {
    return ts.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
  return '';
}

/**
 * High-contrast alert banner displayed on SosPage, StepScreen, and CheckInScreen
 * while the student has an unresolved SOS alert in the active drill.
 *
 * When `status === 'acknowledged'`, prominently announces that help is on the way
 * while keeping safety confirmation & check-in locked until `resolved`.
 */
export default function ActiveSosLockBanner({ activeSos }) {
  if (!activeSos) {
    return null;
  }

  const normalizedStatus = String(activeSos.status || 'active').toLowerCase();
  const isAcknowledged = normalizedStatus === 'acknowledged';
  const statusLabel = isAcknowledged ? 'Acknowledged' : 'Open';
  const ackTime = isAcknowledged ? formatTimestamp(activeSos.acknowledgedAt) : '';

  return (
    <Card
      as="div"
      role="alert"
      aria-live="assertive"
      tone={isAcknowledged ? 'warning' : 'danger'}
      padding="compact"
      className={
        isAcknowledged
          ? 'border-2 border-[#0E7490] bg-[#ECFEFF] space-y-2 shadow-sm'
          : 'border-2 border-[#B91C1C] bg-[#FEF2F2] space-y-1.5'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
              isAcknowledged
                ? 'bg-[#0E7490] text-white'
                : 'bg-[#B91C1C] text-white'
            }`}
          >
            <HudyatIcon
              name={isAcknowledged ? 'check-circle' : 'sos-bell'}
              className="h-5 w-5"
            />
          </span>
          <div className="min-w-0 space-y-0.5">
            {isAcknowledged ? (
              <>
                <p className="text-base font-bold text-[#0B2545]">
                  Help is on the way — Your SOS has been acknowledged by a
                  coordinator/marshal.
                </p>
                <p className="text-xs sm:text-sm font-medium text-[#155E75]">
                  Stay where you are if safe. Safety confirmation remains paused
                  until responders resolve your SOS alert
                  {ackTime ? ` · Acknowledged at ${ackTime}` : ''}.
                </p>
              </>
            ) : (
              <p className="text-sm font-semibold text-[#7F1D1D]">
                Active SOS Pending — Safety confirmation is paused until a
                coordinator or marshal resolves your SOS alert.
              </p>
            )}
          </div>
        </div>
        <StatusBadge
          status={isAcknowledged ? 'acknowledged' : 'active'}
          pulse={!isAcknowledged}
        >
          SOS: {statusLabel}
        </StatusBadge>
      </div>

      {activeSos.message && (
        <p
          className={`text-xs font-semibold pl-10 ${
            isAcknowledged ? 'text-[#0B2545]' : 'text-[#991B1B]'
          }`}
        >
          Reported alert: {activeSos.message}
          {activeSos.zoneLabel ? ` · Zone: ${activeSos.zoneLabel}` : ''}
        </p>
      )}
    </Card>
  );
}
