import { formatDuration } from '../../services/ReportService.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Compact architectural transit-exit wayfinding board:
 * - Un-truncated destination header + inline ETA/Distance pill
 * - Red (#B91C1C) blocked-exit warning badges when hazards are active
 * - Direct Green (#15803D) transition CTA straight to Assembly QR Check-In
 */
export default function RouteSummaryBanner({
  route,
  blockedCount = 0,
  checkInPath = '/student/step',
}) {
  if (!route) return null;

  if (!route.reachable) {
    return (
      <Card
        role="alert"
        tone="danger"
        padding="none"
        className="overflow-hidden border-2 border-[#B91C1C]"
      >
        <div className="bg-[#B91C1C] px-4 py-3 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HudyatIcon name="warning" className="h-5 w-5 shrink-0" />
            <h2 className="text-base font-extrabold">
              No Safe Evacuation Route Found
            </h2>
          </div>
          <span className="rounded-full bg-white px-3 py-0.5 text-xs font-extrabold text-[#B91C1C]">
            Exit Blocked
          </span>
        </div>

        <div className="p-4 space-y-2.5 bg-white">
          <p className="text-sm font-bold text-[#991B1B]">{route.reason}</p>
          <p className="text-sm font-medium text-[#334155]">
            Stay away from glass and hazards, never use elevators, and alert
            campus responders immediately.
          </p>

          <div className="pt-1">
            <Button to="/student/sos" variant="danger">
              <HudyatIcon name="sos-bell" className="h-4 w-4 shrink-0" />
              <span>Open Emergency SOS</span>
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card
      aria-label="Route summary"
      padding="none"
      className="overflow-hidden border-2 border-[#0B2545]"
    >
      {/* Compact Wayfinding Pylon Header */}
      <div className="bg-[#0B2545] px-3.5 py-3 sm:px-5 sm:py-3.5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg bg-[#15803D] text-white"
          >
            <HudyatIcon name="pin" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-300 leading-tight">
              Assembly Destination
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-white leading-snug">
              {route.targetNode?.label || route.targetNodeId}
            </h2>
          </div>
        </div>

        {/* Compact Inline ETA & Distance Pill */}
        <div className="inline-flex items-center justify-between sm:justify-start gap-2 rounded-lg border border-white/15 bg-[#071931] px-3 py-1.5 shrink-0 tabular-nums hudyat-tabular">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <HudyatIcon name="clock" className="h-4 w-4 text-[#38BDF8]" />
            <span>ETA</span>
          </span>
          <span className="hudyat-display text-sm sm:text-base font-extrabold text-white">
            {formatDuration(route.estimatedSeconds)}
          </span>
          <span className="text-xs font-semibold text-slate-300">
            · Dist {route.totalWeight}
          </span>
        </div>
      </div>

      {/* Compact Action & Hazard Clearance Band */}
      <div className="bg-white px-3.5 py-3 sm:px-5 sm:py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <StatusBadge status="safe">No Elevators</StatusBadge>
          {route.usesStairs && (
            <StatusBadge status="warning" icon="stairs">
              Stairs Only
            </StatusBadge>
          )}
          {blockedCount > 0 && (
            <StatusBadge status="danger">
              {blockedCount} Blocked {blockedCount === 1 ? 'Exit' : 'Exits'}
            </StatusBadge>
          )}
          <span className="text-xs font-semibold text-[#475569] tabular-nums hudyat-tabular ml-0.5">
            {route.steps.length} steps
            {route.floorsTraversed.length > 0
              ? ` · F${route.floorsTraversed.join('→')}`
              : ''}
          </span>
        </div>

        <Button
          to={checkInPath}
          variant="success"
          size="sm"
          className="w-full lg:w-auto shrink-0 text-sm"
        >
          <HudyatIcon name="qr" className="h-4 w-4 shrink-0" />
          <span>Arrived? Scan Assembly QR</span>
        </Button>
      </div>
    </Card>
  );
}
