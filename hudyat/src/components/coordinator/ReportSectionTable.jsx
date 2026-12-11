import Card from '../ui/Card.jsx';

/**
 * Section accountability breakdown table for ReportPage with progress bars and tabular-nums.
 */
export default function ReportSectionTable({ sectionBreakdown }) {
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <h3 className="text-base font-bold text-[#0F172A]">
          Section Accountability Breakdown
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]/70 text-[#475569]">
              <th className="px-4 py-3 text-xs font-bold">Section</th>
              <th className="px-4 py-3 text-xs font-bold">Room</th>
              <th className="px-4 py-3 text-right text-xs font-bold">Expected</th>
              <th className="px-4 py-3 text-right text-xs font-bold">Checked In</th>
              <th className="px-4 py-3 text-right text-xs font-bold">Missing</th>
              <th className="px-4 py-3 text-right text-xs font-bold">Rate</th>
              <th className="px-4 py-3 text-right text-xs font-bold">
                QR / Tchr / Peer
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {sectionBreakdown.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-6 text-center font-medium text-[#475569]"
                >
                  No expected section entries recorded for this drill.
                </td>
              </tr>
            ) : (
              sectionBreakdown.map((sec) => (
                <tr key={sec.sectionId || sec.sectionName} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-3 font-bold text-[#0F172A]">
                    {sec.sectionName}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#475569]">
                    {sec.roomLabel}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums hudyat-tabular">
                    {sec.expected}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-[#15803D] tabular-nums hudyat-tabular">
                    {sec.checkedIn}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-bold tabular-nums hudyat-tabular ${
                      sec.unaccounted > 0 ? 'text-[#B91C1C]' : 'text-[#475569]'
                    }`}
                  >
                    {sec.unaccounted}
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums hudyat-tabular text-[#0B2545]">
                    {sec.rate}%
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-[#475569] tabular-nums hudyat-tabular">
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
