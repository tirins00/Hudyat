import Card from '../ui/Card.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Group accountability breakdown table for HeadcountBoard.
 * Clicking a group row selects/toggles that section in the Student Roster below.
 */
export default function HeadcountGroupTable({
  groupCounts,
  isDeadlinePassed = false,
  selectedGroupKey = null,
  onSelectGroup,
  emptyMessage = 'No expected entries recorded for this drill yet.',
}) {
  return (
    <Card
      aria-label="Headcount by group"
      padding="none"
      className="overflow-hidden"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <th
                scope="col"
                className="py-3.5 px-4 text-xs font-extrabold uppercase tracking-wider"
              >
                Group
              </th>
              <th
                scope="col"
                className="py-3.5 px-4 text-xs font-extrabold uppercase tracking-wider"
              >
                Expected
              </th>
              <th
                scope="col"
                className="py-3.5 px-4 text-xs font-extrabold uppercase tracking-wider"
              >
                Accounted
              </th>
              <th
                scope="col"
                className="py-3.5 px-4 text-xs font-extrabold uppercase tracking-wider"
              >
                Missing
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-900">
            {groupCounts.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="py-6 px-4 text-center text-sm font-medium text-slate-700"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              groupCounts.map((group) => {
                const isSelected = selectedGroupKey === group.key;
                const unaccountedCount = Number(group.unaccounted ?? 0);
                return (
                  <tr
                    key={group.key}
                    className={
                      isSelected
                        ? 'bg-amber-50/70 hover:bg-amber-50'
                        : 'hover:bg-slate-50/70'
                    }
                  >
                    <td className="py-2.5 px-4 text-sm font-bold text-slate-950">
                      {onSelectGroup ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectGroup(isSelected ? null : group.key)
                          }
                          aria-pressed={isSelected}
                          className="min-h-12 inline-flex flex-wrap items-center gap-2 text-left font-bold text-slate-950 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded-lg px-1 -ml-1"
                        >
                          <span>{group.displayLabel}</span>
                          {group.pending > 0 && (
                            <StatusBadge status="pending">
                              {group.pending} pending peer
                            </StatusBadge>
                          )}
                        </button>
                      ) : (
                        <>
                          <span>{group.displayLabel}</span>
                          {group.pending > 0 && (
                            <StatusBadge status="pending" className="ml-2">
                              {group.pending} pending peer
                            </StatusBadge>
                          )}
                        </>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-sm font-semibold tabular-nums">
                      {group.expected}
                    </td>
                    <td className="py-3.5 px-4 text-sm font-semibold tabular-nums text-emerald-900">
                      {group.accounted}
                    </td>
                    <td
                      className={
                        group.missing > 0
                          ? 'py-3.5 px-4 text-sm font-extrabold tabular-nums text-red-700'
                          : 'py-3.5 px-4 text-sm font-semibold tabular-nums text-slate-700'
                      }
                    >
                      <span>{group.missing}</span>
                      {!isDeadlinePassed && unaccountedCount > 0 && (
                        <span className="ml-2 text-xs font-semibold text-slate-600">
                          ({unaccountedCount} unaccounted)
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
