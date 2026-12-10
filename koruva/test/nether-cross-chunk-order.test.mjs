import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createMinecraft263NetherWorldgen } from "../src/client/nether-worldgen-26.3.js";

const hash = value =>
  createHash("sha256")
    .update(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))
    .digest("hex");

test("adjacent Nether chunks reproduce the same shared-decoration output for the same schedule", () => {
  const seed = 20261210;
  const coordinates = [[-1, -1], [0, -1], [-1, 0], [0, 0]];

  // Shared mode intentionally applies neighboring chunk decorations in request
  // order, matching Minecraft's scheduled decoration writes into a 3x3 region.
  // Repeating the same schedule with a fresh generator must reproduce every edge.
  const generateInSchedule = () => {
    const generator = createMinecraft263NetherWorldgen();
    const result = new Map();
    for (const [cx, cz] of coordinates) {
      result.set(cx + "," + cz, hash(generator.generateChunk(seed, cx, cz)));
    }
    return result;
  };

  const first = generateInSchedule();
  const second = generateInSchedule();
  for (const [key, expected] of first) {
    assert.equal(second.get(key), expected, "adjacent chunk output must be reproducible at " + key);
  }
});
