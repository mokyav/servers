// Minecraft Java 26.3 Nether world generation adapter.
// The terrain, biome, material-rule, carver and feature implementation lives in
// ./mc263 and is ported from the MIT-licensed Seedcraft 26.3 generator.
// JSON data is bundled from the user's Minecraft 26.3 client.zip.
// Vanilla Nether chunks are 256 blocks tall; this game stores the 0..127 noise range.
import { createChunkGenerator } from "./mc263/chunkgen.js";
import { createDecorator } from "./mc263/decorate.js";
import { createStructureGenerator } from "./mc263/structures/index.js";
import { createPlacer } from "./mc263/structures/place.js";
import { minecraft263NetherStructureTemplate } from "./mc263/nether-structure-templates.js";
import { minecraft263NetherJson } from "./mc263/nether-data.js";
import { MINECRAFT_BLOCK_TO_RUNTIME_ID, minecraftBlockVariantId } from "../../shared/minecraft-block-runtime.js";

const VANILLA_NETHER_HEIGHT = 256;
const KORUVA_NETHER_HEIGHT = 128;
const VANILLA_CHUNK_VOLUME = 16 * 16 * VANILLA_NETHER_HEIGHT;
const NETHER_NOISE_HEIGHT = 128;
const MAX_SEED_CONTEXTS = 2;

function makeLoader() {
  return {
    json(path) {
      return minecraft263NetherJson(path);
    },
  };
}
const loader = makeLoader();

function stateNameToRuntimeId(name) {
  const match = /^(minecraft:[a-z0-9_]+)(?:\[([^\]]+)\])?$/.exec(name);
  if (!match) throw new Error("Unexpected Minecraft 26.3 block state: " + name);
  const state = {};
  if (match[2]) {
    for (const part of match[2].split(",")) {
      const separator = part.indexOf("=");
      if (separator <= 0) throw new Error("Malformed block-state property: " + name);
      state[part.slice(0, separator)] = part.slice(separator + 1);
    }
  }
  const id = minecraftBlockVariantId(match[1], state);
  if (id === undefined && ["minecraft:air", "minecraft:cave_air", "minecraft:void_air"].includes(match[1])) return 0;
  if (id === undefined || !Number.isInteger(id) || id < 0) {
    throw new Error("Minecraft 26.3 Nether state is missing from Koruva's runtime block catalog: " + name);
  }
  return id;
}

function createSeedContext(seed) {
  const chunkGenerator = createChunkGenerator(BigInt(Math.trunc(seed)), loader, {
    dimension: "nether",
    carvers: true,
  });
  if (chunkGenerator.gen.minY !== 0 || chunkGenerator.gen.height !== VANILLA_NETHER_HEIGHT
      || chunkGenerator.gen.genDepth !== NETHER_NOISE_HEIGHT) {
    throw new Error("Minecraft 26.3 Nether dimension/noise bounds do not match 0..255 / 0..127");
  }
  const decorator = createDecorator(chunkGenerator, loader, {
    mode: "shared",
    cacheChunks: 64,
    hot: 8,
    finalsCache: 64,
  });
  // Wire the complete vanilla structure pipeline into the same decoration region:
  // bastion remnants use the 60 template pools, fortresses use code-built pieces,
  // Nether fossils and ruined portals use the 194 bundled NBT templates.
  const structures = createStructureGenerator({
    seed: BigInt(Math.trunc(seed)),
    loader: { json: minecraft263NetherJson },
    generator: chunkGenerator.gen,
    biomeSource: chunkGenerator.biomes,
    templates: minecraft263NetherStructureTemplate,
    dimension: "nether",
  });
  const placer = createPlacer(structures, decorator.B);
  decorator.setStructures({ sg: structures, placer });
  const stateIdCache = new Map();
  function runtimeIdsFor(states) {
    let ids = stateIdCache.get(states);
    if (ids) return ids;
    ids = new Uint16Array(states.length);
    for (let i = 0; i < states.length; i++) ids[i] = stateNameToRuntimeId(states[i]);
    stateIdCache.set(states, ids);
    while (stateIdCache.size > 3) stateIdCache.delete(stateIdCache.keys().next().value);
    return ids;
  }

  function generateChunk(cx, cz) {
    const chunk = decorator.decorateChunk(cx, cz);
    if (chunk.minY !== 0 || chunk.height !== VANILLA_NETHER_HEIGHT
        || chunk.blocks.length !== VANILLA_CHUNK_VOLUME) {
      throw new Error("Minecraft Nether decorator returned an unexpected chunk shape");
    }
    const stateIds = runtimeIdsFor(chunk.states);
    const out = new Uint16Array(16 * 16 * KORUVA_NETHER_HEIGHT);
    for (let y = 0; y < KORUVA_NETHER_HEIGHT; y++) {
      const sourceOffset = y * 256;
      const targetOffset = y * 256;
      for (let i = 0; i < 256; i++) {
        const stateId = chunk.blocks[sourceOffset + i];
        const runtimeId = stateIds[stateId];
        if (runtimeId === undefined) {
          throw new Error("Minecraft Nether generated a state without a Koruva runtime ID: "
            + String(chunk.states[stateId] ?? stateId));
        }
        out[targetOffset + i] = runtimeId;
      }
    }
    return out;
  }

  function biomeAt(x, z) {
    const biome = chunkGenerator.biomes.getNoiseBiome(Math.floor(x / 4), 0, Math.floor(z / 4));
    return biome.startsWith("minecraft:") ? biome.slice(10) : biome;
  }

  return {
    generateChunk,
    biomeAt,
    structureStarts(cx, cz) { return structures.startsInChunk(cx, cz).map(start => start.structure); },
    cacheSizes() {
      return {
        baseChunks: decorator.world?.chunks?.size ?? 0,
        decoratedChunks: decorator.stats.decorations,
        cachedFinalChunks: decorator.world ? undefined : 0,
        seedPacks: 1,
      };
    },
  };
}

export function createMinecraft263NetherWorldgen() {
  const seeds = new Map();
  function contextFor(seed) {
    const key = String(Math.trunc(seed));
    let context = seeds.get(key);
    if (context) {
      seeds.delete(key);
      seeds.set(key, context);
      return context;
    }
    context = createSeedContext(seed);
    seeds.set(key, context);
    while (seeds.size > MAX_SEED_CONTEXTS) seeds.delete(seeds.keys().next().value);
    return context;
  }
  return {
    biomeAt(seed, x, z) {
      return contextFor(seed).biomeAt(x, z);
    },
    generateChunk(seed, cx, cz) {
      return contextFor(seed).generateChunk(cx, cz);
    },
    cacheSizes() {
      return {
        seedContexts: seeds.size,
        chunks: [...seeds.values()].reduce((sum, context) => sum + (context.cacheSizes().baseChunks ?? 0), 0),
      };
    },
  };
}
