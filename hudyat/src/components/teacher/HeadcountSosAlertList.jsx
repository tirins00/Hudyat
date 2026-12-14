import { useState } from 'react';
import { DEFAULT_PAGE_SIZE, paginateItems } from '../../utils/pagination.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import PaginationBar from '../ui/PaginationBar.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Urgent Active SOS Panel (#B91C1C cards with preset alert type, location,
 * and Acknowledge / Resolve controls), paginated whenever >15 active alerts exist.
 */
export default function HeadcountSosAlertList({
  incomingSosAlerts = [],
  resolvedSosCount = 0,
  sosActionError,
  activeUsersList = [],
  activeNodesList = [],
  activeResponsesList = [],
  onAcknowledgeSos,
  onResolveSos,
  pageSize = DEFAULT_PAGE_SIZE,
  page: controlledPage,
  onPageChange,
}) {
  const [uncontrolledPage, setUncontrolledPage] = useState(1);
  const currentPageInput = controlledPage ?? uncontrolledPage;
  const handlePageChange = onPageChange ?? setUncontrolledPage;

  if (
    incomingSosAlerts.length === 0 &&
    resolvedSosCount === 0 &&
    !sosActionError
  ) {
    return null;
  }

  const pagination = paginateItems(incomingSosAlerts, currentPageInput, pageSize);

  return (
    <section aria-label="Incoming SOS alerts" className="space-y-3">
      {sosActionError && (
        <div
          role="alert"
          className="rounded-xl border border-[#B91C1C]/40 bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#991B1B]"
        >
          {sosActionError}
        </div>
      )}

      {pagination.items.map((sos) => {
        const student = activeUsersList.find((u) => u.uid === sos.uid);
        const studentName = student?.displayName ?? sos.uid;
        const responseZoneId = activeResponsesList.find(
          (r) => r.uid === sos.uid,
        )?.currentNodeId;
        const zoneId = sos.nodeId || responseZoneId || '';
        const zoneNode = activeNodesList.find((n) => n.id === zoneId);
        const zoneLabel =
          zoneNode?.label ?? sos.zoneLabel ?? (zoneId || 'Unknown');
        const timeSent =
          sos.createdAt && typeof sos.createdAt.toDate === 'function'
            ? sos.createdAt.toDate().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })
            : sos.createdAt instanceof Date
              ? sos.createdAt.toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })
              : 'Just now';
        const isAcknowledged = sos.status === 'acknowledged';

        return (
          <Card
            key={sos.id}
            as="article"
            role="alert"
            tone="danger"
            padding="none"
            className="overflow-hidden border-2 border-[#B91C1C]"
          >
            <div className="bg-[#B91C1C] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#B91C1C]">
                  <HudyatIcon name="sos-bell" className="h-3.5 w-3.5 shrink-0" />
                  <span>SOS</span>
                </span>
                <h2 className="text-base font-bold">{studentName}</h2>
              </div>
              <StatusBadge
                status={isAcknowledged ? 'acknowledged' : 'active'}
                pulse={!isAcknowledged}
              >
                {isAcknowledged ? 'Acknowledged' : 'Active'}
              </StatusBadge>
            </div>

            <div className="bg-white p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1.5 text-sm text-slate-900">
                <p className="text-base font-semibold text-[#7F1D1D]">
                  {sos.message || 'Emergency assistance needed'}
                </p>
                {sos.note && (
                  <p className="font-medium text-slate-700">Note: {sos.note}</p>
                )}
                <p className="flex flex-wrap items-center gap-1.5 font-medium text-slate-600">
                  <HudyatIcon
                    name="pin"
                    className="h-4 w-4 shrink-0 text-[#B91C1C]"
                  />
                  <span>Last known zone:</span>
                  <span className="font-semibold text-slate-900">{zoneLabel}</span>
                  <span>· Sent at</span>
                  <span className="font-semibold text-slate-900 tabular-nums hudyat-tabular">
                    {timeSent}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                {!isAcknowledged && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void onAcknowledgeSos(sos.id)}
                  >
                    Acknowledge
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void onResolveSos(sos.id)}
                >
                  Resolve
                </Button>
              </div>
            </div>
          </Card>
        );
      })}

      {pagination.totalPages > 1 && (
        <Card padding="none" className="overflow-hidden">
          <PaginationBar
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            startItem={pagination.startItem}
            endItem={pagination.endItem}
            onPageChange={handlePageChange}
            itemLabel="SOS alerts"
            ariaLabel="SOS alerts pagination"
          />
        </Card>
      )}

      {incomingSosAlerts.length === 0 && resolvedSosCount > 0 && (
        <div className="flex items-center gap-2 text-xs font-semibold text-[#14532D] bg-[#F0FDF4] border border-[#15803D]/35 rounded-xl px-4 py-3">
          <HudyatIcon
            name="check-circle"
            className="h-4 w-4 shrink-0 text-[#15803D]"
          />
          <span>All SOS alerts resolved ({resolvedSosCount} resolved).</span>
        </div>
      )}
    </section>
  );
}
