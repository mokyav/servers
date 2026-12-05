import test from "node:test";
import assert from "node:assert/strict";
import { MAX_AIR_SUPPLY, fallDamageFromDistance, stepAirSupply } from "../shared/survival-hazards.js";

test("underwater air decreases, water breathing preserves it, and air recovers on land", () => {
  assert.equal(MAX_AIR_SUPPLY, 300);
  assert.equal(stepAirSupply(300, true, false, 10), 290);
  assert.equal(stepAirSupply(120, true, true, 10), 120);
  assert.equal(stepAirSupply(120, false, false, 10), 160);
  assert.equal(stepAirSupply(298, false, false, 10), 300);
  assert.equal(stepAirSupply(4, true, false, 10), 0);
});

test("fall damage starts after three blocks and respects landing surfaces", () => {
  assert.equal(fallDamageFromDistance(3), 0);
  assert.equal(fallDamageFromDistance(4), 1);
  assert.equal(fallDamageFromDistance(10), 7);
  assert.equal(fallDamageFromDistance(10, "minecraft:slime_block"), 0);
  assert.equal(fallDamageFromDistance(10, "slime_block", true), 7);
  assert.equal(fallDamageFromDistance(10, "hay_block"), 2);
  assert.equal(fallDamageFromDistance(10, "oak_bed"), 4);
  assert.equal(fallDamageFromDistance(30, "stone", false, true), 0);
});
