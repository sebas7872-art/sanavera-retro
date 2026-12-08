import { controlAt } from "./layout.js";

const meta = [
  ["Select", 2],
  ["Start", 3],
];
// Input indices are RetroPad IDs. Arcade uses MAME 2003-Plus' classic device.
const layouts = {
  nes: {
    meta,
    style: "pair",
    faces: [
      ["B", 0],
      ["A", 8],
    ],
  },
  sms: {
    meta: [["Pausa", 3]],
    style: "pair",
    faces: [
      ["1", 0],
      ["2", 8],
    ],
  },
  md: {
    meta: [
      ["Mode", 2],
      ["Start", 3],
    ],
    style: "six",
    faces: [
      ["X", 10],
      ["Y", 9],
      ["Z", 11],
      ["A", 1],
      ["B", 0],
      ["C", 8],
    ],
  },
  snes: {
    meta,
    style: "diamond",
    faces: [
      ["X", 9],
      ["Y", 1],
      ["A", 8],
      ["B", 0],
    ],
    shoulders: [
      ["L", 10],
      ["R", 11],
    ],
  },
  ps1: {
    meta,
    style: "diamond",
    faces: [
      ["△", 9],
      ["□", 1],
      ["○", 8],
      ["×", 0],
    ],
    shoulders: [
      ["L1", 10],
      ["R1", 11],
      ["L2", 12],
      ["R2", 13],
    ],
  },
  arcade: {
    meta: [
      ["Ficha", 2],
      ["Inicio 1P", 3],
    ],
    style: "six",
  },
};
const arcadeMaps = { std: [0, 8, 1, 9, 10, 11], alt: [0, 1, 8, 9, 10, 11] };
export function arcadeSettings(raw) {
  return {
    count: [2, 3, 4, 6].includes(raw?.count) ? raw.count : 6,
    map: raw?.map === "alt" ? "alt" : "std",
  };
}

// Each touch/physical key owns its inputs. Only the first press and final release reach the core.
export function heldInputs(send) {
  const owners = new Map(),
    counts = new Map();
  function update(owner, keys) {
    const previous = owners.get(owner) || [],
      next = [...new Set(keys)];
    for (const key of previous) {
      if (next.includes(key)) continue;
      const remaining = counts.get(key) - 1;
      if (remaining) counts.set(key, remaining);
      else {
        counts.delete(key);
        send(key, false);
      }
    }
    for (const key of next) {
      if (previous.includes(key)) continue;
      const count = counts.get(key) || 0;
      counts.set(key, count + 1);
      if (!count) send(key, true);
    }
    if (next.length) owners.set(owner, next);
    else owners.delete(owner);
  }
  return {
    update,
    down: (key) => counts.has(key),
    clear() {
      for (const owner of owners.keys()) update(owner, []);
    },
  };
}

// A thumb owns its first button until it lifts. A short roll can add a nearby
// face button, then release just that button on the way back to the starting pad.
export function rollTarget(point, anchor, targets, previous, contact = 0) {
  let best = null;
  let bestScore = Infinity;
  const tolerance = Math.max(3, Math.min(9, contact));
  for (const target of targets) {
    const dx = target.x - anchor.x;
    const dy = target.y - anchor.y;
    const gap = Math.hypot(dx, dy);
    if (gap < 1) continue;
    const held = target.key === previous;
    const distance = Math.hypot(point.x - target.x, point.y - target.y);
    const near = gap <= (anchor.radius + target.radius) * 1.55 + 5;
    if (near) {
      const x = point.x - anchor.x,
        y = point.y - anchor.y;
      const along = (x * dx + y * dy) / gap;
      const across = Math.abs(x * dy - y * dx) / gap;
      const pressAt = Math.min(gap * 0.55, anchor.radius * 0.88);
      const width = Math.max(anchor.radius, target.radius) + tolerance;
      if (
        along < pressAt * (held ? 0.5 : 1) ||
        along > gap + target.radius + tolerance ||
        across > width ||
        (!held && across > along * 0.9 + tolerance)
      )
        continue;
    } else if (distance > target.radius + (held ? tolerance : 0)) continue;
    const score = (distance - (held ? tolerance : 0)) / target.radius;
    if (score < bestScore) {
      best = target.key;
      bestScore = score;
    }
  }
  return best;
}

const keys = {
  ArrowUp: 4,
  ArrowDown: 5,
  ArrowLeft: 6,
  ArrowRight: 7,
  Enter: 3,
  ShiftLeft: 2,
  ShiftRight: 2,
  KeyZ: 8,
  KeyX: 0,
  KeyA: 1,
  KeyS: 9,
  KeyQ: 10,
  KeyE: 11,
  KeyR: 12,
  KeyF: 13,
  Digit1: 2,
  Digit2: 3,
};
function center(element) {
  const box = element.getBoundingClientRect();
  return {
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
    radius: Math.min(box.width, box.height) / 2,
  };
}

export function mountPad(deck, system, send, enabled) {
  const layout = layouts[system],
    pointers = new Map();
  const inputs = heldInputs(send);
  const faces = deck.querySelector(".faces"),
    stick = deck.querySelector(".stick");
  const knob = stick.querySelector(".knob");
  let buttons = [],
    stickOwner = null,
    b = null,
    a = null;
  function button(label, index, kind = "") {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "pad-button";
    el.tabIndex = -1;
    el.dataset.input = index;
    if (kind) el.dataset.kind = kind;
    el.textContent = label;
    el.setAttribute("aria-label", label);
    return el;
  }
  function paint() {
    for (const el of buttons) {
      el.classList.toggle(
        "pressed",
        el.dataset.kind
          ? [...pointers.values()].some((p) => p.origin === el)
          : inputs.down(Number(el.dataset.input)),
      );
    }
    for (const cue of stick.querySelectorAll("[data-dir]"))
      cue.classList.toggle("lit", inputs.down(Number(cue.dataset.dir)));
  }
  function resetStick() {
    stickOwner = null;
    knob.style.transform = "";
  }
  function releaseAll() {
    for (const p of pointers.values()) clearInterval(p.timer);
    pointers.clear();
    resetStick();
    inputs.clear();
    paint();
  }
  function render(arcade, extras) {
    releaseAll();
    const items =
      system === "arcade"
        ? arcadeMaps[arcade.map].slice(0, arcade.count).map((v, i) => [String(i + 1), v])
        : layout.faces;
    faces.className = "faces " + layout.style;
    faces.style.setProperty("--cols", system === "arcade" && [2, 4].includes(arcade.count) ? 2 : 3);
    faces.replaceChildren(...items.map(([label, index]) => button(label, index)));
    [b, a] = faces.children;
    deck
      .querySelector(".meta")
      .replaceChildren(...layout.meta.map(([label, index]) => button(label, index)));
    const shoulders = deck.querySelector(".shoulders");
    shoulders.replaceChildren(
      ...(layout.shoulders || []).map(([label, index]) => button(label, index)),
    );
    const extra = deck.querySelector(".extras");
    extra.replaceChildren();
    if (system === "nes" && extras)
      extra.append(
        button("B turbo", 0, "turbo"),
        button("A turbo", 8, "turbo"),
        button("A+B", 0, "combo"),
      );
    for (const group of [faces, deck.querySelector(".meta"), shoulders, extra]) {
      [...group.children].forEach((el, i) => {
        el.dataset.control = group.classList[0] + "-" + (i + 1);
      });
    }
    buttons = [...deck.querySelectorAll("[data-input]")];
  }
  function moveStick(event, p) {
    const dx = event.clientX - p.center.x,
      dy = event.clientY - p.center.y;
    const distance = Math.hypot(dx, dy),
      radius = p.center.radius;
    const scale = Math.min(1, (radius * 0.42) / (distance || 1));
    knob.style.transform = "translate(" + dx * scale + "px," + dy * scale + "px)";
    const dirs = [];
    if (distance > radius * 0.18) {
      if (Math.abs(dx) > distance * 0.39) dirs.push(dx < 0 ? 6 : 7);
      if (Math.abs(dy) > distance * 0.39) dirs.push(dy < 0 ? 4 : 5);
    }
    inputs.update(event.pointerId, dirs);
  }
  function move(event, p) {
    if (p.origin === stick) moveStick(event, p);
    else if (p.targets) {
      const point = { x: event.clientX, y: event.clientY };
      // Ignore the slight movement reported by Android as a thumb settles on glass.
      if (!p.rolled && Math.hypot(point.x - p.start.x, point.y - p.start.y) < 5) return;
      p.rolled = true;
      p.secondary = rollTarget(
        point,
        p.center,
        p.targets,
        p.secondary,
        Math.max(event.width, event.height) / 2,
      );
      inputs.update(event.pointerId, p.secondary === null ? [p.key] : [p.key, p.secondary]);
    } else if (p.origin.parentElement === faces) {
      const target = controlAt(event, deck);
      inputs.update(
        event.pointerId,
        target?.parentElement === faces ? [Number(target.dataset.input)] : [],
      );
    }
    paint();
  }
  deck.addEventListener("pointerdown", (event) => {
    if (!enabled() || event.button !== 0) return;
    const origin = controlAt(event, deck);
    if (!origin || (origin === stick && stickOwner !== null)) return;
    event.preventDefault();
    const id = event.pointerId,
      p = { origin };
    pointers.set(id, p);
    deck.setPointerCapture(id);
    if (origin === stick) {
      stickOwner = id;
      p.center = center(stick);
      moveStick(event, p);
    } else {
      const index = Number(origin.dataset.input);
      inputs.update(id, origin.dataset.kind === "combo" ? [0, 8] : [index]);
      const nesRun = system === "nes" && origin === b;
      if (nesRun || (system === "ps1" && origin.parentElement.classList.contains("shoulders"))) {
        p.key = index;
        p.center = center(origin);
        p.start = { x: event.clientX, y: event.clientY };
        p.targets = (nesRun ? [a] : [...faces.children]).map((el) => ({
          ...center(el),
          key: Number(el.dataset.input),
        }));
        p.secondary = null;
      }
      if (origin.dataset.kind === "turbo") {
        let active = true;
        p.timer = setInterval(() => {
          active = !active;
          inputs.update(id, active ? [index] : []);
          paint();
        }, 60);
      }
    }
    paint();
  });
  deck.addEventListener("pointermove", (event) => {
    const p = pointers.get(event.pointerId);
    if (p) move(event, p);
  });
  function end(event) {
    const p = pointers.get(event.pointerId);
    if (!p) return;
    if (p.origin === stick) resetStick();
    clearInterval(p.timer);
    pointers.delete(event.pointerId);
    inputs.update(event.pointerId, []);
    paint();
  }
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
    deck.addEventListener(name, end);
  deck.addEventListener("contextmenu", (event) => event.preventDefault());
  function keyboard(event) {
    if (!enabled() || !(event.code in keys)) return;
    if (event.target.closest?.("input,select,textarea,dialog")) return;
    if (event.code === "Enter" && event.target.closest?.("button,a")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    inputs.update(event.code, event.type === "keydown" ? [keys[event.code]] : []);
    paint();
  }
  window.addEventListener("keydown", keyboard, true);
  window.addEventListener("keyup", keyboard, true);
  window.addEventListener("blur", releaseAll);
  window.addEventListener("pagehide", releaseAll);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) releaseAll();
  });
  window.addEventListener("resize", releaseAll);
  return { render, releaseAll };
}
