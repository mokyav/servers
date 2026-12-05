import test from "node:test";
import assert from "node:assert/strict";
import { getDropCount, clampDropCount } from "../shared/item-drop.js";
import { readFileSync } from "node:fs";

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

test("dropped items render as one rotating double-sided image", () => {
  const source = readFileSync(new URL("../src/client/drops.ts", import.meta.url), "utf8");
  assert.ok(source.includes("new THREE.PlaneGeometry"));
  assert.ok(source.includes("side: THREE.DoubleSide"));
  assert.ok(source.includes("d.mesh.rotation.y"));
  for (const removed of ["createItemSpriteStack", "createBlockStack", "cross.rotation.y", "getRenderedDropAmount"]) {
    assert.ok(!source.includes(removed), `obsolete stacked/crossed drop visual remains: ${removed}`);
  }
});
