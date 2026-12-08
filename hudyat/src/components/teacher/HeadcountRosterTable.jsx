import { useMemo, useState } from 'react';
import { ROSTER_STATUSES } from '../../services/HeadcountService.js';
import { DEFAULT_PAGE_SIZE, paginateItems } from '../../utils/pagination.js';
import Card from '../ui/Card.jsx';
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
 * each student's displayName, studentNo, section/group, and live/standby status.
 */
export default function HeadcountRosterTable({
  rosterRows = [],
  groupCounts = [],
  selectedGroupKey = null,
  onSelectGroup,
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
      <div className="flex flex-col gap-3 px-4 py-3.5 bg-slate-50 border-b border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-950">
              {title}
              {activeGroup ? ` — ${activeGroup.displayLabel}` : ''}
            </h2>
            <p className="text-xs font-semibold text-slate-700">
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
              className="w-full min-h-12 px-3.5 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm font-semibold focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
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
              className={`min-h-12 px-3.5 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                selectedGroupKey === null
                  ? 'border-slate-950 bg-slate-950 text-white'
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
                  className={`min-h-12 px-3.5 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                    selected
                      ? 'border-slate-950 bg-slate-950 text-white'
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
            <tr className="bg-slate-50/60 border-b border-slate-200 text-slate-700">
              <th
                scope="col"
                className="py-3 px-4 text-xs font-extrabold uppercase tracking-wider"
              >
                Student
              </th>
              <th
                scope="col"
                className="py-3 px-4 text-xs font-extrabold uppercase tracking-wider"
              >
                Student No.
              </th>
              <th
                scope="col"
                className="py-3 px-4 text-xs font-extrabold uppercase tracking-wider"
              >
                Section / Group
              </th>
              <th
                scope="col"
                className="py-3 px-4 text-xs font-extrabold uppercase tracking-wider"
              >
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-900">
            {pagination.items.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="py-6 px-4 text-center text-sm font-medium text-slate-700"
                >
                  {trimmedSearch
                    ? 'No students match your search.'
                    : emptyMessage}
                </td>
              </tr>
            ) : (
              pagination.items.map((row) => (
                <tr
                  key={row.rowKey || row.studentUid}
                  className={
                    row.status === ROSTER_STATUSES.SOS ||
                    row.status === ROSTER_STATUSES.MISSING
                      ? 'bg-red-50/30 hover:bg-red-50/50'
                      : 'hover:bg-slate-50/70'
                  }
                >
                  <td className="py-3.5 px-4 text-sm font-bold text-slate-950">
                    <div>{row.displayName}</div>
                    {row.status === ROSTER_STATUSES.SOS && row.sosMessage && (
                      <div className="text-xs font-semibold text-red-800 mt-0.5">
                        SOS: {row.sosMessage}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-sm font-mono font-semibold text-slate-800">
                    {row.studentNo || '—'}
                  </td>
                  <td className="py-3.5 px-4 text-sm font-semibold text-slate-800">
                    {row.displayLabel}
                  </td>
                  <td className="py-3.5 px-4 text-sm">
                    <div className="inline-flex flex-wrap items-center gap-2">
                      <StatusBadge
                        status={ROSTER_BADGE_STATUS[row.status] || 'idle'}
                        pulse={row.status === ROSTER_STATUSES.SOS}
                      >
                        {row.status}
                      </StatusBadge>
                      {row.late && (
                        <span className="text-xs font-bold text-amber-900">
                          Late
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))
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
