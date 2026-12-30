export const MIN_ZOOM = 0.15,
  MAX_ZOOM = 3;
export const clampZoom = (s) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, s));
export const screenToWorld = (camera, p) => ({
  x: (p.x - camera.x) / camera.scale,
  y: (p.y - camera.y) / camera.scale,
});
export function zoomAt(camera, scale, p) {
  const world = screenToWorld(camera, p),
    s = clampZoom(scale);
  return { x: p.x - world.x * s, y: p.y - world.y * s, scale: s };
}
export function fitCamera(rects, width, height, padding = 48) {
  if (!rects.length || width <= 0 || height <= 0) return { x: 0, y: 0, scale: 1 };
  const x0 = Math.min(...rects.map((p) => p.x)),
    y0 = Math.min(...rects.map((p) => p.y));
  const x1 = Math.max(...rects.map((p) => p.x + p.width)),
    y1 = Math.max(...rects.map((p) => p.y + p.height));
  const scale = clampZoom(
    Math.min(1, (width - padding * 2) / (x1 - x0 || 1), (height - padding * 2) / (y1 - y0 || 1)),
  );
  return { x: width / 2 - ((x0 + x1) / 2) * scale, y: height / 2 - ((y0 + y1) / 2) * scale, scale };
}
export function validCamera(c) {
  return (
    c &&
    ['x', 'y', 'scale'].every((k) => Number.isFinite(c[k])) &&
    c.scale >= MIN_ZOOM &&
    c.scale <= MAX_ZOOM
  );
}

// Keep the root and adjacent conversations legible in a very large section.
// Explicit Fit still shows the entire drawing.
export function treeCamera(fitted, root, width, height) {
  if (!root || fitted.scale >= 0.8) return fitted;
  const scale = 0.84,
    x = root.x * scale + fitted.x,
    w = root.w * scale;
  return {
    x: Math.min(width - w - 36, Math.max(36, x)) - root.x * scale,
    y: height / 2 - (root.y + root.h / 2) * scale,
    scale,
  };
}

// The camera is independent of node coordinates. Negative world coordinates are
// intentional; panning and zooming never change or persist node positions.
export function createViewport({
  element,
  world,
  initial,
  bounds,
  onMove,
  onSelect,
  onOpen,
  onCommit,
  onView,
  fitInitially = false,
  readVertically = false,
  treeRoot,
}) {
  let camera = validCamera(initial) ? { ...initial } : { x: 0, y: 0, scale: 1 };
  let gesture = null,
    space = false,
    hand = false,
    raf = 0,
    disposed = false;
  const pointers = new Map(),
    abort = new AbortController();
  const opts = { signal: abort.signal };
  function paint() {
    // CSS zoom lays text out at the destination resolution on this frame.
    // A composited transform scale reuses a low-resolution texture while zooming.
    world.style.zoom = String(camera.scale);
    world.style.left = `${camera.x / camera.scale}px`;
    world.style.top = `${camera.y / camera.scale}px`;
    element.dataset.zoom = String(camera.scale);
    element.dataset.panX = String(camera.x);
    element.dataset.panY = String(camera.y);
    onView?.({ ...camera });
  }
  const local = (e) => {
    const r = element.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const center = () => ({ x: element.clientWidth / 2, y: element.clientHeight / 2 });
  function fit() {
    camera = fitCamera(bounds(), element.clientWidth, element.clientHeight);
    paint();
  }
  function zoom(scale, at = center()) {
    camera = zoomAt(camera, scale, at);
    paint();
  }
  function cursor() {
    element.classList.toggle('hand', hand || space);
  }
  function pinch() {
    const [a, b] = [...pointers.values()];
    return {
      point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  }
  function finish(commit = true) {
    if (gesture?.type === 'node' && gesture.moved) {
      if (!commit) onMove?.(gesture.id, gesture.start);
      onCommit?.(gesture.id, commit ? gesture.current : gesture.start, gesture.start);
    }
    gesture = null;
    element.classList.remove('dragging');
  }
  element.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 && e.button !== 1) return;
      if (e.target.closest('.canvas-controls,button,a,input,select,textarea')) return;
      const p = local(e);
      pointers.set(e.pointerId, p);
      element.setPointerCapture(e.pointerId);
      if (pointers.size === 2) {
        finish();
        gesture = { type: 'pinch', ...pinch(), camera: { ...camera } };
        e.preventDefault();
        return;
      }
      const node = e.target.closest('[data-node-id]'),
        id = node?.dataset.nodeId;
      const pos = node ? { x: Number(node.dataset.x), y: Number(node.dataset.y) } : null;
      gesture =
        id && !space && !hand && e.button === 0
          ? { type: 'node', id, pointer: p, start: pos, current: pos, moved: false }
          : { type: 'pan', pointer: p, camera: { ...camera }, moved: false };
      element.classList.add('dragging');
      element.focus({ preventScroll: true });
      e.preventDefault();
    },
    opts,
  );
  element.addEventListener(
    'pointermove',
    (e) => {
      if (!pointers.has(e.pointerId) || !gesture) return;
      const p = local(e);
      pointers.set(e.pointerId, p);
      if (gesture.type === 'pinch' && pointers.size >= 2) {
        const next = pinch(),
          start = gesture;
        camera = zoomAt(
          start.camera,
          (start.camera.scale * next.distance) / start.distance,
          start.point,
        );
        camera.x += next.point.x - start.point.x;
        camera.y += next.point.y - start.point.y;
        paint();
        return;
      }
      const dx = p.x - gesture.pointer.x,
        dy = p.y - gesture.pointer.y;
      if (Math.hypot(dx, dy) > 3) gesture.moved = true;
      if (!gesture.moved) return;
      if (gesture.type === 'pan') {
        camera = { ...camera, x: gesture.camera.x + dx, y: gesture.camera.y + dy };
        paint();
      } else if (gesture.type === 'node') {
        gesture.current = {
          x: gesture.start.x + dx / camera.scale,
          y: gesture.start.y + dy / camera.scale,
        };
        onMove?.(gesture.id, gesture.current);
      }
    },
    opts,
  );
  const release = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (gesture?.type === 'pinch') {
      if (pointers.size === 1) {
        const p = [...pointers.values()][0];
        gesture = { type: 'pan', pointer: p, camera: { ...camera }, moved: true };
      } else finish();
      return;
    }
    const old = gesture;
    finish(e.type !== 'pointercancel');
    if (e.type === 'pointerup' && old && !old.moved) onSelect?.(old.type === 'node' ? old.id : null);
  };
  element.addEventListener('pointerup', release, opts);
  element.addEventListener('pointercancel', release, opts);
  element.addEventListener(
    'dblclick',
    (e) => {
      if (e.target.closest('button,a,input,select,textarea')) return;
      const id = e.target.closest('[data-node-id]')?.dataset.nodeId;
      if (id && id !== '__section__' && !hand && !space) onOpen?.(id);
    },
    opts,
  );
  element.addEventListener(
    'wheel',
    (e) => {
      if (e.target.closest('.canvas-controls')) return;
      e.preventDefault();
      if (readVertically && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        camera = {
          ...camera,
          y: camera.y - e.deltaY * (e.deltaMode === 1 ? 16 : 1),
          x: camera.x - e.deltaX,
        };
        paint();
      } else if (e.shiftKey) {
        camera = { ...camera, x: camera.x - e.deltaY, y: camera.y - e.deltaX };
        paint();
      } else {
        const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? element.clientHeight : 1);
        zoom(camera.scale * Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.002)), local(e));
      }
    },
    { ...opts, passive: false },
  );
  const editing = (e) => e.target.closest('input,textarea,select,[contenteditable="true"]');
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        editing(e) ||
        e.target.closest('button,[role="menu"],[role="separator"]') ||
        document.querySelector('dialog[open]')
      )
        return;
      if (e.code === 'Space') {
        space = true;
        cursor();
        e.preventDefault();
      }
      if (e.key === 'Escape') {
        finish(false);
        pointers.clear();
        onSelect?.(null);
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '+' || e.key === '=') {
        zoom(camera.scale * 1.2);
        e.preventDefault();
      }
      if (e.key === '-') {
        zoom(camera.scale / 1.2);
        e.preventDefault();
      }
      if (e.key === '0') {
        zoom(1);
        e.preventDefault();
      }
      if (e.key.toLowerCase() === 'f') {
        fit();
        e.preventDefault();
      }
    },
    opts,
  );
  document.addEventListener(
    'keyup',
    (e) => {
      if (e.code === 'Space') {
        space = false;
        cursor();
      }
    },
    opts,
  );
  window.addEventListener(
    'blur',
    () => {
      space = false;
      cursor();
      finish();
      pointers.clear();
    },
    opts,
  );
  // Fit once after DOM layout. Later inspector resizing keeps the user's camera.
  raf = requestAnimationFrame(() => {
    if (!disposed) {
      if (!validCamera(initial)) {
        const boxes = bounds(),
          fitted = fitCamera(boxes, element.clientWidth, element.clientHeight);
        // A narrow embedded pane starts at readable size. "Fit" remains explicit.
        camera = readVertically
          ? { x: 0, y: 0, scale: 1 }
          : fitInitially || !boxes.length || fitted.scale >= 0.85
            ? treeCamera(fitted, treeRoot, element.clientWidth, element.clientHeight)
            : {
                x: 48 - Math.min(...boxes.map((b) => b.x)),
                y: 48 - Math.min(...boxes.map((b) => b.y)),
                scale: 1,
              };
      }
      paint();
    }
  });
  paint();
  return {
    fit,
    zoom,
    home() {
      if (!readVertically) {
        const { clientWidth: w, clientHeight: h } = element;
        camera = treeCamera(fitCamera(bounds(), w, h), treeRoot, w, h);
        paint();
        return;
      }
      camera = { x: 0, y: 0, scale: 1 };
      paint();
    },
    ensureVisible(rect) {
      const p = 28,
        x = rect.x * camera.scale + camera.x,
        y = rect.y * camera.scale + camera.y,
        w = rect.width * camera.scale,
        h = rect.height * camera.scale;
      if (w > element.clientWidth - 2 * p) camera.x += element.clientWidth / 2 - x - w / 2;
      else if (x < p) camera.x += p - x;
      else if (x + w > element.clientWidth - p) camera.x += element.clientWidth - p - x - w;
      const bottom = element.clientHeight > 180 ? 70 : p;
      if (h > element.clientHeight - p - bottom)
        camera.y += (element.clientHeight + p - bottom) / 2 - y - h / 2;
      else if (y < p) camera.y += p - y;
      else if (y + h > element.clientHeight - bottom) camera.y += element.clientHeight - bottom - y - h;
      paint();
    },
    focus(rects) {
      camera = fitCamera(rects, element.clientWidth, element.clientHeight);
      paint();
    },
    get camera() {
      return { ...camera };
    },
    setHand(value) {
      hand = value;
      cursor();
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(raf);
      abort.abort();
    },
  };
}
