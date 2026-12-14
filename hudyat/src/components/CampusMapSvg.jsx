import { useEffect, useMemo, useRef, useState } from 'react';
import {
  filterVisibleMapNodes,
  findMatchingFloorPlan,
  getCrossFloorLinksForVisibleNodes,
} from '../utils/campusMapFilters.js';
import {
  DEFAULT_VIEWPORT,
  MAX_ZOOM,
  MIN_ZOOM,
  ZOOM_STEP,
  clientPointToSvgPoint,
  computeViewBox,
  createNodeDragSession,
  exceedsDragThreshold,
  finishNodeDragSession,
  panViewportByScreenDelta,
  pinchZoomViewport,
  resetViewport,
  updateNodeDragSession,
  zoomViewport,
} from '../utils/mapViewport.js';
import {
  NODE_VISUAL_CONFIG,
  buildRoutePolylines,
  normalizeVisualNodeType,
} from './mapNodeStyles.js';

/**
 * Compact vertical floating zoom/reset control cluster anchored at the
 * top-right corner of the map canvas. Stops pointer/click propagation so
 * tapping controls never pans the map or selects nodes underneath.
 */
export function MapZoomControls({
  canZoomIn = true,
  canZoomOut = true,
  canReset = false,
  onZoomIn,
  onZoomOut,
  onReset,
}) {
  const stopEvent = (event) => {
    event?.stopPropagation?.();
  };

  return (
    <div
      role="toolbar"
      aria-label="Map zoom and pan controls"
      onPointerDown={stopEvent}
      onClick={stopEvent}
      className="absolute top-3 right-3 z-10 flex flex-col bg-white/95 backdrop-blur-sm p-1 rounded-xl shadow-lg border border-slate-200/80"
    >
      <button
        type="button"
        aria-label="Zoom In"
        title="Zoom In"
        disabled={!canZoomIn}
        onPointerDown={stopEvent}
        onClick={(event) => {
          event?.stopPropagation?.();
          onZoomIn?.();
        }}
        className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-lg font-semibold leading-none text-slate-900 transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
      >
        +
      </button>

      <div aria-hidden="true" className="h-px bg-slate-200 mx-1" />

      <button
        type="button"
        aria-label="Zoom Out"
        title="Zoom Out"
        disabled={!canZoomOut}
        onPointerDown={stopEvent}
        onClick={(event) => {
          event?.stopPropagation?.();
          onZoomOut?.();
        }}
        className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-lg font-semibold leading-none text-slate-900 transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
      >
        −
      </button>

      <div aria-hidden="true" className="h-px bg-slate-200 mx-1" />

      <button
        type="button"
        aria-label="Reset View"
        title="Reset View"
        disabled={!canReset}
        onPointerDown={stopEvent}
        onClick={(event) => {
          event?.stopPropagation?.();
          onReset?.();
        }}
        className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-slate-900 transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-4 h-4"
        >
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </svg>
      </button>
    </div>
  );
}

/**
 * Interactive, high-contrast indoor campus map SVG renderer.
 * Displays floor plans, nodes, edges (clearly marking excluded lifts & blocked
 * routes), overlays the active Dijkstra evacuation path, and supports optional
 * zoom/pan and drag-and-drop node repositioning.
 */
function CampusMapSvg({
  mapNodes = [],
  mapEdges = [],
  floorPlans = [],
  selectedBuilding = 'all',
  selectedFloor = 'all',
  activeNodeTypeFilter = 'all',
  route = null,
  startNodeId = '',
  selectedNodeId = '',
  blockedNodeIds = [],
  blockedEdgeIds = [],
  enableZoomPan = false,
  fullScreen = false,
  draggableNodes = false,
  connectSourceNodeId = '',
  onNodeClick,
  onNodePositionCommit,
  onCanvasClick,
  title = 'Campus Indoor Evacuation Map',
}) {
  const svgRef = useRef(null);
  const activePointersRef = useRef(new Map());
  const pinchSessionRef = useRef(null);
  const dragSessionRef = useRef(null);
  const panSessionRef = useRef(null);
  const suppressNextClickRef = useRef(false);

  const viewScopeKey = `${selectedBuilding}:${selectedFloor}`;
  const [viewportState, setViewportState] = useState({
    scopeKey: viewScopeKey,
    ...DEFAULT_VIEWPORT,
  });
  const [dragPreview, setDragPreview] = useState(null);
  const [isPanning, setIsPanning] = useState(false);
  const [hoveredNodeId, setHoveredNodeId] = useState('');

  const viewport = useMemo(
    () =>
      viewportState.scopeKey === viewScopeKey
        ? {
            zoom: viewportState.zoom,
            panX: viewportState.panX,
            panY: viewportState.panY,
          }
        : DEFAULT_VIEWPORT,
    [viewportState, viewScopeKey],
  );

  const blockedNodeSet = useMemo(
    () => new Set(blockedNodeIds || []),
    [blockedNodeIds],
  );
  const blockedEdgeSet = useMemo(
    () => new Set(blockedEdgeIds || []),
    [blockedEdgeIds],
  );

  const baseVisibleNodes = useMemo(
    () =>
      filterVisibleMapNodes(mapNodes, {
        selectedBuilding,
        selectedFloor,
        route,
      }),
    [mapNodes, selectedBuilding, selectedFloor, route],
  );

  // Merge active drag preview coordinates so the dragged node and all connected
  // edges/routes update together smoothly at 60fps before committing on drop.
  const visibleNodes = useMemo(() => {
    if (!dragPreview) {
      return baseVisibleNodes;
    }
    return baseVisibleNodes.map((node) =>
      node.id === dragPreview.nodeId
        ? { ...node, x: dragPreview.x, y: dragPreview.y }
        : node,
    );
  }, [baseVisibleNodes, dragPreview]);

  const visibleNodeMap = useMemo(() => {
    const map = new Map();
    for (let i = 0; i < visibleNodes.length; i += 1) {
      map.set(visibleNodes[i].id, visibleNodes[i]);
    }
    return map;
  }, [visibleNodes]);

  const routeEdgeSet = useMemo(
    () => new Set(route?.reachable ? route.edgeIds || [] : []),
    [route],
  );

  const visibleEdges = useMemo(
    () =>
      mapEdges.filter((edge) => {
        if (
          !visibleNodeMap.has(edge.fromNodeId) ||
          !visibleNodeMap.has(edge.toNodeId)
        ) {
          return false;
        }
        if (selectedFloor === 'route') {
          return routeEdgeSet.has(edge.id);
        }
        return true;
      }),
    [mapEdges, visibleNodeMap, selectedFloor, routeEdgeSet],
  );

  const isSingleFloorView =
    selectedFloor !== 'all' &&
    selectedFloor !== 'route' &&
    selectedFloor !== '' &&
    selectedFloor !== null &&
    selectedFloor !== undefined;

  const crossFloorLinks = useMemo(
    () =>
      isSingleFloorView
        ? getCrossFloorLinksForVisibleNodes(
            baseVisibleNodes,
            mapNodes,
            mapEdges,
          )
        : new Map(),
    [isSingleFloorView, baseVisibleNodes, mapNodes, mapEdges],
  );

  const routeNodeOrder = useMemo(() => {
    const order = new Map();
    if (route?.reachable && Array.isArray(route.nodeIds)) {
      route.nodeIds.forEach((id, idx) => {
        order.set(id, idx + 1);
      });
    }
    return order;
  }, [route]);

  const activeFloorPlan = useMemo(
    () =>
      findMatchingFloorPlan(floorPlans, {
        buildingId: selectedBuilding,
        floor: selectedFloor,
      }),
    [floorPlans, selectedBuilding, selectedFloor],
  );

  // Compute base bounds from committed node positions (not live drag preview)
  // so the canvas doesn't jump or rescale mid-drag.
  const baseBounds = useMemo(() => {
    const fpWidth =
      activeFloorPlan && Number(activeFloorPlan.width) > 0
        ? Number(activeFloorPlan.width)
        : 0;
    const fpHeight =
      activeFloorPlan && Number(activeFloorPlan.height) > 0
        ? Number(activeFloorPlan.height)
        : 0;

    if (baseVisibleNodes.length === 0) {
      return {
        minX: 0,
        minY: 0,
        width: fpWidth || 420,
        height: fpHeight || 520,
      };
    }
    let minX = fpWidth ? 0 : Number.POSITIVE_INFINITY;
    let maxX = fpWidth ? fpWidth : Number.NEGATIVE_INFINITY;
    let minY = fpHeight ? 0 : Number.POSITIVE_INFINITY;
    let maxY = fpHeight ? fpHeight : Number.NEGATIVE_INFINITY;

    for (let i = 0; i < baseVisibleNodes.length; i += 1) {
      const n = baseVisibleNodes[i];
      if (typeof n.x === 'number' && Number.isFinite(n.x)) {
        minX = Math.min(minX, n.x);
        maxX = Math.max(maxX, n.x);
      }
      if (typeof n.y === 'number' && Number.isFinite(n.y)) {
        minY = Math.min(minY, n.y);
        maxY = Math.max(maxY, n.y);
      }
    }

    if (!Number.isFinite(minX)) {
      return {
        minX: 0,
        minY: 0,
        width: fpWidth || 420,
        height: fpHeight || 520,
      };
    }

    const padX = fpWidth ? 40 : 90;
    const padY = fpHeight ? 40 : 75;
    const vx = Math.min(0, Math.floor(minX - padX));
    const vy = Math.min(0, Math.floor(minY - padY));
    const width = Math.max(fpWidth || 400, Math.ceil(maxX + padX) - vx);
    const height = Math.max(fpHeight || 480, Math.ceil(maxY + padY) - vy);

    return { minX: vx, minY: vy, width, height };
  }, [baseVisibleNodes, activeFloorPlan]);

  const activeViewBox = useMemo(
    () =>
      enableZoomPan
        ? computeViewBox(baseBounds, viewport)
        : computeViewBox(baseBounds, DEFAULT_VIEWPORT),
    [enableZoomPan, baseBounds, viewport],
  );

  // Keep latest viewport context accessible to the non-passive native wheel listener.
  const latestViewRef = useRef({
    baseBounds,
    viewport,
    activeViewBox,
    viewScopeKey,
  });
  useEffect(() => {
    latestViewRef.current = {
      baseBounds,
      viewport,
      activeViewBox,
      viewScopeKey,
    };
  }, [baseBounds, viewport, activeViewBox, viewScopeKey]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!enableZoomPan || !svgEl) {
      return undefined;
    }

    const handleWheel = (event) => {
      event.preventDefault();
      const {
        baseBounds: curBounds,
        viewport: curViewport,
        activeViewBox: curViewBox,
        viewScopeKey: curScope,
      } = latestViewRef.current;

      const rect = svgEl.getBoundingClientRect();
      const anchor =
        rect && rect.width && rect.height
          ? clientPointToSvgPoint(event.clientX, event.clientY, rect, curViewBox)
          : null;
      const delta = event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      const next = zoomViewport(
        curBounds,
        curViewport,
        curViewport.zoom + delta,
        anchor,
      );
      latestViewRef.current = {
        baseBounds: curBounds,
        viewport: next,
        activeViewBox: computeViewBox(curBounds, next),
        viewScopeKey: curScope,
      };
      setViewportState({ scopeKey: curScope, ...next });
    };

    svgEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      svgEl.removeEventListener('wheel', handleWheel);
    };
  }, [enableZoomPan]);

  useEffect(() => {
    activePointersRef.current.clear();
    pinchSessionRef.current = null;
    dragSessionRef.current = null;
    panSessionRef.current = null;
  }, [viewScopeKey]);

  // Continuous polyline chains for the active Dijkstra route with a single
  // directional arrowhead at the end of each visible chain (no mid-segment clutter).
  const routePolylines = useMemo(
    () => buildRoutePolylines(route, visibleNodeMap),
    [route, visibleNodeMap],
  );

  const hasActiveRoute = Boolean(
    route?.reachable && Array.isArray(route.nodeIds) && route.nodeIds.length > 0,
  );
  const routeOriginNodeId = hasActiveRoute ? route.nodeIds[0] : startNodeId;
  const routeDestinationNodeId = hasActiveRoute
    ? route.nodeIds[route.nodeIds.length - 1]
    : '';

  function getCurrentViewportContext() {
    const latest = latestViewRef.current;
    if (latest.viewScopeKey === viewScopeKey) {
      return {
        viewport: latest.viewport,
        viewBox: latest.activeViewBox,
      };
    }
    return {
      viewport: DEFAULT_VIEWPORT,
      viewBox: computeViewBox(baseBounds, DEFAULT_VIEWPORT),
    };
  }

  function applyViewport(nextViewport) {
    const nextViewBox = computeViewBox(baseBounds, nextViewport);
    latestViewRef.current = {
      baseBounds,
      viewport: nextViewport,
      activeViewBox: nextViewBox,
      viewScopeKey,
    };
    setViewportState({ scopeKey: viewScopeKey, ...nextViewport });
  }

  function handleZoomBy(delta) {
    const { viewport: curViewport } = getCurrentViewportContext();
    const next = zoomViewport(baseBounds, curViewport, curViewport.zoom + delta);
    applyViewport(next);
  }

  function handleResetView() {
    applyViewport(resetViewport());
  }

  function startPinchSession(pointersMap) {
    const entries = Array.from(pointersMap.entries());
    if (entries.length < 2) {
      pinchSessionRef.current = null;
      return;
    }
    const [[id1, p1], [id2, p2]] = entries;
    const { viewport: curViewport } = getCurrentViewportContext();
    dragSessionRef.current = null;
    setDragPreview(null);
    panSessionRef.current = null;
    setIsPanning(false);
    pinchSessionRef.current = {
      pointerIds: [id1, id2],
      startViewport: { ...curViewport },
      startP1: { clientX: p1.clientX, clientY: p1.clientY },
      startP2: { clientX: p2.clientX, clientY: p2.clientY },
    };
    suppressNextClickRef.current = true;
  }

  function registerPointerDown(event, targetNode = null) {
    if (!enableZoomPan && !(draggableNodes && targetNode && !onCanvasClick)) {
      return;
    }
    if (
      event.pointerType === 'mouse' &&
      event.button !== undefined &&
      event.button !== 0
    ) {
      return;
    }
    if (
      event.pointerType !== 'mouse' &&
      event.button !== undefined &&
      event.button !== 0 &&
      event.button !== -1
    ) {
      return;
    }
    const svgEl = svgRef.current;
    if (!svgEl) {
      return;
    }

    const pointers = activePointersRef.current;
    if (pointers.size === 0) {
      suppressNextClickRef.current = false;
    }

    pointers.set(event.pointerId, {
      clientX: event.clientX,
      clientY: event.clientY,
    });

    try {
      svgEl.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic/unsupported pointer capture errors
    }

    // 2+ active pointers -> switch immediately into pinch-zoom mode
    if (enableZoomPan && pointers.size >= 2) {
      if (!pinchSessionRef.current) {
        startPinchSession(pointers);
      }
      return;
    }

    const { viewport: curViewport, viewBox: curViewBox } =
      getCurrentViewportContext();

    if (targetNode && draggableNodes && !onCanvasClick) {
      const rect = svgEl.getBoundingClientRect();
      dragSessionRef.current = createNodeDragSession({
        node: targetNode,
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        rect,
        viewBox: curViewBox,
      });
      return;
    }

    if (enableZoomPan && !onCanvasClick) {
      panSessionRef.current = {
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startViewport: { ...curViewport },
        startViewBox: { ...curViewBox },
        moved: false,
        tapNode: targetNode,
      };
    }
  }

  function handleSvgPointerDown(event) {
    registerPointerDown(event, null);
  }

  function handleNodePointerDown(event, node) {
    if (!enableZoomPan && (!draggableNodes || onCanvasClick)) {
      return;
    }
    event.stopPropagation();
    registerPointerDown(event, node);
  }

  function handleSvgPointerMove(event) {
    const svgEl = svgRef.current;
    if (!svgEl) {
      return;
    }

    const pointers = activePointersRef.current;
    if (pointers.has(event.pointerId)) {
      pointers.set(event.pointerId, {
        clientX: event.clientX,
        clientY: event.clientY,
      });
    }

    const pinchSession = pinchSessionRef.current;
    if (enableZoomPan && pinchSession) {
      const [id1, id2] = pinchSession.pointerIds;
      const nextP1 = pointers.get(id1);
      const nextP2 = pointers.get(id2);
      if (nextP1 && nextP2) {
        const rect = svgEl.getBoundingClientRect();
        const next = pinchZoomViewport(
          pinchSession.startViewport,
          pinchSession.startP1,
          pinchSession.startP2,
          nextP1,
          nextP2,
          rect,
          baseBounds,
        );
        applyViewport(next);
      }
      return;
    }

    const dragSession = dragSessionRef.current;
    if (dragSession && dragSession.pointerId === event.pointerId) {
      const rect = svgEl.getBoundingClientRect();
      const { viewBox: curViewBox } = getCurrentViewportContext();
      const updated = updateNodeDragSession(dragSession, {
        clientX: event.clientX,
        clientY: event.clientY,
        rect,
        viewBox: curViewBox,
        baseBounds,
      });
      dragSessionRef.current = updated;
      if (updated?.moved) {
        setDragPreview({
          nodeId: updated.node.id,
          x: updated.x,
          y: updated.y,
        });
      }
      return;
    }

    const panSession = panSessionRef.current;
    if (panSession && panSession.pointerId === event.pointerId) {
      const moved =
        panSession.moved ||
        exceedsDragThreshold(
          panSession.startClientX,
          panSession.startClientY,
          event.clientX,
          event.clientY,
        );
      if (!moved) {
        return;
      }
      panSession.moved = true;
      setIsPanning(true);
      const rect = svgEl.getBoundingClientRect();
      const next = panViewportByScreenDelta(
        panSession.startViewport,
        panSession.startViewBox,
        rect,
        event.clientX - panSession.startClientX,
        event.clientY - panSession.startClientY,
      );
      applyViewport(next);
    }
  }

  function endPointer(event, { allowCommit }) {
    const svgEl = svgRef.current;
    const pointerId = event.pointerId;
    const pointers = activePointersRef.current;
    const hadPointer = pointers.has(pointerId);
    const hasMatchingDrag = dragSessionRef.current?.pointerId === pointerId;
    const hasMatchingPan = panSessionRef.current?.pointerId === pointerId;
    const hasPinch = Boolean(pinchSessionRef.current);

    if (!hadPointer && !hasMatchingDrag && !hasMatchingPan && !hasPinch) {
      return;
    }

    pointers.delete(pointerId);

    if (allowCommit) {
      try {
        svgEl?.releasePointerCapture?.(pointerId);
      } catch {
        // Ignore release errors
      }
    }

    if (pinchSessionRef.current) {
      const [id1, id2] = pinchSessionRef.current.pointerIds;
      const wasPinchPointer = pointerId === id1 || pointerId === id2;
      if (pointers.size >= 2) {
        if (wasPinchPointer) {
          startPinchSession(pointers);
        }
        return;
      }

      // Transition 2 -> 1 (or 2 -> 0) pointer without jumping
      pinchSessionRef.current = null;
      suppressNextClickRef.current = true;

      if (pointers.size === 1 && enableZoomPan && !onCanvasClick) {
        const [[remainingId, remainingPoint]] = Array.from(pointers.entries());
        const { viewport: curViewport, viewBox: curViewBox } =
          getCurrentViewportContext();
        panSessionRef.current = {
          pointerId: remainingId,
          startClientX: remainingPoint.clientX,
          startClientY: remainingPoint.clientY,
          startViewport: { ...curViewport },
          startViewBox: { ...curViewBox },
          moved: true,
          tapNode: null,
        };
        setIsPanning(true);
      } else {
        panSessionRef.current = null;
        setIsPanning(false);
      }
      return;
    }

    const dragSession = dragSessionRef.current;
    if (dragSession && dragSession.pointerId === pointerId) {
      dragSessionRef.current = null;
      setDragPreview(null);
      if (allowCommit) {
        suppressNextClickRef.current = true;
        finishNodeDragSession(dragSession, {
          onNodePositionCommit,
          onNodeClick,
        });
      }
      return;
    }

    const panSession = panSessionRef.current;
    if (panSession && panSession.pointerId === pointerId) {
      panSessionRef.current = null;
      setIsPanning(false);
      if (panSession.moved) {
        suppressNextClickRef.current = true;
      } else if (allowCommit && panSession.tapNode && onNodeClick) {
        suppressNextClickRef.current = true;
        onNodeClick(panSession.tapNode);
      }
    }
  }

  function handleSvgPointerUp(event) {
    endPointer(event, { allowCommit: true });
  }

  function handleSvgPointerCancel(event) {
    endPointer(event, { allowCommit: false });
  }

  function handleSvgLostPointerCapture(event) {
    endPointer(event, { allowCommit: false });
  }

  function handleSvgClick(event) {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (!onCanvasClick) {
      return;
    }
    const svg = event.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    const svgPt = clientPointToSvgPoint(
      event.clientX,
      event.clientY,
      rect,
      activeViewBox,
    );
    onCanvasClick({ x: Math.round(svgPt.x), y: Math.round(svgPt.y) });
  }

  const isViewModified =
    viewport.zoom !== DEFAULT_VIEWPORT.zoom ||
    viewport.panX !== 0 ||
    viewport.panY !== 0;

  const svgCursorClass = onCanvasClick
    ? 'cursor-crosshair'
    : isPanning
      ? 'cursor-grabbing'
      : enableZoomPan
        ? 'cursor-grab'
        : '';

  return (
    <div className={fullScreen ? 'flex-1 min-h-0 flex flex-col gap-2' : 'space-y-3'}>
      <div
        className={`relative overflow-hidden rounded-xl border border-slate-300 bg-slate-50 ${
          fullScreen ? 'flex-1 min-h-0' : ''
        }`}
      >
        {enableZoomPan && (
          <MapZoomControls
            canZoomIn={viewport.zoom < MAX_ZOOM}
            canZoomOut={viewport.zoom > MIN_ZOOM}
            canReset={isViewModified}
            onZoomIn={() => handleZoomBy(ZOOM_STEP)}
            onZoomOut={() => handleZoomBy(-ZOOM_STEP)}
            onReset={handleResetView}
          />
        )}

        <svg
          ref={svgRef}
          role="img"
          aria-label={title}
          viewBox={`${activeViewBox.minX} ${activeViewBox.minY} ${activeViewBox.width} ${activeViewBox.height}`}
          style={
            enableZoomPan || draggableNodes
              ? { touchAction: 'none' }
              : undefined
          }
          className={`w-full block select-none ${
            fullScreen ? 'h-full' : 'h-auto max-h-[540px]'
          } ${enableZoomPan || draggableNodes ? 'touch-none' : ''} ${svgCursorClass}`}
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          onPointerCancel={handleSvgPointerCancel}
          onLostPointerCapture={handleSvgLostPointerCapture}
          onClick={handleSvgClick}
        >
          <title>{title}</title>
          <defs>
            <pattern
              id="hudyat-map-grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="1"
              />
            </pattern>
            <marker
              id="hudyat-route-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#16a34a" />
            </marker>
          </defs>

          <rect
            x={activeViewBox.minX - activeViewBox.width}
            y={activeViewBox.minY - activeViewBox.height}
            width={activeViewBox.width * 3}
            height={activeViewBox.height * 3}
            fill="url(#hudyat-map-grid)"
          />

          {activeFloorPlan && (
            <image
              data-testid="floor-plan-overlay"
              href={activeFloorPlan.imageUrl}
              x={0}
              y={0}
              width={Number(activeFloorPlan.width) || baseBounds.width}
              height={Number(activeFloorPlan.height) || baseBounds.height}
              opacity="0.72"
              preserveAspectRatio="xMidYMid meet"
            />
          )}

          {/* Base graph edges */}
          {visibleEdges.map((edge) => {
            const from = visibleNodeMap.get(edge.fromNodeId);
            const to = visibleNodeMap.get(edge.toNodeId);
            if (!from || !to) {
              return null;
            }

            const isOnRoute = routeEdgeSet.has(edge.id);
            const isLift = edge.isLift === true;
            const isBlocked =
              edge.isBlocked === true || blockedEdgeSet.has(edge.id);
            const isStair = edge.isStair === true;
            const isIncidentToSelected = Boolean(
              selectedNodeId &&
                (edge.fromNodeId === selectedNodeId ||
                  edge.toNodeId === selectedNodeId),
            );
            const midX = (from.x + to.x) / 2;
            const midY = (from.y + to.y) / 2;

            let stroke = '#94a3b8';
            let strokeWidth = 2.5;
            let dashArray;

            if (isLift) {
              stroke = '#dc2626';
              strokeWidth = 2.8;
              dashArray = '3 5';
            } else if (isBlocked) {
              stroke = '#991b1b';
              strokeWidth = 3.5;
              dashArray = '8 5';
            } else if (isIncidentToSelected) {
              stroke = '#0e7490';
              strokeWidth = 4.5;
              dashArray = isStair ? '6 4' : undefined;
            } else if (isStair) {
              stroke = '#d97706';
              strokeWidth = 3.2;
              dashArray = '6 4';
            }

            const edgeOpacity = isIncidentToSelected
              ? 1
              : isOnRoute
                ? 0.2
                : hasActiveRoute && !draggableNodes
                  ? 0.35
                  : selectedNodeId
                    ? 0.55
                    : 0.85;

            const showWeightPill =
              isLift ||
              isBlocked ||
              isIncidentToSelected ||
              (draggableNodes && !isOnRoute);

            return (
              <g
                key={edge.id}
                data-edge-id={edge.id}
                data-incident-edge={isIncidentToSelected ? 'true' : undefined}
                opacity={edgeOpacity}
              >
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeDasharray={dashArray}
                />

                {showWeightPill && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <rect
                      x={isLift ? -34 : isBlocked ? -28 : -15}
                      y={-10}
                      width={isLift ? 68 : isBlocked ? 56 : 30}
                      height={20}
                      rx={4}
                      fill={
                        isLift || isBlocked
                          ? '#fef2f2'
                          : isIncidentToSelected
                            ? '#ecfeff'
                            : '#ffffff'
                      }
                      stroke={
                        isLift || isBlocked
                          ? '#991b1b'
                          : isIncidentToSelected
                            ? '#0e7490'
                            : '#64748b'
                      }
                      strokeWidth={isIncidentToSelected ? 1.8 : 1.2}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill={
                        isLift || isBlocked
                          ? '#991b1b'
                          : isIncidentToSelected
                            ? '#0e7490'
                            : '#0f172a'
                      }
                    >
                      {isLift
                        ? 'NO LIFT'
                        : isBlocked
                          ? 'BLOCKED'
                          : `${edge.weight}`}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Highlighted Dijkstra evacuation route (clean continuous polyline, single destination arrow) */}
          {routePolylines.map((chain) => (
            <g key={chain.key} data-route-polyline="true">
              <polyline
                points={chain.points}
                fill="none"
                stroke="#ffffff"
                strokeWidth={9}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.92"
              />
              <polyline
                points={chain.points}
                fill="none"
                stroke="#16a34a"
                strokeWidth={5.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                markerEnd="url(#hudyat-route-arrow)"
              />
            </g>
          ))}

          {/* Differentiated Dijkstra Map Nodes */}
          {visibleNodes.map((node) => {
            const visualType = normalizeVisualNodeType(node.type);
            const style =
              NODE_VISUAL_CONFIG[visualType] || NODE_VISUAL_CONFIG.hallway;
            const isOrigin = node.id === routeOriginNodeId;
            const isDestination = Boolean(
              hasActiveRoute &&
                node.id === routeDestinationNodeId &&
                routeDestinationNodeId !== routeOriginNodeId,
            );
            const isStart = node.id === startNodeId || isOrigin;
            const isSelected = node.id === selectedNodeId;
            const isHovered = hoveredNodeId === node.id;
            const isConnectSource = Boolean(
              connectSourceNodeId && node.id === connectSourceNodeId,
            );
            const isBlocked = blockedNodeSet.has(node.id);
            const isDraggingThis = dragPreview?.nodeId === node.id;
            const routeStepNum = routeNodeOrder.get(node.id);
            const isOnRoute = Boolean(routeStepNum);
            const linkedFloors = crossFloorLinks.get(node.id) || [];

            const isHallway = visualType === 'hallway';
            const isHallwayExpanded =
              isHovered ||
              isSelected ||
              isStart ||
              isBlocked ||
              isDraggingThis ||
              isConnectSource ||
              viewport.zoom >= 1.6;

            const isFilteredOut =
              activeNodeTypeFilter !== 'all' &&
              visualType !== activeNodeTypeFilter &&
              !isSelected &&
              !isConnectSource &&
              !isDraggingThis;

            const isDimmedNonRoute =
              hasActiveRoute &&
              !draggableNodes &&
              !isOnRoute &&
              !isSelected &&
              !isBlocked &&
              !isHovered;

            const nodeOpacity = isFilteredOut
              ? 0.22
              : isDimmedNonRoute
                ? 0.42
                : 1;

            const hitRadius =
              visualType === 'assembly'
                ? 24
                : isHallway
                  ? isHallwayExpanded
                    ? 12
                    : 8
                  : 20;

            const showLabelPill =
              !isHallway || isHallwayExpanded;

            const nodeCursorClass =
              draggableNodes && !onCanvasClick
                ? isDraggingThis
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : onNodeClick
                  ? 'cursor-pointer'
                  : '';

            const displayLabel = node.label || node.id;
            const truncatedLabel =
              displayLabel.length > 22
                ? `${displayLabel.slice(0, 20)}…`
                : displayLabel;
            const labelHalfW = Math.min(
              72,
              Math.max(34, truncatedLabel.length * 3.4),
            );

            const showFocusHalo =
              isOrigin ||
              isDestination ||
              isSelected ||
              isConnectSource ||
              isBlocked ||
              isDraggingThis ||
              (isOnRoute && !isHallway);

            const haloStroke = isConnectSource || isDraggingThis
              ? '#0e7490'
              : isBlocked
                ? '#dc2626'
                : isOrigin
                  ? '#0e7490'
                  : isDestination
                    ? '#16a34a'
                    : isSelected
                      ? '#0b2545'
                      : '#16a34a';

            const roleBadgeLabel =
              hasActiveRoute && isOrigin
                ? 'START'
                : isDestination
                  ? 'ASSEMBLY'
                  : '';

            return (
              <g
                key={node.id}
                data-node-id={node.id}
                data-node-type={visualType}
                data-node-shape={visualType}
                data-route-role={
                  hasActiveRoute && isOrigin
                    ? 'origin'
                    : isDestination
                      ? 'destination'
                      : isOnRoute
                        ? 'waypoint'
                        : undefined
                }
                opacity={nodeOpacity}
                transform={`translate(${node.x}, ${node.y})`}
                className={nodeCursorClass}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() =>
                  setHoveredNodeId((curr) => (curr === node.id ? '' : curr))
                }
                onPointerDown={(event) => handleNodePointerDown(event, node)}
                onClick={(event) => {
                  if (suppressNextClickRef.current) {
                    suppressNextClickRef.current = false;
                    event.stopPropagation();
                    return;
                  }
                  if (onNodeClick && !draggableNodes && !onCanvasClick) {
                    event.stopPropagation();
                    onNodeClick(node);
                  }
                }}
              >
                {/* Invisible generous hit area for compact hallway dots */}
                {isHallway && <circle r={16} fill="transparent" />}

                {/* Outer focus / route / start / destination / blocked halo */}
                {showFocusHalo && (
                  <circle
                    r={hitRadius + 6}
                    fill="none"
                    stroke={haloStroke}
                    strokeWidth={3}
                    strokeDasharray={
                      isBlocked || isConnectSource ? '4 3' : undefined
                    }
                  />
                )}

                {/* Differentiated SVG Shape + Subtle Icon per node type */}
                {visualType === 'room' && (
                  <g>
                    <rect
                      x={-20}
                      y={-16}
                      width={40}
                      height={32}
                      rx={7}
                      fill={isBlocked ? '#b91c1c' : style.fill}
                      stroke="#ffffff"
                      strokeWidth={2.5}
                    />
                    <rect
                      x={-17}
                      y={-13}
                      width={34}
                      height={26}
                      rx={5}
                      fill="none"
                      stroke={isBlocked ? '#fca5a5' : '#60a5fa'}
                      strokeWidth={1}
                      opacity="0.55"
                    />
                    {isBlocked ? (
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="800"
                        fill="#ffffff"
                      >
                        BLK
                      </text>
                    ) : (
                      <path
                        d="M-6 7 V-5 H6 V7 M-2 7 V1 H2 V7 M-8 7 H8"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                  </g>
                )}

                {visualType === 'hallway' && (
                  <g>
                    <circle
                      r={isHallwayExpanded ? 11 : 7}
                      fill={
                        isBlocked
                          ? '#b91c1c'
                          : isOnRoute
                            ? '#16a34a'
                            : style.fill
                      }
                      stroke="#ffffff"
                      strokeWidth={2.2}
                    />
                    <circle
                      r={isHallwayExpanded ? 3.2 : 2.2}
                      fill="#ffffff"
                      opacity="0.9"
                    />
                  </g>
                )}

                {visualType === 'stairs' && (
                  <g>
                    <polygon
                      points="0,-21 21,0 0,21 -21,0"
                      fill={isBlocked ? '#b91c1c' : style.fill}
                      stroke="#ffffff"
                      strokeWidth={2.5}
                      strokeLinejoin="round"
                    />
                    {isBlocked ? (
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="800"
                        fill="#ffffff"
                      >
                        BLK
                      </text>
                    ) : (
                      <path
                        d="M-7 6 H-3 V2 H1 V-2 H5 V-6 H8"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                  </g>
                )}

                {visualType === 'lift' && (
                  <g>
                    <circle
                      r={18}
                      fill="#64748b"
                      stroke="#dc2626"
                      strokeWidth={3}
                    />
                    <rect
                      x={-6}
                      y={-7}
                      width={12}
                      height={14}
                      rx={1.5}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={1.6}
                      opacity="0.9"
                    />
                    <line
                      x1={-12}
                      y1={-12}
                      x2={12}
                      y2={12}
                      stroke="#ffffff"
                      strokeWidth={4.2}
                      strokeLinecap="round"
                    />
                    <line
                      x1={-12}
                      y1={-12}
                      x2={12}
                      y2={12}
                      stroke="#dc2626"
                      strokeWidth={2.4}
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {visualType === 'exit' && (
                  <g>
                    <rect
                      x={-19}
                      y={-17}
                      width={38}
                      height={34}
                      rx={8}
                      fill={isBlocked ? '#b91c1c' : style.fill}
                      stroke="#ffffff"
                      strokeWidth={2.5}
                    />
                    {isBlocked ? (
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="800"
                        fill="#ffffff"
                      >
                        BLK
                      </text>
                    ) : (
                      <path
                        d="M-8 7 V-7 H1 V7 M1 0 H9 M6 -3 L9 0 L6 3"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                  </g>
                )}

                {visualType === 'assembly' && (
                  <g>
                    <circle
                      r={28}
                      fill="#16a34a"
                      fillOpacity="0.16"
                      stroke="#16a34a"
                      strokeWidth={2}
                    />
                    <circle
                      r={21}
                      fill={isBlocked ? '#b91c1c' : style.fill}
                      stroke="#ffffff"
                      strokeWidth={2.5}
                    />
                    <circle
                      r={11}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={2}
                    />
                    <circle r={4} fill="#ffffff" />
                  </g>
                )}

                {/* Active Route Origin (START) / Destination (ASSEMBLY) Pill */}
                {roleBadgeLabel && !isBlocked && (
                  <g
                    transform={`translate(0, ${-(hitRadius + (linkedFloors.length > 0 ? 31 : 17))})`}
                  >
                    <rect
                      x={roleBadgeLabel === 'ASSEMBLY' ? -33 : -24}
                      y={-9}
                      width={roleBadgeLabel === 'ASSEMBLY' ? 66 : 48}
                      height={17}
                      rx={8.5}
                      fill={roleBadgeLabel === 'START' ? '#0e7490' : '#16a34a'}
                      stroke="#ffffff"
                      strokeWidth={1.6}
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="800"
                      letterSpacing="0.04em"
                      fill="#ffffff"
                    >
                      {roleBadgeLabel}
                    </text>
                  </g>
                )}

                {/* Compact cross-floor stairwell connection badge on single-floor views */}
                {linkedFloors.length > 0 && (
                  <g
                    data-cross-floor-badge={node.id}
                    transform={`translate(0, ${-hitRadius - 13})`}
                  >
                    <rect
                      x={
                        -Math.max(
                          24,
                          (linkedFloors.map((f) => `F${f}`).join(',')
                            .length +
                            2) *
                            3.6,
                        )
                      }
                      y={-9}
                      width={Math.max(
                        48,
                        (linkedFloors.map((f) => `F${f}`).join(',').length +
                          2) *
                          7.2,
                      )}
                      height={16}
                      rx={8}
                      fill="#fef3c7"
                      stroke="#92400e"
                      strokeWidth={1.2}
                    />
                    <text
                      x={0}
                      y={2.5}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="800"
                      fill="#78350f"
                    >
                      {`→ ${linkedFloors.map((f) => `F${f}`).join(', ')}`}
                    </text>
                  </g>
                )}

                {/* High-contrast node label pill (hidden on compact unhovered hallway dots) */}
                {showLabelPill && (
                  <g transform={`translate(0, ${hitRadius + 16})`}>
                    <rect
                      x={-labelHalfW}
                      y={-11}
                      width={labelHalfW * 2}
                      height={20}
                      rx={4}
                      fill="#ffffff"
                      stroke={
                        isBlocked
                          ? '#991b1b'
                          : isSelected
                            ? '#0e7490'
                            : isOrigin
                              ? '#0e7490'
                              : isDestination
                                ? '#16a34a'
                                : '#334155'
                      }
                      strokeWidth={isSelected || isOrigin || isDestination ? 1.8 : 1.2}
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill={isBlocked ? '#991b1b' : '#0f172a'}
                    >
                      {truncatedLabel}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Compact Accessible Node Legend Pill Bar */}
      <div
        aria-label="Map legend"
        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-[3px] bg-[#1e3a8a]"
          />
          Room
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-full bg-[#64748b]"
          />
          Hallway
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rotate-45 rounded-[1px] bg-[#d97706]"
          />
          Stairs
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-[3px] bg-[#0d9488]"
          />
          Exit
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-full bg-[#16a34a] ring-2 ring-[#16a34a]/30"
          />
          Assembly
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[#b91c1c]">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-full border-2 border-[#dc2626] bg-slate-400"
          />
          Lift Excluded
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[#15803d]">
          <span
            aria-hidden="true"
            className="inline-block h-1.5 w-4 rounded-full bg-[#16a34a]"
          />
          Evacuation Path
        </span>
      </div>
    </div>
  );
}

export default CampusMapSvg;
