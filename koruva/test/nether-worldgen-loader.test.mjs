import test from "node:test";
import assert from "node:assert/strict";
import { createMinecraft263NetherLoader } from "../src/client/nether-worldgen-26.3.js";
import { ALL_STRUCTURES } from "../src/client/mc263/structures/util.js";

test("Nether worldgen loader resolves structure and terrain JSON from their own registries", () => {
  const loader = createMinecraft263NetherLoader();
  const structureSet = loader.json("minecraft/worldgen/structure_set/nether_complexes.json");
  const structure = loader.json("minecraft/worldgen/structure/bastion_remnant.json");
  const terrain = loader.json("minecraft/worldgen/noise_settings/nether.json");
  assert.ok(Array.isArray(structureSet.structures) && structureSet.structures.length > 0);
  assert.equal(structure.type, "minecraft:jigsaw");
  assert.equal(terrain.default_block, "minecraft:netherrack");
  assert.equal(terrain.default_fluid, "minecraft:lava");
  assert.equal(loader.json("minecraft/worldgen/structure/abandoned_camp_bamboo_jungle.json").step, "surface_structures");
  assert.equal(loader.json("minecraft/worldgen/structure/fortress.json").step, "underground_decoration");
  assert.equal(loader.json("minecraft/worldgen/structure/nether_fossil.json").step, "underground_decoration");
  assert.equal(loader.json("minecraft/worldgen/structure/trial_chambers.json").step, "underground_structures");
  const counts = {};
  for (const id of ALL_STRUCTURES) {
    const definition = loader.json("minecraft/worldgen/structure/" + id.slice("minecraft:".length) + ".json");
    assert.ok(definition.step, "vanilla decoration step exists for " + id);
    counts[definition.step] = (counts[definition.step] ?? 0) + 1;
  }
  assert.deepEqual(counts, {
    surface_structures: 44,
    underground_structures: 5,
    underground_decoration: 3,
  }, "all 52 vanilla structure definitions are classified by their Java 26.3 decoration step");
});
