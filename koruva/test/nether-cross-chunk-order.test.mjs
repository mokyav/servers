import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createMinecraft263NetherWorldgen } from "../src/client/nether-worldgen-26.3.js";

const hash = value =>
  createHash("sha256")
    .update(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))
    .digest("hex");

test("adjacent Nether chunks keep identical structure and feature output in reverse request order", () => {
  const seed = 20261210;
  const coordinates = [[-1, -1], [0, -1], [-1, 0], [0, 0]];
  const forwardGenerator = createMinecraft263NetherWorldgen();
  const forward = new Map();
  for (const [cx, cz] of coordinates) {
    forward.set(cx + "," + cz, hash(forwardGenerator.generateChunk(seed, cx, cz)));
  }

  const reverseGenerator = createMinecraft263NetherWorldgen();
  const reverse = new Map();
  for (const [cx, cz] of [...coordinates].reverse()) {
    reverse.set(cx + "," + cz, hash(reverseGenerator.generateChunk(seed, cx, cz)));
  }

  for (const [key, expected] of forward) {
    assert.equal(reverse.get(key), expected, "neighbor output must not depend on request order at " + key);
  }
});
