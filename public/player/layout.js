// Store the center of each moved control as a fraction of the safe play area.
// Controls without a placement continue to follow their console's responsive CSS.
export function readPositions(raw) {
  const positions = {};
  for (const [id, point] of Object.entries(raw || {})) {
    if (!/^(stick|(faces|meta|shoulders|extras)-[1-9]\d*)$/.test(id)) continue;
    if (
      Array.isArray(point) &&
      point.length === 2 &&
      point.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
    )
      positions[id] = point;
  }
  return positions;
}

// A pair can slightly overlap on a narrow phone. Both centers must still be reachable.
export function controlAt(event, deck) {
  const seen = new Set();
  let best = null;
  let nearest = Infinity;
  for (const node of document.elementsFromPoint(event.clientX, event.clientY)) {
    const el = node.closest("[data-control]");
    if (!el || seen.has(el) || !deck.contains(el)) continue;
    seen.add(el);
    const r = el.getBoundingClientRect();
    const d = Math.hypot(
      (event.clientX - r.left) / r.width - 0.5,
      (event.clientY - r.top) / r.height - 0.5,
    );
    if (d < nearest) {
      best = el;
      nearest = d;
    }
  }
  return best;
}

function limit(value, min, max) {
  return max < min ? (min + max) / 2 : Math.max(min, Math.min(value, max));
}

export function fitControl(x, y, width, height, area, tools) {
  const w = width / 2,
    h = height / 2;
  x = limit(x, area.left + w, area.right - w);
  y = limit(y, area.top + h, area.bottom - h);
  for (const tool of tools) {
    if (
      x + w > tool.left - 2 &&
      x - w < tool.right + 2 &&
      y + h > tool.top - 2 &&
      y - h < tool.bottom + 2
    )
      y = limit(tool.bottom + h + 2, area.top + h, area.bottom - h);
  }
  return { x, y };
}

export function mountLayout(deck, bounds, toolbar, system) {
  const saved = new Map();
  let drafts = null;
  let area, tools, aspect, drag;
  const bases = new Map();
  const key = (side) => "sanavera.pad.v1." + system + "." + side;
  function positions() {
    if (drafts?.has(aspect)) return drafts.get(aspect);
    if (!saved.has(aspect)) {
      let data;
      try {
        data = JSON.parse(localStorage.getItem(key(aspect)));
      } catch {}
      saved.set(aspect, readPositions(data));
    }
    return saved.get(aspect);
  }
  function editable() {
    if (!drafts.has(aspect)) drafts.set(aspect, { ...positions() });
    return drafts.get(aspect);
  }
  function locate(el, x, y) {
    const base = bases.get(el);
    const point = fitControl(x, y, base.width, base.height, area, tools);
    el.style.transform = "translate(" + (point.x - base.x) + "px," + (point.y - base.y) + "px)";
    return point;
  }
  function endDrag() {
    if (!drag) return;
    const { el, id } = drag;
    drag = null;
    el.classList.remove("dragging");
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
  }
  function refresh() {
    endDrag();
    if (deck.hidden) return;
    area = bounds.getBoundingClientRect();
    if (!area.width || !area.height) return;
    aspect = matchMedia("(orientation: landscape)").matches ? "horizontal" : "vertical";
    tools = [...toolbar.querySelectorAll(".tool:not([hidden])")].map((el) =>
      el.getBoundingClientRect(),
    );
    const controls = [...deck.querySelectorAll("[data-control]")];
    for (const el of controls) el.style.transform = "";
    bases.clear();
    for (const el of controls) {
      const r = el.getBoundingClientRect();
      bases.set(el, {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        width: r.width,
        height: r.height,
      });
    }
    const layout = positions();
    for (const el of controls) {
      const point = layout[el.dataset.control];
      if (point) locate(el, area.left + point[0] * area.width, area.top + point[1] * area.height);
    }
  }

  deck.addEventListener("pointerdown", (event) => {
    if (!drafts || drag || event.button !== 0) return;
    const el = controlAt(event, deck);
    if (!el || !bases.has(el)) return;
    event.preventDefault();
    const r = el.getBoundingClientRect();
    drag = {
      el,
      id: event.pointerId,
      dx: r.left + r.width / 2 - event.clientX,
      dy: r.top + r.height / 2 - event.clientY,
    };
    el.setPointerCapture(event.pointerId);
    el.classList.add("dragging");
  });
  function move(event) {
    if (event.pointerId !== drag?.id) return;
    const p = locate(drag.el, event.clientX + drag.dx, event.clientY + drag.dy);
    editable()[drag.el.dataset.control] = [
      (p.x - area.left) / area.width,
      (p.y - area.top) / area.height,
    ];
  }
  deck.addEventListener("pointermove", move);
  deck.addEventListener("pointerup", (event) => {
    if (event.pointerId !== drag?.id) return;
    move(event);
    endDrag();
  });
  for (const event of ["pointercancel", "lostpointercapture"])
    deck.addEventListener(event, (e) => {
      if (e.pointerId === drag?.id) endDrag();
    });
  window.addEventListener("blur", endDrag);
  window.addEventListener("pagehide", endDrag);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) endDrag();
  });
  new ResizeObserver(refresh).observe(bounds);
  return {
    get editing() {
      return drafts !== null;
    },
    refresh,
    begin() {
      drafts = new Map();
    },
    reset() {
      drafts.set(aspect, {});
      refresh();
    },
    finish(save) {
      endDrag();
      let persisted = true;
      if (save)
        for (const [side, layout] of drafts) {
          saved.set(side, layout);
          try {
            if (Object.keys(layout).length) localStorage.setItem(key(side), JSON.stringify(layout));
            else localStorage.removeItem(key(side));
          } catch {
            persisted = false;
          }
        }
      drafts = null;
      return persisted;
    },
  };
}
