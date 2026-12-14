import Card from '../ui/Card.jsx';

/**
 * Section accountability breakdown table for ReportPage with progress bars and tabular-nums.
 */
export default function ReportSectionTable({ sectionBreakdown }) {
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
        <h3 className="text-base font-bold text-slate-900">
          Section Accountability Breakdown
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
              <th className="px-4 py-3 text-xs font-semibold">Section</th>
              <th className="px-4 py-3 text-xs font-semibold">Room</th>
              <th className="px-4 py-3 text-right text-xs font-semibold">Expected</th>
              <th className="px-4 py-3 text-right text-xs font-semibold">Checked In</th>
              <th className="px-4 py-3 text-right text-xs font-semibold">Missing</th>
              <th className="px-4 py-3 text-right text-xs font-semibold">Rate</th>
              <th className="px-4 py-3 text-right text-xs font-semibold">
                QR / Tchr / Peer
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {sectionBreakdown.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-6 text-center font-medium text-slate-600"
                >
                  No expected section entries recorded for this drill.
                </td>
              </tr>
            ) : (
              sectionBreakdown.map((sec) => (
                <tr key={sec.sectionId || sec.sectionName} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {sec.sectionName}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-600">
                    {sec.roomLabel}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums hudyat-tabular">
                    {sec.expected}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-[#15803D] tabular-nums hudyat-tabular">
                    {sec.checkedIn}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-semibold tabular-nums hudyat-tabular ${
                      sec.unaccounted > 0 ? 'text-[#B91C1C]' : 'text-slate-600'
                    }`}
                  >
                    {sec.unaccounted}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums hudyat-tabular text-navy">
                    {sec.rate}%
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-600 tabular-nums hudyat-tabular">
                    {sec.qrCount} / {sec.teacherCount} / {sec.peerCount}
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
