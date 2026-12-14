import { useState } from 'react';
import { DEFAULT_PAGE_SIZE, paginateItems } from '../../utils/pagination.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import PaginationBar from '../ui/PaginationBar.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Highlighted Missing Students exception table showing each student's
 * expected room, last known building/zone, pagination (>15 rows), and Alert Nearest action.
 */
export default function HeadcountMissingTable({
  isDeadlinePassed,
  deadlineMs,
  missingRows = [],
  onAlertNearest,
  pageSize = DEFAULT_PAGE_SIZE,
  page: controlledPage,
  onPageChange,
}) {
  const [uncontrolledPage, setUncontrolledPage] = useState(1);
  const currentPageInput = controlledPage ?? uncontrolledPage;
  const handlePageChange = onPageChange ?? setUncontrolledPage;

  const pagination = paginateItems(missingRows, currentPageInput, pageSize);
  const hasMissing = isDeadlinePassed && missingRows.length > 0;

  return (
    <Card
      aria-label="Missing students list"
      padding="none"
      className={`overflow-hidden ${
        hasMissing ? 'border-2 border-[#B91C1C]' : ''
      }`}
    >
      <div
        className={`px-4 py-3.5 border-b flex flex-wrap items-center justify-between gap-2 ${
          hasMissing
            ? 'bg-[#B91C1C] border-[#991B1B] text-white'
            : 'bg-slate-50 border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center gap-2">
          <HudyatIcon
            name={hasMissing ? 'warning' : 'users'}
            className={`h-5 w-5 shrink-0 ${
              hasMissing ? 'text-white' : 'text-navy'
            }`}
          />
          <h2 className="text-base font-bold">Missing Students</h2>
        </div>

        {hasMissing ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-0.5 text-xs font-semibold text-[#B91C1C] tabular-nums hudyat-tabular">
            {missingRows.length} Missing
          </span>
        ) : isDeadlinePassed ? (
          <StatusBadge status="safe">0 Missing</StatusBadge>
        ) : (
          <StatusBadge status="idle">Pre-Deadline</StatusBadge>
        )}
      </div>

      {!isDeadlinePassed ? (
        <div className="p-5 bg-slate-50 text-slate-700 text-sm font-medium">
          {deadlineMs !== null
            ? `Assembly deadline has not passed yet (${new Date(deadlineMs).toLocaleTimeString()}). Unaccounted students will be flagged as Missing once the deadline passes.`
            : 'Assembly deadline is not set yet. Missing list activates once the drill advances to Evacuate and sets a deadline.'}
        </div>
      ) : missingRows.length === 0 ? (
        <div className="p-5 bg-[#F0FDF4] text-[#14532D] text-sm font-semibold flex items-center gap-2.5">
          <HudyatIcon
            name="check-circle"
            className="h-5 w-5 shrink-0 text-[#15803D]"
          />
          <span>Headcount complete — all expected students are accounted for.</span>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FEF2F2] border-b border-[#B91C1C]/20 text-[#7F1D1D]">
                  <th scope="col" className="py-2.5 px-3 sm:py-3 sm:px-4 text-xs font-semibold">
                    Missing student
                  </th>
                  <th scope="col" className="hidden sm:table-cell py-3 px-4 text-xs font-semibold">
                    Expected room
                  </th>
                  <th scope="col" className="py-2.5 px-3 sm:py-3 sm:px-4 text-xs font-semibold">
                    Last known zone
                  </th>
                  <th scope="col" className="py-2.5 px-3 sm:py-3 sm:px-4 text-xs font-semibold text-right">
                    Alerted
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-900">
                {pagination.items.map((row) => (
                  <tr
                    key={row.studentUid}
                    className="bg-white hover:bg-[#FEF2F2]/50"
                  >
                    <td className="py-3 px-3 sm:py-3.5 sm:px-4 text-sm font-semibold text-slate-900">
                      <span>{row.studentName}</span>
                      <div className="sm:hidden text-[11px] font-medium text-slate-600 mt-0.5">
                        Room: {row.expectedRoomLabel}
                      </div>
                      {row.pendingPeerCheckIn && (
                        <StatusBadge status="pending" className="mt-1 sm:mt-0 sm:ml-2">
                          Pending peer verification
                        </StatusBadge>
                      )}
                    </td>
                    <td className="hidden sm:table-cell py-3.5 px-4 text-sm font-semibold text-slate-700">
                      {row.expectedRoomLabel}
                    </td>
                    <td className="py-3 px-3 sm:py-3.5 sm:px-4 text-sm font-semibold text-[#B91C1C]">
                      <span className="inline-flex items-center gap-1.5">
                        <HudyatIcon
                          name="pin"
                          className="h-4 w-4 shrink-0 text-[#B91C1C]"
                        />
                        <span>{row.lastZoneLabel}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right text-sm font-semibold text-slate-900">
                      {row.alertedName !== '—' ? (
                        <span className="text-xs font-semibold text-navy">
                          {row.alertedName}
                        </span>
                      ) : (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => void onAlertNearest(row)}
                        >
                          <HudyatIcon
                            name="sos-bell"
                            className="h-3.5 w-3.5 shrink-0"
                          />
                          <span>Alert Nearest</span>
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PaginationBar
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            startItem={pagination.startItem}
            endItem={pagination.endItem}
            onPageChange={handlePageChange}
            itemLabel="missing students"
            ariaLabel="Missing students pagination"
          />
        </>
      )}
    </Card>
  );
}
