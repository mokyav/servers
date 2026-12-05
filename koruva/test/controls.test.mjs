import test from "node:test";
import assert from "node:assert/strict";
import { CONTROL_ACTIONS, DEFAULT_KEYBINDS, isBindableKeyCode, keybindLabel, normalizeKeybinds } from "../src/client/controls.js";

test("default keybinds cover all gameplay actions", () => {
  assert.equal(DEFAULT_KEYBINDS.forward, "KeyW");
  assert.equal(DEFAULT_KEYBINDS.jump, "Space");
  assert.equal(DEFAULT_KEYBINDS.hotbar9, "Digit9");
  assert.equal(CONTROL_ACTIONS.length, 20);
});

test("keybind normalization rejects reserved keys and duplicate assignments", () => {
  const normalized = normalizeKeybinds({
    forward: "KeyI",
    backward: "KeyI",
    inventory: "Escape",
    jump: "Space",
  });
  assert.equal(normalized.forward, "KeyI");
  assert.notEqual(normalized.backward, "KeyI");
  assert.equal(normalized.inventory, DEFAULT_KEYBINDS.inventory);
  assert.equal(normalized.jump, "Space");
});

test("only safe physical key codes can be assigned", () => {
  assert.equal(isBindableKeyCode("KeyI"), true);
  assert.equal(isBindableKeyCode("ArrowUp"), true);
  assert.equal(isBindableKeyCode("Escape"), false);
  assert.equal(isBindableKeyCode("Tab"), false);
  assert.equal(isBindableKeyCode("F5"), false);
});

test("key labels are readable", () => {
  assert.equal(keybindLabel("KeyW"), "W");
  assert.equal(keybindLabel("Space"), "Space");
  assert.equal(keybindLabel("ShiftLeft"), "Left Shift");
});
