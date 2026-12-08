import { NODE_TYPES } from '../../types/models.js';
import CampusMapSvg from '../CampusMapSvg.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ErrorBanner from '../ui/ErrorBanner.jsx';
import StatusBanner from '../ui/StatusBanner.jsx';

/**
 * Interactive single-building / single-floor indoor graph preview, visual
 * Connect Nodes mode, drag-and-drop node repositioning, and Dijkstra test card.
 */
export default function CampusGraphPreviewCard({
  isAdmin,
  buildings = [],
  mapNodes,
  mapEdges,
  floorPlans,
  selectedBuilding = '',
  onSelectedBuildingChange,
  floors = [],
  selectedFloor = '1',
  onSelectedFloorChange,
  testStartNodeId,
  onTestStartNodeChange,
  testBlockedIds,
  onToggleTestBlocked,
  onClearTestBlocked,
  pickCoordsOnMap = false,
  onTogglePickCoords,
  onCanvasPickCoords,
  connectMode = false,
  connectSourceNodeId = '',
  onToggleConnectMode,
  onConnectNodeClick,
  onNodePositionCommit,
  previewRoute,
}) {
  const helperSubtitle = connectMode
    ? connectSourceNodeId
      ? `Connecting from ${connectSourceNodeId} — click a target node to create an edge.`
      : 'Connect Nodes active — click a starting node, then click a target node to create an edge.'
    : pickCoordsOnMap
      ? 'Click anywhere on the map canvas to populate (x, y) coordinates in the Node form below.'
      : isAdmin
        ? 'Drag nodes to reposition them on the floor plan, toggle Connect Nodes to link nodes visually, or click a node to test routing.'
        : 'Select a test start node or click a node on the map to verify shortest evacuation routing.';

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-950">
            Interactive Graph Preview &amp; Dijkstra Test
          </h2>
          <p className="text-xs font-bold text-slate-600">{helperSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSelectedBuildingChange && (
            <select
              aria-label="Map building filter"
              value={selectedBuilding}
              onChange={(e) => onSelectedBuildingChange(e.target.value)}
              className="min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              {buildings.length === 0 ? (
                <option value="">No buildings yet</option>
              ) : (
                buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code || b.id} — {b.name}
                  </option>
                ))
              )}
            </select>
          )}

          <select
            aria-label="Map floor filter"
            value={String(selectedFloor)}
            onChange={(e) => onSelectedFloorChange(e.target.value)}
            className="min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
          >
            {floors.length === 0 ? (
              <option value="1">Floor 1</option>
            ) : (
              floors.map((f) => (
                <option key={f} value={String(f)}>
                  Floor {f}
                </option>
              ))
            )}
          </select>

          <select
            aria-label="Test start node"
            value={testStartNodeId}
            onChange={(e) => onTestStartNodeChange(e.target.value)}
            className="min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
          >
            <option value="">No Route Overlay</option>
            {mapNodes
              .filter((n) => n.type !== NODE_TYPES.LIFT)
              .map((n) => (
                <option key={n.id} value={n.id}>
                  Test from: {n.label} ({n.id})
                </option>
              ))}
          </select>

          {isAdmin && onToggleConnectMode && (
            <Button
              variant={connectMode ? 'primary' : 'secondary'}
              size="sm"
              aria-pressed={connectMode}
              onClick={onToggleConnectMode}
            >
              {connectMode ? 'Exit Connect Nodes' : 'Connect Nodes'}
            </Button>
          )}

          {isAdmin && (
            <Button
              variant={pickCoordsOnMap ? 'primary' : 'secondary'}
              size="sm"
              aria-pressed={pickCoordsOnMap}
              onClick={onTogglePickCoords}
            >
              {pickCoordsOnMap
                ? 'Picking (x, y) — Click Map'
                : 'Pick (x, y) from Map'}
            </Button>
          )}
        </div>
      </div>

      {connectMode && (
        <StatusBanner
          tone="info"
          message={
            connectSourceNodeId
              ? `Connecting from ${connectSourceNodeId} — click a target node to create an edge (or click ${connectSourceNodeId} again to cancel).`
              : 'Connect Nodes mode: click the first node on the map, then click a second node to link them.'
          }
        />
      )}

      {previewRoute &&
        (previewRoute.reachable ? (
          <StatusBanner
            tone="success"
            message={`Dijkstra Path (${previewRoute.totalWeight} weight): ${previewRoute.nodeIds.join(' → ')}`}
          />
        ) : (
          <ErrorBanner message={`Unreachable: ${previewRoute.reason}`} />
        ))}

      <CampusMapSvg
        mapNodes={mapNodes}
        mapEdges={mapEdges}
        floorPlans={floorPlans}
        selectedBuilding={selectedBuilding}
        selectedFloor={selectedFloor}
        route={previewRoute}
        startNodeId={testStartNodeId}
        connectSourceNodeId={connectMode ? connectSourceNodeId : ''}
        blockedNodeIds={testBlockedIds}
        enableZoomPan
        draggableNodes={Boolean(isAdmin && !pickCoordsOnMap && !connectMode)}
        onNodePositionCommit={onNodePositionCommit}
        onNodeClick={(node) => {
          if (pickCoordsOnMap) return;
          if (connectMode) {
            onConnectNodeClick?.(node);
            return;
          }
          if (
            node.type === NODE_TYPES.STAIR ||
            node.type === NODE_TYPES.EXIT
          ) {
            onToggleTestBlocked(node.id);
          } else if (node.type !== NODE_TYPES.LIFT) {
            onTestStartNodeChange(node.id);
          }
        }}
        onCanvasClick={
          pickCoordsOnMap && !connectMode ? onCanvasPickCoords : undefined
        }
      />

      {testBlockedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-red-950">
          <span>Simulated blocked nodes: {testBlockedIds.join(', ')}</span>
          <Button variant="secondary" size="sm" onClick={onClearTestBlocked}>
            Clear Simulated Blocks
          </Button>
        </div>
      )}
    </Card>
  );
}
