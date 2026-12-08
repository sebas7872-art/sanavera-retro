import assert from "node:assert/strict";
import test from "node:test";
import { heldInputs, rollButtons, arcadeSettings } from "../public/player/pad.js";
import { prepareLocal, biosPath } from "../public/player/discs.js";

test("NES can repeat jumps with one thumb while the other holds Right", () => {
  const events = [];
  const pad = heldInputs((key, down) => events.push([key, down]));
  const b = { x: 0, y: 50, radius: 35 },
    a = { x: 68, y: 20 };
  pad.update("left", [7]);
  pad.update("thumb", [0]);
  for (let i = 0; i < 2; i++) {
    pad.update("thumb", rollButtons(64, 22, b, a, false));
    pad.update("thumb", rollButtons(38, 32, b, a, true)); // within the return threshold
    pad.update("thumb", rollButtons(6, 47, b, a, true));
  }
  pad.update("thumb", rollButtons(150, 150, b, a, false));
  assert.ok(pad.down(7));
  pad.clear();
  assert.deepEqual(events, [
    [7, true],
    [0, true],
    [8, true],
    [8, false],
    [8, true],
    [8, false],
    [0, false],
    [7, false],
  ]);
});
test("releasing a second finger, turbo, or a key cannot release another owner's button", () => {
  const transitions = [];
  const pad = heldInputs((key, down) => transitions.push([key, down]));
  pad.update("finger", [0]);
  pad.update("turbo", [0]);
  pad.update("KeyX", [0]);
  pad.update("turbo", []);
  pad.update("finger", []);
  assert.equal(pad.down(0), true);
  pad.clear();
  pad.clear();
  assert.deepEqual(transitions, [
    [0, true],
    [0, false],
  ]);
});
test("old arcade preferences migrate without accepting malformed counts", () => {
  assert.deepEqual(arcadeSettings({ count: 3, map: "alt" }), { count: 3, map: "alt" });
  assert.deepEqual(arcadeSettings({ count: -2 }), { count: 6, map: "std" });
});
test("CUE resolves Android filenames and exposes the original files as independent tracks", async () => {
  const cue = new File(
    [
      'FILE "Music/TrAcK 01.BIN" BINARY\r\n TRACK 01 MODE2/2352\r\nFILE "02.bin" BINARY\r\n TRACK 02 AUDIO',
    ],
    "disc.cue",
  );
  const data = new File(["data"], "Track 01.bin"),
    audio = new File(["sound"], "02.BIN");
  await assert.rejects(prepareLocal("ps1", [cue, audio]), /TrAcK 01.BIN/);
  const { game, external } = await prepareLocal("ps1", [data, audio, cue]);
  assert.equal(external["/sr-tracks/track-1.bin"], data);
  assert.equal(external["/sr-tracks/track-2.bin"], audio);
  assert.match(await game.text(), /FILE "sr-tracks\/track-2.bin" BINARY\r\n TRACK 02 AUDIO/);
  const chd = new File(["disc"], "My Game.chd");
  assert.equal((await prepareLocal("ps1", [chd])).game, chd);
  assert.throws(() => biosPath(data), /BIOS/);
});
