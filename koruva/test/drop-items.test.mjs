import test from "node:test";
import assert from "node:assert/strict";
import { getDropCount, clampDropCount, getRenderedDropAmount } from "../shared/item-drop.js";

test("Q drops one item and Ctrl+Q drops the selected stack", () => {
  assert.equal(getDropCount(16, false), 1);
  assert.equal(getDropCount(16, true), 16);
  assert.equal(getDropCount(1, true), 1);
});

test("drop counts reject empty/invalid stacks and clamp to server inventory", () => {
  assert.equal(getDropCount(0), 0);
  assert.equal(getDropCount(-1, true), 0);
  assert.equal(clampDropCount(5, 3), 3);
  assert.equal(clampDropCount(65, 80), 64);
  assert.equal(clampDropCount(0, 8), 0);
  assert.equal(clampDropCount(2, 0), 0);
  assert.equal(clampDropCount(1.5, 8), 0);
});

test("dropped stack visuals use Minecraft 26.3 item-cluster thresholds", () => {
  assert.equal(getRenderedDropAmount(0), 0);
  assert.equal(getRenderedDropAmount(1), 1);
  assert.equal(getRenderedDropAmount(2), 2);
  assert.equal(getRenderedDropAmount(16), 2);
  assert.equal(getRenderedDropAmount(17), 3);
  assert.equal(getRenderedDropAmount(32), 3);
  assert.equal(getRenderedDropAmount(33), 4);
  assert.equal(getRenderedDropAmount(48), 4);
  assert.equal(getRenderedDropAmount(49), 5);
  assert.equal(getRenderedDropAmount(64), 5);
  assert.equal(getRenderedDropAmount(80), 5);
});
