import { accepts, biosPath, prepareLocal, systems } from "./discs.js";
import { arcadeSettings, mountPad } from "./pad.js";
import { mountLayout } from "./layout.js";

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const id = Object.hasOwn(systems, q.get("sys")) ? q.get("sys") : "nes";
const system = systems[id],
  stage = $("stage"),
  options = $("options");
const path = new URL(location.href);
const back = new URL("./", location.href);
try {
  const requested = new URL(q.get("back") || "./", location.href);
  if (requested.origin === location.origin) $("back").href = requested.href;
  else $("back").href = back.href;
} catch {
  $("back").href = back.href;
}
function localPage(sys) {
  const link = new URL(path);
  link.search = new URLSearchParams({
    sys,
    local: "1",
    back: $("back").pathname + $("back").search,
  });
  return link.href;
}
$("another").href = localPage(id);
$("retry").href = path.href;
$("console-name").textContent = system.label;
$("title").textContent = q.get("title") || "Sanavera Retro";

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* The current session still works. */
  }
}
let started = false,
  launching = false,
  muted = false,
  resumeAfterOptions = false;
let selection = [],
  bios = null,
  sourceUrl = null;
let arcade = arcadeSettings(read("sanavera.arcade", {}));
let extras = read("sanavera.nesExtras", false) === true;
const deck = $("deck");
const layout = mountLayout(deck, $("layout-bounds"), $("tools"), id);
const pad = mountPad(
  deck,
  id,
  (key, down) => {
    if (started) window.EJS_emulator?.gameManager?.simulateInput(0, key, down ? 1 : 0);
  },
  () => started && !layout.editing && !options.open && !document.hidden,
);
function drawPad() {
  pad.render(arcade, extras);
  deck.hidden = !started || (!layout.editing && !$("visible").checked);
  stage.classList.toggle("pad-hidden", deck.hidden);
  layout.refresh();
}
$("count").value = String(arcade.count);
$("map").value = arcade.map;
$("turbo").checked = extras;
$("nes-extras").hidden = id !== "nes";
$("arcade-options").hidden = id !== "arcade";
$("tip").textContent =
  id === "nes"
    ? "Para correr y saltar, mantené B, deslizá el pulgar hacia A y volvé a B. Podés repetir el salto sin levantar el dedo."
    : id === "ps1"
      ? "Si el juego usa R1 y ✕ juntos, acercalos en Mover botones. Desde R1, deslizá hacia ✕ y volvé para repetir."
      : id === "arcade"
        ? "Primero tocá Ficha y después Inicio 1P. La acción de cada botón depende del juego."
        : "Usá la cruceta para moverte en ocho direcciones. Podés mantener varios botones a la vez.";
for (const el of [$("count"), $("map")])
  el.onchange = () => {
    arcade = arcadeSettings({ count: Number($("count").value), map: $("map").value });
    store("sanavera.arcade", arcade);
    drawPad();
  };
$("turbo").onchange = () => {
  extras = $("turbo").checked;
  store("sanavera.nesExtras", extras);
  drawPad();
};
$("visible").onchange = drawPad;
$("sound").onchange = () => {
  muted = !$("sound").checked;
  window.EJS_emulator.muted = muted;
  window.EJS_emulator.setVolume(muted ? 0 : 0.85);
};
// Mobile browsers sometimes suppress the compatibility click just after a drag.
// Handle the touch directly and keep normal click activation for mouse and keyboard.
function toolAction(button, action) {
  button.onclick = action;
  button.addEventListener(
    "touchend",
    (event) => {
      const touch = event.changedTouches[0];
      if (!button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
      event.preventDefault();
      action();
    },
    { passive: false },
  );
}
toolAction($("settings"), () => {
  if (options.open) return;
  pad.releaseAll();
  if (!layout.editing) {
    resumeAfterOptions = started && !window.EJS_emulator.paused;
    if (resumeAfterOptions) window.EJS_emulator.pause();
  }
  $("settings").setAttribute("aria-expanded", "true");
  options.showModal();
});
$("close").onclick = $("resume").onclick = () => options.close();
function editUI() {
  const editing = layout.editing;
  stage.classList.toggle("editing", editing);
  $("screen").inert = editing;
  $("play-options").hidden = editing;
  $("edit-options").hidden = !editing;
  $("menu-label").textContent = editing ? "Editar" : "Mando";
  $("menu-title").textContent = editing ? "Editar mando" : "Mando";
  $("close").setAttribute("aria-label", editing ? "Seguir moviendo botones" : "Volver al juego");
  $("settings").setAttribute("aria-label", editing ? "Opciones de edición" : "Opciones del mando");
  drawPad();
}
$("move-buttons").onclick = () => {
  pad.releaseAll();
  layout.begin();
  editUI();
  options.close();
  notice("Arrastrá los controles. Volvé al menú ☰ para guardar.");
};
$("reset-layout").onclick = () => {
  layout.reset();
  options.close();
  notice("Volvieron a su lugar original. Tocá Guardar para conservarlo.");
};
function finishEdit(save) {
  const persisted = layout.finish(save);
  editUI();
  options.close();
  notice(
    save
      ? persisted
        ? "Mando guardado"
        : "Mando aplicado solo para esta sesión"
      : "Cambios descartados",
  );
}
$("save-layout").onclick = () => finishEdit(true);
$("discard-layout").onclick = () => finishEdit(false);
options.addEventListener("close", () => {
  pad.releaseAll();
  $("settings").setAttribute("aria-expanded", "false");
  if (layout.editing) {
    $("settings").focus({ preventScroll: true });
    return;
  }
  if (resumeAfterOptions) window.EJS_emulator.play();
  resumeAfterOptions = false;
  if (started) $("game").focus({ preventScroll: true });
});
let noticeTimer;
function notice(message) {
  $("notice").textContent = message;
  $("notice").hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    $("notice").hidden = true;
  }, 3600);
}
function fullChanged() {
  const full = !!document.fullscreenElement;
  pad.releaseAll();
  $("fullscreen").setAttribute("aria-pressed", String(full));
  $("fullscreen").setAttribute(
    "aria-label",
    full ? "Salir de pantalla completa" : "Pantalla completa",
  );
  $("fs-label").textContent = full ? "Salir" : "Pantalla completa";
  layout.refresh();
  if (!full) {
    try {
      screen.orientation?.unlock();
    } catch {}
  }
}
document.addEventListener("fullscreenchange", fullChanged);
toolAction($("fullscreen"), async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    await stage.requestFullscreen({ navigationUI: "hide" });
    try {
      await screen.orientation?.lock("landscape");
    } catch {
      /* Rotation may be controlled by the phone. */
    }
  } catch {
    notice("El navegador no habilitó pantalla completa. Girá el teléfono para ampliar el juego.");
  }
});

function status(message, failure = false) {
  $("overlay").hidden = false;
  $("picker").hidden = true;
  $("status").hidden = false;
  $("status-title").textContent = failure ? "No se pudo iniciar" : "Preparando el juego";
  $("status-msg").textContent = message;
  $("recovery").hidden = !failure;
  $("status").querySelector(".spinner").hidden = failure;
}
function updatePicker() {
  $("pick").textContent =
    selection.length && id === "ps1"
      ? "Agregar archivos"
      : "Elegir " + (id === "ps1" ? "archivos" : "archivo");
  $("selection").hidden = !selection.length;
  $("selection-name").textContent = selection.map((f) => f.name).join(" · ");
  $("launch").disabled = launching || (!selection.length && !$("url").value.trim());
}
function pickError(e) {
  $("pick-error").textContent = e.message;
  $("pick-error").hidden = false;
}
function showPicker() {
  $("status").hidden = true;
  $("picker").hidden = false;
  const select = $("system");
  for (const [key, item] of Object.entries(systems)) select.add(new Option(item.label, key));
  select.value = id;
  select.onchange = () => location.replace(localPage(select.value));
  // Some Android document providers filter out unknown disc extensions under accept.
  if (!/android/i.test(navigator.userAgent)) $("files").accept = accepts(id);
  else $("bios").removeAttribute("accept");
  $("files").multiple = id === "ps1";
  $("bios-options").hidden = $("url-options").hidden = id !== "ps1";
  $("formats").textContent =
    id === "ps1"
      ? "Elegí un CHD, PBP, ISO o ZIP. Si tenés un CUE, agregá también todas sus pistas BIN."
      : id === "arcade"
        ? "Elegí el ZIP del juego para MAME 2003-Plus con su nombre original."
        : "Elegí tu juego de " + system.label + " (" + accepts(id).replaceAll(",", ", ") + ").";
  $("pick").onclick = () => $("files").click();
  $("files").onchange = () => {
    const incoming = Array.from($("files").files);
    if (!incoming.length) return;
    selection = id === "ps1" ? [...selection] : [];
    for (const file of incoming) {
      const existing = selection.findIndex(
        (other) =>
          other.name === file.name &&
          other.size === file.size &&
          other.lastModified === file.lastModified,
      );
      if (existing < 0) selection.push(file);
    }
    $("files").value = "";
    $("url").value = "";
    $("pick-error").hidden = true;
    updatePicker();
  };
  $("clear").onclick = () => {
    selection = [];
    $("pick-error").hidden = true;
    updatePicker();
  };
  $("bios").onchange = () => {
    bios = $("bios").files[0] || null;
    $("pick-error").hidden = true;
    try {
      if (bios) biosPath(bios);
    } catch (e) {
      bios = null;
      $("bios").value = "";
      pickError(e);
    }
  };
  $("url").oninput = () => {
    if ($("url").value.trim()) selection = [];
    $("pick-error").hidden = true;
    updatePicker();
  };
  $("url").onkeydown = (e) => {
    if (e.key === "Enter") $("launch").click();
  };
  $("launch").onclick = async () => {
    if (launching) return;
    launching = true;
    updatePicker();
    try {
      if (selection.length) {
        const { game, external } = await prepareLocal(id, selection, bios);
        // Create this URL in the player document. EmulatorJS can HEAD it without reading a whole CD twice.
        sourceUrl = URL.createObjectURL(game);
        boot(sourceUrl, game.name, external);
      } else {
        const url = new URL($("url").value.trim());
        if (!["https:", "http:"].includes(url.protocol))
          throw new Error("El enlace debe empezar con https:// o http://.");
        if (/\.cue$/i.test(url.pathname))
          throw new Error("Para un disco CUE, elegí el archivo local y sus pistas.");
        boot(url.href, filename(url), bios ? { [biosPath(bios)]: bios } : {});
      }
    } catch (e) {
      launching = false;
      pickError(e);
      updatePicker();
    }
  };
  updatePicker();
}
function filename(url) {
  const last = url.pathname.split("/").pop() || "Juego";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}
function boot(url, name, external = {}) {
  launching = true;
  $("title").textContent = q.get("title") || name;
  document.title = $("title").textContent + " · Sanavera Retro";
  status("Cargando " + name + "…");
  const data = "https://cdn.emulatorjs.org/4.2.3/data/";
  Object.assign(window, {
    EJS_player: "#game",
    EJS_core: system.core,
    EJS_gameUrl: url,
    EJS_gameName: name,
    EJS_externalFiles: external,
    EJS_pathtodata: data,
    EJS_startOnLoaded: true,
    EJS_threads: false,
    EJS_color: "#efab42",
    EJS_backgroundColor: "#000000",
    EJS_disableDatabases: true,
    EJS_volume: 0.85,
    EJS_language: "es-ES",
    EJS_hideSettings: true,
    EJS_Buttons: { fullscreen: false, settings: false, contextMenu: false },
  });
  const observer = new MutationObserver(() => {
    const error = $("game").querySelector(".ejs_error_text");
    if (error) {
      status(
        error.textContent +
          ". " +
          (sourceUrl
            ? "Revisá el formato y los archivos del juego."
            : "Revisá la conexión y que el enlace permita abrir el archivo."),
        true,
      );
      observer.disconnect();
      return;
    }
    const text = $("game").querySelector(".ejs_loading_text")?.textContent;
    if (text && !started) $("status-msg").textContent = text;
  });
  observer.observe($("game"), {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  window.EJS_onGameStart = () => {
    observer.disconnect();
    started = true;
    $("overlay").hidden = true;
    $("settings").hidden = false;
    stage.classList.add("playing");
    drawPad();
    $("game").focus({ preventScroll: true });
  };
  const script = document.createElement("script");
  script.src = data + "loader.js";
  script.onerror = () => {
    observer.disconnect();
    status("No se pudo descargar el emulador. Revisá la conexión.", true);
  };
  document.head.append(script);
}
if (q.get("url") && !q.has("local")) {
  try {
    const url = new URL(q.get("url"));
    if (!["https:", "http:"].includes(url.protocol))
      throw new Error("Volvé a elegir el archivo en este reproductor.");
    boot(url.href, q.get("name") || filename(url));
  } catch (e) {
    status(e.message, true);
  }
} else showPicker();
window.addEventListener("pagehide", (event) => {
  if (!event.persisted && sourceUrl) URL.revokeObjectURL(sourceUrl);
});
