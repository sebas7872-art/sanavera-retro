// The picker lives in the same document as EmulatorJS. Keep the File handles until launch.
export const systems = {
  nes: { label: "NES", core: "nes", formats: ["nes", "zip"] },
  sms: { label: "Master System", core: "segaMS", formats: ["sms", "zip"] },
  md: { label: "Mega Drive", core: "segaMD", formats: ["md", "gen", "smd", "bin", "zip"] },
  snes: { label: "Super Nintendo", core: "snes", formats: ["sfc", "smc", "zip"] },
  arcade: { label: "Arcade", core: "mame", formats: ["zip"] },
  ps1: {
    label: "PlayStation",
    core: "psx",
    formats: ["chd", "pbp", "iso", "cue", "bin", "img", "zip", "exe"],
  },
};

const extension = (name) => name.split(".").pop().toLowerCase();
const baseName = (name) => name.replaceAll("\\", "/").split("/").pop().toLowerCase();
const trackFormats = ["bin", "img", "iso", "wav"];
export function accepts(id) {
  const formats =
    id === "ps1" ? [...new Set([...systems.ps1.formats, ...trackFormats])] : systems[id].formats;
  return formats.map((ext) => "." + ext).join(",");
}

export function biosPath(file) {
  const name = file.name.toLowerCase();
  if (!/^(scph[0-9]{4}|psxonpsp660|ps1_rom)\.bin$/.test(name) || file.size !== 524288) {
    throw new Error(
      "Elegí una BIOS de PlayStation de 512 KiB con su nombre original, por ejemplo scph5501.bin.",
    );
  }
  return "/" + name;
}

async function readCue(cue, files) {
  if (cue.size > 1024 * 1024)
    throw new Error("La hoja CUE es demasiado grande. Elegí el .cue de un solo disco.");
  const bytes = await cue.arrayBuffer();
  let sheet = new TextDecoder().decode(bytes);
  if (sheet.includes("\ufffd")) sheet = new TextDecoder("windows-1252").decode(bytes);

  const tracks = new Map();
  const external = {};
  // Rewrite paths as well as case. Android file pickers often expose only basenames.
  const normalized = sheet.replace(
    /^(\s*FILE\s+)(?:"([^"\r\n]+)"|([^\s"]+))(\s+[^\r\n]+)/gim,
    (_, prefix, quoted, plain, rest) => {
      const reference = quoted ?? plain;
      const found = files.filter((file) => baseName(file.name) === baseName(reference));
      if (!found.length)
        throw new Error("Falta «" + reference + "». Tocá «Agregar archivos» y elegí esa pista.");
      if (found.length > 1)
        throw new Error("Hay dos pistas con el nombre «" + reference + "». Elegí un solo disco.");
      const track = found[0];
      if (!trackFormats.includes(extension(track.name)))
        throw new Error("Formato de pista no compatible: " + track.name);
      if (!tracks.has(track)) {
        const path = "sr-tracks/track-" + (tracks.size + 1) + "." + extension(track.name);
        tracks.set(track, path);
        external["/" + path] = track;
      }
      return prefix + '"' + tracks.get(track) + '"' + rest;
    },
  );
  if (!tracks.size)
    throw new Error("El CUE no indica qué pistas abrir. Revisá el archivo del disco.");
  return { game: new File([normalized], cue.name, { type: "text/plain" }), external };
}

export async function prepareLocal(id, files, bios) {
  if (!files.length) throw new Error("Elegí un juego de tu teléfono.");
  if (files.some((file) => !file.size)) throw new Error("Hay un archivo vacío en la selección.");
  const cues = files.filter((file) => extension(file.name) === "cue");
  let result;
  if (id === "ps1" && cues.length === 1) {
    result = await readCue(cues[0], files);
  } else {
    if (files.length !== 1)
      throw new Error(
        id === "ps1"
          ? "Elegí un solo disco con su archivo CUE y sus pistas."
          : "Elegí un solo juego.",
      );
    const game = files[0];
    if (!systems[id].formats.includes(extension(game.name)))
      throw new Error(
        "Formato no admitido para " + systems[id].label + ". Usá " + accepts(id) + ".",
      );
    result = { game, external: {} };
  }
  if (id === "ps1" && bios) result.external[biosPath(bios)] = bios;
  return result;
}
