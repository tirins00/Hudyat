import { useMemo } from 'react';
import { NODE_TYPES } from '../../types/models.js';
import { filterVisibleMapNodes } from '../../utils/campusMapFilters.js';
import CampusMapSvg from '../CampusMapSvg.jsx';
import {
  NODE_TYPE_FILTER_OPTIONS,
  NODE_VISUAL_CONFIG,
  normalizeVisualNodeType,
} from '../mapNodeStyles.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ErrorBanner from '../ui/ErrorBanner.jsx';
import StatusBanner from '../ui/StatusBanner.jsx';

/**
 * Interactive single-building / single-floor indoor graph preview, node type
 * filter pills, selected-node incident-edge inspector, visual Connect Nodes
 * mode, drag-and-drop node repositioning, and Dijkstra test card.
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
  activeNodeTypeFilter = 'all',
  onNodeTypeFilterChange,
  selectedNodeId = '',
  onSelectNode,
  onClearSelectedNode,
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
  const floorVisibleNodes = useMemo(
    () =>
      filterVisibleMapNodes(mapNodes, {
        selectedBuilding,
        selectedFloor,
        route: previewRoute,
      }),
    [mapNodes, selectedBuilding, selectedFloor, previewRoute],
  );

  const typeCounts = useMemo(() => {
    const counts = {
      all: floorVisibleNodes.length,
      room: 0,
      hallway: 0,
      stairs: 0,
      exit: 0,
      assembly: 0,
      lift: 0,
    };
    for (let i = 0; i < floorVisibleNodes.length; i += 1) {
      const vt = normalizeVisualNodeType(floorVisibleNodes[i].type);
      counts[vt] = (counts[vt] || 0) + 1;
    }
    return counts;
  }, [floorVisibleNodes]);

  const selectedNode = useMemo(
    () =>
      selectedNodeId
        ? mapNodes.find((n) => n.id === selectedNodeId) || null
        : null,
    [mapNodes, selectedNodeId],
  );

  const selectedIncidentEdges = useMemo(() => {
    if (!selectedNode) return [];
    return mapEdges.filter(
      (edge) =>
        edge.fromNodeId === selectedNode.id ||
        edge.toNodeId === selectedNode.id,
    );
  }, [mapEdges, selectedNode]);

  const selectedVisualConfig = selectedNode
    ? NODE_VISUAL_CONFIG[normalizeVisualNodeType(selectedNode.type)] ||
      NODE_VISUAL_CONFIG.hallway
    : null;

  const helperSubtitle = connectMode
    ? connectSourceNodeId
      ? `Connecting from ${connectSourceNodeId} — click a target node to create an edge.`
      : 'Connect Nodes active — click a starting node, then click a target node to create an edge.'
    : pickCoordsOnMap
      ? 'Click anywhere on the map canvas to populate (x, y) coordinates in the Node form below.'
      : isAdmin
        ? 'Drag nodes to reposition them on the floor plan, click a node to edit & highlight its incident edges, or toggle Connect Nodes to link nodes visually.'
        : 'Select a test start node or click a node on the map to verify shortest evacuation routing.';

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-950">
            Interactive Graph Preview &amp; Dijkstra Test
          </h2>
          <p className="text-xs font-semibold text-slate-600">{helperSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSelectedBuildingChange && (
            <select
              aria-label="Map building filter"
              value={selectedBuilding}
              onChange={(e) => onSelectedBuildingChange(e.target.value)}
              className="hudyat-input w-auto text-xs font-semibold"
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
            className="hudyat-input w-auto text-xs font-semibold"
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
            className="hudyat-input w-auto text-xs font-semibold"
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
              variant={connectMode ? 'accent' : 'secondary'}
              size="sm"
              aria-pressed={connectMode}
              onClick={onToggleConnectMode}
            >
              {connectMode ? 'Exit Connect Nodes' : 'Connect Nodes'}
            </Button>
          )}

          {isAdmin && (
            <Button
              variant={pickCoordsOnMap ? 'accent' : 'secondary'}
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

      {onNodeTypeFilterChange && (
        <div
          role="group"
          aria-label="Filter map nodes by type"
          className="flex flex-wrap items-center gap-1.5"
        >
          {NODE_TYPE_FILTER_OPTIONS.map((opt) => {
            const isActive = activeNodeTypeFilter === opt.id;
            const count = typeCounts[opt.id] ?? 0;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onNodeTypeFilterChange(opt.id)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-1 ${
                  isActive
                    ? 'border-navy bg-navy text-white shadow-sm'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor: isActive ? '#ffffff' : opt.dotColor,
                  }}
                />
                <span>{opt.label}</span>
                <span
                  className={`tabular-nums hudyat-tabular text-[11px] ${
                    isActive ? 'text-white/80' : 'text-slate-500'
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>
      )}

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
        activeNodeTypeFilter={activeNodeTypeFilter}
        route={previewRoute}
        startNodeId={testStartNodeId}
        selectedNodeId={selectedNodeId}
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
          if (onSelectNode) {
            onSelectNode(node);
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

      {selectedNode && selectedVisualConfig && (
        <div
          aria-label="Selected map node details"
          className="rounded-xl border border-signal/40 bg-signal-wash/60 px-4 py-3 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className="inline-flex items-center rounded-md px-2 py-0.5 font-bold text-white"
                style={{ backgroundColor: selectedVisualConfig.fill }}
              >
                {selectedVisualConfig.label}
              </span>
              <span className="font-mono font-bold text-slate-900">
                {selectedNode.id}
              </span>
              <span className="font-semibold text-slate-700">
                {selectedNode.label}
              </span>
              <span className="font-mono text-slate-600 tabular-nums hudyat-tabular">
                Floor {selectedNode.floor} · ({selectedNode.x}, {selectedNode.y})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {selectedNode.type !== NODE_TYPES.LIFT && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onTestStartNodeChange(selectedNode.id)}
                >
                  Test Route From Here
                </Button>
              )}
              {(selectedNode.type === NODE_TYPES.STAIR ||
                selectedNode.type === NODE_TYPES.EXIT ||
                selectedNode.type === NODE_TYPES.CORRIDOR) && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onToggleTestBlocked(selectedNode.id)}
                >
                  {testBlockedIds.includes(selectedNode.id)
                    ? 'Unblock Node'
                    : 'Simulate Block'}
                </Button>
              )}
              {onClearSelectedNode && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onClearSelectedNode}
                >
                  Clear Selection
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-700">
              Incident Edges ({selectedIncidentEdges.length}):
            </span>
            {selectedIncidentEdges.length === 0 ? (
              <span className="text-slate-600">
                No edges connected yet — use Connect Nodes or Add Map Edge below.
              </span>
            ) : (
              selectedIncidentEdges.map((edge) => {
                const otherNodeId =
                  edge.fromNodeId === selectedNode.id
                    ? edge.toNodeId
                    : edge.fromNodeId;
                return (
                  <span
                    key={edge.id}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      edge.isLift || edge.isBlocked
                        ? 'border-red-300 bg-red-50 text-red-900'
                        : 'border-signal/40 bg-white text-slate-800'
                    }`}
                  >
                    <span>
                      {edge.bidirectional === false &&
                      edge.fromNodeId === selectedNode.id
                        ? '→'
                        : '↔'}{' '}
                      {otherNodeId}
                    </span>
                    <span className="text-signal font-bold">
                      w:{edge.weight}
                    </span>
                    {edge.isLift && <span>(LIFT)</span>}
                    {edge.isStair && <span>(STAIR)</span>}
                    {edge.isBlocked && <span>(BLK)</span>}
                  </span>
                );
              })
            )}
          </div>
        </div>
      )}

      {testBlockedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-red-950">
          <span>Simulated blocked nodes: {testBlockedIds.join(', ')}</span>
          <Button variant="secondary" size="sm" onClick={onClearTestBlocked}>
            Clear Simulated Blocks
          </Button>
        </div>
      )}
    </Card>
  );
}
