import test from "node:test";
import assert from "node:assert/strict";
import { createMinecraft263NetherLoader } from "../src/client/nether-worldgen-26.3.js";

test("Nether worldgen loader resolves structure and terrain JSON from their own registries", () => {
  const loader = createMinecraft263NetherLoader();
  const structureSet = loader.json("minecraft/worldgen/structure_set/nether_complexes.json");
  const structure = loader.json("minecraft/worldgen/structure/bastion_remnant.json");
  const terrain = loader.json("minecraft/worldgen/noise_settings/nether.json");
  assert.ok(Array.isArray(structureSet.structures) && structureSet.structures.length > 0);
  assert.equal(structure.type, "minecraft:jigsaw");
  assert.equal(terrain.default_block, "minecraft:netherrack");
  assert.equal(terrain.default_fluid, "minecraft:lava");
});
