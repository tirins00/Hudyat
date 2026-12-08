import Card from '../ui/Card.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import { ROSTER_STATUSES } from '../../services/HeadcountService.js';

const ROSTER_BADGE_STATUS = Object.freeze({
  [ROSTER_STATUSES.ACCOUNTED]: 'safe',
  [ROSTER_STATUSES.PENDING]: 'pending',
  [ROSTER_STATUSES.UNACCOUNTED]: 'idle',
  [ROSTER_STATUSES.MISSING]: 'danger',
  [ROSTER_STATUSES.SOS]: 'active',
});

/**
 * Live Student Roster table for HeadcountBoard showing each expected student's
 * displayName, studentNo, section/group, and live accountability status
 * (ACCOUNTED, PENDING, UNACCOUNTED, MISSING, or SOS).
 */
export default function HeadcountRosterTable({
  rosterRows = [],
  groupCounts = [],
  selectedGroupKey = null,
  onSelectGroup,
  emptyMessage = 'No expected students in the roster for this selection.',
}) {
  const activeGroup = selectedGroupKey
    ? groupCounts.find((g) => g.key === selectedGroupKey)
    : null;

  return (
    <Card
      aria-label="Live student roster"
      padding="none"
      className="overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 bg-slate-50 border-b border-slate-200">
        <div>
          <h2 className="text-base font-extrabold text-slate-950">
            Student Roster
            {activeGroup ? ` — ${activeGroup.displayLabel}` : ''}
          </h2>
          <p className="text-xs font-semibold text-slate-700">
            {rosterRows.length}{' '}
            {rosterRows.length === 1 ? 'student' : 'students'} shown (updates
            live as check-ins arrive)
          </p>
        </div>

        {groupCounts.length > 1 && onSelectGroup && (
          <div
            role="group"
            aria-label="Filter student roster by section"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              onClick={() => onSelectGroup(null)}
              aria-pressed={selectedGroupKey === null}
              className={`min-h-12 px-3.5 rounded-xl border text-xs font-extrabold transition ${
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
                  onClick={() => onSelectGroup(selected ? null : group.key)}
                  aria-pressed={selected}
                  className={`min-h-12 px-3.5 rounded-xl border text-xs font-extrabold transition ${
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
            {rosterRows.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="py-6 px-4 text-center text-sm font-medium text-slate-700"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rosterRows.map((row) => (
                <tr
                  key={row.studentUid}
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
    </Card>
  );
}
