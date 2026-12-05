import test from "node:test";
import assert from "node:assert/strict";
import { MAX_COORD, WORLD_HEIGHT } from "../shared/constants.ts";

test("horizontal world border matches Minecraft Java 26.3", () => {
  assert.equal(MAX_COORD, 29_999_984);
  assert.equal(WORLD_HEIGHT, 128);
});
