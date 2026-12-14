import { useMemo, useState } from 'react';
import {
  filterInventoryMapEdges,
  filterInventoryMapNodes,
  isCrossFloorEdge,
} from '../../utils/campusMapFilters.js';
import {
  NODE_VISUAL_CONFIG,
  normalizeVisualNodeType,
} from '../mapNodeStyles.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

const NODE_INVENTORY_FILTERS = Object.freeze([
  { id: 'all', label: 'All', dotColor: '#0b2545' },
  { id: 'room', label: 'Room', dotColor: '#1e3a8a' },
  { id: 'hallway', label: 'Hallway', dotColor: '#64748b' },
  { id: 'stairs', label: 'Stairs', dotColor: '#d97706' },
  { id: 'exit', label: 'Exit', dotColor: '#0d9488' },
]);

const EDGE_INVENTORY_FILTERS = Object.freeze([
  { id: 'all', label: 'All' },
  { id: 'cross-floor', label: 'Cross-Floor' },
  { id: 'blocked', label: 'Blocked' },
  { id: 'lift', label: 'Lift' },
]);

/**
 * Scalable, floor-scoped inventory lists for Map Nodes and Map Edges on
 * CampusSetupPage, with Current Floor / All Floors toggle, search inputs,
 * compact filter pills, and automatic pinning of the selected node & its
 * incident edges to the top.
 */
export default function CampusGraphInventory({
  isAdmin,
  mapNodes = [],
  mapEdges = [],
  selectedBuilding = '',
  selectedFloor = 'all',
  selectedNodeId = '',
  activeNodeTypeFilter = 'all',
  onNodeTypeFilterChange,
  initialScope = 'floor',
  initialNodeSearch = '',
  initialEdgeSearch = '',
  initialEdgeFilter = 'all',
  onEditNode,
  onDeleteNode,
  onEditEdge,
  onDeleteEdge,
}) {
  const [floorScope, setFloorScope] = useState(initialScope);
  const [nodeSearch, setNodeSearch] = useState(initialNodeSearch);
  const [localNodeTypeFilter, setLocalNodeTypeFilter] =
    useState(activeNodeTypeFilter);
  const [edgeSearch, setEdgeSearch] = useState(initialEdgeSearch);
  const [edgeFilter, setEdgeFilter] = useState(initialEdgeFilter);

  const effectiveNodeTypeFilter = onNodeTypeFilterChange
    ? activeNodeTypeFilter
    : localNodeTypeFilter;

  function handleNodeTypeFilterSelect(nextType) {
    if (onNodeTypeFilterChange) {
      onNodeTypeFilterChange(nextType);
    } else {
      setLocalNodeTypeFilter(nextType);
    }
  }

  const hasSpecificFloor =
    selectedFloor !== 'all' &&
    selectedFloor !== '' &&
    selectedFloor !== null &&
    selectedFloor !== undefined &&
    Number.isFinite(Number(selectedFloor));

  const nodeById = useMemo(() => {
    const map = new Map();
    for (let i = 0; i < mapNodes.length; i += 1) {
      if (mapNodes[i]?.id) {
        map.set(mapNodes[i].id, mapNodes[i]);
      }
    }
    return map;
  }, [mapNodes]);

  const { scopedNodes, filteredNodes } = useMemo(
    () =>
      filterInventoryMapNodes(mapNodes, {
        selectedBuilding,
        selectedFloor,
        scope: floorScope,
        searchQuery: nodeSearch,
        typeFilter: effectiveNodeTypeFilter,
        selectedNodeId,
      }),
    [
      mapNodes,
      selectedBuilding,
      selectedFloor,
      floorScope,
      nodeSearch,
      effectiveNodeTypeFilter,
      selectedNodeId,
    ],
  );

  const { scopedEdges, filteredEdges } = useMemo(
    () =>
      filterInventoryMapEdges(mapEdges, mapNodes, {
        selectedBuilding,
        selectedFloor,
        scope: floorScope,
        searchQuery: edgeSearch,
        edgeFilter,
        selectedNodeId,
      }),
    [
      mapEdges,
      mapNodes,
      selectedBuilding,
      selectedFloor,
      floorScope,
      edgeSearch,
      edgeFilter,
      selectedNodeId,
    ],
  );

  const scopeContextLabel = selectedBuilding
    ? floorScope === 'floor' && hasSpecificFloor
      ? `${selectedBuilding} · Floor ${selectedFloor}`
      : `${selectedBuilding} · All Floors`
    : floorScope === 'floor' && hasSpecificFloor
      ? `Floor ${selectedFloor}`
      : 'All Floors';

  return (
    <div className="space-y-4">
      {/* Shared Inventory Floor Scope Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div>
          <p className="text-sm font-bold text-slate-900">
            Graph Inventory — {scopeContextLabel}
          </p>
          <p className="text-xs font-medium text-slate-600">
            {floorScope === 'floor' && hasSpecificFloor
              ? 'Showing nodes on the active floor and edges with at least one endpoint on this floor.'
              : 'Showing all floors for the selected building scope.'}
          </p>
        </div>

        <div
          role="group"
          aria-label="Inventory floor scope"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1"
        >
          <button
            type="button"
            aria-pressed={floorScope === 'floor'}
            onClick={() => setFloorScope('floor')}
            className={`inline-flex min-h-12 items-center justify-center rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-1 ${
              floorScope === 'floor'
                ? 'border-navy bg-navy text-white shadow-sm'
                : 'border-transparent bg-transparent text-slate-700 hover:bg-white hover:text-slate-900'
            }`}
          >
            Current Floor{hasSpecificFloor ? ` (F${selectedFloor})` : ''}
          </button>
          <button
            type="button"
            aria-pressed={floorScope === 'all'}
            onClick={() => setFloorScope('all')}
            className={`inline-flex min-h-12 items-center justify-center rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-1 ${
              floorScope === 'all'
                ? 'border-navy bg-navy text-white shadow-sm'
                : 'border-transparent bg-transparent text-slate-700 hover:bg-white hover:text-slate-900'
            }`}
          >
            All Floors
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Map Nodes Inventory Card */}
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Map Nodes (
                {filteredNodes.length === scopedNodes.length
                  ? scopedNodes.length
                  : `${filteredNodes.length} of ${scopedNodes.length}`}
                )
              </h3>
              {selectedNodeId && (
                <span className="inline-flex items-center rounded-md bg-signal-wash px-2 py-0.5 text-[11px] font-bold text-navy border border-signal/30">
                  Pinned: {selectedNodeId}
                </span>
              )}
            </div>

            <div>
              <label htmlFor="inventory-node-search" className="sr-only">
                Search map nodes by ID or label
              </label>
              <input
                id="inventory-node-search"
                type="search"
                value={nodeSearch}
                onChange={(e) => setNodeSearch(e.target.value)}
                placeholder="Search nodes by ID or label…"
                className="hudyat-input text-sm"
              />
            </div>

            <div
              role="group"
              aria-label="Filter Map Nodes by type"
              className="flex flex-wrap items-center gap-1.5"
            >
              {NODE_INVENTORY_FILTERS.map((opt) => {
                const isActive = effectiveNodeTypeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleNodeTypeFilterSelect(opt.id)}
                    className={`inline-flex min-h-12 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-1 ${
                      isActive
                        ? 'border-navy bg-navy text-white shadow-sm'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: isActive ? '#ffffff' : opt.dotColor,
                      }}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {filteredNodes.length === 0 ? (
              <p className="px-4 py-6 text-sm font-medium text-slate-600 text-center">
                No map nodes match the current floor or filters.
              </p>
            ) : (
              <ul role="list" className="divide-y divide-slate-200">
                {filteredNodes.map((n) => {
                  const visualConfig =
                    NODE_VISUAL_CONFIG[normalizeVisualNodeType(n.type)] ||
                    NODE_VISUAL_CONFIG.hallway;
                  const isSelected = Boolean(
                    selectedNodeId && n.id === selectedNodeId,
                  );
                  return (
                    <li
                      key={n.id}
                      data-inventory-node-id={n.id}
                      data-selected-node={isSelected ? 'true' : undefined}
                      className={`px-4 py-3 ${
                        isSelected ? 'bg-signal-wash/60' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-950 whitespace-nowrap">
                              {n.id}
                            </span>
                            {isSelected && (
                              <span className="inline-flex items-center rounded bg-navy px-1.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">
                                Selected
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                              <span
                                aria-hidden="true"
                                className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: visualConfig.fill }}
                              />
                              <span>
                                {visualConfig.label} · F{n.floor}
                              </span>
                            </span>
                            <span className="text-xs font-mono text-slate-600 whitespace-nowrap tabular-nums hudyat-tabular">
                              ({n.x}, {n.y})
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            {n.label}
                          </p>
                        </div>

                        {isAdmin && (
                          <div className="flex shrink-0 items-center gap-2">
                            <Button
                              variant="secondary"
                              size="sm"
                              className="min-h-12 px-3"
                              onClick={() => onEditNode(n)}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              className="min-h-12 px-3"
                              onClick={() => onDeleteNode(n.id)}
                            >
                              Delete
                            </Button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        {/* Map Edges Inventory Card */}
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Map Edges (
                {filteredEdges.length === scopedEdges.length
                  ? scopedEdges.length
                  : `${filteredEdges.length} of ${scopedEdges.length}`}
                )
              </h3>
              {selectedNodeId && (
                <span className="inline-flex items-center rounded-md bg-signal-wash px-2 py-0.5 text-[11px] font-bold text-navy border border-signal/30">
                  Incident edges pinned
                </span>
              )}
            </div>

            <div>
              <label htmlFor="inventory-edge-search" className="sr-only">
                Search map edges by ID or connected node
              </label>
              <input
                id="inventory-edge-search"
                type="search"
                value={edgeSearch}
                onChange={(e) => setEdgeSearch(e.target.value)}
                placeholder="Search edges by ID or endpoint…"
                className="hudyat-input text-sm"
              />
            </div>

            <div
              role="group"
              aria-label="Filter Map Edges by status"
              className="flex flex-wrap items-center gap-1.5"
            >
              {EDGE_INVENTORY_FILTERS.map((opt) => {
                const isActive = edgeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setEdgeFilter(opt.id)}
                    className={`inline-flex min-h-12 items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-1 ${
                      isActive
                        ? 'border-navy bg-navy text-white shadow-sm'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {filteredEdges.length === 0 ? (
              <p className="px-4 py-6 text-sm font-medium text-slate-600 text-center">
                No map edges match the current floor or filters.
              </p>
            ) : (
              <ul role="list" className="divide-y divide-slate-200">
                {filteredEdges.map((edge) => {
                  const isIncident = Boolean(
                    selectedNodeId &&
                      (edge.fromNodeId === selectedNodeId ||
                        edge.toNodeId === selectedNodeId),
                  );
                  const crossFloor = isCrossFloorEdge(edge, nodeById);
                  const fromNode = nodeById.get(edge.fromNodeId);
                  const toNode = nodeById.get(edge.toNodeId);
                  const directionGlyph =
                    edge.bidirectional === false ? '→' : '↔';

                  return (
                    <li
                      key={edge.id}
                      data-inventory-edge-id={edge.id}
                      data-incident-edge={isIncident ? 'true' : undefined}
                      className={`px-4 py-3 ${
                        isIncident ? 'bg-signal-wash/60' : 'bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-semibold text-slate-950">
                            <span className="whitespace-nowrap">
                              {edge.fromNodeId}
                            </span>
                            <span
                              aria-hidden="true"
                              className="text-slate-500 shrink-0"
                            >
                              {directionGlyph}
                            </span>
                            <span className="whitespace-nowrap">
                              {edge.toNodeId}
                            </span>
                            {crossFloor && fromNode && toNode && (
                              <span className="inline-flex items-center rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-950 whitespace-nowrap">
                                F{fromNode.floor} {directionGlyph} F
                                {toNode.floor}
                              </span>
                            )}
                            {isIncident && (
                              <span className="inline-flex items-center rounded bg-navy px-1.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">
                                Incident
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-900 tabular-nums hudyat-tabular whitespace-nowrap">
                              w: {edge.weight}
                            </span>
                            {edge.isLift && (
                              <StatusBadge status="danger">LIFT</StatusBadge>
                            )}
                            {edge.isStair && (
                              <StatusBadge status="warning">STAIR</StatusBadge>
                            )}
                            {crossFloor && (
                              <span className="inline-flex items-center rounded-full border border-signal/30 bg-signal-wash px-2 py-0.5 text-[11px] font-bold text-navy whitespace-nowrap">
                                CROSS-FLOOR
                              </span>
                            )}
                            {edge.isBlocked && (
                              <StatusBadge status="danger">BLOCKED</StatusBadge>
                            )}
                            {!edge.isLift &&
                              !edge.isStair &&
                              !crossFloor &&
                              !edge.isBlocked && (
                                <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                                  Normal
                                </span>
                              )}
                            <span className="text-xs font-mono text-slate-500 truncate">
                              {edge.id}
                            </span>
                          </div>
                        </div>

                        {isAdmin && (
                          <div className="inline-flex shrink-0 items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => onEditEdge(edge)}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => onDeleteEdge(edge.id)}
                            >
                              Delete
                            </Button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
