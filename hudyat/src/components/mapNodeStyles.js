import { NODE_TYPES } from '../types/models.js';

/**
 * Normalizes canonical `NODE_TYPES` and common synonyms (`hallway`, `junction`,
 * `stairs`, `stairwell`, `elevator`) into the 6 visual node categories used by
 * the interactive Dijkstra map renderer and Map Graph filters.
 *
 * @param {string} rawType
 * @returns {'room' | 'hallway' | 'stairs' | 'lift' | 'exit' | 'assembly'}
 */
export function normalizeVisualNodeType(rawType) {
  const normalized = String(rawType || '').trim().toLowerCase();
  if (normalized === NODE_TYPES.ROOM) return 'room';
  if (
    normalized === NODE_TYPES.CORRIDOR ||
    normalized === 'hallway' ||
    normalized === 'junction' ||
    normalized === NODE_TYPES.COMMON
  ) {
    return 'hallway';
  }
  if (
    normalized === NODE_TYPES.STAIR ||
    normalized === 'stairs' ||
    normalized === 'stairwell'
  ) {
    return 'stairs';
  }
  if (normalized === NODE_TYPES.LIFT || normalized === 'elevator') {
    return 'lift';
  }
  if (normalized === NODE_TYPES.EXIT) return 'exit';
  if (normalized === NODE_TYPES.ASSEMBLY) return 'assembly';
  return 'hallway';
}

export const NODE_VISUAL_CONFIG = Object.freeze({
  room: Object.freeze({
    key: 'room',
    canonicalType: NODE_TYPES.ROOM,
    label: 'Room',
    fill: '#1e3a8a',
    accent: '#2563eb',
    stroke: '#ffffff',
    text: '#ffffff',
    tag: 'RM',
  }),
  hallway: Object.freeze({
    key: 'hallway',
    canonicalType: NODE_TYPES.CORRIDOR,
    label: 'Hallway',
    fill: '#64748b',
    accent: '#475569',
    stroke: '#ffffff',
    text: '#ffffff',
    tag: 'COR',
  }),
  stairs: Object.freeze({
    key: 'stairs',
    canonicalType: NODE_TYPES.STAIR,
    label: 'Stairs',
    fill: '#d97706',
    accent: '#b45309',
    stroke: '#ffffff',
    text: '#ffffff',
    tag: 'STR',
  }),
  exit: Object.freeze({
    key: 'exit',
    canonicalType: NODE_TYPES.EXIT,
    label: 'Exit',
    fill: '#0d9488',
    accent: '#0f766e',
    stroke: '#ffffff',
    text: '#ffffff',
    tag: 'EXIT',
  }),
  assembly: Object.freeze({
    key: 'assembly',
    canonicalType: NODE_TYPES.ASSEMBLY,
    label: 'Assembly',
    fill: '#16a34a',
    accent: '#15803d',
    stroke: '#ffffff',
    text: '#ffffff',
    tag: 'ASM',
  }),
  lift: Object.freeze({
    key: 'lift',
    canonicalType: NODE_TYPES.LIFT,
    label: 'Lift Excluded',
    fill: '#dc2626',
    accent: '#991b1b',
    stroke: '#ffffff',
    text: '#ffffff',
    tag: 'LIFT',
  }),
});

export const NODE_TYPE_FILTER_OPTIONS = Object.freeze([
  { id: 'all', label: 'All Types', dotColor: '#0b2545' },
  { id: 'room', label: 'Room', dotColor: '#1e3a8a' },
  { id: 'hallway', label: 'Hallway', dotColor: '#64748b' },
  { id: 'stairs', label: 'Stairs', dotColor: '#d97706' },
  { id: 'exit', label: 'Exit', dotColor: '#0d9488' },
  { id: 'assembly', label: 'Assembly', dotColor: '#16a34a' },
  { id: 'lift', label: 'Lift', dotColor: '#dc2626' },
]);

export const NODE_EDITOR_TYPE_LABELS = Object.freeze({
  [NODE_TYPES.ROOM]: 'Room (room)',
  [NODE_TYPES.CORRIDOR]: 'Hallway / Corridor (corridor)',
  [NODE_TYPES.STAIR]: 'Stairs / Stairwell (stair)',
  [NODE_TYPES.EXIT]: 'Exit Doorway (exit)',
  [NODE_TYPES.ASSEMBLY]: 'Assembly Area (assembly)',
  [NODE_TYPES.LIFT]: 'Lift / Elevator — Excluded (lift)',
  [NODE_TYPES.COMMON]: 'Common / Junction (common)',
});

/**
 * Groups consecutive visible nodes along the active Dijkstra route into clean,
 * continuous polyline chains so the map draws one uninterrupted path with a
 * single directional arrowhead at the destination/chain end instead of
 * repetitive mid-segment arrows.
 *
 * @param {{ reachable?: boolean, nodeIds?: string[] } | null} route
 * @param {Map<string, { id: string, x: number, y: number, type?: string }>} visibleNodeMap
 * @returns {Array<{ key: string, points: string, endsAtDestination: boolean }>}
 */
export function buildRoutePolylines(route, visibleNodeMap) {
  if (!route?.reachable || !Array.isArray(route.nodeIds) || route.nodeIds.length < 2) {
    return [];
  }

  const destinationId = route.nodeIds[route.nodeIds.length - 1];
  const chains = [];
  let currentChain = [];

  for (let i = 0; i < route.nodeIds.length; i += 1) {
    const node = visibleNodeMap.get(route.nodeIds[i]);
    if (node) {
      currentChain.push(node);
    } else if (currentChain.length >= 2) {
      chains.push(currentChain);
      currentChain = [];
    } else {
      currentChain = [];
    }
  }
  if (currentChain.length >= 2) {
    chains.push(currentChain);
  }

  return chains.map((chain, idx) => {
    const coords = chain.map((n) => ({ x: n.x, y: n.y }));
    const lastIdx = coords.length - 1;
    const prev = coords[lastIdx - 1];
    const last = coords[lastIdx];
    const dx = last.x - prev.x;
    const dy = last.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const lastType = normalizeVisualNodeType(chain[lastIdx].type);
    const desiredTrim = lastType === 'assembly' ? 27 : lastType === 'hallway' ? 12 : 22;
    const trim = Math.min(desiredTrim, len * 0.35);

    const adjustedLast = {
      x: Number((last.x - (dx / len) * trim).toFixed(2)),
      y: Number((last.y - (dy / len) * trim).toFixed(2)),
    };

    const pointList = [...coords.slice(0, lastIdx), adjustedLast]
      .map((pt) => `${pt.x},${pt.y}`)
      .join(' ');

    return {
      key: `route-chain-${idx}-${chain[0].id}-${chain[lastIdx].id}`,
      points: pointList,
      endsAtDestination: chain[lastIdx].id === destinationId,
    };
  });
}
