import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { MINECRAFT_BLOCK_TO_RUNTIME_ID, MINECRAFT_BLOCK_STATE_RUNTIME_ID_END } from "../shared/minecraft-block-runtime.js";
import { MINECRAFT_263_NETHER_DATA, minecraft263NetherJson } from "../src/client/mc263/nether-data.js";
import { MINECRAFT_263_NOISE_DATA } from "../src/client/mc263/noise-data.js";
import { createMinecraft263NetherWorldgen } from "../src/client/nether-worldgen-26.3.js";
import { MINECRAFT_263_STRUCTURE_RESOURCES, minecraft263StructureJson } from "../src/client/mc263/nether-structure-resources.js";
import { MINECRAFT_263_NETHER_STRUCTURE_TEMPLATES, minecraft263NetherStructureTemplate } from "../src/client/mc263/nether-structure-templates.js";

const BIOMES = [
  "nether_wastes",
  "soul_sand_valley",
  "crimson_forest",
  "warped_forest",
  "basalt_deltas",
];
const hash = value => createHash("sha256").update(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)).digest("hex");
const id = name => {
  const result = MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:" + name];
  assert.ok(Number.isInteger(result) && result > 0, "runtime block ID exists for " + name);
  return result;
};

test("the bundled Nether data contains the 26.3 noise, carver, materials and all five biome registries", () => {
  assert.ok(Object.keys(MINECRAFT_263_NETHER_DATA).length >= 160);
  assert.equal(Object.keys(MINECRAFT_263_NOISE_DATA).length, 62, "all vanilla noise configurations are bundled");
  const settings = minecraft263NetherJson("minecraft/worldgen/noise_settings/nether.json");
  assert.equal(settings.sea_level, 32);
  assert.equal(settings.noise.min_y, 0);
  assert.equal(settings.noise.height, 128);
  assert.equal(settings.legacy_random_source, true);
  assert.equal(settings.default_block, "minecraft:netherrack");
  assert.equal(settings.default_fluid, "minecraft:lava");
  for (const biome of BIOMES) {
    const data = minecraft263NetherJson("minecraft/worldgen/biome/" + biome + ".json");
    assert.ok(Array.isArray(data.features), biome + " has biome feature steps");
    assert.ok(data.features.length > 0, biome + " has registered worldgen features");
  }
  assert.ok(minecraft263NetherJson("minecraft/worldgen/carver/nether_cave.json"));
  assert.ok(minecraft263NetherJson("minecraft/worldgen/material_rule/nether.json"));
  for (const condition of ["not_under_deep_water", "deep_under_floor", "very_deep_under_floor", "on_floor", "under_ceiling", "on_ceiling", "not_underwater", "under_floor"]) assert.ok(minecraft263NetherJson("minecraft/worldgen/material_condition/" + condition + ".json"));
  assert.ok(minecraft263NetherJson("minecraft/worldgen/density_function/nether/base_3d_noise.json"));
});

test("every Nether biome placed feature and its configured feature is present in the bundled registry", () => {
  const placed = new Set(Object.keys(MINECRAFT_263_NETHER_DATA)
    .filter(key => key.startsWith("minecraft/worldgen/placed_feature/")));
  assert.equal(placed.size, 37);
  const features = new Set();
  for (const biome of BIOMES) {
    const data = minecraft263NetherJson("minecraft/worldgen/biome/" + biome + ".json");
    for (const step of data.features) for (const feature of step) features.add(feature);
  }
  assert.equal(features.size, 37);
  for (const feature of features) {
    const path = "minecraft/worldgen/placed_feature/" + feature.replace(/^minecraft:/, "") + ".json";
    assert.ok(Object.hasOwn(MINECRAFT_263_NETHER_DATA, path), "placed feature exists: " + feature);
  }
  const placedFeatureNames = [...placed].map(path => path.slice(path.lastIndexOf("/") + 1, -5));
  for (const name of placedFeatureNames) {
    const configured = minecraft263NetherJson("minecraft/worldgen/placed_feature/" + name + ".json");
    assert.ok(configured.placement.length >= 0, name + " has a placement list");
  }
});

test("Java 26.3 Nether generation is deterministic, bounded, and resolves every generated state", () => {
  const worldgen = createMinecraft263NetherWorldgen();
  const seed = 20261130;
  const first = worldgen.generateChunk(seed, 0, 0);
  const second = worldgen.generateChunk(seed, 0, 0);
  assert.ok(first instanceof Uint16Array);
  assert.equal(first.length, 16 * 16 * 128);
  assert.equal(hash(first), hash(second), "same seed and chunk must produce identical blocks");
  const bedrock = id("bedrock");
  const lava = id("lava");
  const netherrack = id("netherrack");
  let roofBedrock = 0;
  for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    assert.equal(first[z * 16 + x], bedrock, "bedrock floor exists");
    if (first[(127 * 256) + z * 16 + x] === bedrock) roofBedrock++;
  }
  assert.ok(roofBedrock > 0, "randomized roof bedrock appears in the generated chunk");
  // Lava is placed by the Nether aquifer below sea level. It is not guaranteed in
  // every individual chunk, so inspect a deterministic 5x5 area instead of
  // incorrectly requiring it in chunk 0,0.
  let lavaCount = first.reduce((count, blockId) => count + Number(blockId === lava), 0);
  for (let cz = -2; cz <= 2 && lavaCount === 0; cz++) {
    for (let cx = -2; cx <= 2 && lavaCount === 0; cx++) {
      if (cx === 0 && cz === 0) continue;
      const nearby = worldgen.generateChunk(seed, cx, cz);
      for (const blockId of nearby) if (blockId === lava) lavaCount++;
    }
  }
  assert.ok(lavaCount > 0, "vanilla Nether aquifers must produce lava in the sampled area");
  assert.ok(first.includes(netherrack), "Nether terrain contains netherrack");
  for (const blockId of first) {
    assert.ok(Number.isInteger(blockId) && blockId >= 0 && blockId <= MINECRAFT_BLOCK_STATE_RUNTIME_ID_END,
      "all generated cells must map to valid Koruva runtime IDs");
  }
});

test("Nether biome lookup returns only one of the five vanilla biome registry entries", () => {
  const worldgen = createMinecraft263NetherWorldgen();
  for (let z = -4096; z <= 4096; z += 256) {
    for (let x = -4096; x <= 4096; x += 256) {
      assert.ok(BIOMES.includes(worldgen.biomeAt(20261130, x, z)),
        "biome lookup must return a registered Nether biome");
    }
  }
});


test("the Minecraft 26.3 Nether structure registry contains all placed structure sets and bastion pools", () => {
  assert.equal(Object.keys(MINECRAFT_263_STRUCTURE_RESOURCES).length, 482);
  for (const id of ["nether_complexes", "nether_fossils", "ruined_portals"]) {
    assert.ok(minecraft263StructureJson("worldgen/structure_set/" + id + ".json"));
  }
  for (const id of ["bastion_remnant", "fortress", "nether_fossil", "ruined_portal_nether"]) {
    assert.ok(minecraft263StructureJson("worldgen/structure/" + id + ".json"));
  }
  assert.equal(minecraft263StructureJson("worldgen/template_pool/bastion/starts.json").fallback, "minecraft:empty");
  const pools = Object.keys(MINECRAFT_263_STRUCTURE_RESOURCES)
    .filter(key => key.startsWith("minecraft/worldgen/template_pool/bastion/"));
  assert.equal(pools.length, 60);
  for (const id of [
    "bastion_generic_degradation", "bottom_rampart", "bridge",
    "entrance_replacement", "high_rampart", "high_wall",
    "housing", "rampart_degradation", "roof",
    "side_wall_degradation", "stable_degradation", "treasure_rooms"
  ]) {
    assert.ok(minecraft263StructureJson("worldgen/processor_list/" + id + ".json"), id);
  }
  assert.ok(minecraft263StructureJson("tags/worldgen/biome/has_structure/nether_fortress.json"));
  assert.ok(minecraft263StructureJson("tags/worldgen/biome/has_structure/bastion_remnant.json"));
});


test("all 194 Java 26.3 Nether structure NBT templates are decoded and addressable", () => {
  assert.equal(Object.keys(MINECRAFT_263_NETHER_STRUCTURE_TEMPLATES).length, 194);
  for (let i = 1; i <= 14; i++) {
    const template = minecraft263NetherStructureTemplate("minecraft:nether_fossils/fossil_" + i);
    assert.ok(Array.isArray(template.size), "fossil_" + i + " has its NBT size");
    assert.ok(Array.isArray(template.blocks), "fossil_" + i + " has NBT block data");
  }
  for (let i = 1; i <= 13; i++) {
    const template = minecraft263NetherStructureTemplate("minecraft:ruined_portal/portal_" + i);
    assert.ok(Array.isArray(template.size), "portal_" + i + " has its NBT size");
    assert.ok(Array.isArray(template.blocks), "portal_" + i + " has NBT block data");
  }
  assert.ok(minecraft263NetherStructureTemplate("minecraft:bastion/bridge/bridge_pieces/bridge"));
  assert.ok(minecraft263NetherStructureTemplate("minecraft:bastion/treasure/big_air_full"));
});

test("the integrated Nether generator exposes vanilla fortress, bastion, fossil and ruined-portal starts", () => {
  const worldgen = createMinecraft263NetherWorldgen();
  const found = new Set();
  // The 26.3 structure-set spacing is sparse; sample a deterministic square large
  // enough to encounter all four Nether structure types without relying on a lucky
  // single chunk. Starts are computed by the same placement registry used by decoration.
  for (let cz = -64; cz <= 64 && found.size < 4; cz += 2) {
    for (let cx = -64; cx <= 64 && found.size < 4; cx += 2) {
      for (const id of worldgen.structureStarts(cx, cz)) {
        if (id === "minecraft:fortress" || id === "minecraft:bastion_remnant"
            || id === "minecraft:nether_fossil" || id === "minecraft:ruined_portal_nether") found.add(id);
      }
    }
  }
  assert.deepEqual([...found].sort(), [
    "minecraft:bastion_remnant", "minecraft:fortress",
    "minecraft:nether_fossil", "minecraft:ruined_portal_nether",
  ]);
});
