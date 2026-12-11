import { NODE_TYPES } from '../../types/models.js';
import CampusMapSvg from '../CampusMapSvg.jsx';
import Card from '../ui/Card.jsx';

/**
 * Interactive indoor campus map card with clickable floor-switcher pills
 * and floor-plan image underlay via `<CampusMapSvg>`.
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
}) {
  const floorLabelSuffix =
    selectedFloor === 'route'
      ? 'Route Overview'
      : selectedFloor === 'all'
        ? 'All Floors'
        : `Floor ${selectedFloor}`;
  const cardTitle = buildingLabel
    ? `Indoor Campus Map — ${buildingLabel} (${floorLabelSuffix})`
    : `Indoor Campus Map (${floorLabelSuffix})`;

  return (
    <Card
      title={cardTitle}
      subtitle="Switch floors below or click any room or node to set as start location"
      padding="compact"
      className="lg:col-span-7 space-y-3"
    >
      {onSelectedFloorChange && (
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
                className={`inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border px-4 py-2 text-sm font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E7490] ${
                  isActive
                    ? 'border-[#0B2545] bg-[#0B2545] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F1F5F9]'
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
            className={`inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border px-4 py-2 text-sm font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E7490] ${
              selectedFloor === 'route'
                ? 'border-[#0E7490] bg-[#0E7490] text-white'
                : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F1F5F9]'
            }`}
          >
            Route Overview
          </button>
        </div>
      )}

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
        draggableNodes={false}
        onNodeClick={(node) => {
          if (node.type !== NODE_TYPES.LIFT) {
            onSelectStartNode(node.id);
          }
        }}
      />
    </Card>
  );
}
