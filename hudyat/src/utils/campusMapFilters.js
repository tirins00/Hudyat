import { normalizeVisualNodeType } from '../components/mapNodeStyles.js';
import { NODE_TYPES } from '../types/models.js';

const BLOCKABLE_NODE_TYPES = new Set([
  NODE_TYPES.CORRIDOR,
  'hallway',
  'junction',
  NODE_TYPES.STAIR,
  'stairs',
  'stairwell',
  NODE_TYPES.EXIT,
]);

/**
 * Normalizes a building identifier for case-insensitive matching across
 * `buildingId` / `bldg` fields.
 */
export function normalizeBuildingId(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().toUpperCase();
}

/**
 * Extracts a normalized building ID from a map node, floor plan, or route step.
 */
export function getNodeBuildingId(item) {
  if (!item) {
    return '';
  }
  return normalizeBuildingId(item.buildingId ?? item.bldg ?? '');
}

/**
 * Returns dynamic hazard-toggle nodes (`corridor`, `stair`, `exit`) scoped strictly
 * to the currently selected building (`buildingId` / `bldg`).
 */
export function getBlockableNodesForBuilding(mapNodes, buildingId) {
  if (!Array.isArray(mapNodes) || mapNodes.length === 0) {
    return [];
  }
  const targetBuilding = normalizeBuildingId(buildingId);
  if (!targetBuilding) {
    return [];
  }
  return mapNodes.filter(
    (node) =>
      BLOCKABLE_NODE_TYPES.has(node?.type) &&
      getNodeBuildingId(node) === targetBuilding,
  );
}

/**
 * Computes the sorted list of floor numbers (highest floor first) available
 * for a given building across nodes, building metadata, floor plans, and the
 * currently computed route.
 */
export function getFloorsForBuilding({
  mapNodes = [],
  buildings = [],
  floorPlans = [],
  buildingId = 'all',
  route = null,
} = {}) {
  const unique = new Set();
  const targetBuilding =
    buildingId === 'all' ? '' : normalizeBuildingId(buildingId);

  if (Array.isArray(mapNodes)) {
    for (const node of mapNodes) {
      if (typeof node?.floor !== 'number' || !Number.isFinite(node.floor)) {
        continue;
      }
      if (!targetBuilding || getNodeBuildingId(node) === targetBuilding) {
        unique.add(node.floor);
      }
    }
  }

  if (Array.isArray(buildings)) {
    for (const bldg of buildings) {
      const bldgKey = normalizeBuildingId(bldg?.id || bldg?.code);
      if (targetBuilding && bldgKey !== targetBuilding) {
        continue;
      }
      if (Array.isArray(bldg?.floors)) {
        for (const f of bldg.floors) {
          const num = Number(f);
          if (Number.isFinite(num)) {
            unique.add(num);
          }
        }
      }
    }
  }

  if (Array.isArray(floorPlans)) {
    for (const fp of floorPlans) {
      const fpFloor = Number(fp?.floor);
      if (!Number.isFinite(fpFloor)) {
        continue;
      }
      if (!targetBuilding || getNodeBuildingId(fp) === targetBuilding) {
        unique.add(fpFloor);
      }
    }
  }

  if (route?.reachable && Array.isArray(route.steps)) {
    for (const step of route.steps) {
      if (typeof step?.floor === 'number' && Number.isFinite(step.floor)) {
        unique.add(step.floor);
      }
    }
  }

  return Array.from(unique).sort((a, b) => b - a);
}

/**
 * Filters map nodes for display on `<CampusMapSvg>` by building and floor.
 * - Specific building + specific floor: nodes matching that building and floor,
 *   plus outdoor assembly areas (`buildingId` empty) situated on that same floor.
 * - Specific building + `'all'` floors: all nodes in that building plus outdoor
 *   assembly areas so end-to-end evacuation routes remain intact in overview mode.
 * - `'all'` buildings + specific floor: all nodes on that floor.
 */
export function filterVisibleMapNodes(
  mapNodes,
  { selectedBuilding = 'all', selectedFloor = 'all', route = null } = {},
) {
  if (!Array.isArray(mapNodes)) {
    return [];
  }

  // Route Overview mode: show ONLY nodes belonging to the active evacuation path
  // so multi-floor buildings with 40+ rooms never stack into unreadable clutter.
  if (selectedFloor === 'route') {
    if (
      route?.reachable &&
      Array.isArray(route.nodeIds) &&
      route.nodeIds.length > 0
    ) {
      const pathNodeIds = new Set(route.nodeIds);
      return mapNodes.filter((node) => pathNodeIds.has(node?.id));
    }
    return [];
  }

  const targetBuilding =
    selectedBuilding === 'all' ? '' : normalizeBuildingId(selectedBuilding);
  const filterByFloor =
    selectedFloor !== 'all' &&
    selectedFloor !== '' &&
    selectedFloor !== null &&
    selectedFloor !== undefined;
  const targetFloor = filterByFloor ? Number(selectedFloor) : null;

  return mapNodes.filter((node) => {
    const nodeBuilding = getNodeBuildingId(node);
    const isOutdoorAssembly =
      node?.type === NODE_TYPES.ASSEMBLY && !nodeBuilding;

    const buildingMatches =
      !targetBuilding || nodeBuilding === targetBuilding || isOutdoorAssembly;

    if (!buildingMatches) {
      return false;
    }

    if (!filterByFloor) {
      return true;
    }

    return Number(node?.floor) === targetFloor;
  });
}

/**
 * Finds the uploaded floor plan image matching the active building and floor.
 * When a specific building is selected, never falls back to another building's
 * floor plan image.
 */
export function findMatchingFloorPlan(
  floorPlans,
  { buildingId = 'all', floor = 'all' } = {},
) {
  if (
    !Array.isArray(floorPlans) ||
    floor === 'all' ||
    floor === '' ||
    floor === null ||
    floor === undefined
  ) {
    return null;
  }

  const floorNum = Number(floor);
  if (!Number.isFinite(floorNum)) {
    return null;
  }

  const targetBuilding =
    buildingId === 'all' ? '' : normalizeBuildingId(buildingId);

  if (targetBuilding) {
    return (
      floorPlans.find(
        (fp) =>
          getNodeBuildingId(fp) === targetBuilding &&
          Number(fp?.floor) === floorNum &&
          Boolean(fp?.imageUrl),
      ) || null
    );
  }

  return (
    floorPlans.find(
      (fp) => Number(fp?.floor) === floorNum && Boolean(fp?.imageUrl),
    ) || null
  );
}

/**
 * Computes the next Map Edge form state after saving a new Map Node so admins
 * can immediately connect it without creating orphaned unreachable nodes.
 */
export function getNextEdgeFormAfterNodeSave(prevEdgeForm, savedNodeId) {
  const nextFromId = typeof savedNodeId === 'string' ? savedNodeId.trim() : '';
  return {
    ...prevEdgeForm,
    id: '',
    fromNodeId: nextFromId || prevEdgeForm?.fromNodeId || '',
    toNodeId:
      prevEdgeForm?.toNodeId === nextFromId ? '' : prevEdgeForm?.toNodeId || '',
  };
}

const MIN_AUTO_NODE_DISTANCE = 64;

function isSpotClear(x, y, occupied, minDistance = MIN_AUTO_NODE_DISTANCE) {
  for (let i = 0; i < occupied.length; i += 1) {
    const dx = x - occupied[i].x;
    const dy = y - occupied[i].y;
    if (Math.hypot(dx, dy) < minDistance) {
      return false;
    }
  }
  return true;
}

/**
 * Computes a clean, non-overlapping default `(x, y)` coordinate for a new map
 * node on a given building + floor, grouped sensibly by node type:
 * - `room`: upper rows
 * - `corridor` / `common`: mid rows
 * - `stair` / `lift`: left & right flanks
 * - `exit` / `assembly`: lower rows
 */
export function computeAutoNodePosition({
  mapNodes = [],
  buildingId = '',
  floor = 1,
  type = NODE_TYPES.ROOM,
  floorPlan = null,
} = {}) {
  const width =
    floorPlan && Number(floorPlan.width) > 0 ? Number(floorPlan.width) : 400;
  const height =
    floorPlan && Number(floorPlan.height) > 0 ? Number(floorPlan.height) : 520;

  const targetBuilding = normalizeBuildingId(buildingId);
  const targetFloor = Number(floor);
  const occupied = [];

  if (Array.isArray(mapNodes)) {
    for (const node of mapNodes) {
      if (
        typeof node?.x !== 'number' ||
        typeof node?.y !== 'number' ||
        !Number.isFinite(node.x) ||
        !Number.isFinite(node.y)
      ) {
        continue;
      }
      const sameFloor = Number(node.floor) === targetFloor;
      const sameBuilding =
        !targetBuilding || getNodeBuildingId(node) === targetBuilding;
      if (sameFloor && sameBuilding) {
        occupied.push({ x: node.x, y: node.y });
      }
    }
  }

  const padX = Math.max(56, Math.round(width * 0.14));
  const padY = Math.max(56, Math.round(height * 0.12));
  const usableW = Math.max(120, width - padX * 2);
  const usableH = Math.max(160, height - padY * 2);

  const normalizedType = String(type || NODE_TYPES.ROOM)
    .trim()
    .toLowerCase();

  const candidates = [];
  const pushRow = (yRatio, colCount, xMinRatio = 0.15, xMaxRatio = 0.85) => {
    const y = Math.round(padY + usableH * yRatio);
    for (let i = 0; i < colCount; i += 1) {
      const frac = colCount === 1 ? 0.5 : i / (colCount - 1);
      const xRatio = xMinRatio + (xMaxRatio - xMinRatio) * frac;
      candidates.push({
        x: Math.round(padX + usableW * xRatio),
        y,
      });
    }
  };

  if (normalizedType === NODE_TYPES.ROOM) {
    const cols = Math.max(3, Math.min(6, Math.floor(usableW / 75) + 1));
    pushRow(0.08, cols, 0.05, 0.95);
    pushRow(0.24, cols, 0.05, 0.95);
    pushRow(0.4, cols, 0.05, 0.95);
  } else if (
    normalizedType === NODE_TYPES.CORRIDOR ||
    normalizedType === NODE_TYPES.COMMON
  ) {
    const cols = Math.max(3, Math.min(5, Math.floor(usableW / 80) + 1));
    pushRow(0.5, cols, 0.1, 0.9);
    pushRow(0.64, cols, 0.1, 0.9);
    pushRow(0.36, cols, 0.1, 0.9);
  } else if (
    normalizedType === NODE_TYPES.STAIR ||
    normalizedType === NODE_TYPES.LIFT
  ) {
    const leftX = Math.round(padX * 0.9);
    const rightX = Math.round(width - padX * 0.9);
    const yRatios = [0.42, 0.6, 0.25, 0.76];
    for (const yr of yRatios) {
      const y = Math.round(padY + usableH * yr);
      candidates.push({ x: leftX, y });
      candidates.push({ x: rightX, y });
    }
  } else {
    // EXIT / ASSEMBLY -> lower rows
    const cols = Math.max(3, Math.min(5, Math.floor(usableW / 80) + 1));
    pushRow(0.88, cols, 0.15, 0.85);
    pushRow(0.76, cols, 0.15, 0.85);
    pushRow(0.96, cols, 0.15, 0.85);
  }

  // Fallback full-canvas grid if preferred zone is full
  const stepX = Math.max(70, Math.round(usableW / 5));
  const stepY = Math.max(70, Math.round(usableH / 5));
  for (let y = padY; y <= height - padY; y += stepY) {
    for (let x = padX; x <= width - padX; x += stepX) {
      candidates.push({ x: Math.round(x), y: Math.round(y) });
    }
  }

  for (const pt of candidates) {
    if (isSpotClear(pt.x, pt.y, occupied, MIN_AUTO_NODE_DISTANCE)) {
      return pt;
    }
  }

  // Deterministic non-overlapping spiral fallback beyond canvas if completely packed
  const offsetIndex = occupied.length + 1;
  return {
    x: Math.round(padX + ((offsetIndex * 73) % Math.max(100, usableW))),
    y: Math.round(height + 60 + Math.floor(offsetIndex / 4) * 70),
  };
}

/**
 * Computes an automatic edge weight from the Euclidean pixel distance between
 * two nodes (scaled by 1/10, rounded to integer, clamped to `>= minWeight`),
 * adding a vertical step weight if the nodes are on different floors.
 */
export function computeAutoEdgeWeight(
  fromNode,
  toNode,
  { minWeight = 5, scaleDivisor = 10 } = {},
) {
  if (!fromNode || !toNode) {
    return 10;
  }
  const x1 = Number(fromNode.x);
  const y1 = Number(fromNode.y);
  const x2 = Number(toNode.x);
  const y2 = Number(toNode.y);

  if (
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(x2) ||
    !Number.isFinite(y2)
  ) {
    return 10;
  }

  const dist = Math.hypot(x2 - x1, y2 - y1);
  const f1 = Number(fromNode.floor);
  const f2 = Number(toNode.floor);
  const floorDiff =
    Number.isFinite(f1) && Number.isFinite(f2) ? Math.abs(f2 - f1) : 0;

  const rawWeight = dist / scaleDivisor + floorDiff * 10;
  return Math.max(minWeight, Math.round(rawWeight));
}

/**
 * Builds a complete bidirectional edge payload between two nodes for visual
 * Connect Nodes mode, auto-calculating weight and automatically flagging stair
 * (and non-accessible) edges when connecting stairwells or cross-floor nodes.
 */
export function buildAutoEdgePayload(fromNode, toNode) {
  if (!fromNode?.id || !toNode?.id || fromNode.id === toNode.id) {
    return null;
  }

  const isLift =
    fromNode.type === NODE_TYPES.LIFT || toNode.type === NODE_TYPES.LIFT;
  const crossFloor =
    Number.isFinite(Number(fromNode.floor)) &&
    Number.isFinite(Number(toNode.floor)) &&
    Number(fromNode.floor) !== Number(toNode.floor);
  const isStair =
    !isLift &&
    (fromNode.type === NODE_TYPES.STAIR ||
      toNode.type === NODE_TYPES.STAIR ||
      crossFloor);

  return {
    id: '',
    fromNodeId: fromNode.id,
    toNodeId: toNode.id,
    weight: computeAutoEdgeWeight(fromNode, toNode),
    isLift,
    isStair,
    isAccessible: !(isStair || isLift),
    isBlocked: false,
    bidirectional: true,
  };
}

/**
 * Computes the default single building + single floor selection for Campus
 * Setup so the 2D map preview never dumps stacked All Buildings / All Floors.
 */
export function getDefaultPreviewSelection({
  buildings = [],
  mapNodes = [],
  floorPlans = [],
} = {}) {
  const firstBldg = buildings[0] || null;
  const buildingId =
    firstBldg?.id ||
    getNodeBuildingId(mapNodes.find((n) => getNodeBuildingId(n))) ||
    '';

  if (!buildingId) {
    const allFloors = getFloorsForBuilding({
      mapNodes,
      buildings,
      floorPlans,
      buildingId: 'all',
    });
    const fallbackFloor =
      allFloors.length > 0 ? String(Math.min(...allFloors)) : '1';
    return { buildingId: '', floor: fallbackFloor };
  }

  const bldgFloors = getFloorsForBuilding({
    mapNodes,
    buildings,
    floorPlans,
    buildingId,
  });

  const preferredFloor =
    Array.isArray(firstBldg?.floors) && firstBldg.floors.length > 0
      ? firstBldg.floors[0]
      : bldgFloors.length > 0
        ? Math.min(...bldgFloors)
        : 1;

  return {
    buildingId,
    floor: String(preferredFloor),
  };
}

/**
 * For single-floor views, returns a Map from each visible node ID to the sorted
 * list of distinct other floor numbers it connects to via mapEdges (so cross-floor
 * stairwells display compact `→ F1` / `→ F3` badges without stacking floors).
 */
export function getCrossFloorLinksForVisibleNodes(
  visibleNodes = [],
  allNodes = [],
  allEdges = [],
) {
  const links = new Map();
  if (
    !Array.isArray(visibleNodes) ||
    visibleNodes.length === 0 ||
    !Array.isArray(allNodes) ||
    !Array.isArray(allEdges)
  ) {
    return links;
  }

  const nodeById = new Map();
  for (const node of allNodes) {
    if (node?.id) {
      nodeById.set(node.id, node);
    }
  }

  const visibleIdSet = new Set(visibleNodes.map((n) => n.id));

  for (const edge of allEdges) {
    if (!edge?.fromNodeId || !edge?.toNodeId) {
      continue;
    }
    const from = nodeById.get(edge.fromNodeId);
    const to = nodeById.get(edge.toNodeId);
    if (!from || !to) {
      continue;
    }

    const fromFloor = Number(from.floor);
    const toFloor = Number(to.floor);
    if (
      !Number.isFinite(fromFloor) ||
      !Number.isFinite(toFloor) ||
      fromFloor === toFloor
    ) {
      continue;
    }

    if (visibleIdSet.has(from.id)) {
      if (!links.has(from.id)) {
        links.set(from.id, new Set());
      }
      links.get(from.id).add(toFloor);
    }

    if (edge.bidirectional !== false && visibleIdSet.has(to.id)) {
      if (!links.has(to.id)) {
        links.set(to.id, new Set());
      }
      links.get(to.id).add(fromFloor);
    }
  }

  const result = new Map();
  for (const [nodeId, floorSet] of links.entries()) {
    result.set(
      nodeId,
      Array.from(floorSet).sort((a, b) => a - b),
    );
  }
  return result;
}

/**
 * Filters and sorts edge-editor node options to all floors of the selected
 * building (plus outdoor assembly areas) so admins can link stairwells across
 * floors without clutter from unrelated buildings.
 */
export function getEdgeEditorNodesForBuilding(mapNodes = [], selectedBuilding = '') {
  if (!Array.isArray(mapNodes)) {
    return [];
  }
  const targetBldg =
    selectedBuilding === 'all' ? '' : normalizeBuildingId(selectedBuilding);

  const filtered = targetBldg
    ? mapNodes.filter((n) => {
        const b = getNodeBuildingId(n);
        return b === targetBldg || (n?.type === NODE_TYPES.ASSEMBLY && !b);
      })
    : mapNodes;

  return [...filtered].sort((a, b) => {
    const floorDiff = Number(b?.floor ?? 0) - Number(a?.floor ?? 0);
    if (floorDiff !== 0) {
      return floorDiff;
    }
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
}

function parseNumericFloor(value) {
  if (
    value === 'all' ||
    value === 'route' ||
    value === '' ||
    value === null ||
    value === undefined
  ) {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Partitions building blockable checkpoints into `relevantNodes` (shown by
 * default in Hazard Rerouting) and `extraNodes` (collapsed behind
 * "Show all checkpoints (+N)"):
 *  a) Nodes in the active computed evacuation route,
 *  b) Nodes on the user's current floor,
 *  c) Building `exit` nodes,
 *  d) Any node ID currently active in `blockedNodeIds`.
 *
 * Relevant checkpoints are sorted cleanly: active-route checkpoints first (in
 * route order), then current-floor stairs/corridors, then building exits, then
 * any off-floor actively blocked checkpoints.
 */
export function partitionRelevantBlockableNodes(
  blockableNodes = [],
  { route = null, selectedFloor = null, blockedNodeIds = [] } = {},
) {
  if (!Array.isArray(blockableNodes) || blockableNodes.length === 0) {
    return {
      relevantNodes: [],
      extraNodes: [],
      allSortedNodes: [],
    };
  }

  const routeOrder = new Map();
  if (route?.reachable && Array.isArray(route.nodeIds)) {
    route.nodeIds.forEach((id, idx) => {
      routeOrder.set(id, idx);
    });
  }

  const blockedSet = new Set(Array.isArray(blockedNodeIds) ? blockedNodeIds : []);
  const targetFloor = parseNumericFloor(selectedFloor);

  const relevantNodes = [];
  const extraNodes = [];

  for (let i = 0; i < blockableNodes.length; i += 1) {
    const node = blockableNodes[i];
    if (!node?.id) continue;

    const visualType = normalizeVisualNodeType(node.type);
    const isOnRoute = routeOrder.has(node.id);
    const isOnCurrentFloor =
      targetFloor !== null && Number(node.floor) === targetFloor;
    const isExit = visualType === 'exit';
    const isBlocked = blockedSet.has(node.id);

    if (isOnRoute || isOnCurrentFloor || isExit || isBlocked) {
      relevantNodes.push(node);
    } else {
      extraNodes.push(node);
    }
  }

  const getRelevantRank = (node) => {
    const visualType = normalizeVisualNodeType(node.type);
    if (routeOrder.has(node.id)) return 0;
    const isOnCurrentFloor =
      targetFloor !== null && Number(node.floor) === targetFloor;
    if (isOnCurrentFloor && visualType === 'stairs') return 1;
    if (isOnCurrentFloor && visualType !== 'exit') return 2;
    if (visualType === 'exit') return 3;
    return 4; // off-floor actively blocked node
  };

  relevantNodes.sort((a, b) => {
    const rankDiff = getRelevantRank(a) - getRelevantRank(b);
    if (rankDiff !== 0) return rankDiff;
    if (routeOrder.has(a.id) && routeOrder.has(b.id)) {
      return routeOrder.get(a.id) - routeOrder.get(b.id);
    }
    const floorDiff = Number(b.floor ?? 0) - Number(a.floor ?? 0);
    if (floorDiff !== 0) return floorDiff;
    return String(a.label || a.id).localeCompare(String(b.label || b.id));
  });

  const getExtraTypeRank = (node) => {
    const vt = normalizeVisualNodeType(node.type);
    if (vt === 'stairs') return 0;
    if (vt === 'hallway') return 1;
    return 2;
  };

  extraNodes.sort((a, b) => {
    const floorDiff = Number(b.floor ?? 0) - Number(a.floor ?? 0);
    if (floorDiff !== 0) return floorDiff;
    const typeDiff = getExtraTypeRank(a) - getExtraTypeRank(b);
    if (typeDiff !== 0) return typeDiff;
    return String(a.label || a.id).localeCompare(String(b.label || b.id));
  });

  return {
    relevantNodes,
    extraNodes,
    allSortedNodes: [...relevantNodes, ...extraNodes],
  };
}

/**
 * Returns true if an edge connects two nodes situated on different floors.
 */
export function isCrossFloorEdge(edge, nodeById) {
  if (!edge || !nodeById) return false;
  const from = nodeById.get(edge.fromNodeId);
  const to = nodeById.get(edge.toNodeId);
  if (!from || !to) return false;
  const f1 = Number(from.floor);
  const f2 = Number(to.floor);
  return Number.isFinite(f1) && Number.isFinite(f2) && f1 !== f2;
}

/**
 * Filters and sorts `Map Nodes` for the Campus Setup inventory table by
 * building, floor scope (`'floor'` vs `'all'`), visual node type, and search
 * query, floating `selectedNodeId` to the top when present.
 */
export function filterInventoryMapNodes(
  mapNodes = [],
  {
    selectedBuilding = '',
    selectedFloor = 'all',
    scope = 'floor',
    searchQuery = '',
    typeFilter = 'all',
    selectedNodeId = '',
  } = {},
) {
  if (!Array.isArray(mapNodes) || mapNodes.length === 0) {
    return { scopedNodes: [], filteredNodes: [] };
  }

  const targetBuilding =
    selectedBuilding && selectedBuilding !== 'all'
      ? normalizeBuildingId(selectedBuilding)
      : '';
  const targetFloor = scope === 'floor' ? parseNumericFloor(selectedFloor) : null;

  const scopedNodes = mapNodes.filter((node) => {
    if (!node?.id) return false;
    const nodeBuilding = getNodeBuildingId(node);
    const isOutdoorAssembly =
      node.type === NODE_TYPES.ASSEMBLY && !nodeBuilding;
    const buildingMatches =
      !targetBuilding || nodeBuilding === targetBuilding || isOutdoorAssembly;
    if (!buildingMatches) return false;
    if (targetFloor !== null && Number(node.floor) !== targetFloor) {
      return false;
    }
    return true;
  });

  const normalizedQuery = String(searchQuery || '').trim().toLowerCase();

  const filteredNodes = scopedNodes.filter((node) => {
    if (
      typeFilter &&
      typeFilter !== 'all' &&
      normalizeVisualNodeType(node.type) !== typeFilter
    ) {
      return false;
    }
    if (normalizedQuery) {
      const idText = String(node.id || '').toLowerCase();
      const labelText = String(node.label || '').toLowerCase();
      if (!idText.includes(normalizedQuery) && !labelText.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });

  if (selectedNodeId) {
    filteredNodes.sort((a, b) => {
      const aSelected = a.id === selectedNodeId ? 0 : 1;
      const bSelected = b.id === selectedNodeId ? 0 : 1;
      return aSelected - bSelected;
    });
  }

  return { scopedNodes, filteredNodes };
}

/**
 * Filters and sorts `Map Edges` for the Campus Setup inventory list by
 * building, floor scope (`'floor'` includes edges with at least one endpoint on
 * the selected floor), edge status/type filter (`all` | `cross-floor` |
 * `blocked` | `lift`), and search query, floating incident edges for
 * `selectedNodeId` to the top when present.
 */
export function filterInventoryMapEdges(
  mapEdges = [],
  mapNodes = [],
  {
    selectedBuilding = '',
    selectedFloor = 'all',
    scope = 'floor',
    searchQuery = '',
    edgeFilter = 'all',
    selectedNodeId = '',
  } = {},
) {
  if (!Array.isArray(mapEdges) || mapEdges.length === 0) {
    return { scopedEdges: [], filteredEdges: [] };
  }

  const nodeById = new Map();
  if (Array.isArray(mapNodes)) {
    for (let i = 0; i < mapNodes.length; i += 1) {
      if (mapNodes[i]?.id) {
        nodeById.set(mapNodes[i].id, mapNodes[i]);
      }
    }
  }

  const targetBuilding =
    selectedBuilding && selectedBuilding !== 'all'
      ? normalizeBuildingId(selectedBuilding)
      : '';
  const targetFloor = scope === 'floor' ? parseNumericFloor(selectedFloor) : null;

  const scopedEdges = mapEdges.filter((edge) => {
    if (!edge?.id) return false;
    const from = nodeById.get(edge.fromNodeId);
    const to = nodeById.get(edge.toNodeId);

    if (targetBuilding) {
      const fromBldg = getNodeBuildingId(from);
      const toBldg = getNodeBuildingId(to);
      if (fromBldg !== targetBuilding && toBldg !== targetBuilding) {
        return false;
      }
    }

    if (targetFloor !== null) {
      const fromOnFloor = from && Number(from.floor) === targetFloor;
      const toOnFloor = to && Number(to.floor) === targetFloor;
      if (!fromOnFloor && !toOnFloor) {
        return false;
      }
    }

    return true;
  });

  const normalizedQuery = String(searchQuery || '').trim().toLowerCase();

  const filteredEdges = scopedEdges.filter((edge) => {
    if (edgeFilter === 'cross-floor' && !isCrossFloorEdge(edge, nodeById)) {
      return false;
    }
    if (edgeFilter === 'blocked' && edge.isBlocked !== true) {
      return false;
    }
    if (edgeFilter === 'lift' && edge.isLift !== true) {
      return false;
    }

    if (normalizedQuery) {
      const from = nodeById.get(edge.fromNodeId);
      const to = nodeById.get(edge.toNodeId);
      const haystack = [
        edge.id,
        edge.fromNodeId,
        edge.toNodeId,
        from?.label,
        to?.label,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }

    return true;
  });

  if (selectedNodeId) {
    filteredEdges.sort((a, b) => {
      const aIncident =
        a.fromNodeId === selectedNodeId || a.toNodeId === selectedNodeId
          ? 0
          : 1;
      const bIncident =
        b.fromNodeId === selectedNodeId || b.toNodeId === selectedNodeId
          ? 0
          : 1;
      return aIncident - bIncident;
    });
  }

  return { scopedEdges, filteredEdges };
}
