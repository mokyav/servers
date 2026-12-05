import test from "node:test";
import assert from "node:assert/strict";
import { MAX_COORD, WORLD_HEIGHT } from "../shared/constants.ts";
import { isValidSet, sanitizeVec3 } from "../shared/validate.ts";
import { B } from "../shared/blocks.ts";

test("horizontal world border matches Minecraft Java 26.3", () => {
  assert.equal(MAX_COORD, 29_999_984);
  assert.equal(WORLD_HEIGHT, 128);
});

test("block edits accept the world-border edge and reject coordinates outside it", () => {
  assert.equal(isValidSet(MAX_COORD, 64, -MAX_COORD, B.STONE), true);
  assert.equal(isValidSet(-MAX_COORD, 64, MAX_COORD, B.STONE), true);
  assert.equal(isValidSet(MAX_COORD + 1, 64, 0, B.STONE), false);
  assert.equal(isValidSet(-MAX_COORD - 1, 64, 0, B.STONE), false);
  assert.equal(isValidSet(0, 64, MAX_COORD + 1, B.STONE), false);
  assert.equal(isValidSet(0, 64, -MAX_COORD - 1, B.STONE), false);
});

test("restored player coordinates clamp to the shared world border", () => {
  assert.deepEqual(
    sanitizeVec3([MAX_COORD + 10_000, 64, -MAX_COORD - 10_000], [0, 64, 0]),
    [MAX_COORD, 64, -MAX_COORD],
  );
});
