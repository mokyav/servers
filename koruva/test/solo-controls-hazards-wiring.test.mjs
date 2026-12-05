import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("keyboard actions use remappable bindings while mobile controls keep default codes", () => {
  const main = read("../src/client/main.ts");
  const controls = read("../src/client/controls.js");
  assert.match(main, /private keybinds: Keybinds/);
  assert.match(main, /this\.physicalKeys\.has\(this\.keybinds\[action\]\)/);
  assert.match(main, /this\.mobileKeys\.has\(DEFAULT_KEYBINDS\[action\]\)/);
  assert.match(main, /this\.handleKeybindCapture\(e\)/);
  assert.match(main, /localStorage\.setItem\("koruva:keybinds"/);
  assert.match(controls, /export function normalizeKeybinds/);
});

test("single-player worlds select and persist their own game mode", () => {
  const html = read("../src/client/index.html");
  const main = read("../src/client/main.ts");
  const save = read("../src/client/save.ts");
  assert.match(html, /id="solo-modesel"/);
  assert.match(html, /data-solo-mode="survival"/);
  assert.match(main, /this\.gameMode = save\?\.gameMode \?\?/);
  assert.match(main, /gameMode: this\.gameMode/);
  assert.match(main, /this\.mode === "solo"\) && \(this\.gameMode === "survival"/);
  assert.match(save, /gameMode\?: GameMode/);
});

test("eating slows movement and the breakbar is removed while block crack overlays stay", () => {
  const main = read("../src/client/main.ts");
  const html = read("../src/client/index.html");
  const css = read("../src/client/style.css");
  assert.match(main, /const movementInputMultiplier = \(this\.foodUseSlotKey \|\| this\.localFoodUse\) \? 0\.2 : 1/);
  assert.match(main, /undefined, movementInputMultiplier/);
  assert.doesNotMatch(main, /this\.foodUseSlotKey \|\| this\.localFoodUse\) speed \*= 0\.2/);
  assert.doesNotMatch(main, /breakbar/);
  assert.doesNotMatch(html, /id="breakbar"/);
  assert.doesNotMatch(css, /#breakbar/);
  assert.match(main, /this\.breakOverlay\.visible = true/);
  assert.match(main, /this\.breakOverlay\.material/);
});

test("solo survival uses shared vanilla exhaustion and natural regeneration ticks", () => {
  const main = read("../src/client/main.ts");
  const vitals = read("../shared/vitals.ts");
  assert.match(main, /addVanillaExhaustion\(this\.vitals, n\)/);
  assert.match(main, /this\.tickSoloVitals\(\)/);
  assert.match(main, /tickVitals\(this\.vitals, "normal"\)/);
  assert.match(vitals, /saturationCost/);
});

test("solo and room players receive fall, drowning and environmental damage", () => {
  const main = read("../src/client/main.ts");
  const room = read("../src/worker/room.ts");
  const vitals = read("../shared/vitals.ts");
  assert.match(main, /fallDamageFromDistance\(this\.soloFallDistance/);
  assert.match(main, /this\.updateSoloEnvironmentalHazards\(/);
  assert.match(main, /this\.hurt\(2, "drowning"\)/);
  assert.match(room, /this\.updatePlayerEnvironmentalHazards\(ws, me/);
  assert.match(room, /fallDamageFromDistance\(me\.fallDistance/);
  assert.match(room, /this\.applyEnvironmentalDamage\(ws, me, hazard\.damage, hazard\.cause\)/);
  assert.match(vitals, /airSupply: number/);
});
