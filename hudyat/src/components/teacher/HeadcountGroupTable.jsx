import Card from '../ui/Card.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Group accountability breakdown table for HeadcountBoard with live green
 * progress bars and tabular-nums headcount columns.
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
      <div className="px-4 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[#0F172A]">
          Accountability by Class / Section
        </h2>
        <span className="text-xs font-semibold text-[#475569] tabular-nums hudyat-tabular">
          {groupCounts.length} {groupCounts.length === 1 ? 'group' : 'groups'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC]/70 border-b border-[#E2E8F0] text-[#475569]">
              <th scope="col" className="py-2.5 px-3 sm:py-3 sm:px-4 text-xs font-bold">
                Group
              </th>
              <th scope="col" className="hidden sm:table-cell py-3 px-4 text-xs font-bold">
                Progress
              </th>
              <th scope="col" className="py-2.5 px-2.5 sm:py-3 sm:px-4 text-xs font-bold text-right">
                Expected
              </th>
              <th scope="col" className="py-2.5 px-2.5 sm:py-3 sm:px-4 text-xs font-bold text-right">
                Accounted
              </th>
              <th scope="col" className="py-2.5 px-3 sm:py-3 sm:px-4 text-xs font-bold text-right">
                Missing
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-[#0F172A]">
            {groupCounts.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="py-6 px-4 text-center text-sm font-medium text-[#475569]"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              groupCounts.map((group) => {
                const isSelected = selectedGroupKey === group.key;
                const unaccountedCount = Number(group.unaccounted ?? 0);
                const pct =
                  group.expected > 0
                    ? Math.min(
                        100,
                        Math.round((group.accounted / group.expected) * 100),
                      )
                    : 0;
                const barColor =
                  group.missing > 0
                    ? 'bg-[#B91C1C]'
                    : pct === 100
                      ? 'bg-[#15803D]'
                      : 'bg-[#0E7490]';

                return (
                  <tr
                    key={group.key}
                    className={
                      isSelected
                        ? 'bg-[#F0F9FF]'
                        : group.missing > 0
                          ? 'bg-[#FEF2F2]/35 hover:bg-[#FEF2F2]/60'
                          : 'hover:bg-[#F8FAFC]'
                    }
                  >
                    <td className="py-2.5 px-3 sm:px-4 text-sm font-bold text-[#0F172A]">
                      {onSelectGroup ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectGroup(isSelected ? null : group.key)
                          }
                          aria-pressed={isSelected}
                          className="min-h-12 inline-flex flex-wrap items-center gap-2 text-left font-bold text-[#0B2545] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7490] rounded-lg px-1 -ml-1 cursor-pointer"
                        >
                          <span>{group.displayLabel}</span>
                          {group.pending > 0 && (
                            <StatusBadge status="pending">
                              {group.pending} pending peer
                            </StatusBadge>
                          )}
                        </button>
                      ) : (
                        <div className="inline-flex flex-wrap items-center gap-2">
                          <span>{group.displayLabel}</span>
                          {group.pending > 0 && (
                            <StatusBadge status="pending">
                              {group.pending} pending peer
                            </StatusBadge>
                          )}
                        </div>
                      )}
                      {/* Compact inline progress bar on mobile (< sm) */}
                      <div className="mt-1.5 flex items-center gap-2 sm:hidden">
                        <div
                          aria-hidden="true"
                          className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E2E8F0]"
                        >
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-bold text-[#475569] tabular-nums">
                          {pct}%
                        </span>
                      </div>
                    </td>

                    <td className="hidden sm:table-cell py-3 px-4 min-w-[140px]">
                      <div className="flex items-center gap-2.5">
                        <div
                          aria-hidden="true"
                          className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E2E8F0]"
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-10 text-right text-xs font-bold text-[#475569] tabular-nums hudyat-tabular">
                          {pct}%
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-2.5 sm:py-3.5 sm:px-4 text-right text-sm font-semibold tabular-nums hudyat-tabular">
                      {group.expected}
                    </td>

                    <td className="py-3 px-2.5 sm:py-3.5 sm:px-4 text-right text-sm font-bold tabular-nums hudyat-tabular text-[#15803D]">
                      {group.accounted}
                    </td>

                    <td
                      className={
                        group.missing > 0
                          ? 'py-3 px-3 sm:py-3.5 sm:px-4 text-right text-sm font-extrabold tabular-nums hudyat-tabular text-[#B91C1C]'
                          : 'py-3 px-3 sm:py-3.5 sm:px-4 text-right text-sm font-semibold tabular-nums hudyat-tabular text-[#475569]'
                      }
                    >
                      <span>{group.missing}</span>
                      {!isDeadlinePassed && unaccountedCount > 0 && (
                        <span className="ml-2 text-xs font-medium text-[#475569]">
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
