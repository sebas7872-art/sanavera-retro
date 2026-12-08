import assert from "node:assert/strict";
import test from "node:test";
import { heldInputs, rollTarget, arcadeSettings } from "../public/player/pad.js";
import { fitControl, readPositions } from "../public/player/layout.js";
import { prepareLocal, biosPath } from "../public/player/discs.js";

test("NES can repeat jumps with one thumb while the other holds Right", () => {
  const events = [];
  const pad = heldInputs((key, down) => events.push([key, down]));
  const b = { x: 0, y: 50, radius: 35 },
    a = { x: 68, y: 20, radius: 35, key: 8 };
  let previous = null;
  function move(x, y) {
    previous = rollTarget({ x, y }, b, [a], previous, 7);
    pad.update("thumb", previous === null ? [0] : [0, previous]);
  }
  pad.update("left", [7]);
  pad.update("thumb", [0]);
  for (let i = 0; i < 2; i++) {
    move(33, 38); // a short thumb roll
    move(24, 42); // held through slight jitter
    move(6, 47);
  }
  move(150, 150);
  assert.ok(pad.down(0));
  pad.update("thumb", []);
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
test("PS1 shoulder rocks onto the nearest face, releases it on return, and ignores the empty screen between distant pads", () => {
  const r1 = { x: 100, y: 100, radius: 22 };
  const cross = { x: 160, y: 100, radius: 27, key: 0 };
  const circle = { x: 200, y: 58, radius: 27, key: 8 };
  const distant = { x: 140, y: 330, radius: 27, key: 1 };
  const at = (x, y, previous = null) =>
    rollTarget({ x, y }, r1, [cross, circle, distant], previous, 7);
  assert.equal(at(101, 102), null);
  assert.equal(at(123, 103), 0);
  assert.equal(at(114, 102, 0), 0);
  assert.equal(at(104, 100, 0), null);
  assert.equal(at(196, 61), 8);
  assert.equal(at(125, 210), null);
  assert.equal(at(145, 324), 1);
});
test("saved controller positions discard malformed entries and stay clear of the screen edge and toolbar", () => {
  assert.deepEqual(
    readPositions({
      "shoulders-2": [0.9, 0.7],
      stick: [0, 1],
      "faces-1": [1.1, 0.5],
      "meta-2": [null, 0],
      "extras-1": ["0", 0.1],
      version: [0, 0],
    }),
    { "shoulders-2": [0.9, 0.7], stick: [0, 1] },
  );
  const bounds = { left: 4, top: 4, right: 880, bottom: 390 };
  const toolbar = [{ left: 750, top: 6, right: 870, bottom: 50 }];
  assert.deepEqual(fitControl(890, 0, 60, 44, bounds, toolbar), { x: 850, y: 74 });
  assert.deepEqual(fitControl(400, -10, 60, 44, bounds, toolbar), { x: 400, y: 26 });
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
