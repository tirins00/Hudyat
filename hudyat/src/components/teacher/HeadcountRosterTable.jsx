import { useMemo, useState } from 'react';
import { ROSTER_STATUSES } from '../../services/HeadcountService.js';
import { DEFAULT_PAGE_SIZE, paginateItems } from '../../utils/pagination.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import PaginationBar from '../ui/PaginationBar.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

const ROSTER_BADGE_STATUS = Object.freeze({
  [ROSTER_STATUSES.ACCOUNTED]: 'safe',
  [ROSTER_STATUSES.PENDING]: 'pending',
  [ROSTER_STATUSES.UNACCOUNTED]: 'idle',
  [ROSTER_STATUSES.MISSING]: 'danger',
  [ROSTER_STATUSES.SOS]: 'active',
  [ROSTER_STATUSES.STANDBY]: 'idle',
});

/**
 * Paginated, searchable Student Roster table for Teacher HeadcountBoard showing
 * each student's displayName, studentNo, section/group, live/standby status,
 * and optional one-tap "Mark Present" action during active drills.
 */
export default function HeadcountRosterTable({
  rosterRows = [],
  groupCounts = [],
  selectedGroupKey = null,
  onSelectGroup,
  onMarkPresent,
  onVerifyPeer,
  onRejectPeer,
  actionsDisabled = false,
  markingStudentUid = '',
  title = 'Student Roster',
  subtitle,
  emptyMessage = 'No expected students in the roster for this selection.',
  pageSize = DEFAULT_PAGE_SIZE,
  page: controlledPage,
  onPageChange,
  searchQuery: controlledSearchQuery,
  onSearchQueryChange,
}) {
  const [uncontrolledPage, setUncontrolledPage] = useState(1);
  const [uncontrolledSearch, setUncontrolledSearch] = useState('');

  const searchQuery = controlledSearchQuery ?? uncontrolledSearch;
  const currentPageInput = controlledPage ?? uncontrolledPage;
  const handlePageChange = onPageChange ?? setUncontrolledPage;

  function handleSearchChange(nextValue) {
    if (onSearchQueryChange) {
      onSearchQueryChange(nextValue);
    } else {
      setUncontrolledSearch(nextValue);
    }
    handlePageChange(1);
  }

  function handleSelectGroup(nextGroupKey) {
    handlePageChange(1);
    onSelectGroup?.(nextGroupKey);
  }

  const activeGroup = selectedGroupKey
    ? groupCounts.find((g) => g.key === selectedGroupKey)
    : null;

  const trimmedSearch = searchQuery.trim().toLowerCase();
  const filteredRows = useMemo(() => {
    if (!trimmedSearch) return rosterRows;
    return rosterRows.filter((row) => {
      const name = String(row.displayName ?? '').toLowerCase();
      const num = String(row.studentNo ?? '').toLowerCase();
      const section = String(row.displayLabel ?? row.group ?? '').toLowerCase();
      return (
        name.includes(trimmedSearch) ||
        num.includes(trimmedSearch) ||
        section.includes(trimmedSearch)
      );
    });
  }, [rosterRows, trimmedSearch]);

  const pagination = paginateItems(filteredRows, currentPageInput, pageSize);
  const showQuickAction =
    typeof onMarkPresent === 'function' || typeof onVerifyPeer === 'function';
  const colSpanCount = showQuickAction ? 5 : 4;

  const defaultSubtitle =
    filteredRows.length === rosterRows.length
      ? `${rosterRows.length} ${rosterRows.length === 1 ? 'student' : 'students'} shown (updates live as check-ins arrive)`
      : `Showing ${filteredRows.length} matching of ${rosterRows.length} students`;

  return (
    <Card
      aria-label="Live student roster"
      padding="none"
      className="overflow-hidden"
    >
      <div className="flex flex-col gap-3 px-4 py-4 bg-slate-50 border-b border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {title}
              {activeGroup ? ` — ${activeGroup.displayLabel}` : ''}
            </h2>
            <p className="text-xs font-medium text-slate-600 tabular-nums hudyat-tabular">
              {subtitle ?? defaultSubtitle}
            </p>
          </div>

          <div className="w-full sm:w-72">
            <label htmlFor="headcount-roster-search" className="sr-only">
              Search student roster
            </label>
            <input
              id="headcount-roster-search"
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search student name or number…"
              aria-label="Search student roster"
              className="hudyat-input"
            />
          </div>
        </div>

        {groupCounts.length > 1 && onSelectGroup && (
          <div
            role="group"
            aria-label="Filter student roster by section"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              onClick={() => handleSelectGroup(null)}
              aria-pressed={selectedGroupKey === null}
              className={`min-h-12 px-4 rounded-full border text-xs font-semibold transition cursor-pointer tabular-nums hudyat-tabular ${
                selectedGroupKey === null
                  ? 'border-navy bg-navy text-white'
                  : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
              }`}
            >
              All ({groupCounts.reduce((sum, g) => sum + g.expected, 0)})
            </button>
            {groupCounts.map((group) => {
              const selected = selectedGroupKey === group.key;
              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => handleSelectGroup(selected ? null : group.key)}
                  aria-pressed={selected}
                  className={`min-h-12 px-4 rounded-full border text-xs font-semibold transition cursor-pointer tabular-nums hudyat-tabular ${
                    selected
                      ? 'border-navy bg-navy text-white'
                      : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {group.group} ({group.expected})
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/60 border-b border-slate-200 text-slate-600">
              <th scope="col" className="py-2.5 px-3 sm:py-3 sm:px-4 text-xs font-semibold">
                Student
              </th>
              <th scope="col" className="hidden sm:table-cell py-3 px-4 text-xs font-semibold">
                Student No.
              </th>
              <th scope="col" className="hidden md:table-cell py-3 px-4 text-xs font-semibold">
                Section / Group
              </th>
              <th scope="col" className="py-2.5 px-3 sm:py-3 sm:px-4 text-xs font-semibold min-w-[116px]">
                Status
              </th>
              {showQuickAction && (
                <th scope="col" className="py-2.5 px-3 sm:py-3 sm:px-4 text-xs font-semibold text-right min-w-[144px]">
                  Check-In
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-900">
            {pagination.items.length === 0 ? (
              <tr>
                <td
                  colSpan={colSpanCount}
                  className="py-6 px-4 text-center text-sm font-medium text-slate-600"
                >
                  {trimmedSearch
                    ? 'No students match your search.'
                    : emptyMessage}
                </td>
              </tr>
            ) : (
              pagination.items.map((row) => {
                const isPendingPeer = row.status === ROSTER_STATUSES.PENDING;
                const canMarkStudent =
                  typeof onMarkPresent === 'function' &&
                  (row.status === ROSTER_STATUSES.UNACCOUNTED ||
                    row.status === ROSTER_STATUSES.MISSING ||
                    row.status === ROSTER_STATUSES.STANDBY ||
                    (isPendingPeer && typeof onVerifyPeer !== 'function'));
                const canVerifyPeer =
                  isPendingPeer && typeof onVerifyPeer === 'function';
                const isBusy = markingStudentUid === row.studentUid;
                const stableKey =
                  row.rowKey ||
                  `${row.groupKey || row.sectionId || 'roster'}::${row.studentUid}`;

                return (
                  <tr
                    key={stableKey}
                    className={`align-middle ${
                      row.status === ROSTER_STATUSES.SOS ||
                      row.status === ROSTER_STATUSES.MISSING
                        ? 'bg-[#FEF2F2]/50 hover:bg-[#FEF2F2]/80'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-3 sm:py-3.5 sm:px-4 text-sm font-semibold text-slate-900 min-w-[140px]">
                      <div className="truncate">{row.displayName}</div>
                      <div className="sm:hidden text-[11px] font-medium text-slate-600 mt-0.5 tabular-nums truncate">
                        {row.studentNo ? `${row.studentNo} · ` : ''}
                        {row.displayLabel}
                      </div>
                      {row.status === ROSTER_STATUSES.SOS && row.sosMessage && (
                        <div className="text-xs font-semibold text-[#B91C1C] mt-0.5">
                          SOS: {row.sosMessage}
                        </div>
                      )}
                    </td>
                    <td className="hidden sm:table-cell py-3.5 px-4 text-sm font-mono font-medium text-slate-600 tabular-nums whitespace-nowrap">
                      {row.studentNo || '—'}
                    </td>
                    <td className="hidden md:table-cell py-3.5 px-4 text-sm font-semibold text-slate-700 whitespace-nowrap">
                      {row.displayLabel}
                    </td>
                    <td className="py-3 px-3 sm:py-3.5 sm:px-4 text-sm min-w-[116px]">
                      <div className="inline-flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          status={ROSTER_BADGE_STATUS[row.status] || 'idle'}
                          pulse={row.status === ROSTER_STATUSES.SOS}
                        >
                          {row.status}
                        </StatusBadge>
                        {row.late && (
                          <span
                            title={
                              row.missedStep1
                                ? 'Missed Step 1 (Drop, Cover & Hold) — confirmed Step 2 (Evacuate)'
                                : 'Checked in after assembly deadline'
                            }
                            className="rounded-full bg-[#F59E0B]/20 px-2.5 py-0.5 text-xs font-semibold text-[#92400E] whitespace-nowrap"
                          >
                            Late
                          </span>
                        )}
                      </div>
                    </td>
                    {showQuickAction && (
                      <td className="py-2.5 px-3 sm:px-4 text-right min-w-[144px] whitespace-nowrap">
                        <div className="inline-flex min-h-12 items-center justify-end gap-2">
                          {canVerifyPeer ? (
                            <>
                              <Button
                                variant="success"
                                size="sm"
                                disabled={actionsDisabled || isBusy}
                                aria-label={`Approve peer check-in for ${row.displayName}`}
                                onClick={() => void onVerifyPeer(row)}
                              >
                                <HudyatIcon
                                  name="check-circle"
                                  className="h-4 w-4 shrink-0"
                                />
                                <span>{isBusy ? 'Saving…' : 'Approve'}</span>
                              </Button>
                              {typeof onRejectPeer === 'function' && (
                                <Button
                                  variant="danger"
                                  size="sm"
                                  disabled={actionsDisabled || isBusy}
                                  aria-label={`Reject peer check-in for ${row.displayName}`}
                                  onClick={() => void onRejectPeer(row)}
                                >
                                  <span>Reject</span>
                                </Button>
                              )}
                            </>
                          ) : canMarkStudent ? (
                            <Button
                              variant="success"
                              size="sm"
                              disabled={actionsDisabled || isBusy}
                              onClick={() => void onMarkPresent(row)}
                            >
                              <HudyatIcon
                                name="check-circle"
                                className="h-4 w-4 shrink-0"
                              />
                              <span>
                                {isBusy ? 'Marking…' : 'Mark Present'}
                              </span>
                            </Button>
                          ) : row.status === ROSTER_STATUSES.ACCOUNTED ? (
                            <span className="text-xs font-semibold text-[#15803D]">
                              Accounted
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-slate-600">
                              —
                            </span>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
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
        itemLabel="students"
        ariaLabel="Student roster pagination"
      />
    </Card>
  );
}
