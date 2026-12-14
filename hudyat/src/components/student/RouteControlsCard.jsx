import { useMemo, useState } from 'react';
import { NODE_TYPES } from '../../types/models.js';
import { partitionRelevantBlockableNodes } from '../../utils/campusMapFilters.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ErrorBanner from '../ui/ErrorBanner.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import StatusBanner from '../ui/StatusBanner.jsx';

/**
 * Location selectors, optional room QR entry, accessibility toggle,
 * and dynamic building-scoped blocked-exit simulator (filtered to relevant
 * route/floor/exit/blocked checkpoints by default).
 * On mobile (< md), secondary options & hazard toggles compress into a clean
 * expandable drawer so the evacuation route & map remain immediately visible.
 */
export default function RouteControlsCard({
  campusId,
  mapNodes,
  assemblyNodes,
  activeBuildingLabel = '',
  blockableNodes,
  route = null,
  selectedFloor = null,
  startNodeId,
  onStartNodeChange,
  targetNodeId,
  onTargetNodeChange,
  qrInput,
  onQrInputChange,
  onApplyQrLocation,
  qrFeedback,
  accessibleOnly,
  onAccessibleOnlyChange,
  blockedNodeIds,
  onToggleBlockedNode,
  onClearBlockedNodes,
  initialShowQrPanel = false,
  initialShowAllCheckpoints = false,
}) {
  const [showQrPanel, setShowQrPanel] = useState(initialShowQrPanel);
  const [showMobileOptions, setShowMobileOptions] = useState(false);
  const [showAllCheckpoints, setShowAllCheckpoints] = useState(
    initialShowAllCheckpoints,
  );

  const effectiveFloor = useMemo(() => {
    if (
      selectedFloor !== null &&
      selectedFloor !== undefined &&
      selectedFloor !== '' &&
      selectedFloor !== 'all' &&
      selectedFloor !== 'route' &&
      Number.isFinite(Number(selectedFloor))
    ) {
      return Number(selectedFloor);
    }
    const startNode = Array.isArray(mapNodes)
      ? mapNodes.find((n) => n.id === startNodeId)
      : null;
    return typeof startNode?.floor === 'number' ? startNode.floor : null;
  }, [selectedFloor, mapNodes, startNodeId]);

  const { relevantNodes, extraNodes, allSortedNodes } = useMemo(
    () =>
      partitionRelevantBlockableNodes(blockableNodes, {
        route,
        selectedFloor: effectiveFloor,
        blockedNodeIds,
      }),
    [blockableNodes, route, effectiveFloor, blockedNodeIds],
  );

  const visibleBlockableNodes = showAllCheckpoints
    ? allSortedNodes
    : relevantNodes;

  return (
    <Card aria-label="Route controls" padding="none" className="p-3 sm:p-4 space-y-2.5 sm:space-y-3.5">
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <div className="min-w-0">
          <label
            htmlFor="route-start-node"
            className="block text-[11px] sm:text-xs font-semibold text-slate-600 mb-1 truncate"
          >
            Current Location (No GPS)
          </label>
          <select
            id="route-start-node"
            value={startNodeId}
            onChange={(e) => onStartNodeChange(e.target.value)}
            className="hudyat-input px-2.5 sm:px-3.5 text-sm font-semibold"
          >
            {mapNodes
              .filter((n) => n.type !== NODE_TYPES.LIFT)
              .map((node) => (
                <option key={node.id} value={node.id}>
                  {node.label} ({node.id} · F{node.floor})
                </option>
              ))}
          </select>
        </div>

        <div className="min-w-0">
          <label
            htmlFor="route-target-node"
            className="block text-[11px] sm:text-xs font-semibold text-slate-600 mb-1 truncate"
          >
            Assembly Destination
          </label>
          <select
            id="route-target-node"
            value={targetNodeId}
            onChange={(e) => onTargetNodeChange(e.target.value)}
            className="hudyat-input px-2.5 sm:px-3.5 text-sm font-semibold"
          >
            <option value="">Nearest Assembly Area</option>
            {assemblyNodes.map((node) => (
              <option key={node.id} value={node.id}>
                {node.label} ({node.id})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mobile compact toggle to keep route map visible above the fold */}
      <div className="flex items-center justify-between gap-2 md:hidden">
        <button
          type="button"
          onClick={() => setShowMobileOptions((prev) => !prev)}
          aria-expanded={showMobileOptions}
          className="inline-flex min-h-12 flex-1 items-center justify-between gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <HudyatIcon name="warning" className="h-4 w-4 text-signal" />
            <span>
              Options &amp; Blocked Exits
              {blockedNodeIds.length > 0 ? ` (${blockedNodeIds.length})` : ''}
            </span>
          </span>
          <span aria-hidden="true" className="text-signal">
            {showMobileOptions ? 'Hide ▲' : 'Show ▼'}
          </span>
        </button>
      </div>

      {/* Secondary Controls: always shown on md+, collapsible on mobile */}
      <div
        className={`${
          showMobileOptions ? 'block' : 'hidden md:block'
        } space-y-3.5`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 md:pt-3 md:border-t md:border-slate-200">
          <label className="inline-flex min-h-12 items-center gap-2.5 cursor-pointer text-xs sm:text-sm font-semibold text-slate-900 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2">
            <input
              type="checkbox"
              checked={accessibleOnly}
              onChange={(e) => onAccessibleOnlyChange(e.target.checked)}
              className="h-5 w-5 rounded border-navy accent-navy"
            />
            Step-free accessible route only (avoid stairs)
          </label>

          <Button
            type="button"
            variant={showQrPanel ? 'primary' : 'secondary'}
            size="sm"
            aria-expanded={showQrPanel}
            onClick={() => setShowQrPanel((prev) => !prev)}
            className="min-h-12"
          >
            <HudyatIcon name="qr" className="h-4 w-4 shrink-0" />
            <span>{showQrPanel ? 'Hide Room QR Input' : 'Scan Room QR'}</span>
          </Button>
        </div>

        {showQrPanel && (
          <div className="space-y-2.5 rounded-xl border border-slate-300 bg-slate-50 p-3">
            <form
              onSubmit={onApplyQrLocation}
              className="flex flex-col sm:flex-row gap-2"
            >
              <label htmlFor="route-qr-input" className="sr-only">
                Enter Room or Corridor QR Payload
              </label>
              <input
                id="route-qr-input"
                type="text"
                value={qrInput}
                onChange={(e) => onQrInputChange(e.target.value)}
                placeholder={`Scan/paste QR: HUDYAT|${campusId}|room|NGE-301`}
                className="hudyat-input flex-1"
              />
              <Button type="submit" variant="primary" className="min-h-12">
                Set via QR
              </Button>
            </form>

            {qrFeedback.text &&
              (qrFeedback.type === 'error' ? (
                <ErrorBanner message={qrFeedback.text} />
              ) : (
                <StatusBanner tone="success" message={qrFeedback.text} />
              ))}
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              Blocked Exits / Hazard Rerouting
              {activeBuildingLabel ? ` — ${activeBuildingLabel}` : ''}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {extraNodes.length > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-expanded={showAllCheckpoints}
                  onClick={() => setShowAllCheckpoints((prev) => !prev)}
                  className="min-h-12"
                >
                  {showAllCheckpoints
                    ? 'Show relevant only'
                    : `Show all checkpoints (+${extraNodes.length})`}
                </Button>
              )}
              {blockedNodeIds.length > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onClearBlockedNodes}
                  className="min-h-12"
                >
                  Clear blocked ({blockedNodeIds.length})
                </Button>
              )}
            </div>
          </div>

          {blockableNodes.length === 0 ? (
            <p className="text-sm font-medium text-slate-600">
              No corridors, stairs, or exits configured for{' '}
              {activeBuildingLabel || 'this location'} yet.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {visibleBlockableNodes.map((node) => {
                const isBlocked = blockedNodeIds.includes(node.id);
                return (
                  <Button
                    key={node.id}
                    variant={isBlocked ? 'danger' : 'secondary'}
                    size="sm"
                    aria-pressed={isBlocked}
                    onClick={() => onToggleBlockedNode(node.id)}
                    className="rounded-full"
                  >
                    {isBlocked && (
                      <HudyatIcon
                        name="warning"
                        className="h-3.5 w-3.5 shrink-0"
                      />
                    )}
                    <span>
                      {isBlocked ? 'BLOCKED: ' : 'Block '}
                      {node.label}
                    </span>
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
