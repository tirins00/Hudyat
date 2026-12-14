import { useEffect, useState } from 'react';
import { NODE_TYPES } from '../../types/models.js';
import CampusMapSvg from '../CampusMapSvg.jsx';
import Card from '../ui/Card.jsx';

function ExpandIcon({ className = 'h-5 w-5' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

function CollapseIcon({ className = 'h-5 w-5' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <polyline points="4 14 10 14 10 20" />
      <polyline points="20 10 14 10 14 4" />
      <line x1="14" y1="10" x2="21" y2="3" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

/**
 * Interactive indoor campus map card with clickable floor-switcher pills,
 * floor-plan image underlay via `<CampusMapSvg>`, and Full Screen expansion
 * (`fixed inset-0 z-50 bg-white`) with Escape key support.
 */
export default function RouteMapCard({
  mapNodes,
  mapEdges,
  floorPlans,
  floors = [],
  selectedBuilding = 'all',
  buildingLabel = '',
  selectedFloor = 'all',
  onSelectedFloorChange,
  route,
  startNodeId,
  selectedNodeId = '',
  blockedNodeIds,
  blockedEdgeIds,
  onSelectStartNode,
  initialFullScreen = false,
}) {
  const [isFullScreen, setIsFullScreen] = useState(Boolean(initialFullScreen));

  useEffect(() => {
    if (!isFullScreen || typeof window === 'undefined') {
      return undefined;
    }

    const previousOverflow =
      typeof document !== 'undefined' ? document.body.style.overflow : '';
    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsFullScreen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (typeof document !== 'undefined') {
        document.body.style.overflow = previousOverflow;
      }
    };
  }, [isFullScreen]);

  const floorLabelSuffix =
    selectedFloor === 'route'
      ? 'Route Overview'
      : selectedFloor === 'all'
        ? 'All Floors'
        : `Floor ${selectedFloor}`;
  const cardTitle = buildingLabel
    ? `Indoor Campus Map — ${buildingLabel} (${floorLabelSuffix})`
    : `Indoor Campus Map (${floorLabelSuffix})`;

  const floorSwitcherPills = onSelectedFloorChange ? (
    <div
      role="group"
      aria-label="Map floor switcher"
      className="flex flex-wrap items-center gap-2"
    >
      {floors.map((floor) => {
        const floorStr = String(floor);
        const isActive = String(selectedFloor) === floorStr;
        return (
          <button
            key={floorStr}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelectedFloorChange(floorStr)}
            className={`inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${
              isActive
                ? 'border-navy bg-navy text-white'
                : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
            }`}
          >
            Floor {floor}
          </button>
        );
      })}

      <button
        type="button"
        aria-pressed={selectedFloor === 'route'}
        onClick={() => onSelectedFloorChange('route')}
        className={`inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${
          selectedFloor === 'route'
            ? 'border-signal bg-signal text-white'
            : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
        }`}
      >
        Route Overview
      </button>
    </div>
  ) : null;

  const mapElement = (
    <CampusMapSvg
      mapNodes={mapNodes}
      mapEdges={mapEdges}
      floorPlans={floorPlans}
      selectedBuilding={selectedBuilding}
      selectedFloor={selectedFloor}
      route={route}
      startNodeId={startNodeId}
      selectedNodeId={selectedNodeId}
      blockedNodeIds={blockedNodeIds}
      blockedEdgeIds={blockedEdgeIds}
      enableZoomPan
      fullScreen={isFullScreen}
      draggableNodes={false}
      onNodeClick={(node) => {
        if (node.type !== NODE_TYPES.LIFT) {
          onSelectStartNode(node.id);
        }
      }}
    />
  );

  if (isFullScreen) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={cardTitle}
        className="fixed inset-0 z-50 bg-white flex flex-col pt-[var(--hudyat-sat)] pb-[var(--hudyat-sab)] pl-[var(--hudyat-sal)] pr-[var(--hudyat-sar)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-navy truncate">
              {cardTitle}
            </h2>
            <p className="text-xs font-medium text-slate-600">
              Pinch or use controls to zoom · Drag to pan · Press Esc to exit
            </p>
          </div>

          <button
            type="button"
            aria-label="Exit Full Screen"
            title="Exit Full Screen"
            onClick={() => setIsFullScreen(false)}
            className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-navy bg-navy px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal cursor-pointer"
          >
            <CollapseIcon className="h-4 w-4 shrink-0" />
            <span>Exit Full Screen</span>
          </button>
        </div>

        {floorSwitcherPills && (
          <div className="border-b border-slate-200 bg-white px-4 py-2.5 overflow-x-auto">
            {floorSwitcherPills}
          </div>
        )}

        <div className="flex-1 min-h-0 flex flex-col p-3 sm:p-4">
          {mapElement}
        </div>
      </div>
    );
  }

  return (
    <Card
      title={cardTitle}
      subtitle="Switch floors below or click any room or node to set as start location"
      padding="compact"
      className="lg:col-span-7 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {floorSwitcherPills || <div />}

        <button
          type="button"
          aria-label="Full Screen Map"
          title="Full Screen Map"
          onClick={() => setIsFullScreen(true)}
          className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal cursor-pointer"
        >
          <ExpandIcon className="h-4 w-4 shrink-0 text-signal" />
          <span>Full Screen</span>
        </button>
      </div>

      {mapElement}
    </Card>
  );
}
