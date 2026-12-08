import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import CampusMapSvg from '../src/components/CampusMapSvg.jsx';
import CampusGraphPreviewCard from '../src/components/admin/CampusGraphPreviewCard.jsx';
import RouteMapCard from '../src/components/student/RouteMapCard.jsx';
import { NODE_TYPES } from '../src/types/models.js';
import {
  DEFAULT_VIEWPORT,
  DRAG_THRESHOLD_PX,
  MAX_ZOOM,
  MIN_ZOOM,
  clampNodePosition,
  clampZoom,
  clientPointToSvgPoint,
  computeViewBox,
  createNodeDragSession,
  exceedsDragThreshold,
  finishNodeDragSession,
  panViewportByScreenDelta,
  resetViewport,
  updateNodeDragSession,
  zoomViewport,
} from '../src/utils/mapViewport.js';

const BASE_BOUNDS = Object.freeze({
  minX: 0,
  minY: 0,
  width: 400,
  height: 500,
});

const SAMPLE_NODES = [
  {
    id: 'NGE-301',
    buildingId: 'NGE',
    floor: 3,
    label: 'NGE 301',
    type: NODE_TYPES.ROOM,
    x: 120,
    y: 100,
    accessible: true,
  },
  {
    id: 'NGE-COR-3',
    buildingId: 'NGE',
    floor: 3,
    label: 'NGE 3F Corridor',
    type: NODE_TYPES.CORRIDOR,
    x: 240,
    y: 220,
    accessible: true,
  },
];

const SAMPLE_EDGES = [
  {
    id: 'e-1',
    fromNodeId: 'NGE-301',
    toNodeId: 'NGE-COR-3',
    weight: 10,
    isLift: false,
    isStair: false,
    isAccessible: true,
    isBlocked: false,
    bidirectional: true,
  },
];

describe('SVG Map Viewport & Coordinate Utilities', () => {
  it('clamps zoom within [0.5, 3.0], computes zoomed/panned viewBox, and resets cleanly', () => {
    expect(MIN_ZOOM).toBe(0.5);
    expect(MAX_ZOOM).toBe(3.0);
    expect(clampZoom(0.1)).toBe(0.5);
    expect(clampZoom(4.75)).toBe(3.0);
    expect(clampZoom(1.5)).toBe(1.5);
    expect(clampZoom(Number.NaN)).toBe(1.0);

    // Default 1.0 viewBox matches base bounds
    const baseBox = computeViewBox(BASE_BOUNDS, DEFAULT_VIEWPORT);
    expect(baseBox).toEqual({
      minX: 0,
      minY: 0,
      width: 400,
      height: 500,
      zoom: 1,
    });

    // Zooming in to 2.0 halves viewBox width & height centered on canvas
    const zoomedIn = zoomViewport(BASE_BOUNDS, DEFAULT_VIEWPORT, 2.0);
    expect(zoomedIn).toEqual({ zoom: 2, panX: 0, panY: 0 });
    expect(computeViewBox(BASE_BOUNDS, zoomedIn)).toEqual({
      minX: 100,
      minY: 125,
      width: 200,
      height: 250,
      zoom: 2,
    });

    // Zooming out to 0.5 doubles viewBox around center
    const zoomedOut = zoomViewport(BASE_BOUNDS, DEFAULT_VIEWPORT, 0.5);
    expect(computeViewBox(BASE_BOUNDS, zoomedOut)).toEqual({
      minX: -200,
      minY: -250,
      width: 800,
      height: 1000,
      zoom: 0.5,
    });

    // Pointer-anchored zoom keeps the pointer's SVG world point pinned
    const anchor = { x: 120, y: 150 };
    const beforeBox = computeViewBox(BASE_BOUNDS, DEFAULT_VIEWPORT);
    const anchoredNext = zoomViewport(BASE_BOUNDS, DEFAULT_VIEWPORT, 2.0, anchor);
    const afterBox = computeViewBox(BASE_BOUNDS, anchoredNext);
    const uBefore = (anchor.x - beforeBox.minX) / beforeBox.width;
    const uAfter = (anchor.x - afterBox.minX) / afterBox.width;
    const vBefore = (anchor.y - beforeBox.minY) / beforeBox.height;
    const vAfter = (anchor.y - afterBox.minY) / afterBox.height;
    expect(uAfter).toBeCloseTo(uBefore, 6);
    expect(vAfter).toBeCloseTo(vBefore, 6);

    // Pan offset math shifts viewBox opposite screen drag direction
    const rect = { left: 0, top: 0, width: 400, height: 500 };
    const panned = panViewportByScreenDelta(zoomedIn, computeViewBox(BASE_BOUNDS, zoomedIn), rect, 40, -60);
    // At 2x zoom on 400x500 rect, scale = 2 px/unit -> +40px drag right = -20 world X; -60px drag up = +30 world Y
    expect(panned.panX).toBeCloseTo(-20, 6);
    expect(panned.panY).toBeCloseTo(30, 6);

    // Reset returns to zoom 1.0, pan (0, 0)
    expect(resetViewport()).toEqual({ zoom: 1, panX: 0, panY: 0 });
  });

  it('converts client pointer coordinates to accurate SVG world coordinates under zoomed, panned, and letterboxed viewBox states', () => {
    // 1. Zoomed 2x + panned (+20, -15) on 400x500 rect at (left: 100, top: 50)
    const rect = { left: 100, top: 50, width: 400, height: 500 };
    const viewport = { zoom: 2, panX: 20, panY: -15 };
    const viewBox = computeViewBox(BASE_BOUNDS, viewport);
    // viewBox: minX=120, minY=110, width=200, height=250; scale=2
    const centerWorld = clientPointToSvgPoint(300, 300, rect, viewBox);
    expect(centerWorld.x).toBeCloseTo(220, 5);
    expect(centerWorld.y).toBeCloseTo(235, 5);

    const topLeftWorld = clientPointToSvgPoint(100, 50, rect, viewBox);
    expect(topLeftWorld.x).toBeCloseTo(120, 5);
    expect(topLeftWorld.y).toBeCloseTo(110, 5);

    // 2. Wide letterboxed container (800x500 with 400x500 viewBox -> 200px left/right bars)
    const wideRect = { left: 0, top: 0, width: 800, height: 500 };
    const baseBox = computeViewBox(BASE_BOUNDS, DEFAULT_VIEWPORT);
    const leftEdgePt = clientPointToSvgPoint(200, 0, wideRect, baseBox);
    expect(leftEdgePt.x).toBeCloseTo(0, 5);
    expect(leftEdgePt.y).toBeCloseTo(0, 5);

    const rightEdgePt = clientPointToSvgPoint(600, 500, wideRect, baseBox);
    expect(rightEdgePt.x).toBeCloseTo(400, 5);
    expect(rightEdgePt.y).toBeCloseTo(500, 5);
  });
});

describe('Node Drag-and-Drop & Zoom/Pan Controls', () => {
  it('commits rounded clamped (x, y) via onNodePositionCommit on drag >= 4px while preserving click selection below threshold', () => {
    const rect = { left: 0, top: 0, width: 400, height: 500 };
    const zoomedViewport = { zoom: 2, panX: 0, panY: 0 };
    const viewBox = computeViewBox(BASE_BOUNDS, zoomedViewport); // minX=100, minY=125, scale=2
    const node = SAMPLE_NODES[0]; // (120, 100)

    const onNodePositionCommit = vi.fn();
    const onNodeClick = vi.fn();

    // 1. Small movement (< 4px threshold) -> treated as a normal click, NOT a drag commit
    expect(exceedsDragThreshold(100, 100, 102, 102, DRAG_THRESHOLD_PX)).toBe(false);
    let session = createNodeDragSession({
      node,
      pointerId: 1,
      clientX: 40,
      clientY: 50,
      rect,
      viewBox,
    });
    session = updateNodeDragSession(session, {
      clientX: 42,
      clientY: 51,
      rect,
      viewBox,
      baseBounds: BASE_BOUNDS,
    });
    expect(session.moved).toBe(false);
    const clickOutcome = finishNodeDragSession(session, {
      onNodePositionCommit,
      onNodeClick,
    });
    expect(clickOutcome.action).toBe('click');
    expect(onNodeClick).toHaveBeenCalledTimes(1);
    expect(onNodeClick).toHaveBeenCalledWith(node);
    expect(onNodePositionCommit).not.toHaveBeenCalled();

    // 2. Drag movement (>= 4px threshold) under 2x zoom -> commits rounded clamped (x, y)
    onNodeClick.mockClear();
    expect(exceedsDragThreshold(40, 50, 140, 130, DRAG_THRESHOLD_PX)).toBe(true);
    let dragSession = createNodeDragSession({
      node,
      pointerId: 2,
      clientX: 40,
      clientY: 50,
      rect,
      viewBox,
    });
    // Move +100px right, +80px down on screen -> at 2x zoom, +50 world X, +40 world Y => (170, 140)
    dragSession = updateNodeDragSession(dragSession, {
      clientX: 140,
      clientY: 130,
      rect,
      viewBox,
      baseBounds: BASE_BOUNDS,
    });
    expect(dragSession.moved).toBe(true);
    expect(dragSession.x).toBe(170);
    expect(dragSession.y).toBe(140);

    const commitOutcome = finishNodeDragSession(dragSession, {
      onNodePositionCommit,
      onNodeClick,
    });
    expect(commitOutcome.action).toBe('commit');
    expect(onNodePositionCommit).toHaveBeenCalledTimes(1);
    expect(onNodePositionCommit).toHaveBeenCalledWith(node, { x: 170, y: 140 });
    expect(onNodeClick).not.toHaveBeenCalled();

    // 3. Out-of-bounds drag clamps strictly within baseBounds and rounds to integers
    expect(clampNodePosition(-45.7, 999.4, BASE_BOUNDS)).toEqual({
      x: 0,
      y: 500,
    });
    expect(clampNodePosition(244.6, 179.4, BASE_BOUNDS)).toEqual({
      x: 245,
      y: 179,
    });
  });

  it('enables draggable nodes only in Campus Setup (draggableNodes=true) and keeps RouteMapCard read-only with zoom/pan controls on both', () => {
    // Campus Setup preview card (admin, not picking coords): zoom/pan + draggable cursor-grab nodes
    const setupHtml = renderToStaticMarkup(
      createElement(CampusGraphPreviewCard, {
        isAdmin: true,
        buildings: [{ id: 'NGE', code: 'NGE', name: 'NGE Building', floors: [3] }],
        mapNodes: SAMPLE_NODES,
        mapEdges: SAMPLE_EDGES,
        floorPlans: [],
        selectedBuilding: 'NGE',
        onSelectedBuildingChange: () => {},
        floors: [3],
        selectedFloor: '3',
        onSelectedFloorChange: () => {},
        testStartNodeId: 'NGE-301',
        onTestStartNodeChange: () => {},
        testBlockedIds: [],
        onToggleTestBlocked: () => {},
        onClearTestBlocked: () => {},
        pickCoordsOnMap: false,
        onTogglePickCoords: () => {},
        onCanvasPickCoords: () => {},
        onNodePositionCommit: () => {},
        previewRoute: null,
      }),
    );

    expect(setupHtml).toContain('aria-label="Zoom out map"');
    expect(setupHtml).toContain('aria-label="Zoom in map"');
    expect(setupHtml).toContain('aria-label="Reset map zoom and pan"');
    expect(setupHtml).toContain('100%');
    expect(setupHtml).toContain('data-node-id="NGE-301"');
    expect(setupHtml).toMatch(/data-node-id="NGE-301"[^>]*class="cursor-grab"/);

    // Evacuation Route card: zoom/pan enabled, but nodes MUST NOT be draggable
    const routeHtml = renderToStaticMarkup(
      createElement(RouteMapCard, {
        mapNodes: SAMPLE_NODES,
        mapEdges: SAMPLE_EDGES,
        floorPlans: [],
        floors: [3],
        selectedBuilding: 'NGE',
        buildingLabel: 'NGE',
        selectedFloor: '3',
        onSelectedFloorChange: () => {},
        route: null,
        startNodeId: 'NGE-301',
        selectedNodeId: 'NGE-301',
        blockedNodeIds: [],
        blockedEdgeIds: [],
        onSelectStartNode: () => {},
      }),
    );

    expect(routeHtml).toContain('aria-label="Zoom out map"');
    expect(routeHtml).toContain('aria-label="Zoom in map"');
    expect(routeHtml).toContain('aria-label="Reset map zoom and pan"');
    expect(routeHtml).toMatch(
      /data-node-id="NGE-301"[^>]*class="cursor-pointer"/,
    );
    expect(routeHtml).not.toMatch(
      /data-node-id="NGE-301"[^>]*class="cursor-grab"/,
    );

    // Default CampusMapSvg (enableZoomPan=false, draggableNodes=false) omits zoom toolbar & grab cursors
    const plainSvgHtml = renderToStaticMarkup(
      createElement(CampusMapSvg, {
        mapNodes: SAMPLE_NODES,
        mapEdges: SAMPLE_EDGES,
      }),
    );
    expect(plainSvgHtml).not.toContain('aria-label="Zoom in map"');
    expect(plainSvgHtml).not.toContain('cursor-grab');
  });
});
