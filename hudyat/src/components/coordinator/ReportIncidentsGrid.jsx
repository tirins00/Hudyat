import { formatDuration } from '../../services/ReportService.js';
import { SOS_STATUSES } from '../../types/models.js';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Unaccounted students table and SOS incident log side-by-side cards for ReportPage.
 */
export default function ReportIncidentsGrid({
  unaccountedStudents,
  sosIncidents,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card padding="none" className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            Unaccounted Students ({unaccountedStudents.length})
          </h3>
          <StatusBadge
            status={unaccountedStudents.length > 0 ? 'danger' : 'safe'}
          >
            {unaccountedStudents.length}
          </StatusBadge>
        </div>
        {unaccountedStudents.length === 0 ? (
          <p className="p-5 text-sm font-semibold text-[#14532D] bg-[#F0FDF4] flex items-center gap-2">
            <HudyatIcon
              name="check-circle"
              className="h-5 w-5 shrink-0 text-[#15803D]"
            />
            <span>All expected students were accounted for in this drill.</span>
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-[#FEF2F2]/70 text-[#7F1D1D]">
                  <th className="px-4 py-2.5 text-xs font-semibold">Student</th>
                  <th className="px-4 py-2.5 text-xs font-semibold">Section</th>
                  <th className="px-4 py-2.5 text-xs font-semibold">Room</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {unaccountedStudents.map((stu) => (
                  <tr key={stu.studentUid} className="bg-[#FEF2F2]/30">
                    <td className="px-4 py-2.5 font-semibold text-[#991B1B]">
                      {stu.displayName}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {stu.sectionName}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-600">
                      {stu.roomLabel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card padding="none" className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            SOS Incident Log ({sosIncidents.length})
          </h3>
          <StatusBadge status={sosIncidents.length > 0 ? 'warning' : 'safe'}>
            {sosIncidents.length}
          </StatusBadge>
        </div>
        {sosIncidents.length === 0 ? (
          <p className="p-5 text-sm font-medium text-slate-600">
            No SOS incidents were reported during this drill.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {sosIncidents.map((sos) => (
              <li
                key={sos.id || `${sos.uid}-${sos.nodeId}`}
                className="p-4 space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {sos.nodeLabel}
                    {sos.floor !== null ? ` · Floor ${sos.floor}` : ''}
                  </p>
                  <StatusBadge
                    status={
                      sos.status === SOS_STATUSES.RESOLVED
                        ? 'resolved'
                        : sos.status === SOS_STATUSES.ACKNOWLEDGED
                          ? 'acknowledged'
                          : 'active'
                    }
                  >
                    {sos.status}
                  </StatusBadge>
                </div>
                {sos.message && (
                  <p className="text-sm font-medium text-slate-700">
                    {sos.message}
                  </p>
                )}
                <p className="text-xs font-semibold text-slate-600 tabular-nums hudyat-tabular">
                  User: {sos.uid} · Response:{' '}
                  {formatDuration(sos.responseTimeSec)} · Resolution:{' '}
                  {formatDuration(sos.resolutionTimeSec)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
