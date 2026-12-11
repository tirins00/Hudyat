import { formatDuration } from '../../services/ReportService.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Architectural transit-exit wayfinding board displaying:
 * - Dark Navy destination header with tabular-nums ETA & Distance pill
 * - Red (#B91C1C) blocked-exit warning badges when hazards are active
 * - Clear Green (#15803D) transition CTA straight to Assembly QR Check-In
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
        <div className="bg-[#B91C1C] px-5 py-3 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <HudyatIcon name="warning" className="h-5 w-5 shrink-0" />
            <h2 className="text-base font-extrabold">
              No Safe Evacuation Route Found
            </h2>
          </div>
          <span className="rounded-full bg-white px-3 py-0.5 text-xs font-extrabold text-[#B91C1C]">
            Exit Blocked
          </span>
        </div>

        <div className="p-5 space-y-3 bg-white">
          <p className="text-base sm:text-sm font-bold text-[#991B1B]">
            {route.reason}
          </p>
          <p className="text-base sm:text-sm font-medium text-[#334155]">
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
      {/* Top Wayfinding Pylon Header */}
      <div className="bg-[#0B2545] px-4 py-3.5 sm:px-5 sm:py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#15803D] text-white"
          >
            <HudyatIcon name="pin" className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-300">
              Nearest Assembly Destination
            </p>
            <h2 className="text-xl font-extrabold text-white truncate">
              {route.targetNode?.label || route.targetNodeId}
            </h2>
          </div>
        </div>

        {/* High-Contrast ETA & Distance Wayfinding Pill */}
        <div className="inline-flex items-center gap-3 rounded-xl border border-white/15 bg-[#071931] px-4 py-2 shrink-0 tabular-nums hudyat-tabular">
          <HudyatIcon name="clock" className="h-5 w-5 text-[#38BDF8]" />
          <div>
            <p className="text-[11px] font-semibold text-slate-300 leading-none">
              Est. Walk Time
            </p>
            <p className="hudyat-display mt-0.5 text-lg font-extrabold text-white leading-none">
              {formatDuration(route.estimatedSeconds)}
              <span className="ml-2 text-xs font-semibold text-slate-300">
                (Dist {route.totalWeight})
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Action & Hazard Clearance Band */}
      <div className="bg-white px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status="safe">No Elevators Used</StatusBadge>
          {route.usesStairs && (
            <StatusBadge status="warning" icon="stairs">
              Stairs Only
            </StatusBadge>
          )}
          {blockedCount > 0 && (
            <StatusBadge status="danger">
              {blockedCount} Blocked {blockedCount === 1 ? 'Exit' : 'Exits'} Avoided
            </StatusBadge>
          )}
          <span className="text-sm font-semibold text-[#475569] tabular-nums hudyat-tabular ml-1">
            {route.steps.length} waypoints
            {route.floorsTraversed.length > 0
              ? ` · Floors ${route.floorsTraversed.join(' → ')}`
              : ''}
          </span>
        </div>

        <Button to={checkInPath} variant="success" className="shrink-0">
          <HudyatIcon name="qr" className="h-4 w-4 shrink-0" />
          <span>Arrived? Scan Assembly QR</span>
        </Button>
      </div>
    </Card>
  );
}
