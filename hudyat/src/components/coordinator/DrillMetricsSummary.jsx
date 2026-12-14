import {
  VERIFICATION_LABELS,
  getVerificationLabel,
} from '../../services/DrillService.js';
import Card from '../ui/Card.jsx';
import StatCard from '../ui/StatCard.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

export const MAX_RECENT_CONFIRMATIONS = 5;

function resolveTimestampMs(entry) {
  if (!entry || typeof entry !== 'object') return 0;
  if (typeof entry.confirmedAtMs === 'number' && Number.isFinite(entry.confirmedAtMs)) {
    return entry.confirmedAtMs;
  }
  const candidate =
    entry.checkedInAt ?? entry.updatedAt ?? entry.updatedAtMillis ?? null;
  if (typeof candidate === 'number' && Number.isFinite(candidate)) {
    return candidate;
  }
  if (candidate instanceof Date) {
    return Number.isNaN(candidate.getTime()) ? 0 : candidate.getTime();
  }
  if (candidate && typeof candidate === 'object') {
    if (typeof candidate.toMillis === 'function') {
      return candidate.toMillis();
    }
    if (typeof candidate.seconds === 'number') {
      return candidate.seconds * 1000;
    }
  }
  return 0;
}

/**
 * Displays expected vs verified response metrics (including QR, Teacher Mark Present,
 * and verified Assisted check-ins) and caps the recent confirmation feed to at most
 * the 5 most recently confirmed students.
 */
export default function DrillMetricsSummary({
  totalStudentsCount = null,
  expectedCount,
  countedResponses = [],
  requiresQrVerification,
  maxRecent = MAX_RECENT_CONFIRMATIONS,
}) {
  const rate =
    expectedCount > 0
      ? Math.round((countedResponses.length / expectedCount) * 100)
      : 0;
  const showTotalStudents = typeof totalStudentsCount === 'number';

  const sortedResponses = [...countedResponses].sort((a, b) => {
    const timeDiff = resolveTimestampMs(b) - resolveTimestampMs(a);
    if (timeDiff !== 0) return timeDiff;
    return 0;
  });

  const recentResponses = sortedResponses.slice(0, maxRecent);
  const remainingCount = Math.max(0, sortedResponses.length - recentResponses.length);

  return (
    <Card title="Expected Entries & Responses" className="space-y-4">
      <div
        className={`grid gap-3 ${
          showTotalStudents ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {showTotalStudents && (
          <StatCard label="Total Students" value={totalStudentsCount} />
        )}
        <StatCard label="Expected" value={expectedCount} />
        <StatCard
          label={requiresQrVerification ? 'Verified' : 'Responses'}
          value={countedResponses.length}
          tone="success"
        />
        <StatCard label="Rate" value={`${rate}%`} />
      </div>

      {countedResponses.length === 0 ? (
        <p className="text-sm font-medium text-slate-600">
          {requiresQrVerification
            ? 'No verified assembly check-ins recorded yet.'
            : 'No step responses recorded yet.'}
        </p>
      ) : (
        <div className="space-y-2.5">
          <ul
            aria-label="Recent verified confirmations"
            className="space-y-2"
          >
            {recentResponses.map((r, i) => {
              const verificationLabel = getVerificationLabel(r);
              const badgeStatus =
                verificationLabel === VERIFICATION_LABELS.ASSISTED
                  ? 'pending'
                  : 'safe';

              return (
                <li
                  key={r.uid || r.studentUid || r.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#15803D]/25 bg-[#F0FDF4] px-3.5 py-2.5 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#15803D] text-xs font-semibold text-white tabular-nums">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {r.displayName || r.uid}
                      </div>
                      <div className="text-xs font-medium text-slate-600 truncate">
                        {r.status}
                        {r.nodeId || r.currentNodeId
                          ? ` · Node: ${r.nodeId || r.currentNodeId}`
                          : ''}
                      </div>
                    </div>
                  </div>
                  {requiresQrVerification && (
                    <StatusBadge status={badgeStatus} className="shrink-0">
                      {verificationLabel}
                    </StatusBadge>
                  )}
                </li>
              );
            })}
          </ul>

          {remainingCount > 0 && (
            <p className="text-xs font-semibold text-slate-600 text-right tabular-nums hudyat-tabular">
              +{remainingCount} more
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
