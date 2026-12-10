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

test("saved v1-v11 worlds use the 26.3 Nether generator without changing their Overworld version", () => {
  const dimensions = createDimensionWorldgen({
    blocks,
    blockIds: MINECRAFT_BLOCK_TO_RUNTIME_ID,
    chunkSize: 16,
    chunkVolume: 16 * 16 * 128,
    worldHeight: 128,
  });
  const seed = 20261210;
  const cx = -1, cz = 1;
  const current = dimensions.generateChunk(seed, cx, cz, "minecraft:the_nether", 12);
  const currentHash = hash(current);
  assert.equal(current.length, 16 * 16 * 128);

  for (const savedVersion of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
    const legacySave = dimensions.generateChunk(
      seed, cx, cz, "minecraft:the_nether", savedVersion,
    );
    assert.equal(legacySave.length, 16 * 16 * 128);
    assert.equal(
      hash(legacySave),
      currentHash,
      `saved worldgen v${savedVersion} must not retain the empty legacy Nether sky`,
    );
    assert.equal(
      dimensions.biomeAt(seed, 24, -36, "minecraft:the_nether", savedVersion),
      dimensions.biomeAt(seed, 24, -36, "minecraft:the_nether", 12),
      `saved worldgen v${savedVersion} must use the same 26.3 Nether biome source`,
    );
  }
});
