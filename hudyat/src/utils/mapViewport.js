export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 3.0;
export const DEFAULT_ZOOM = 1.0;
export const ZOOM_STEP = 0.25;
export const DRAG_THRESHOLD_PX = 4;

export const DEFAULT_VIEWPORT = Object.freeze({
  zoom: DEFAULT_ZOOM,
  panX: 0,
  panY: 0,
});

/**
 * Clamps a zoom factor strictly within `[0.5, 3.0]`.
 */
export function clampZoom(zoom) {
  const numeric = Number(zoom);
  if (!Number.isFinite(numeric)) {
    return DEFAULT_ZOOM;
  }
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, numeric));
  return Math.round(clamped * 100) / 100;
}

/**
 * Returns a fresh reset viewport (`zoom: 1, panX: 0, panY: 0`).
 */
export function resetViewport() {
  return { zoom: DEFAULT_ZOOM, panX: 0, panY: 0 };
}

/**
 * Computes the active SVG `viewBox` from the map's base bounds and the current
 * viewport `{ zoom, panX, panY }`.
 */
export function computeViewBox(baseBounds, viewport = DEFAULT_VIEWPORT) {
  const minX = Number(baseBounds?.minX) || 0;
  const minY = Number(baseBounds?.minY) || 0;
  const width = Math.max(1, Number(baseBounds?.width) || 400);
  const height = Math.max(1, Number(baseBounds?.height) || 480);

  const zoom = clampZoom(viewport?.zoom ?? DEFAULT_ZOOM);
  const panX = Number.isFinite(Number(viewport?.panX))
    ? Number(viewport.panX)
    : 0;
  const panY = Number.isFinite(Number(viewport?.panY))
    ? Number(viewport.panY)
    : 0;

  const viewWidth = width / zoom;
  const viewHeight = height / zoom;

  return {
    minX: minX + (width - viewWidth) / 2 + panX,
    minY: minY + (height - viewHeight) / 2 + panY,
    width: viewWidth,
    height: viewHeight,
    zoom,
  };
}

/**
 * Computes the next viewport state after zooming to `nextZoom`, optionally
 * keeping `anchorWorldPoint` (`{ x, y }`) pinned under the pointer.
 */
export function zoomViewport(
  baseBounds,
  viewport = DEFAULT_VIEWPORT,
  nextZoom = DEFAULT_ZOOM,
  anchorWorldPoint = null,
) {
  const clampedZoom = clampZoom(nextZoom);
  const currentPanX = Number.isFinite(Number(viewport?.panX))
    ? Number(viewport.panX)
    : 0;
  const currentPanY = Number.isFinite(Number(viewport?.panY))
    ? Number(viewport.panY)
    : 0;

  if (
    !anchorWorldPoint ||
    !Number.isFinite(Number(anchorWorldPoint.x)) ||
    !Number.isFinite(Number(anchorWorldPoint.y))
  ) {
    return {
      zoom: clampedZoom,
      panX: currentPanX,
      panY: currentPanY,
    };
  }

  const oldBox = computeViewBox(baseBounds, viewport);
  const u = (anchorWorldPoint.x - oldBox.minX) / oldBox.width;
  const v = (anchorWorldPoint.y - oldBox.minY) / oldBox.height;

  const baseMinX = Number(baseBounds?.minX) || 0;
  const baseMinY = Number(baseBounds?.minY) || 0;
  const baseWidth = Math.max(1, Number(baseBounds?.width) || 400);
  const baseHeight = Math.max(1, Number(baseBounds?.height) || 480);

  const newWidth = baseWidth / clampedZoom;
  const newHeight = baseHeight / clampedZoom;

  const desiredMinX = anchorWorldPoint.x - u * newWidth;
  const desiredMinY = anchorWorldPoint.y - v * newHeight;

  return {
    zoom: clampedZoom,
    panX: desiredMinX - (baseMinX + (baseWidth - newWidth) / 2),
    panY: desiredMinY - (baseMinY + (baseHeight - newHeight) / 2),
  };
}

/**
 * Computes the rendered scale and letterbox offsets of an SVG element using
 * `preserveAspectRatio="xMidYMid meet"`.
 */
export function getSvgMeetMetrics(rect, viewBox) {
  const rectWidth = Number(rect?.width) || 0;
  const rectHeight = Number(rect?.height) || 0;
  const vbWidth = Number(viewBox?.width) || 0;
  const vbHeight = Number(viewBox?.height) || 0;

  if (rectWidth <= 0 || rectHeight <= 0 || vbWidth <= 0 || vbHeight <= 0) {
    return null;
  }

  const scale = Math.min(rectWidth / vbWidth, rectHeight / vbHeight);
  const renderedWidth = vbWidth * scale;
  const renderedHeight = vbHeight * scale;
  const offsetX = (rectWidth - renderedWidth) / 2;
  const offsetY = (rectHeight - renderedHeight) / 2;

  return {
    scale,
    offsetX,
    offsetY,
    left: Number(rect?.left) || 0,
    top: Number(rect?.top) || 0,
  };
}

/**
 * Converts client pointer coordinates (`clientX`, `clientY`) to SVG world
 * coordinates `(x, y)` using the SVG's bounding rect and active `viewBox`.
 */
export function clientPointToSvgPoint(clientX, clientY, rect, viewBox) {
  const metrics = getSvgMeetMetrics(rect, viewBox);
  if (!metrics) {
    return { x: 0, y: 0 };
  }

  return {
    x: viewBox.minX + (clientX - metrics.left - metrics.offsetX) / metrics.scale,
    y: viewBox.minY + (clientY - metrics.top - metrics.offsetY) / metrics.scale,
  };
}

/**
 * Pans the viewport by a screen pixel drag delta (`deltaClientX`, `deltaClientY`).
 */
export function panViewportByScreenDelta(
  startViewport,
  startViewBox,
  rect,
  deltaClientX,
  deltaClientY,
) {
  const metrics = getSvgMeetMetrics(rect, startViewBox);
  if (!metrics) {
    return { ...startViewport };
  }

  return {
    zoom: clampZoom(startViewport?.zoom ?? DEFAULT_ZOOM),
    panX: (Number(startViewport?.panX) || 0) - deltaClientX / metrics.scale,
    panY: (Number(startViewport?.panY) || 0) - deltaClientY / metrics.scale,
  };
}

/**
 * Computes the Euclidean screen distance (in CSS pixels) between two pointers.
 */
export function getPointerDistance(p1, p2) {
  const x1 = Number(p1?.clientX ?? p1?.x) || 0;
  const y1 = Number(p1?.clientY ?? p1?.y) || 0;
  const x2 = Number(p2?.clientX ?? p2?.x) || 0;
  const y2 = Number(p2?.clientY ?? p2?.y) || 0;
  return Math.hypot(x2 - x1, y2 - y1);
}

/**
 * Computes the midpoint `{ clientX, clientY }` between two pointers.
 */
export function getPointerMidpoint(p1, p2) {
  const x1 = Number(p1?.clientX ?? p1?.x) || 0;
  const y1 = Number(p1?.clientY ?? p1?.y) || 0;
  const x2 = Number(p2?.clientX ?? p2?.x) || 0;
  const y2 = Number(p2?.clientY ?? p2?.y) || 0;
  return {
    clientX: (x1 + x2) / 2,
    clientY: (y1 + y2) / 2,
  };
}

/**
 * Computes the next viewport `{ zoom, panX, panY }` for a two-pointer pinch
 * gesture moving from `(prevP1, prevP2)` to `(nextP1, nextP2)`.
 *
 * Scales `zoom` proportionally to `nextDist / prevDist` (clamped to
 * `[MIN_ZOOM, MAX_ZOOM]`), anchors the zoom at the pinch midpoint, and applies
 * any midpoint translation (pan while pinching) smoothly without jumping.
 */
export function pinchZoomViewport(
  viewport = DEFAULT_VIEWPORT,
  prevP1,
  prevP2,
  nextP1,
  nextP2,
  rect,
  bounds,
) {
  const currentZoom = clampZoom(viewport?.zoom ?? DEFAULT_ZOOM);
  const currentPanX = Number.isFinite(Number(viewport?.panX))
    ? Number(viewport.panX)
    : 0;
  const currentPanY = Number.isFinite(Number(viewport?.panY))
    ? Number(viewport.panY)
    : 0;

  const prevBox = computeViewBox(bounds, {
    zoom: currentZoom,
    panX: currentPanX,
    panY: currentPanY,
  });
  const prevMetrics = getSvgMeetMetrics(rect, prevBox);
  if (!prevMetrics) {
    return {
      zoom: currentZoom,
      panX: currentPanX,
      panY: currentPanY,
    };
  }

  const prevDist = getPointerDistance(prevP1, prevP2);
  const nextDist = getPointerDistance(nextP1, nextP2);
  const prevMid = getPointerMidpoint(prevP1, prevP2);
  const nextMid = getPointerMidpoint(nextP1, nextP2);

  const scaleRatio = prevDist > 0 && nextDist > 0 ? nextDist / prevDist : 1;
  const nextZoom = clampZoom(currentZoom * scaleRatio);

  const anchorWorld = clientPointToSvgPoint(
    prevMid.clientX,
    prevMid.clientY,
    rect,
    prevBox,
  );

  const baseMinX = Number(bounds?.minX) || 0;
  const baseMinY = Number(bounds?.minY) || 0;
  const baseWidth = Math.max(1, Number(bounds?.width) || 400);
  const baseHeight = Math.max(1, Number(bounds?.height) || 480);

  const nextViewWidth = baseWidth / nextZoom;
  const nextViewHeight = baseHeight / nextZoom;
  const nextMetrics = getSvgMeetMetrics(rect, {
    minX: 0,
    minY: 0,
    width: nextViewWidth,
    height: nextViewHeight,
  });

  if (!nextMetrics) {
    return {
      zoom: nextZoom,
      panX: currentPanX,
      panY: currentPanY,
    };
  }

  const desiredMinX =
    anchorWorld.x -
    (nextMid.clientX - nextMetrics.left - nextMetrics.offsetX) /
      nextMetrics.scale;
  const desiredMinY =
    anchorWorld.y -
    (nextMid.clientY - nextMetrics.top - nextMetrics.offsetY) /
      nextMetrics.scale;

  return {
    zoom: nextZoom,
    panX: desiredMinX - (baseMinX + (baseWidth - nextViewWidth) / 2),
    panY: desiredMinY - (baseMinY + (baseHeight - nextViewHeight) / 2),
  };
}

/**
 * Returns `true` when pointer movement meets or exceeds the drag threshold
 * (default `4px`), distinguishing a drag from a normal click.
 */
export function exceedsDragThreshold(
  startClientX,
  startClientY,
  currentClientX,
  currentClientY,
  thresholdPx = DRAG_THRESHOLD_PX,
) {
  return (
    Math.hypot(
      currentClientX - startClientX,
      currentClientY - startClientY,
    ) >= thresholdPx
  );
}

/**
 * Rounds `(x, y)` to integers and clamps them within the map's base bounds.
 */
export function clampNodePosition(x, y, baseBounds) {
  const minX = Number(baseBounds?.minX) || 0;
  const minY = Number(baseBounds?.minY) || 0;
  const maxX = minX + (Number(baseBounds?.width) || 400);
  const maxY = minY + (Number(baseBounds?.height) || 480);

  const clampedX = Math.min(maxX, Math.max(minX, Number(x) || 0));
  const clampedY = Math.min(maxY, Math.max(minY, Number(y) || 0));

  return {
    x: Math.round(clampedX),
    y: Math.round(clampedY),
  };
}

/**
 * Pure state-machine helper for node pointer drag-vs-click interaction, shared
 * by `CampusMapSvg` and unit tests.
 */
export function createNodeDragSession({
  node,
  pointerId,
  clientX,
  clientY,
  rect,
  viewBox,
}) {
  const startSvg = clientPointToSvgPoint(clientX, clientY, rect, viewBox);
  return {
    node,
    pointerId,
    startClientX: clientX,
    startClientY: clientY,
    offsetX: (Number(node?.x) || 0) - startSvg.x,
    offsetY: (Number(node?.y) || 0) - startSvg.y,
    moved: false,
    x: Math.round(Number(node?.x) || 0),
    y: Math.round(Number(node?.y) || 0),
  };
}

/**
 * Advances an active node drag session on pointer move.
 */
export function updateNodeDragSession(
  session,
  { clientX, clientY, rect, viewBox, baseBounds, thresholdPx = DRAG_THRESHOLD_PX },
) {
  if (!session) {
    return null;
  }

  const moved =
    session.moved ||
    exceedsDragThreshold(
      session.startClientX,
      session.startClientY,
      clientX,
      clientY,
      thresholdPx,
    );

  if (!moved) {
    return session;
  }

  const svgPt = clientPointToSvgPoint(clientX, clientY, rect, viewBox);
  const nextPos = clampNodePosition(
    svgPt.x + session.offsetX,
    svgPt.y + session.offsetY,
    baseBounds,
  );

  return {
    ...session,
    moved: true,
    x: nextPos.x,
    y: nextPos.y,
  };
}

/**
 * Resolves a node pointer release: commits new `(x, y)` if dragged past the
 * threshold, otherwise reports a normal click selection.
 */
export function finishNodeDragSession(
  session,
  { onNodePositionCommit, onNodeClick } = {},
) {
  if (!session) {
    return { action: 'none' };
  }

  if (session.moved) {
    const position = { x: session.x, y: session.y };
    onNodePositionCommit?.(session.node, position);
    return { action: 'commit', node: session.node, position };
  }

  onNodeClick?.(session.node);
  return { action: 'click', node: session.node };
}
