import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { MINECRAFT_BLOCK_TO_RUNTIME_ID } from "../shared/minecraft-block-runtime.js";
import { createDimensionWorldgen } from "../src/client/worldgen-core.js";

const blocks = Object.fromEntries(
  Object.entries(MINECRAFT_BLOCK_TO_RUNTIME_ID).map(([key, id]) => [
    key.slice("minecraft:".length).toUpperCase(),
    id,
  ]),
);
const hash = value =>
  createHash("sha256")
    .update(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))
    .digest("hex");

test("saved Nether worldgen v11 stays on its legacy path while v12 uses the new 26.3 path", () => {
  const dimensions = createDimensionWorldgen({
    blocks,
    blockIds: MINECRAFT_BLOCK_TO_RUNTIME_ID,
    chunkSize: 16,
    chunkVolume: 16 * 16 * 128,
    worldHeight: 128,
  });
  const seed = 20261210;
  const legacy = dimensions.generateChunk(seed, -1, 1, "minecraft:the_nether", 11);
  const current = dimensions.generateChunk(seed, -1, 1, "minecraft:the_nether", 12);
  assert.equal(legacy.length, 16 * 16 * 128);
  assert.equal(current.length, 16 * 16 * 128);
  assert.notEqual(hash(legacy), hash(current),
    "v11 worlds must not silently receive the new v12 Nether generation");
});
