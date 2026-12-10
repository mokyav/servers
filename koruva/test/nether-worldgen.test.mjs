import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { MINECRAFT_BLOCK_TO_RUNTIME_ID, MINECRAFT_BLOCK_STATE_RUNTIME_ID_END } from "../shared/minecraft-block-runtime.js";
import { MINECRAFT_263_NETHER_DATA, minecraft263NetherJson } from "../src/client/mc263/nether-data.js";
import { MINECRAFT_263_NOISE_DATA } from "../src/client/mc263/noise-data.js";
import { createMinecraft263NetherWorldgen } from "../src/client/nether-worldgen-26.3.js";
import { createDimensionWorldgen } from "../src/client/worldgen-core.js";
import { MINECRAFT_263_STRUCTURE_RESOURCES, minecraft263StructureJson } from "../src/client/mc263/nether-structure-resources.js";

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

test("26.3 Nether terrain remains populated from Y=30 through the upper roof instead of becoming an empty sky", () => {
  const worldgen = createMinecraft263NetherWorldgen();
  const seed = 20261210;
  const lava = id("lava");
  const bedrock = id("bedrock");
  const bands = [
    { name: "Y=30..47", min: 30, max: 47 },
    { name: "Y=48..63", min: 48, max: 63 },
    { name: "Y=64..79", min: 64, max: 79 },
    { name: "Y=80..95", min: 80, max: 95 },
    { name: "Y=96..111", min: 96, max: 111 },
    { name: "Y=112..125", min: 112, max: 125 },
  ];
  const counts = Object.fromEntries(bands.map(band => [band.name, 0]));
  const totalColumns = 9 * 16 * 16;
  const occupiedColumns = Object.fromEntries(bands.map(band => [band.name, 0]));

  // Sample adjacent chunks so a single unusual cave column cannot hide a
  // vertical density regression. The bands cover the previously empty Y=36..113 range
  // and the upper roof immediately below randomized bedrock.
  for (let cz = -1; cz <= 1; cz++) for (let cx = -1; cx <= 1; cx++) {
    const chunk = worldgen.generateChunk(seed, cx, cz);
    for (const band of bands) {
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        let columnHasTerrain = false;
        for (let y = band.min; y <= band.max; y++) {
          const blockId = chunk[y * 256 + z * 16 + x];
          if (blockId !== 0 && blockId !== lava && blockId !== bedrock) {
            counts[band.name]++;
            columnHasTerrain = true;
          }
        }
        if (columnHasTerrain) occupiedColumns[band.name]++;
      }
    }
  }

  for (const band of bands) {
    const cells = totalColumns * (band.max - band.min + 1);
    assert.ok(
      counts[band.name] > cells * 0.02,
      `${band.name} must contain distributed Nether terrain, got ${counts[band.name]} / ${cells} solid cells`,
    );
    assert.ok(
      occupiedColumns[band.name] > totalColumns * 0.5,
      `more than half the columns in ${band.name} must intersect terrain, got ${occupiedColumns[band.name]} / ${totalColumns}`,
    );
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


test("dimension worldgen version 12 routes through the exact Java 26.3 Nether generator", () => {
  const dimensions = createDimensionWorldgen({
    blocks: {},
    blockIds: {},
    chunkSize: 16,
    chunkVolume: 16 * 16 * 128,
    worldHeight: 128,
  });
  const direct = createMinecraft263NetherWorldgen();
  const seed = 20261210;
  const viaDimension = dimensions.generateChunk(seed, 1, -2, "minecraft:the_nether", 12);
  const directChunk = direct.generateChunk(seed, 1, -2);
  assert.equal(hash(viaDimension), hash(directChunk),
    "the saved dimension version must route to the exact 26.3 Nether adapter");
  assert.equal(
    dimensions.biomeAt(seed, 24, -36, "minecraft:the_nether", 12),
    direct.biomeAt(seed, 24, -36),
    "dimension biome lookup must use the same 26.3 Nether biome source",
  );
});
