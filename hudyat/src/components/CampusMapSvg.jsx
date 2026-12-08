import { useEffect, useMemo, useRef, useState } from 'react';
import { NODE_TYPES } from '../types/models.js';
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
  resetViewport,
  updateNodeDragSession,
  zoomViewport,
} from '../utils/mapViewport.js';

const NODE_STYLE_BY_TYPE = Object.freeze({
  [NODE_TYPES.ROOM]: {
    fill: '#0f172a',
    stroke: '#0f172a',
    text: '#ffffff',
    tag: 'RM',
  },
  [NODE_TYPES.CORRIDOR]: {
    fill: '#334155',
    stroke: '#0f172a',
    text: '#ffffff',
    tag: 'COR',
  },
  [NODE_TYPES.STAIR]: {
    fill: '#92400e',
    stroke: '#451a03',
    text: '#ffffff',
    tag: 'STR',
  },
  [NODE_TYPES.LIFT]: {
    fill: '#991b1b',
    stroke: '#450a0a',
    text: '#ffffff',
    tag: 'LIFT',
  },
  [NODE_TYPES.EXIT]: {
    fill: '#1e40af',
    stroke: '#172554',
    text: '#ffffff',
    tag: 'EXIT',
  },
  [NODE_TYPES.ASSEMBLY]: {
    fill: '#065f46',
    stroke: '#022c22',
    text: '#ffffff',
    tag: 'ASM',
  },
  [NODE_TYPES.COMMON]: {
    fill: '#475569',
    stroke: '#0f172a',
    text: '#ffffff',
    tag: 'COM',
  },
});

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
  route = null,
  startNodeId = '',
  selectedNodeId = '',
  blockedNodeIds = [],
  blockedEdgeIds = [],
  enableZoomPan = false,
  draggableNodes = false,
  connectSourceNodeId = '',
  onNodeClick,
  onNodePositionCommit,
  onCanvasClick,
  title = 'Campus Indoor Evacuation Map',
}) {
  const svgRef = useRef(null);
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
      setViewportState({ scopeKey: curScope, ...next });
    };

    svgEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      svgEl.removeEventListener('wheel', handleWheel);
    };
  }, [enableZoomPan]);

  // Directional polyline segments for the active route so arrowheads always
  // point in the exact evacuation travel direction.
  const directedRouteSegments = useMemo(() => {
    if (!route?.reachable || !Array.isArray(route.nodeIds)) {
      return [];
    }
    const segments = [];
    for (let i = 0; i < route.nodeIds.length - 1; i += 1) {
      const from = visibleNodeMap.get(route.nodeIds[i]);
      const to = visibleNodeMap.get(route.nodeIds[i + 1]);
      if (from && to) {
        segments.push({
          key: `${from.id}->${to.id}`,
          from,
          to,
          weight: route.edges?.[i]?.weight ?? null,
        });
      }
    }
    return segments;
  }, [route, visibleNodeMap]);

  function handleZoomBy(delta) {
    setViewportState((prev) => {
      const current =
        prev.scopeKey === viewScopeKey ? prev : { ...DEFAULT_VIEWPORT };
      const next = zoomViewport(baseBounds, current, current.zoom + delta);
      return { scopeKey: viewScopeKey, ...next };
    });
  }

  function handleResetView() {
    setViewportState({ scopeKey: viewScopeKey, ...resetViewport() });
  }

  function handleSvgPointerDown(event) {
    if (!enableZoomPan || onCanvasClick) {
      return;
    }
    if (event.button !== undefined && event.button !== 0) {
      return;
    }
    const svgEl = svgRef.current;
    if (!svgEl) {
      return;
    }
    panSessionRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startViewport: { ...viewport },
      startViewBox: { ...activeViewBox },
      moved: false,
    };
    try {
      svgEl.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic/unsupported pointer capture errors
    }
  }

  function handleNodePointerDown(event, node) {
    if (!draggableNodes || onCanvasClick) {
      return;
    }
    if (event.button !== undefined && event.button !== 0) {
      return;
    }
    event.stopPropagation();
    const svgEl = svgRef.current;
    if (!svgEl) {
      return;
    }
    const rect = svgEl.getBoundingClientRect();
    dragSessionRef.current = createNodeDragSession({
      node,
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      rect,
      viewBox: activeViewBox,
    });
    try {
      svgEl.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic/unsupported pointer capture errors
    }
  }

  function handleSvgPointerMove(event) {
    const svgEl = svgRef.current;
    if (!svgEl) {
      return;
    }

    const dragSession = dragSessionRef.current;
    if (dragSession && dragSession.pointerId === event.pointerId) {
      const rect = svgEl.getBoundingClientRect();
      const updated = updateNodeDragSession(dragSession, {
        clientX: event.clientX,
        clientY: event.clientY,
        rect,
        viewBox: activeViewBox,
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
      setViewportState({ scopeKey: viewScopeKey, ...next });
    }
  }

  function handleSvgPointerUp(event) {
    const svgEl = svgRef.current;
    const dragSession = dragSessionRef.current;
    if (dragSession && dragSession.pointerId === event.pointerId) {
      dragSessionRef.current = null;
      setDragPreview(null);
      try {
        svgEl?.releasePointerCapture?.(event.pointerId);
      } catch {
        // Ignore release errors
      }
      suppressNextClickRef.current = true;
      finishNodeDragSession(dragSession, {
        onNodePositionCommit,
        onNodeClick,
      });
      return;
    }

    const panSession = panSessionRef.current;
    if (panSession && panSession.pointerId === event.pointerId) {
      panSessionRef.current = null;
      setIsPanning(false);
      try {
        svgEl?.releasePointerCapture?.(event.pointerId);
      } catch {
        // Ignore release errors
      }
      if (panSession.moved) {
        suppressNextClickRef.current = true;
      }
    }
  }

  function handleSvgPointerCancel(event) {
    if (dragSessionRef.current?.pointerId === event.pointerId) {
      dragSessionRef.current = null;
      setDragPreview(null);
    }
    if (panSessionRef.current?.pointerId === event.pointerId) {
      panSessionRef.current = null;
      setIsPanning(false);
    }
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
  const zoomPercent = Math.round(viewport.zoom * 100);

  const svgCursorClass = onCanvasClick
    ? 'cursor-crosshair'
    : isPanning
      ? 'cursor-grabbing'
      : enableZoomPan
        ? 'cursor-grab'
        : '';

  return (
    <div className="space-y-3">
      {enableZoomPan && (
        <div
          role="toolbar"
          aria-label="Map zoom and pan controls"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-label="Zoom out map"
              disabled={viewport.zoom <= MIN_ZOOM}
              onClick={() => handleZoomBy(-ZOOM_STEP)}
              className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-extrabold text-slate-950 transition-colors hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              Zoom Out
            </button>

            <span
              aria-live="polite"
              aria-label={`Map zoom ${zoomPercent} percent`}
              className="inline-flex min-h-12 min-w-16 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-extrabold tabular-nums text-slate-950"
            >
              {zoomPercent}%
            </span>

            <button
              type="button"
              aria-label="Zoom in map"
              disabled={viewport.zoom >= MAX_ZOOM}
              onClick={() => handleZoomBy(ZOOM_STEP)}
              className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-extrabold text-slate-950 transition-colors hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              Zoom In
            </button>

            <button
              type="button"
              aria-label="Reset map zoom and pan"
              disabled={!isViewModified}
              onClick={handleResetView}
              className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-extrabold text-slate-950 transition-colors hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              Reset View
            </button>
          </div>

          <p className="text-xs font-bold text-slate-700">
            {draggableNodes
              ? 'Drag nodes to move · Drag background to pan · Scroll to zoom'
              : 'Drag background to pan · Scroll to zoom'}
          </p>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border-2 border-slate-900 bg-slate-50">
        <svg
          ref={svgRef}
          role="img"
          aria-label={title}
          viewBox={`${activeViewBox.minX} ${activeViewBox.minY} ${activeViewBox.width} ${activeViewBox.height}`}
          className={`w-full h-auto max-h-[540px] block select-none ${
            enableZoomPan || draggableNodes ? 'touch-none' : ''
          } ${svgCursorClass}`}
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          onPointerCancel={handleSvgPointerCancel}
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
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#047857" />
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
            const midX = (from.x + to.x) / 2;
            const midY = (from.y + to.y) / 2;

            let stroke = '#64748b';
            let strokeWidth = 3;
            let dashArray;

            if (isLift) {
              stroke = '#b91c1c';
              strokeWidth = 3;
              dashArray = '3 5';
            } else if (isBlocked) {
              stroke = '#991b1b';
              strokeWidth = 3.5;
              dashArray = '8 5';
            } else if (isStair) {
              stroke = '#b45309';
              strokeWidth = 3.5;
              dashArray = '6 4';
            }

            return (
              <g key={edge.id} opacity={isOnRoute ? 0.25 : 0.9}>
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeDasharray={dashArray}
                />

                {!isOnRoute && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <rect
                      x={isLift ? -34 : isBlocked ? -28 : -14}
                      y={-10}
                      width={isLift ? 68 : isBlocked ? 56 : 28}
                      height={20}
                      rx={4}
                      fill={isLift || isBlocked ? '#fef2f2' : '#ffffff'}
                      stroke={isLift || isBlocked ? '#991b1b' : '#475569'}
                      strokeWidth={1.2}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill={isLift || isBlocked ? '#991b1b' : '#0f172a'}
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

          {/* Highlighted Dijkstra evacuation route */}
          {directedRouteSegments.map((seg) => {
            const dx = seg.to.x - seg.from.x;
            const dy = seg.to.y - seg.from.y;
            const len = Math.hypot(dx, dy) || 1;
            const shorten = Math.min(24, len * 0.3);
            const endX = seg.to.x - (dx / len) * shorten;
            const endY = seg.to.y - (dy / len) * shorten;
            const midX = (seg.from.x + seg.to.x) / 2;
            const midY = (seg.from.y + seg.to.y) / 2;

            return (
              <g key={seg.key}>
                <line
                  x1={seg.from.x}
                  y1={seg.from.y}
                  x2={endX}
                  y2={endY}
                  stroke="#047857"
                  strokeWidth={6}
                  strokeLinecap="round"
                  markerEnd="url(#hudyat-route-arrow)"
                />
                {seg.weight !== null && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <rect
                      x={-16}
                      y={-11}
                      width={32}
                      height={22}
                      rx={6}
                      fill="#065f46"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="800"
                      fill="#ffffff"
                    >
                      {seg.weight}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Map nodes */}
          {visibleNodes.map((node) => {
            const style =
              NODE_STYLE_BY_TYPE[node.type] ||
              NODE_STYLE_BY_TYPE[NODE_TYPES.COMMON];
            const isStart = node.id === startNodeId;
            const isSelected = node.id === selectedNodeId;
            const isConnectSource = Boolean(
              connectSourceNodeId && node.id === connectSourceNodeId,
            );
            const isBlocked = blockedNodeSet.has(node.id);
            const isDraggingThis = dragPreview?.nodeId === node.id;
            const routeStepNum = routeNodeOrder.get(node.id);
            const linkedFloors = crossFloorLinks.get(node.id) || [];
            const isAssembly = node.type === NODE_TYPES.ASSEMBLY;
            const radius = isAssembly ? 24 : 19;

            const nodeCursorClass =
              draggableNodes && !onCanvasClick
                ? isDraggingThis
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : onNodeClick
                  ? 'cursor-pointer'
                  : '';

            return (
              <g
                key={node.id}
                data-node-id={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                className={nodeCursorClass}
                onPointerDown={(event) => handleNodePointerDown(event, node)}
                onClick={(event) => {
                  if (suppressNextClickRef.current) {
                    suppressNextClickRef.current = false;
                    event.stopPropagation();
                    return;
                  }
                  if (onNodeClick && !draggableNodes) {
                    event.stopPropagation();
                    onNodeClick(node);
                  }
                }}
              >
                {/* Focus / Route / Start / Blocked / Dragging / Connect-source outer halo */}
                {(isStart ||
                  isSelected ||
                  isConnectSource ||
                  routeStepNum ||
                  isBlocked ||
                  isDraggingThis) && (
                  <circle
                    r={radius + 6}
                    fill="none"
                    stroke={
                      isConnectSource
                        ? '#7c3aed'
                        : isDraggingThis
                          ? '#2563eb'
                          : isBlocked
                            ? '#991b1b'
                            : isStart
                              ? '#1d4ed8'
                              : isSelected
                                ? '#0f172a'
                                : '#047857'
                    }
                    strokeWidth={3.5}
                    strokeDasharray={
                      isBlocked || isConnectSource ? '4 3' : undefined
                    }
                  />
                )}

                {isAssembly ? (
                  <rect
                    x={-28}
                    y={-20}
                    width={56}
                    height={40}
                    rx={10}
                    fill={isBlocked ? '#991b1b' : style.fill}
                    stroke="#ffffff"
                    strokeWidth={2.5}
                  />
                ) : (
                  <circle
                    r={radius}
                    fill={isBlocked ? '#991b1b' : style.fill}
                    stroke="#ffffff"
                    strokeWidth={2.5}
                  />
                )}

                <text
                  x={0}
                  y={4}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill={style.text}
                >
                  {isBlocked ? 'BLK' : style.tag}
                </text>

                {/* Step badge on active route */}
                {routeStepNum && !isBlocked && (
                  <g transform={`translate(${radius - 2}, ${-radius + 2})`}>
                    <circle
                      r={10}
                      fill={isStart ? '#1d4ed8' : '#047857'}
                      stroke="#ffffff"
                      strokeWidth={2}
                    />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="800"
                      fill="#ffffff"
                    >
                      {routeStepNum}
                    </text>
                  </g>
                )}

                {/* Compact cross-floor stairwell connection badge on single-floor views */}
                {linkedFloors.length > 0 && (
                  <g
                    data-cross-floor-badge={node.id}
                    transform={`translate(0, ${-radius - 13})`}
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

                {/* High-contrast node label pill */}
                <g transform={`translate(0, ${radius + 17})`}>
                  <rect
                    x={
                      -Math.min(
                        72,
                        Math.max(36, (node.label || node.id).length * 3.4),
                      )
                    }
                    y={-11}
                    width={Math.min(
                      144,
                      Math.max(72, (node.label || node.id).length * 6.8),
                    )}
                    height={20}
                    rx={4}
                    fill="#ffffff"
                    stroke={isBlocked ? '#991b1b' : '#0f172a'}
                    strokeWidth={1.2}
                  />
                  <text
                    x={0}
                    y={3}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill={isBlocked ? '#991b1b' : '#0f172a'}
                  >
                    {(node.label || node.id).length > 22
                      ? `${(node.label || node.id).slice(0, 20)}…`
                      : node.label || node.id}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Accessible Map Legend */}
      <div
        aria-label="Map legend"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border-2 border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-900"
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-6 rounded bg-emerald-700" />
          Evacuation Path
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-full bg-slate-950" />
          Room (RM)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-full bg-amber-800" />
          Stairwell (STR)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-full bg-blue-800" />
          Exit (EXIT)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-5 rounded bg-emerald-800" />
          Assembly (ASM)
        </span>
        <span className="inline-flex items-center gap-1.5 text-red-900">
          <span className="inline-block h-3.5 w-3.5 rounded-full bg-red-800" />
          Blocked / Lift (Excluded)
        </span>
      </div>
    </div>
  );
}

export default CampusMapSvg;
