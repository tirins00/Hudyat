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
            <div className="flex justify-between text-sm font-semibold text-slate-900">
              <span>{item.label}</span>
              <span className="tabular-nums hudyat-tabular">
                {item.count} ({item.percent}%)
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-signal transition-all"
                style={{ width: `${Math.min(100, item.percent)}%` }}
              />
            </div>
          </div>
        ))}
      </Card>

      <Card title="Assembly Area Utilization">
        {assemblyBreakdown.length === 0 ? (
          <p className="text-sm font-medium text-slate-600">
            No check-ins recorded yet.
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="px-3 py-2.5 text-xs font-semibold text-slate-600">
                  Assembly Zone
                </th>
                <th className="px-3 py-2.5 text-right text-xs font-semibold text-slate-600">
                  Check-Ins
                </th>
                <th className="px-3 py-2.5 text-right text-xs font-semibold text-slate-600">
                  Share
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {assemblyBreakdown.map((asm) => (
                <tr key={asm.assemblyNodeId} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-semibold text-slate-900">
                    {asm.label}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums hudyat-tabular text-navy">
                    {asm.count}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums hudyat-tabular text-slate-600">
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
