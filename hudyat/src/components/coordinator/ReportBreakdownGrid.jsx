import Card from '../ui/Card.jsx';

/**
 * Side-by-side Check-In Method Breakdown and Assembly Area Utilization cards.
 */
export default function ReportBreakdownGrid({
  methodBreakdown,
  assemblyBreakdown,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card title="Check-In Method Breakdown" className="space-y-3.5">
        {methodBreakdown.map((item) => (
          <div key={item.method} className="space-y-1.5">
            <div className="flex justify-between text-sm font-bold text-[#0F172A]">
              <span>{item.label}</span>
              <span className="tabular-nums hudyat-tabular">
                {item.count} ({item.percent}%)
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
              <div
                className="h-full rounded-full bg-[#0E7490] transition-all"
                style={{ width: `${Math.min(100, item.percent)}%` }}
              />
            </div>
          </div>
        ))}
      </Card>

      <Card title="Assembly Area Utilization">
        {assemblyBreakdown.length === 0 ? (
          <p className="text-sm font-medium text-[#475569]">
            No check-ins recorded yet.
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                <th className="px-3 py-2.5 text-xs font-bold text-[#475569]">
                  Assembly Zone
                </th>
                <th className="px-3 py-2.5 text-right text-xs font-bold text-[#475569]">
                  Check-Ins
                </th>
                <th className="px-3 py-2.5 text-right text-xs font-bold text-[#475569]">
                  Share
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {assemblyBreakdown.map((asm) => (
                <tr key={asm.assemblyNodeId} className="hover:bg-[#F8FAFC]">
                  <td className="px-3 py-2.5 font-bold text-[#0F172A]">
                    {asm.label}
                  </td>
                  <td className="px-3 py-2.5 text-right font-extrabold tabular-nums hudyat-tabular text-[#0B2545]">
                    {asm.count}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums hudyat-tabular text-[#475569]">
                    {asm.sharePercent}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
