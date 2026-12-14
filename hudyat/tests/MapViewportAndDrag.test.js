import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import CampusMapSvg, { MapZoomControls } from '../src/components/CampusMapSvg.jsx';
import CampusGraphPreviewCard from '../src/components/admin/CampusGraphPreviewCard.jsx';
import RouteMapCard from '../src/components/student/RouteMapCard.jsx';
import { NODE_TYPES } from '../src/types/models.js';
import {
  DEFAULT_VIEWPORT,
  DRAG_THRESHOLD_PX,
  MAX_ZOOM,
  MIN_ZOOM,
  ZOOM_STEP,
  clampNodePosition,
  clampZoom,
  clientPointToSvgPoint,
  computeViewBox,
  createNodeDragSession,
  exceedsDragThreshold,
  finishNodeDragSession,
  getPointerDistance,
  getPointerMidpoint,
  panViewportByScreenDelta,
  pinchZoomViewport,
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

  it('computes pointer distance, midpoint, and pinchZoomViewport (zoom in, zoom out, clamp bounds, midpoint anchoring & pan)', () => {
    // Distance & midpoint helpers
    const pA = { clientX: 10, clientY: 20 };
    const pB = { clientX: 13, clientY: 24 };
    expect(getPointerDistance(pA, pB)).toBeCloseTo(5, 6);
    expect(getPointerMidpoint(pA, pB)).toEqual({
      clientX: 11.5,
      clientY: 22,
    });
    expect(getPointerDistance(pA, pA)).toBe(0);

    const rect = { left: 50, top: 40, width: 400, height: 500 };

    // 1. Pinch zoom in (distance doubles: 100 -> 200) anchored at off-center midpoint (150, 190)
    const prevP1 = { clientX: 100, clientY: 190 };
    const prevP2 = { clientX: 200, clientY: 190 };
    const nextP1 = { clientX: 50, clientY: 190 };
    const nextP2 = { clientX: 250, clientY: 190 };
    const prevMid = getPointerMidpoint(prevP1, prevP2);
    const nextMid = getPointerMidpoint(nextP1, nextP2);

    const beforeBox = computeViewBox(BASE_BOUNDS, DEFAULT_VIEWPORT);
    const anchorBefore = clientPointToSvgPoint(
      prevMid.clientX,
      prevMid.clientY,
      rect,
      beforeBox,
    );

    const zoomedIn = pinchZoomViewport(
      DEFAULT_VIEWPORT,
      prevP1,
      prevP2,
      nextP1,
      nextP2,
      rect,
      BASE_BOUNDS,
    );
    expect(zoomedIn.zoom).toBe(2);

    const afterZoomInBox = computeViewBox(BASE_BOUNDS, zoomedIn);
    const anchorAfterZoomIn = clientPointToSvgPoint(
      nextMid.clientX,
      nextMid.clientY,
      rect,
      afterZoomInBox,
    );
    expect(anchorAfterZoomIn.x).toBeCloseTo(anchorBefore.x, 5);
    expect(anchorAfterZoomIn.y).toBeCloseTo(anchorBefore.y, 5);

    // 2. Pinch zoom out (distance halves: 200 -> 100) returns cleanly to 1.0x and original pan
    const zoomedOut = pinchZoomViewport(
      zoomedIn,
      nextP1,
      nextP2,
      prevP1,
      prevP2,
      rect,
      BASE_BOUNDS,
    );
    expect(zoomedOut.zoom).toBe(1);
    expect(zoomedOut.panX).toBeCloseTo(0, 5);
    expect(zoomedOut.panY).toBeCloseTo(0, 5);

    // 3. Simultaneous pinch zoom + midpoint translation (two-finger pan while pinching)
    const panPinchNextP1 = { clientX: 90, clientY: 230 };
    const panPinchNextP2 = { clientX: 290, clientY: 230 };
    const panPinchMid = getPointerMidpoint(panPinchNextP1, panPinchNextP2);
    const pinchedAndPanned = pinchZoomViewport(
      DEFAULT_VIEWPORT,
      prevP1,
      prevP2,
      panPinchNextP1,
      panPinchNextP2,
      rect,
      BASE_BOUNDS,
    );
    expect(pinchedAndPanned.zoom).toBe(2);
    const afterPanPinchBox = computeViewBox(BASE_BOUNDS, pinchedAndPanned);
    const anchorAfterPanPinch = clientPointToSvgPoint(
      panPinchMid.clientX,
      panPinchMid.clientY,
      rect,
      afterPanPinchBox,
    );
    expect(anchorAfterPanPinch.x).toBeCloseTo(anchorBefore.x, 5);
    expect(anchorAfterPanPinch.y).toBeCloseTo(anchorBefore.y, 5);

    // 4. Clamp bounds: upper bound (3.0) and lower bound (0.5), still anchored cleanly
    const clampedMax = pinchZoomViewport(
      { zoom: 2.0, panX: 0, panY: 0 },
      { clientX: 150, clientY: 200 },
      { clientX: 250, clientY: 200 },
      { clientX: 0, clientY: 200 },
      { clientX: 400, clientY: 200 },
      rect,
      BASE_BOUNDS,
    );
    expect(clampedMax.zoom).toBe(MAX_ZOOM);

    const clampedMin = pinchZoomViewport(
      { zoom: 0.75, panX: 0, panY: 0 },
      { clientX: 50, clientY: 200 },
      { clientX: 350, clientY: 200 },
      { clientX: 185, clientY: 200 },
      { clientX: 215, clientY: 200 },
      rect,
      BASE_BOUNDS,
    );
    expect(clampedMin.zoom).toBe(MIN_ZOOM);

    // 5. Degenerate inputs (zero rect or coincident pointers) remain finite and safe
    const zeroRectResult = pinchZoomViewport(
      DEFAULT_VIEWPORT,
      prevP1,
      prevP2,
      nextP1,
      nextP2,
      { left: 0, top: 0, width: 0, height: 0 },
      BASE_BOUNDS,
    );
    expect(zeroRectResult).toEqual(DEFAULT_VIEWPORT);

    const zeroDistResult = pinchZoomViewport(
      DEFAULT_VIEWPORT,
      prevP1,
      prevP1,
      nextP1,
      nextP2,
      rect,
      BASE_BOUNDS,
    );
    expect(zeroDistResult.zoom).toBe(1);
    expect(Number.isFinite(zeroDistResult.panX)).toBe(true);
    expect(Number.isFinite(zeroDistResult.panY)).toBe(true);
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

    expect(setupHtml).toContain('absolute top-3 right-3 z-10');
    expect(setupHtml).toContain('aria-label="Zoom In"');
    expect(setupHtml).toContain('title="Zoom In"');
    expect(setupHtml).toContain('aria-label="Zoom Out"');
    expect(setupHtml).toContain('title="Zoom Out"');
    expect(setupHtml).toContain('aria-label="Reset View"');
    expect(setupHtml).toContain('title="Reset View"');
    expect(setupHtml).toContain('w-10 h-10');
    expect(setupHtml).toContain('h-px bg-slate-200 mx-1');
    expect(setupHtml).toContain('>+');
    expect(setupHtml).toContain('>−');
    expect(setupHtml).not.toContain('aria-label="Zoom in map"');
    expect(setupHtml).not.toContain('100%');
    expect(setupHtml).toContain('touch-none');
    expect(setupHtml).toContain('touch-action:none');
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

    expect(routeHtml).toContain('absolute top-3 right-3 z-10');
    expect(routeHtml).toContain('aria-label="Zoom In"');
    expect(routeHtml).toContain('aria-label="Zoom Out"');
    expect(routeHtml).toContain('aria-label="Reset View"');
    expect(routeHtml).toContain('touch-none');
    expect(routeHtml).toContain('touch-action:none');
    expect(routeHtml).toMatch(
      /data-node-id="NGE-301"[^>]*class="cursor-pointer"/,
    );
    expect(routeHtml).not.toMatch(
      /data-node-id="NGE-301"[^>]*class="cursor-grab"/,
    );

    // Default CampusMapSvg (enableZoomPan=false, draggableNodes=false) omits floating controls, touch-none & grab cursors
    const plainSvgHtml = renderToStaticMarkup(
      createElement(CampusMapSvg, {
        mapNodes: SAMPLE_NODES,
        mapEdges: SAMPLE_EDGES,
      }),
    );
    expect(plainSvgHtml).not.toContain('aria-label="Zoom In"');
    expect(plainSvgHtml).not.toContain('aria-label="Zoom Out"');
    expect(plainSvgHtml).not.toContain('aria-label="Reset View"');
    expect(plainSvgHtml).not.toContain('cursor-grab');
    expect(plainSvgHtml).not.toContain('touch-none');
    expect(plainSvgHtml).not.toContain('touch-action:none');
  });

  it('floating + / − / Reset controls stop event propagation and cleanly zoom in, zoom out, and reset viewport', () => {
    let viewport = { ...DEFAULT_VIEWPORT };

    const handleZoomIn = vi.fn(() => {
      viewport = zoomViewport(BASE_BOUNDS, viewport, viewport.zoom + ZOOM_STEP);
    });
    const handleZoomOut = vi.fn(() => {
      viewport = zoomViewport(BASE_BOUNDS, viewport, viewport.zoom - ZOOM_STEP);
    });
    const handleReset = vi.fn(() => {
      viewport = resetViewport();
    });

    const cluster = MapZoomControls({
      canZoomIn: true,
      canZoomOut: true,
      canReset: true,
      onZoomIn: handleZoomIn,
      onZoomOut: handleZoomOut,
      onReset: handleReset,
    });

    // Container stops pointerDown and click propagation
    const containerPointerEvent = { stopPropagation: vi.fn() };
    const containerClickEvent = { stopPropagation: vi.fn() };
    cluster.props.onPointerDown(containerPointerEvent);
    cluster.props.onClick(containerClickEvent);
    expect(containerPointerEvent.stopPropagation).toHaveBeenCalledTimes(1);
    expect(containerClickEvent.stopPropagation).toHaveBeenCalledTimes(1);

    const buttons = cluster.props.children.filter(
      (child) => child && child.type === 'button',
    );
    expect(buttons).toHaveLength(3);

    const zoomInBtn = buttons.find((b) => b.props['aria-label'] === 'Zoom In');
    const zoomOutBtn = buttons.find((b) => b.props['aria-label'] === 'Zoom Out');
    const resetBtn = buttons.find((b) => b.props['aria-label'] === 'Reset View');
    expect(zoomInBtn).toBeDefined();
    expect(zoomOutBtn).toBeDefined();
    expect(resetBtn).toBeDefined();

    // Pointer down & click on Zoom In stops propagation and increments zoom by ZOOM_STEP
    const zoomInPtr = { stopPropagation: vi.fn() };
    const zoomInClick = { stopPropagation: vi.fn() };
    zoomInBtn.props.onPointerDown(zoomInPtr);
    zoomInBtn.props.onClick(zoomInClick);
    expect(zoomInPtr.stopPropagation).toHaveBeenCalledTimes(1);
    expect(zoomInClick.stopPropagation).toHaveBeenCalledTimes(1);
    expect(handleZoomIn).toHaveBeenCalledTimes(1);
    expect(viewport.zoom).toBe(1 + ZOOM_STEP);

    // Click Zoom In again then Zoom Out once
    zoomInBtn.props.onClick({ stopPropagation: vi.fn() });
    expect(viewport.zoom).toBe(1 + ZOOM_STEP * 2);

    const zoomOutClick = { stopPropagation: vi.fn() };
    zoomOutBtn.props.onClick(zoomOutClick);
    expect(zoomOutClick.stopPropagation).toHaveBeenCalledTimes(1);
    expect(handleZoomOut).toHaveBeenCalledTimes(1);
    expect(viewport.zoom).toBe(1 + ZOOM_STEP);

    // Pan slightly and click Reset View -> returns to DEFAULT_VIEWPORT
    viewport = { ...viewport, panX: 45, panY: -30 };
    const resetClick = { stopPropagation: vi.fn() };
    resetBtn.props.onClick(resetClick);
    expect(resetClick.stopPropagation).toHaveBeenCalledTimes(1);
    expect(handleReset).toHaveBeenCalledTimes(1);
    expect(viewport).toEqual(DEFAULT_VIEWPORT);
  });

  it('supports Full Screen mode on RouteMapCard with fixed inset-0 z-50 container, floor-switcher pills, zoom controls, and Exit Full Screen button (Bug #10)', () => {
    const inlineHtml = renderToStaticMarkup(
      createElement(RouteMapCard, {
        mapNodes: SAMPLE_NODES,
        mapEdges: SAMPLE_EDGES,
        floorPlans: [],
        floors: [1, 3],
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

    expect(inlineHtml).toContain('aria-label="Full Screen Map"');
    expect(inlineHtml).toContain('Full Screen');
    expect(inlineHtml).not.toContain('fixed inset-0 z-50 bg-white');

    const fullScreenHtml = renderToStaticMarkup(
      createElement(RouteMapCard, {
        mapNodes: SAMPLE_NODES,
        mapEdges: SAMPLE_EDGES,
        floorPlans: [],
        floors: [1, 3],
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
        initialFullScreen: true,
      }),
    );

    expect(fullScreenHtml).toContain('fixed inset-0 z-50 bg-white');
    expect(fullScreenHtml).toContain('aria-label="Exit Full Screen"');
    expect(fullScreenHtml).toContain('Exit Full Screen');
    expect(fullScreenHtml).toContain('Floor 1');
    expect(fullScreenHtml).toContain('Floor 3');
    expect(fullScreenHtml).toContain('Route Overview');
    expect(fullScreenHtml).toContain('aria-label="Zoom In"');
    expect(fullScreenHtml).toContain('aria-label="Zoom Out"');
    expect(fullScreenHtml).toContain('aria-label="Reset View"');
    expect(fullScreenHtml).toContain('touch-none');
    expect(fullScreenHtml).toContain('h-full');
  });

  it('visually differentiates Dijkstra node shapes, hides idle hallway labels, renders a single destination polyline arrow, and displays the Node Legend pill bar', () => {
    const richNodes = [
      { id: 'NGE-301', buildingId: 'NGE', floor: 3, label: 'NGE-301', type: NODE_TYPES.ROOM, x: 80, y: 80 },
      { id: 'NGE-304', buildingId: 'NGE', floor: 3, label: 'NGE-304', type: NODE_TYPES.ROOM, x: 320, y: 80 },
      { id: 'NGE-COR-3', buildingId: 'NGE', floor: 3, label: '3F Hallway Bend', type: NODE_TYPES.CORRIDOR, x: 200, y: 160 },
      { id: 'NGE-STAIR-W', buildingId: 'NGE', floor: 3, label: 'West Stairs', type: NODE_TYPES.STAIR, x: 100, y: 240 },
      { id: 'NGE-LIFT-1', buildingId: 'NGE', floor: 3, label: 'Main Elevator', type: NODE_TYPES.LIFT, x: 300, y: 240 },
      { id: 'NGE-EXIT-1', buildingId: 'NGE', floor: 3, label: 'Main Exit', type: NODE_TYPES.EXIT, x: 150, y: 340 },
      { id: 'ASM-QUAD', buildingId: null, floor: 3, label: 'Quad Assembly', type: NODE_TYPES.ASSEMBLY, x: 200, y: 440 },
    ];
    const richEdges = [
      { id: 'e1', fromNodeId: 'NGE-301', toNodeId: 'NGE-COR-3', weight: 8, isLift: false, isStair: false, bidirectional: true },
      { id: 'e2', fromNodeId: 'NGE-COR-3', toNodeId: 'NGE-STAIR-W', weight: 10, isLift: false, isStair: false, bidirectional: true },
      { id: 'e3', fromNodeId: 'NGE-STAIR-W', toNodeId: 'NGE-EXIT-1', weight: 15, isLift: false, isStair: true, bidirectional: true },
      { id: 'e4', fromNodeId: 'NGE-EXIT-1', toNodeId: 'ASM-QUAD', weight: 12, isLift: false, isStair: false, bidirectional: true },
      { id: 'e-lift', fromNodeId: 'NGE-COR-3', toNodeId: 'NGE-LIFT-1', weight: 4, isLift: true, isStair: false, bidirectional: true },
    ];
    const activeRoute = {
      reachable: true,
      nodeIds: ['NGE-301', 'NGE-COR-3', 'NGE-STAIR-W', 'NGE-EXIT-1', 'ASM-QUAD'],
      edgeIds: ['e1', 'e2', 'e3', 'e4'],
      totalWeight: 45,
    };

    const routeSvgHtml = renderToStaticMarkup(
      createElement(CampusMapSvg, {
        mapNodes: richNodes,
        mapEdges: richEdges,
        selectedBuilding: 'NGE',
        selectedFloor: '3',
        route: activeRoute,
        startNodeId: 'NGE-301',
        enableZoomPan: true,
        draggableNodes: false,
      }),
    );

    // Distinct visual node shapes & brand colors
    expect(routeSvgHtml).toContain('data-node-shape="room"');
    expect(routeSvgHtml).toContain('#1e3a8a');
    expect(routeSvgHtml).toContain('data-node-shape="hallway"');
    expect(routeSvgHtml).toContain('#64748b');
    expect(routeSvgHtml).toContain('data-node-shape="stairs"');
    expect(routeSvgHtml).toContain('#d97706');
    expect(routeSvgHtml).toContain('data-node-shape="lift"');
    expect(routeSvgHtml).toContain('#dc2626');
    expect(routeSvgHtml).toContain('data-node-shape="exit"');
    expect(routeSvgHtml).toContain('#0d9488');
    expect(routeSvgHtml).toContain('data-node-shape="assembly"');
    expect(routeSvgHtml).toContain('#16a34a');

    // Unselected hallway dot omits floating label pill to avoid clutter
    expect(routeSvgHtml).not.toContain('3F Hallway Bend');

    // Selecting the hallway node expands and reveals its label pill
    const selectedHallwayHtml = renderToStaticMarkup(
      createElement(CampusMapSvg, {
        mapNodes: richNodes,
        mapEdges: richEdges,
        selectedBuilding: 'NGE',
        selectedFloor: '3',
        selectedNodeId: 'NGE-COR-3',
      }),
    );
    expect(selectedHallwayHtml).toContain('3F Hallway Bend');

    // Origin START & Destination ASSEMBLY badges + single continuous route polyline with 1 arrowhead
    expect(routeSvgHtml).toContain('data-route-role="origin"');
    expect(routeSvgHtml).toContain('>START<');
    expect(routeSvgHtml).toContain('data-route-role="destination"');
    expect(routeSvgHtml).toContain('>ASSEMBLY<');
    expect(routeSvgHtml).toContain('data-route-polyline="true"');
    const arrowMatches = routeSvgHtml.match(/marker-end="url\(#hudyat-route-arrow\)"/g) || [];
    expect(arrowMatches).toHaveLength(1);

    // Non-route node NGE-304 is dimmed during active student route view
    expect(routeSvgHtml).toMatch(/data-node-id="NGE-304"[^>]*opacity="0\.42"/);

    // Compact Node Legend pill bar
    expect(routeSvgHtml).toContain('aria-label="Map legend"');
    expect(routeSvgHtml).toContain('Room');
    expect(routeSvgHtml).toContain('Hallway');
    expect(routeSvgHtml).toContain('Stairs');
    expect(routeSvgHtml).toContain('Exit');
    expect(routeSvgHtml).toContain('Assembly');
    expect(routeSvgHtml).toContain('Lift Excluded');
  });
});
