import { MINECRAFT_BIOME_IDS } from "../../shared/minecraft-worldgen-catalog.js";
import { minecraftBlockVariantId, MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID } from "../../shared/minecraft-block-runtime.js";
import { createMinecraft263CaveNoises } from "../../shared/minecraft-26.3-cave-density.js";
import { createMinecraft263Aquifer } from "../../shared/minecraft-26.3-aquifer.js";
import { generateMinecraft263OverworldOres, generateMinecraft263NetherOres } from "../../shared/minecraft-26.3-ore-generation.js";
import { createMinecraft263NetherDensity } from "../../shared/minecraft-26.3-nether-density.js";
import { END_CENTER_SURFACE_Y, END_CONTINENT_RADIUS, END_OUTER_ISLAND_MIN_DISTANCE } from "../../shared/dimensions.js";

const LEGACY_WORLDGEN_VERSION = 1, WORLDGEN_VERSION = 12;

// Source bounds from the supplied Minecraft Java 26.3 overworld noise settings.
export const MINECRAFT_263_WORLD_BOUNDS = Object.freeze({ minY: -64, maxY: 319, height: 384, localMinY: 0, localMaxY: 127, localHeight: 128, verticalScale: 3 });

/**
 * Worldgen settings copied from client(6).zip:
 * client/data/minecraft/worldgen/carver/{cave,cave_extra_underground,canyon}.json
 * (Minecraft Java 26.3, data version 5023).
 * Values are kept explicit so changes can be compared with the shipped JSON.
 */
export const MINECRAFT_263_CARVER_SETTINGS = Object.freeze({
  cave: Object.freeze({
    probability: 0.15, count: Object.freeze({ min: 0, max: 14, distribution: "very_biased_to_bottom" }),
    // UniformHeight(above_bottom(8), absolute(180)) in the 26.3 data pack.
    y: Object.freeze({ min: Object.freeze({ anchor: "above_bottom", value: 8 }), max: Object.freeze({ anchor: "absolute", value: 180 }) }), floorLevel: Object.freeze({ min: -1.0, max: -0.4 }),
    horizontalRadius: Object.freeze({ min: 0.7, max: 1.4 }), verticalRadius: Object.freeze({ min: 0.8, max: 1.3 }),
    roomVerticalRadius: Object.freeze({ min: 0.1, max: 0.9 }), thickness: Object.freeze({ min: 0.0, max: 3.0, plateau: 1.0 }),
    weirdThicknessBias: true,
  }),
  caveExtraUnderground: Object.freeze({
    probability: 0.07, count: Object.freeze({ min: 0, max: 14, distribution: "very_biased_to_bottom" }),
    // UniformHeight(above_bottom(8), absolute(47)) in the 26.3 data pack.
    y: Object.freeze({ min: Object.freeze({ anchor: "above_bottom", value: 8 }), max: Object.freeze({ anchor: "absolute", value: 47 }) }), floorLevel: Object.freeze({ min: -1.0, max: -0.4 }),
    horizontalRadius: Object.freeze({ min: 0.7, max: 1.4 }), verticalRadius: Object.freeze({ min: 0.8, max: 1.3 }),
    roomVerticalRadius: Object.freeze({ min: 0.1, max: 0.9 }), thickness: Object.freeze({ min: 0.0, max: 3.0, plateau: 1.0 }),
    weirdThicknessBias: true,
  }),
  canyon: Object.freeze({
    // UniformHeight(absolute(10), absolute(67)) in the 26.3 data pack.
    probability: 0.01, y: Object.freeze({ min: Object.freeze({ anchor: "absolute", value: 10 }), max: Object.freeze({ anchor: "absolute", value: 67 }) }),
    verticalRotation: Object.freeze({ min: -0.125, max: 0.125 }),
    distanceFactor: Object.freeze({ min: 0.75, max: 1.0 }),
    horizontalRadiusFactor: Object.freeze({ min: 0.75, max: 1.0 }),
    thickness: Object.freeze({ min: 0.0, max: 6.0, plateau: 2.0 }),
    widthSmoothness: 3, verticalRadiusDefaultFactor: 1.0,
    verticalRadiusCenterFactor: 0.0, yScale: 3.0,
  }),
  sourceCarverOrder: Object.freeze(["minecraft:cave", "minecraft:cave_extra_underground", "minecraft:canyon"]),
  sourceChunkRadius: 8,
  sourceBottomY: -64,
  sourceTopY: 319,
  sourceHeight: 384,
  sourceVerticalScale: 3,
});

/** Twelve End Portal Frames arranged around a 3×3 opening, all facing inward. */
export function strongholdPortalFramePlacements(cx, cz, y, frameForFacing) {
  const placements = [];
  for (let offset = -1; offset <= 1; offset++) {
    placements.push([cx + offset, y, cz - 2, frameForFacing("south")]);
    placements.push([cx + offset, y, cz + 2, frameForFacing("north")]);
    placements.push([cx - 2, y, cz + offset, frameForFacing("east")]);
    placements.push([cx + 2, y, cz + offset, frameForFacing("west")]);
  }
  return placements;
}

/** Floor, carved interior, walls, roof, entrance corridor, and portal frame ring. */
export function strongholdPortalRoomPlacements(cx, cz, floorY, brick, frameForFacing) {
  const edits = [];
  const set = (x, y, z, id) => edits.push([x, y, z, id]);

  for (let z = -5; z <= 5; z++) for (let x = -7; x <= 7; x++) set(cx + x, floorY, cz + z, brick);

  // Explicitly carve the entire interior out of the pre-existing terrain.
  for (let y = 1; y <= 4; y++) {
    for (let z = -4; z <= 4; z++) for (let x = -6; x <= 6; x++) set(cx + x, floorY + y, cz + z, 0);
  }

  for (let y = 1; y <= 4; y++) {
    for (let z = -5; z <= 5; z++) {
      set(cx - 7, floorY + y, cz + z, brick);
      set(cx + 7, floorY + y, cz + z, brick);
    }
    for (let x = -7; x <= 7; x++) {
      set(cx + x, floorY + y, cz - 5, brick);
      set(cx + x, floorY + y, cz + 5, brick);
    }
  }
  for (let z = -5; z <= 5; z++) for (let x = -7; x <= 7; x++) set(cx + x, floorY + 5, cz + z, brick);

  // Open a three-wide doorway. The first corridor section is covered; the final
  // section continues to open air so the portal room cannot remain sealed underground.
  for (let y = 1; y <= 3; y++) {
    for (let x = -1; x <= 1; x++) set(cx + x, floorY + y, cz - 5, 0);
    for (let z = -12; z <= -6; z++) {
      set(cx - 2, floorY + y, cz + z, brick);
      set(cx + 2, floorY + y, cz + z, brick);
      for (let x = -1; x <= 1; x++) set(cx + x, floorY + y, cz + z, 0);
    }
    for (let z = -13; z >= -24; z--) for (let x = -1; x <= 1; x++) set(cx + x, floorY + y, cz + z, 0);
  }
  for (let z = -12; z <= -6; z++) {
    for (let x = -2; x <= 2; x++) {
      set(cx + x, floorY, cz + z, brick);
      set(cx + x, floorY + 4, cz + z, brick);
    }
  }
  for (let z = -13; z >= -24; z--) for (let x = -1; x <= 1; x++) set(cx + x, floorY, cz + z, brick);

  for (const frame of strongholdPortalFramePlacements(cx, cz, floorY + 1, frameForFacing)) edits.push(frame);
  return edits;
}
const hash2 = (s, x, z) => {
  let h = (s | 0) ^ Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 2246822519);
  return (h ^ (h >>> 15)) >>> 0;
};
const hash3 = (s, x, y, z) => {
  let h = (s | 0) ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 1274126177) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 2246822519); h = Math.imul(h ^ (h >>> 16), 3266489917);
  return (h ^ (h >>> 15)) >>> 0;
};
const rand2 = (s, x, z) => hash2(s, x, z) / 4294967296;
const rand3 = (s, x, y, z) => hash3(s, x, y, z) / 4294967296;
const fade = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
function noise2(s, x, z) {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = fade(x - x0), fz = fade(z - z0);
  const a = rand2(s, x0, z0), b = rand2(s, x0 + 1, z0), c = rand2(s, x0, z0 + 1), d = rand2(s, x0 + 1, z0 + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function fbm(s, x, z, octaves) {
  let amplitude = 1, frequency = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) { sum += noise2(s + i * 131, x * frequency, z * frequency) * amplitude; norm += amplitude; amplitude *= .5; frequency *= 2; }
  return sum / norm;
}
function noise3(s, x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = fade(x - X), fy = fade(y - Y), fz = fade(z - Z);
  const a = rand3(s, X, Y, Z), b = rand3(s, X + 1, Y, Z), c = rand3(s, X, Y + 1, Z), d = rand3(s, X + 1, Y + 1, Z);
  const e = rand3(s, X, Y, Z + 1), f = rand3(s, X + 1, Y, Z + 1), g = rand3(s, X, Y + 1, Z + 1), h = rand3(s, X + 1, Y + 1, Z + 1);
  return lerp(lerp(lerp(a, b, fx), lerp(c, d, fx), fy), lerp(lerp(e, f, fx), lerp(g, h, fx), fy), fz);
}
export { LEGACY_WORLDGEN_VERSION, WORLDGEN_VERSION };
export function normalizeWorldgenVersion(v) { return v === 1 ? 1 : v === 2 ? 2 : v === 3 ? 3 : v === 4 ? 4 : v === 5 ? 5 : v === 6 ? 6 : v === 7 ? 7 : v === 8 ? 8 : v === 9 ? 9 : v === 10 ? 10 : v === 11 ? 11 : 12; }


// Minecraft 26.3 WorldgenRandom#setLargeFeatureSeed + LegacyRandomSource.
// This is the 48-bit Java LCG used by the shipped carver classes.
const JAVA_RANDOM_MULTIPLIER = 25214903917n;
const JAVA_RANDOM_ADDEND = 11n;
const JAVA_RANDOM_MASK = (1n << 48n) - 1n;
function createLegacyRandom(seed) {
  let state = (BigInt.asIntN(64, typeof seed === "bigint" ? seed : BigInt(Math.trunc(seed))) ^ JAVA_RANDOM_MULTIPLIER) & JAVA_RANDOM_MASK;
  const nextBits = (bits) => {
    state = (state * JAVA_RANDOM_MULTIPLIER + JAVA_RANDOM_ADDEND) & JAVA_RANDOM_MASK;
    return Number(state >> BigInt(48 - bits));
  };
  const nextInt = (bound) => {
    if (!Number.isInteger(bound) || bound <= 0) throw new RangeError("Java Random.nextInt bound must be positive");
    if ((bound & -bound) === bound) return Math.floor((bound * nextBits(31)) / 2147483648);
    let bits, value;
    do {
      bits = nextBits(31);
      value = bits % bound;
    } while (bits - value + (bound - 1) >= 2147483648);
    return value;
  };
  const nextLong = () => {
    const high = BigInt.asIntN(32, BigInt(nextBits(32)));
    const low = BigInt.asIntN(32, BigInt(nextBits(32)));
    return BigInt.asIntN(64, (high << 32n) + low);
  };
  const nextFloat = () => Math.fround(nextBits(24) / 16777216);
  return { nextInt, nextLong, nextFloat };
}

function createLargeFeatureRandom(worldSeed, chunkX, chunkZ) {
  const seed = BigInt.asIntN(64, typeof worldSeed === "bigint" ? worldSeed : BigInt(Math.trunc(worldSeed)));
  const source = createLegacyRandom(seed);
  const xMultiplier = source.nextLong();
  const zMultiplier = source.nextLong();
  const mixed = BigInt.asIntN(64, (BigInt(chunkX) * xMultiplier) ^ (BigInt(chunkZ) * zMultiplier) ^ seed);
  return createLegacyRandom(mixed);
}

const f32 = Math.fround;
const TWO_PI_F = f32(6.2831855);
const PI_F = f32(3.1415927);
const HALF_PI_F = f32(1.5707964);

// Mth.SIN from Minecraft 26.3 (Mth.<clinit> and Mth.sin/cos bytecode):
// SIN[i] = (float)Math.sin(i / 10430.378350470453D).
const MINECRAFT_263_SIN_TABLE = new Float32Array(65536);
for (let i = 0; i < MINECRAFT_263_SIN_TABLE.length; i++) {
  MINECRAFT_263_SIN_TABLE[i] = f32(Math.sin(i / 10430.378350470453));
}
function sinF(value) {
  return MINECRAFT_263_SIN_TABLE[Math.trunc(value * 10430.378350470453) & 65535];
}
function cosF(value) {
  return MINECRAFT_263_SIN_TABLE[Math.trunc(value * 10430.378350470453 + 16384) & 65535];
}
function uniformFloat(random, min, max) {
  const span = f32(f32(max) - f32(min));
  return f32(f32(min) + f32(random.nextFloat() * span));
}
function uniformIntInclusive(random, min, max) {
  return min + random.nextInt(max - min + 1);
}
function trapezoidFloat(random, min, max, plateau) {
  const difference = f32(f32(max) - f32(min));
  const lowerSpan = f32(f32(difference - f32(plateau)) / 2);
  const upperSpan = f32(difference - lowerSpan);
  return f32(f32(f32(min) + f32(random.nextFloat() * upperSpan)) + f32(random.nextFloat() * lowerSpan));
}
function veryBiasedToBottomInt(random, min, max) {
  return min + random.nextInt(random.nextInt(random.nextInt(max - min + 1) + 1) + 1);
}
function sampleCarverY(random, ySettings, sourceToLocalY = null) {
  const resolve = anchor => anchor.anchor === "above_bottom"
    ? MINECRAFT_263_CARVER_SETTINGS.sourceBottomY + anchor.value
    : anchor.value;
  const minY = resolve(ySettings.min);
  const maxY = resolve(ySettings.max);
  // UniformHeight samples an inclusive integer source-world Y, then Koruva
  // compresses the 384-block 26.3 overworld to its 128-block vertical range.
  const sourceY = minY + random.nextInt(maxY - minY + 1);
  return sourceToLocalY ? Math.floor(sourceToLocalY(sourceY)) : Math.floor((sourceY - MINECRAFT_263_CARVER_SETTINGS.sourceBottomY) / MINECRAFT_263_CARVER_SETTINGS.sourceVerticalScale);
}
function canCarverReach(targetCx, targetCz, x, z, step, steps, radius, chunkSize) {
  const dx = (targetCx * chunkSize + chunkSize / 2) - x;
  const dz = (targetCz * chunkSize + chunkSize / 2) - z;
  const remaining = steps - step;
  const reach = radius + 2 + 16;
  return dx * dx + dz * dz - remaining * remaining <= reach * reach;
}

const choose = (list, roll) => list[Math.min(list.length - 1, Math.floor(roll * list.length))];
const OW_VARIANTS = Object.freeze({
  cold: ["snowy_plains", "snowy_taiga", "ice_spikes", "grove", "snowy_slopes"],
  coldHigh: ["frozen_peaks", "jagged_peaks", "snowy_slopes", "grove"],
  cool: ["taiga", "old_growth_pine_taiga", "old_growth_spruce_taiga", "meadow", "windswept_forest", "windswept_hills"],
  mild: ["plains", "forest", "birch_forest", "old_growth_birch_forest", "dappled_forest", "flower_forest", "cherry_grove", "pale_garden", "dark_forest", "swamp", "sunflower_plains"],
  warmWet: ["jungle", "bamboo_jungle", "sparse_jungle", "mangrove_swamp", "mushroom_fields"],
  warmDry: ["desert", "badlands", "wooded_badlands", "eroded_badlands", "savanna", "savanna_plateau", "windswept_savanna"],
});

export function createWorldgen({ blocks: B, blockIds = {}, chunkSize: S, chunkVolume: V, seaLevel: SEA, worldHeight: H }) {
  const idx = (x, y, z) => (y * S + z) * S + x;
  const block = (name, fallback) => Number.isInteger(blockIds[`minecraft:${name}`]) ? blockIds[`minecraft:${name}`] : fallback;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Version 12 maps the complete 26.3 source range onto Koruva's 128-block
  // world while anchoring vanilla sea level 63 to Koruva's SEA_LEVEL (22).
  // Older saved worldgen versions retain their historical 3*y-64 mapping.
  const sourceYFromLocalV12 = y => y <= SEA
    ? -64 + (y / Math.max(1, SEA)) * 127
    : 63 + ((y - SEA) / Math.max(1, H - 1 - SEA)) * 256;
  const localYFromSourceV12 = y => y <= 63
    ? ((y + 64) / 127) * SEA
    : SEA + ((y - 63) / 256) * (H - 1 - SEA);
  const localBlocksPerSourceYV12 = y => y < SEA ? SEA / 127 : (H - 1 - SEA) / 256;
  let aquiferSeed = null, aquiferRuntime = null, aquiferVersion = null;
  function aquiferFor(seed, version = WORLDGEN_VERSION) {
    const mapped = version >= 12;
    if (aquiferSeed !== seed || !aquiferRuntime || aquiferVersion !== mapped) {
      aquiferRuntime = createMinecraft263Aquifer({
        seed, seaLevel: SEA, heightAt,
        ...(mapped ? { localToSourceY: sourceYFromLocalV12, sourceToLocalY: localYFromSourceV12 } : {}),
      });
      aquiferSeed = seed;
      aquiferVersion = mapped;
    }
    return aquiferRuntime;
  }
  const aquiferBlockId = substance => substance === "water"
    ? block("water", B.WATER)
    : substance === "lava" ? block("lava", B.LAVA) : B.AIR;
  // One bounded noise set per active world seed. New cave noise is expensive to
  // initialise, but deterministic and independent of chunk request order.
  let caveNoiseSeed = null;
  let caveNoiseSet = null;
  let caveClimateCacheSeed = null;
  let caveClimateCache = new Map();
  function caveNoisesFor(seed) {
    if (caveNoiseSeed !== seed || !caveNoiseSet) {
      caveNoiseSet = createMinecraft263CaveNoises(seed);
      caveNoiseSeed = seed;
      caveClimateCacheSeed = seed;
      caveClimateCache.clear();
    }
    return caveNoiseSet;
  }
  function caveClimateFor(seed, x, z) {
    const noises = caveNoisesFor(seed);
    if (caveClimateCacheSeed !== seed) {
      caveClimateCacheSeed = seed;
      caveClimateCache.clear();
    }
    const key = `${x},${z}`;
    const cached = caveClimateCache.get(key);
    if (cached) return cached;
    const value = noises.sampleClimate(x, z);
    if (caveClimateCache.size >= 8192) caveClimateCache.clear();
    caveClimateCache.set(key, value);
    return value;
  }

  function heightAt(seed, x, z) {
    const cont = Math.min(1, Math.max(0, (fbm(seed, x / 160, z / 160, 3) - .5) * 1.9 + .5));
    const hills = fbm(seed + 101, x / 44, z / 44, 4);
    let h = 12 + cont * 15 + hills * 11;
    const mountain = Math.max(0, cont - .6) / .4; h += mountain * mountain * 24;
    return Math.max(3, Math.min(H - 8, Math.floor(h)));
  }

  function biomeAt(seed, x, z, version = WORLDGEN_VERSION) {
    const normalized = normalizeWorldgenVersion(version);
    if (normalized === 1) return "legacy";
    if (normalized === 2) {
      const t = fbm(seed + 201, x / 180, z / 180, 3), m = fbm(seed + 401, x / 160, z / 160, 3);
      if (t < .43) return "snowy"; if (t > .57 && m < .48) return "desert";
      if (t < .49 && m > .52) return "taiga"; if (m > .56) return "forest"; return "plains";
    }
    const temp = fbm(seed + 201, x / 180, z / 180, 3);
    const moisture = fbm(seed + 401, x / 160, z / 160, 3);
    const continents = fbm(seed, x / 160, z / 160, 3);
    const ridge = fbm(seed + 811, x / 94, z / 94, 3);
    const height = heightAt(seed, x, z);
    const patch = rand2(seed + 9001, Math.floor(x / 64), Math.floor(z / 64));
    const detail = rand2(seed + 9007, Math.floor(x / 28), Math.floor(z / 28));

    if (continents < .20) {
      if (temp < .22) return moisture < .55 ? "deep_frozen_ocean" : "frozen_ocean";
      if (temp < .40) return moisture < .5 ? "deep_cold_ocean" : "cold_ocean";
      if (temp < .63) return moisture < .52 ? "deep_ocean" : "ocean";
      if (temp < .82) return moisture < .52 ? "deep_lukewarm_ocean" : "lukewarm_ocean";
      return moisture < .5 ? "deep_lukewarm_ocean" : "warm_ocean";
    }
    if (continents < .30) {
      if (temp < .25) return detail < .35 ? "snowy_beach" : "stony_shore";
      if (temp > .72) return detail < .4 ? "stony_shore" : "beach";
      return detail < .2 ? "river" : "beach";
    }
    if (continents < .37 && ridge < .35) return temp < .3 ? "frozen_river" : "river";
    if (continents < .40 && patch < .10) return "mushroom_fields";

    if (height > 43) {
      if (temp < .25) return choose(OW_VARIANTS.coldHigh, patch);
      if (temp < .45) return choose(["stony_peaks", "windswept_gravelly_hills", "windswept_hills", "meadow"], patch);
      return choose(["windswept_savanna", "savanna_plateau", "badlands"], patch);
    }
    if (temp < .22) return choose(OW_VARIANTS.cold, patch);
    if (temp < .42) {
      if (moisture > .68 && patch < .28) return "grove";
      return choose(OW_VARIANTS.cool, patch);
    }
    if (temp < .68) {
      if (moisture > .74 && detail < .30) return "swamp";
      if (moisture > .78 && patch < .24) return "mangrove_swamp";
      if (moisture > .72 && patch < .48) return choose(OW_VARIANTS.warmWet, detail);
      return choose(OW_VARIANTS.mild, patch);
    }
    if (moisture > .68 && patch < .32) return choose(OW_VARIANTS.warmWet, detail);
    return choose(OW_VARIANTS.warmDry, patch);
  }

  function treeAt(seed, x, z, h, version = WORLDGEN_VERSION) {
    if (h <= SEA + 1 || h >= H - 12) return 0;
    const r = rand2(seed + 999, x, z);
    const normalized = normalizeWorldgenVersion(version);
    if (normalized === 1) return r < .012 ? 4 + (hash2(seed + 7, x, z) % 3) : 0;
    if (normalized === 2) {
      const oldBiome = biomeAt(seed, x, z, 2), chance = oldBiome === "forest" ? .032 : oldBiome === "taiga" ? .018 : oldBiome === "plains" ? .004 : oldBiome === "snowy" ? .003 : 0;
      return r < chance ? 4 + (hash2(seed + 7, x, z) % 3) : 0;
    }
    const biome = biomeAt(seed, x, z, version);
    const p = ["forest", "birch_forest", "old_growth_birch_forest", "dappled_forest", "flower_forest", "dark_forest", "pale_garden", "cherry_grove"].includes(biome) ? .030
      : ["taiga", "old_growth_pine_taiga", "old_growth_spruce_taiga", "windswept_forest"].includes(biome) ? .022
        : ["plains", "meadow", "savanna", "savanna_plateau"].includes(biome) ? .004 : 0;
    return r < p ? 4 + (hash2(seed + 7, x, z) % 3) : 0;
  }

  function caveBiomeAt(seed, x, y, z) {
    const a = fbm(seed + 13001, x / 90, z / 90, 3), b = noise3(seed + 13007, x / 25, y / 16, z / 25);
    if (y < 14 && a > .68 && b > .48) return "deep_dark";
    if (b < .28) return "lush_caves";
    if (b > .74) return "dripstone_caves";
    if (y < 10 && a < .3) return "sulfur_caves";
    return "cave";
  }

  function put(d, ox, oz, x, y, z, id, force = false) {
    const lx = x - ox, lz = z - oz;
    if (lx < 0 || lx >= S || lz < 0 || lz >= S || y < 1 || y >= H || !Number.isInteger(id)) return;
    const i = idx(lx, y, lz); if (force || d[i] === B.AIR) d[i] = id;
  }
  function veins(d, ox, oz, seed, id, salt, chance, maxY) {
    const cell = 8, pad = 15, minX = Math.floor((ox - pad) / cell), maxX = Math.floor((ox + S - 1 + pad) / cell);
    const minZ = Math.floor((oz - pad) / cell), maxZ = Math.floor((oz + S - 1 + pad) / cell);
    for (let gy = 0; gy <= Math.floor((maxY + pad) / cell); gy++) for (let gz = minZ; gz <= maxZ; gz++) for (let gx = minX; gx <= maxX; gx++) {
      if (rand3(seed + salt, gx, gy, gz) >= chance) continue;
      const cx = gx * cell + Math.floor(rand3(seed + salt + 1, gx, gy, gz) * cell), cy = gy * cell + Math.floor(rand3(seed + salt + 2, gx, gy, gz) * cell), cz = gz * cell + Math.floor(rand3(seed + salt + 3, gx, gy, gz) * cell);
      if (cy < 2 || cy > maxY) continue;
      const angle = rand3(seed + salt + 4, gx, gy, gz) * Math.PI * 2, slope = (rand3(seed + salt + 5, gx, gy, gz) - .5) * .55, norm = Math.sqrt(1 + slope * slope);
      const dxv = Math.cos(angle) / norm, dzv = Math.sin(angle) / norm, dyv = slope / norm, len = 3 + Math.floor(rand3(seed + salt + 6, gx, gy, gz) * 4);
      for (let q = 0; q <= len; q++) {
        const vx = Math.round(cx + dxv * q), vy = Math.round(cy + dyv * q), vz = Math.round(cz + dzv * q);
        for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (dx * dx + dy * dy + dz * dz > 1.5) continue;
          const x = vx + dx, y = vy + dy, z = vz + dz, lx = x - ox, lz = z - oz;
          if (y < 2 || y > maxY || lx < 0 || lx >= S || lz < 0 || lz >= S) continue;
          const i = idx(lx, y, lz); if (d[i] === B.STONE) d[i] = id;
        }
      }
    }
  }
  function cave(seed, x, y, z) {
    return y >= 4 && Math.abs(noise3(seed + 7001, x / 21, y / 13, z / 21) - .5) < .055
      && Math.abs(noise3(seed + 9059, x / 9, y / 7, z / 9) - .5) < .19;
  }

  // 26.3-inspired cave climate fields adapted to Koruva's 128-block world.
  function caveBiomeAtV4(seed, x, y, z) {
    const region = noise3(seed + 13007, x / 62, y / 34, z / 62);
    const lush = noise3(seed + 13011, x / 36, y / 23, z / 36);
    const drip = noise3(seed + 13017, x / 46, y / 22, z / 46);
    const deep = noise3(seed + 13021, x / 48, y / 24, z / 48);
    const sulfur = noise3(seed + 13027, x / 30, y / 16, z / 30);
    if (y <= Math.max(9, H * 0.21) && deep > 0.62 && region > 0.42) return "deep_dark";
    if (y <= Math.max(8, H * 0.19) && sulfur > 0.76 && region < 0.62) return "sulfur_caves";
    if (lush < 0.29 && region > 0.24) return "lush_caves";
    if (drip > 0.71) return "dripstone_caves";
    return "cave";
  }

  // Parameter ranges copied from OverworldBiomeBuilder.addUndergroundBiomes()
  // in the supplied Minecraft 26.3 client. The source climate sampler uses
  // temperature, vegetation(humidity), continentalness, erosion, depth and
  // weirdness(ridges); Koruva keeps its own terrain/shift fields.
  const CAVE_BIOME_PARAMETER_POINTS_263 = Object.freeze([
    { name: "dripstone_caves", ranges: [[-1,1],[-1,1],[0.8,1],[-1,1],[0.2,0.9],[-1,1],[0,0]] },
    { name: "lush_caves", ranges: [[-1,1],[0.7,1],[-1,1],[-1,1],[0.2,0.9],[-1,1],[0,0]] },
    { name: "sulfur_caves", ranges: [[-1,1],[-1,1],[-0.19,0.55],[0.45,1],[0.2,0.9],[-1.1,-0.85],[0,0]] },
    { name: "deep_dark", ranges: [[-1,1],[-1,1],[-1,1],[-1,-0.375],[1.1,1.1],[-1,1],[0,0]] },
  ]);
  // In Minecraft 26.3 dripstone caves use humidity [0.8, 1.0] (axis 1),
  // not continentalness (axis 2). Keep the v10 point table above unchanged
  // for saved worlds; only new v11 worlds use this corrected point.
  const CAVE_BIOME_PARAMETER_POINTS_263_V11 = Object.freeze(
    CAVE_BIOME_PARAMETER_POINTS_263.map(point => point.name === "dripstone_caves"
      ? { ...point, ranges: [[-1,1],[0.8,1],[-1,1],[-1,1],[0.2,0.9],[-1,1],[0,0]] }
      : point)
  );
  const climateRangeDistance = (value, range) => value < range[0] ? range[0] - value : value > range[1] ? value - range[1] : 0;
  function caveBiomeAtV8(seed, x, y, z) {
    const climate = caveClimateFor(seed, x, z);
    // Overworld depth gradient: source min_y=-64 / height=384, compressed
    // vertically to Koruva's 128-block range. Blend offset is zero in new worlds.
    const sourceY = -64 + y * 3;
    const depth = 1.5 - (sourceY + 64) / 128;
    const values = [
      climate.temperature, climate.humidity, climate.continentalness,
      climate.erosion, depth, climate.weirdness, 0,
    ];
    // Surface biome parameter points use depth=0. The cave points only win
    // when their climate distance is closer than that surface-depth baseline.
    let bestName = "cave", bestDistance = depth * depth;
    for (const point of CAVE_BIOME_PARAMETER_POINTS_263) {
      let distance = 0;
      for (let axis = 0; axis < values.length; axis++) {
        const delta = climateRangeDistance(values[axis], point.ranges[axis]);
        distance += delta * delta;
      }
      if (distance < bestDistance) {
        bestDistance = distance;
        bestName = point.name;
      }
    }
    return bestName;
  }

  // v9 approximated the nearest surface biome with depth². That is not the
  // MultiNoiseBiomeSource comparison used by 26.3: it made the isolated
  // deep-dark depth point win across broad vertical bands. v10 is conservative:
  // a special underground biome is eligible only while every climate axis is
  // inside the exact parameter range copied from OverworldBiomeBuilder.
  function caveBiomeAtV10(seed, x, y, z) {
    const climate = caveClimateFor(seed, x, z);
    const sourceY = MINECRAFT_263_WORLD_BOUNDS.minY + y * MINECRAFT_263_WORLD_BOUNDS.verticalScale;
    const depth = 1.5 - (sourceY - MINECRAFT_263_WORLD_BOUNDS.minY) / 128;
    const values = [
      climate.temperature, climate.humidity, climate.continentalness,
      climate.erosion, depth, climate.foldedWeirdness, 0,
    ];
    // Koruva compresses 384 source blocks into 128 local blocks. A point-range
    // on depth therefore needs only half a mapped source block of tolerance.
    // This keeps the 1.1 deep-dark point to its intended narrow depth layer.
    const depthQuantizationTolerance =
      MINECRAFT_263_WORLD_BOUNDS.verticalScale / (2 * 128) + 1e-6;
    for (const point of CAVE_BIOME_PARAMETER_POINTS_263) {
      const matches = point.ranges.every((range, axis) => {
        const value = values[axis];
        if (point.name === "deep_dark" && axis === 4) {
          return Math.abs(value - range[0]) <= depthQuantizationTolerance;
        }
        return value >= range[0] && value <= range[1];
      });
      if (matches) return point.name;
    }
    return "cave";
  }

  // v11 follows the 26.3 underground parameter points, including the
  // corrected dripstone humidity axis. As in v10, the deep-dark depth point
  // uses only the vertical quantization tolerance introduced by the 3:1 Y map.
  function caveBiomeAtV12(seed, x, y, z) {
    const climate = caveClimateFor(seed, x, z);
    const sourceY = sourceYFromLocalV12(y);
    const depth = 1.5 - (sourceY - MINECRAFT_263_WORLD_BOUNDS.minY) / 128;
    const values = [
      climate.temperature, climate.humidity, climate.continentalness,
      climate.erosion, depth, climate.foldedWeirdness, 0,
    ];
    const depthQuantizationTolerance =
      Math.max(SEA / 127, (H - 1 - SEA) / 256) / (2 * 128) + 1e-6;
    for (const point of CAVE_BIOME_PARAMETER_POINTS_263_V11) {
      const matches = point.ranges.every((range, axis) => {
        const value = values[axis];
        if (point.name === "deep_dark" && axis === 4) {
          return Math.abs(value - range[0]) <= depthQuantizationTolerance;
        }
        return value >= range[0] && value <= range[1];
      });
      if (matches) return point.name;
    }
    return "cave";
  }

  function caveBiomeAtV11(seed, x, y, z) {
    const climate = caveClimateFor(seed, x, z);
    const sourceY = MINECRAFT_263_WORLD_BOUNDS.minY + y * MINECRAFT_263_WORLD_BOUNDS.verticalScale;
    const depth = 1.5 - (sourceY - MINECRAFT_263_WORLD_BOUNDS.minY) / 128;
    const values = [
      climate.temperature, climate.humidity, climate.continentalness,
      climate.erosion, depth, climate.foldedWeirdness, 0,
    ];
    const depthQuantizationTolerance =
      MINECRAFT_263_WORLD_BOUNDS.verticalScale / (2 * 128) + 1e-6;
    for (const point of CAVE_BIOME_PARAMETER_POINTS_263_V11) {
      const matches = point.ranges.every((range, axis) => {
        const value = values[axis];
        if (point.name === "deep_dark" && axis === 4) {
          return Math.abs(value - range[0]) <= depthQuantizationTolerance;
        }
        return value >= range[0] && value <= range[1];
      });
      if (matches) return point.name;
    }
    return "cave";
  }

  const caveBiomeKind = name => name === "lush_caves" ? 1
    : name === "dripstone_caves" ? 2
      : name === "deep_dark" ? 3
        : name === "sulfur_caves" ? 4 : 5;

  function caveV4(seed, x, y, z, surfaceY = heightAt(seed, x, z)) {
    if (y < 3 || y > surfaceY - 4 || y >= H - 3) return false;
    const warp = (noise3(seed + 7003, x / 38, y / 24, z / 38) - 0.5) * 9;
    const wx = x + warp;
    const spaghettiA = Math.abs(noise3(seed + 7001, wx / 31, y / 17, z / 31) - 0.5);
    const spaghettiB = Math.abs(noise3(seed + 9059, wx / 12, y / 9, z / 12) - 0.5);
    const noodleA = Math.abs(noise3(seed + 9067, x / 10, y / 7, z / 10) - 0.5);
    const noodleB = Math.abs(noise3(seed + 9071, x / 24, y / 15, z / 24) - 0.5);
    const cheeseWide = noise3(seed + 7111, x / 54, y / 29, z / 54);
    const cheeseFine = noise3(seed + 7117, x / 27, y / 16, z / 27);
    const cavernWide = noise3(seed + 7121, x / 43, y / 22, z / 43);
    const cavernFine = noise3(seed + 7127, x / 19, y / 12, z / 19);
    const spaghetti = spaghettiA < 0.064 && spaghettiB < 0.19;
    const noodle = noodleA < 0.034 && noodleB < 0.21;
    const cheese = cheeseWide > 0.765 && cheeseFine > 0.43;
    const cavern = cavernWide > 0.80 && cavernFine > 0.39;
    return spaghetti || noodle || cheese || cavern;
  }

  // v6 cave shaping. The tunnel/chamber noise fields are the same family as v4,
  // but two corrections make the underground read like real cave terrain:
  //  1. a minimum rock roof of 6 blocks is enforced per column (the v4 test only
  //     needed 4, which produced paper-thin ceilings right under the surface),
  //  2. chamber thresholds are tightened a little so carved volume stays a
  //     believable fraction of the rock instead of honeycombing whole chunks.
  // Both tests depend only on column height and world position, so chunk load
  // order cannot change the result.
  function caveV6(seed, x, y, z, surfaceY = heightAt(seed, x, z)) {
    if (y < 3 || y >= H - 3) return false;
    if (surfaceY - y < 6) return false;
    const warp = (noise3(seed + 7003, x / 38, y / 24, z / 38) - 0.5) * 9;
    const wx = x + warp;
    const spaghettiA = Math.abs(noise3(seed + 7001, wx / 31, y / 17, z / 31) - 0.5);
    const spaghettiB = Math.abs(noise3(seed + 9059, wx / 12, y / 9, z / 12) - 0.5);
    const noodleA = Math.abs(noise3(seed + 9067, x / 10, y / 7, z / 10) - 0.5);
    const noodleB = Math.abs(noise3(seed + 9071, x / 24, y / 15, z / 24) - 0.5);
    const cheeseWide = noise3(seed + 7111, x / 54, y / 29, z / 54);
    const cheeseFine = noise3(seed + 7117, x / 27, y / 16, z / 27);
    const cavernWide = noise3(seed + 7121, x / 43, y / 22, z / 43);
    const cavernFine = noise3(seed + 7127, x / 19, y / 12, z / 19);
    const spaghetti = spaghettiA < 0.056 && spaghettiB < 0.175;
    const noodle = noodleA < 0.030 && noodleB < 0.195;
    const cheese = cheeseWide > 0.790 && cheeseFine > 0.455;
    const cavern = cavernWide > 0.822 && cavernFine > 0.412;
    return spaghetti || noodle || cheese || cavern;
  }

  /** Exact CaveWorldCarver/WorldCarver shape traversal, adapted to Koruva's 16×16×128 chunk buffer. */
  function carveCarverEllipsoid(data, caveKinds, rockIds, seed, targetCx, targetCz, ox, oz,
    centerX, centerY, centerZ, horizontalRadius, verticalRadius, skipChecker,
    caveBiomeFn = caveBiomeAtV4, fluidFor = null) {
    if (!(horizontalRadius > 0) || !(verticalRadius > 0)) return;
    const targetMiddleX = targetCx * S + Math.floor(S / 2);
    const targetMiddleZ = targetCz * S + Math.floor(S / 2);
    const padding = 16 + 2 * horizontalRadius;
    if (Math.abs(centerX - targetMiddleX) > padding || Math.abs(centerZ - targetMiddleZ) > padding) return;

    const minLocalX = Math.max(Math.floor(centerX - horizontalRadius) - ox - 1, 0);
    const maxLocalX = Math.min(Math.floor(centerX + horizontalRadius) - ox, S - 1);
    const minLocalZ = Math.max(Math.floor(centerZ - horizontalRadius) - oz - 1, 0);
    const maxLocalZ = Math.min(Math.floor(centerZ + horizontalRadius) - oz, S - 1);
    // NoiseBasedChunkGenerator#createCarvingMask keeps the top seven
    // blocks and the bottom block outside the carver mask.
    const minY = Math.max(Math.floor(centerY - verticalRadius) - 1, 1);
    const maxY = Math.min(Math.floor(centerY + verticalRadius) + 1, H - 8);

    for (let lx = minLocalX; lx <= maxLocalX; lx++) {
      const worldX = ox + lx;
      const normalizedX = (worldX + 0.5 - centerX) / horizontalRadius;
      for (let lz = minLocalZ; lz <= maxLocalZ; lz++) {
        const worldZ = oz + lz;
        const normalizedZ = (worldZ + 0.5 - centerZ) / horizontalRadius;
        if (normalizedX * normalizedX + normalizedZ * normalizedZ >= 1) continue;
        for (let y = maxY; y > minY; y--) {
          const normalizedY = (y - 0.5 - centerY) / verticalRadius;
          if (skipChecker(normalizedX, normalizedY, normalizedZ, y)) continue;
          const index = idx(lx, y, lz);
          if (!rockIds.has(data[index])) continue;
          const substance = fluidFor ? fluidFor(worldX, y, worldZ) : caveFluidV4(seed, worldX, y, worldZ, block("water", B.WATER), block("lava", B.LAVA));
          if (substance === null) continue;
          caveKinds[index] = caveBiomeKind(caveBiomeFn(seed, worldX, y, worldZ));
          data[index] = typeof substance === "string" ? aquiferBlockId(substance) : substance;
        }
      }
    }
  }

  function createCaveTunnelV7(data, caveKinds, rockIds, worldSeed, tunnelSeed, targetCx, targetCz, ox, oz,
    x, y, z, horizontalMultiplier, verticalMultiplier, thickness, yaw, pitch,
    startStep, steps, startVerticalMultiplier, skipChecker, caveBiomeFn = caveBiomeAtV4, fluidFor = null, localScaleAt = null) {
    const random = createLegacyRandom(tunnelSeed);
    const maxStep = random.nextInt(Math.floor(steps / 2)) + Math.floor(steps / 4);
    const carveWide = random.nextInt(6) === 0;
    let yawDelta = 0, pitchDelta = 0;

    for (let step = startStep; step < steps; step++) {
      const progress = f32(f32(f32(PI_F * step) / steps));
      const sinus = sinF(progress);
      const horizontalRadius = 1.5 + f32(sinus * thickness);
      const verticalRadius = horizontalRadius * startVerticalMultiplier * verticalMultiplier * (localScaleAt ? localScaleAt(y) : 1);
      const yScale = localScaleAt ? localScaleAt(y) : 1;
      const cosPitch = cosF(pitch);

      x += f32(cosF(yaw) * cosPitch);
      y += f32(sinF(pitch) * yScale);
      z += f32(sinF(yaw) * cosPitch);

      pitch = f32(pitch * (carveWide ? 0.92 : 0.7));
      pitch = f32(pitch + f32(pitchDelta * 0.1));
      yaw = f32(yaw + f32(yawDelta * 0.1));
      yawDelta = f32(yawDelta * 0.9);
      pitchDelta = f32(pitchDelta * 0.75);
      yawDelta = f32(yawDelta + f32(f32(f32(random.nextFloat() - random.nextFloat()) * random.nextFloat()) * 2));
      pitchDelta = f32(pitchDelta + f32(f32(f32(random.nextFloat() - random.nextFloat()) * random.nextFloat()) * 4));

      if (step === maxStep && thickness > 1) {
        const firstSeed = random.nextLong();
        const firstThickness = f32(f32(random.nextFloat() * 0.5) + 0.5);
        createCaveTunnelV7(data, caveKinds, rockIds, worldSeed, firstSeed, targetCx, targetCz, ox, oz,
          x, y, z, horizontalMultiplier, verticalMultiplier, firstThickness,
          f32(yaw - HALF_PI_F), f32(pitch / 3), step, steps, 1.0, skipChecker, caveBiomeFn, fluidFor, localScaleAt);

        const secondSeed = random.nextLong();
        const secondThickness = f32(f32(random.nextFloat() * 0.5) + 0.5);
        createCaveTunnelV7(data, caveKinds, rockIds, worldSeed, secondSeed, targetCx, targetCz, ox, oz,
          x, y, z, horizontalMultiplier, verticalMultiplier, secondThickness,
          f32(yaw + HALF_PI_F), f32(pitch / 3), step, steps, 1.0, skipChecker, caveBiomeFn, fluidFor, localScaleAt);
        return;
      }

      if (random.nextInt(4) === 0) continue;
      if (!canCarverReach(targetCx, targetCz, x, z, step, steps, thickness, S)) return;
      carveCarverEllipsoid(data, caveKinds, rockIds, worldSeed, targetCx, targetCz, ox, oz,
        x, y, z, horizontalRadius * horizontalMultiplier, verticalRadius, skipChecker, caveBiomeFn, fluidFor);
    }
  }

  function carveCaveCarverV7(data, caveKinds, rockIds, seed, targetCx, targetCz, sourceCx, sourceCz,
    ox, oz, random, config, caveBiomeFn = caveBiomeAtV4, fluidFor = null, sourceToLocalY = null, localScaleAt = null) {
    const maxDistance = (4 * 2 - 1) * 16; // WorldCarver#getRange() == 4 in client 26.3.
    const count = veryBiasedToBottomInt(random, config.count.min, config.count.max);
    for (let attempt = 0; attempt < count; attempt++) {
      const x = sourceCx * S + random.nextInt(16);
      const y = sampleCarverY(random, config.y, sourceToLocalY);
      const z = sourceCz * S + random.nextInt(16);
      const horizontalMultiplier = uniformFloat(random, config.horizontalRadius.min, config.horizontalRadius.max);
      const verticalMultiplier = uniformFloat(random, config.verticalRadius.min, config.verticalRadius.max);
      const startVerticalMultiplier = 1.0;
      const floorLevel = uniformFloat(random, config.floorLevel.min, config.floorLevel.max);
      const skipChecker = (nx, ny, nz) => ny <= floorLevel || nx * nx + ny * ny + nz * nz >= 1;

      let branchCount = 1;
      if (random.nextInt(4) === 0) {
        const roomVerticalMultiplier = uniformFloat(random, config.roomVerticalRadius.min, config.roomVerticalRadius.max);
        const roomRadius = f32(1 + f32(random.nextFloat() * 6));
        const roomHorizontalRadius = 1.5 + sinF(f32(1.5707963705062866)) * roomRadius;
        carveCarverEllipsoid(data, caveKinds, rockIds, seed, targetCx, targetCz, ox, oz,
          x, y + 1, z, roomHorizontalRadius, roomHorizontalRadius * roomVerticalMultiplier * (localScaleAt ? localScaleAt(y + 1) : 1), skipChecker, caveBiomeFn, fluidFor);
        branchCount += 1 + random.nextInt(4);
      }

      for (let branch = 0; branch < branchCount; branch++) {
        const yaw = f32(random.nextFloat() * TWO_PI_F);
        const pitch = f32(f32(random.nextFloat() - 0.5) / 4);
        let thickness = trapezoidFloat(random, config.thickness.min, config.thickness.max, config.thickness.plateau);
        if (config.weirdThicknessBias && random.nextInt(10) === 0) {
          thickness = f32(thickness * f32(1 + f32(f32(random.nextFloat() * random.nextFloat()) * 3)));
        }
        const steps = maxDistance - random.nextInt(Math.floor(maxDistance / 4));
        const tunnelSeed = random.nextLong();
        createCaveTunnelV7(data, caveKinds, rockIds, seed, tunnelSeed, targetCx, targetCz, ox, oz,
          x, y, z, horizontalMultiplier, verticalMultiplier, thickness,
          yaw, pitch, 0, steps, startVerticalMultiplier, skipChecker, caveBiomeFn, fluidFor, localScaleAt);
      }
    }
  }

  function carveCanyonV7(data, caveKinds, rockIds, seed, targetCx, targetCz, sourceCx, sourceCz, ox, oz, random, caveBiomeFn = caveBiomeAtV4, fluidFor = null, sourceToLocalY = null, localScaleAt = null) {
    const maxDistance = (4 * 2 - 1) * 16;
    const x = sourceCx * S + random.nextInt(16);
    const y = sampleCarverY(random, MINECRAFT_263_CARVER_SETTINGS.canyon.y, sourceToLocalY);
    const z = sourceCz * S + random.nextInt(16);
    const yaw = f32(random.nextFloat() * TWO_PI_F);
    const pitch = uniformFloat(random, -0.125, 0.125);
    const yScale = 3.0;
    const thickness = trapezoidFloat(random, 0.0, 6.0, 2.0);
    const steps = Math.trunc(maxDistance * uniformFloat(random, 0.75, 1.0));
    const tunnelSeed = random.nextLong();
    createCanyonTunnelV7(data, caveKinds, rockIds, seed, tunnelSeed, targetCx, targetCz, ox, oz,
      x, y, z, thickness, yaw, pitch, 0, steps, yScale, caveBiomeFn, fluidFor, localScaleAt);
  }

  function createCanyonTunnelV7(data, caveKinds, rockIds, worldSeed, tunnelSeed, targetCx, targetCz, ox, oz,
    x, y, z, thickness, yaw, pitch, startStep, steps, yScale, caveBiomeFn = caveBiomeAtV4, fluidFor = null, localScaleAt = null) {
    const random = createLegacyRandom(tunnelSeed);
    const widthFactors = new Float32Array(H);
    let width = 1.0;
    for (let level = 0; level < H; level++) {
      if (level === 0 || random.nextInt(3) === 0) {
        width = f32(1 + f32(random.nextFloat() * random.nextFloat()));
      }
      widthFactors[level] = f32(width * width);
    }

    let yawDelta = 0, pitchDelta = 0;
    for (let step = startStep; step < steps; step++) {
      const progress = f32(f32(f32(PI_F * step) / steps));
      const rawRadius = 1.5 + f32(sinF(progress) * thickness);
      const verticalBase = rawRadius * yScale;
      const horizontalRadius = rawRadius * uniformFloat(random, 0.75, 1.0);
      const verticalCurve = f32(1 - f32(Math.abs(f32(0.5 - f32(step / steps))) * 2));
      const verticalDefault = f32(1 + f32(0 * verticalCurve));
      const localYScale = localScaleAt ? localScaleAt(y) : 1;
      const verticalRadius = verticalBase * verticalDefault * uniformFloat(random, 0.75, 1.0) * localYScale;
      const cosPitch = cosF(pitch);

      x += f32(cosF(yaw) * cosPitch);
      y += f32(sinF(pitch) * localYScale);
      z += f32(sinF(yaw) * cosPitch);

      pitch = f32(pitch * 0.7);
      pitch = f32(pitch + f32(pitchDelta * 0.05));
      yaw = f32(yaw + f32(yawDelta * 0.05));
      yawDelta = f32(yawDelta * 0.8);
      pitchDelta = f32(pitchDelta * 0.5);
      yawDelta = f32(yawDelta + f32(f32(f32(random.nextFloat() - random.nextFloat()) * random.nextFloat()) * 2));
      pitchDelta = f32(pitchDelta + f32(f32(f32(random.nextFloat() - random.nextFloat()) * random.nextFloat()) * 4));

      if (random.nextInt(4) === 0) continue;
      if (!canCarverReach(targetCx, targetCz, x, z, step, steps, thickness, S)) return;
      const skipChecker = (nx, ny, nz, blockY) => {
        const level = blockY - 1;
        const widthFactor = widthFactors[level] ?? 1;
        return nx * nx + nz * nz * widthFactor + ny * ny / 6 >= 1;
      };
      carveCarverEllipsoid(data, caveKinds, rockIds, worldSeed, targetCx, targetCz, ox, oz,
        x, y, z, horizontalRadius, verticalRadius, skipChecker, caveBiomeFn, fluidFor);
    }
  }

  function carveMinecraft263CavesV7(data, caveKinds, rockIds, seed, targetCx, targetCz, ox, oz, caveBiomeFn = caveBiomeAtV4, fluidFor = null, mapping = null) {
    // NoiseBasedChunkGenerator#generateCarvers scans source chunks in [-8, +8],
    // then seeds each ordered biome carver with worldSeed + carverIndex.
    const range = MINECRAFT_263_CARVER_SETTINGS.sourceChunkRadius;
    for (let sourceCx = targetCx - range; sourceCx <= targetCx + range; sourceCx++) {
      for (let sourceCz = targetCz - range; sourceCz <= targetCz + range; sourceCz++) {
        const caveRandom = createLargeFeatureRandom(seed + 0, sourceCx, sourceCz);
        if (caveRandom.nextFloat() <= MINECRAFT_263_CARVER_SETTINGS.cave.probability) {
          carveCaveCarverV7(data, caveKinds, rockIds, seed, targetCx, targetCz, sourceCx, sourceCz,
            ox, oz, caveRandom, MINECRAFT_263_CARVER_SETTINGS.cave, caveBiomeFn, fluidFor, mapping?.sourceToLocalY ?? null, mapping?.localScaleAt ?? null);
        }

        const extraRandom = createLargeFeatureRandom(seed + 1, sourceCx, sourceCz);
        if (extraRandom.nextFloat() <= MINECRAFT_263_CARVER_SETTINGS.caveExtraUnderground.probability) {
          carveCaveCarverV7(data, caveKinds, rockIds, seed, targetCx, targetCz, sourceCx, sourceCz,
            ox, oz, extraRandom, MINECRAFT_263_CARVER_SETTINGS.caveExtraUnderground, caveBiomeFn, fluidFor, mapping?.sourceToLocalY ?? null, mapping?.localScaleAt ?? null);
        }

        const canyonRandom = createLargeFeatureRandom(seed + 2, sourceCx, sourceCz);
        if (canyonRandom.nextFloat() <= MINECRAFT_263_CARVER_SETTINGS.canyon.probability) {
          carveCanyonV7(data, caveKinds, rockIds, seed, targetCx, targetCz, sourceCx, sourceCz, ox, oz, canyonRandom, caveBiomeFn, fluidFor, mapping?.sourceToLocalY ?? null, mapping?.localScaleAt ?? null);
        }
      }
    }
  }

  /**
   * Minecraft 26.3 overworld/final_density cave subgraph.
   *
   * The 26.3 NoiseSettings are 384 blocks tall with 8-block density cells.
   * Koruva keeps its 128-block world, so source Y is mapped by y26.3=3*y-64.
   * X/Z and horizontal cell size remain vanilla scale. Its existing terrain
   * height field is adapted to a signed-distance sloped_cheese input; all cave
   * noises, density-function ordering, thresholds and interpolation cells
   * below come from the supplied 26.3 data/bytecode.
   */
  function carveMinecraft263DensityCavesV8(data, caveKinds, rockIds, seed, cx, cz, ox, oz, surfaceHeights, aquifer, caveBiomeSelector = caveBiomeAtV8, mapping = null) {
    const noises = caveNoisesFor(seed);
    const gridX = S / 4 + 1, gridZ = S / 4 + 1;
    const gridY = 384 / 8 + 1;
    const gridSize = gridX * gridZ * gridY;
    const main = new Float32Array(gridSize);
    const entrance = new Float32Array(gridSize);
    const noodle = new Float32Array(gridSize);
    const noodleThickness = new Float32Array(gridSize);
    const noodleRidgeA = new Float32Array(gridSize);
    const noodleRidgeB = new Float32Array(gridSize);
    const nodeIndex = (gx, gy, gz) => (gy * gridZ + gz) * gridX + gx;

    for (let gy = 0; gy < gridY; gy++) {
      const sourceY = -64 + gy * 8;
      for (let gz = 0; gz < gridZ; gz++) {
        const worldZ = oz + gz * 4;
        for (let gx = 0; gx < gridX; gx++) {
          const worldX = ox + gx * 4;
          const surfaceY = heightAt(seed, worldX, worldZ);
          // Density proxy adapter only: preserve Koruva's existing terrain,
          // while using the source cave graph to shape its underground volume.
          const mappedSurfaceY = mapping?.sourceYFromLocal ? mapping.sourceYFromLocal(surfaceY) : surfaceY * 3 - 64;
          const slopedCheese = (mappedSurfaceY - sourceY) * 0.025;
          const sampled = noises.sampleNode(worldX, sourceY, worldZ, slopedCheese);
          const i = nodeIndex(gx, gy, gz);
          main[i] = sampled.mainDensity;
          entrance[i] = sampled.entranceDensity;
          noodle[i] = sampled.noodle.noodle;
          noodleThickness[i] = sampled.noodle.thickness;
          noodleRidgeA[i] = sampled.noodle.ridgeA;
          noodleRidgeB[i] = sampled.noodle.ridgeB;
        }
      }
    }

    const lerp = (delta, start, end) => Math.fround(start + Math.fround(delta * Math.fround(end - start)));
    const interpolate = (values, gx, gy, gz, tx, ty, tz) => {
      const i000 = values[nodeIndex(gx, gy, gz)];
      const i100 = values[nodeIndex(gx + 1, gy, gz)];
      const i010 = values[nodeIndex(gx, gy + 1, gz)];
      const i110 = values[nodeIndex(gx + 1, gy + 1, gz)];
      const i001 = values[nodeIndex(gx, gy, gz + 1)];
      const i101 = values[nodeIndex(gx + 1, gy, gz + 1)];
      const i011 = values[nodeIndex(gx, gy + 1, gz + 1)];
      const i111 = values[nodeIndex(gx + 1, gy + 1, gz + 1)];
      const z0 = lerp(ty, lerp(tx, i000, i100), lerp(tx, i010, i110));
      const z1 = lerp(ty, lerp(tx, i001, i101), lerp(tx, i011, i111));
      return lerp(tz, z0, z1);
    };
    const squeeze = value => {
      const v = Math.fround(Math.max(-1, Math.min(1, value)));
      const half = Math.fround(v / 2);
      const cube = Math.fround(Math.fround(v * v) * v);
      return Math.fround(half - Math.fround(cube / 24));
    };

    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const h = surfaceHeights[z * S + x];
      const gxFloat = x / 4, gzFloat = z / 4;
      const gx = Math.min(gridX - 2, Math.floor(gxFloat));
      const gz = Math.min(gridZ - 2, Math.floor(gzFloat));
      const tx = gxFloat - gx, tz = gzFloat - gz;
      // Density caves may reach the surface through the 26.3 entrance field.
      // The top block is preserved unless the interpolated cave entrance density
      // is negative; this avoids punching open holes from a zero-valued surface
      // density while still allowing the configured cave entrances to connect.
      for (let y = 3; y <= h; y++) {
        const index = idx(x, y, z);
        if (!rockIds.has(data[index])) continue;
        // Source Y=-64+3*y; the vanilla 8-block Y cells map to 8/3 Koruva blocks.
        const sourceBlockY = mapping?.sourceYFromLocal ? mapping.sourceYFromLocal(y) : 3 * y - 64;
        const gyFloat = (sourceBlockY + 64) / 8;
        const gy = Math.min(gridY - 2, Math.floor(gyFloat));
        const ty = gyFloat - gy;
        const density = squeeze(interpolate(main, gx, gy, gz, tx, ty, tz));
        if (y === h && interpolate(entrance, gx, gy, gz, tx, ty, tz) >= 0) continue;
        const noodleValues = {
          noodle: interpolate(noodle, gx, gy, gz, tx, ty, tz),
          thickness: interpolate(noodleThickness, gx, gy, gz, tx, ty, tz),
          ridgeA: interpolate(noodleRidgeA, gx, gy, gz, tx, ty, tz),
          ridgeB: interpolate(noodleRidgeB, gx, gy, gz, tx, ty, tz),
        };
        const noodleDensity = noises.sampleNoodleDensity(noodleValues);
        const finalDensity = Math.min(density, noodleDensity);
        if (finalDensity > 0) continue;
        const worldX = ox + x, worldZ = oz + z;
        const substance = aquifer.computeSubstance(worldX, y, worldZ, finalDensity);
        if (substance === null) continue;
        caveKinds[index] = caveBiomeKind(caveBiomeSelector(seed, worldX, y, worldZ));
        data[index] = aquiferBlockId(substance);
      }
    }
  }

  function caveFluidV4(seed, x, y, z, waterId, lavaId) {
    const lavaPocket = noise3(seed + 7141, x / 24, y / 13, z / 24);
    if (y <= Math.max(4, Math.floor(H * 0.055)) && lavaPocket > 0.56) return lavaId;
    const levelNoise = noise3(seed + 7147, x / 42, y / 20, z / 42);
    const floodedness = noise3(seed + 7151, x / 25, y / 15, z / 25);
    const fluidLevel = SEA - 3 + Math.round((levelNoise - 0.5) * 14);
    if (y <= fluidLevel && floodedness > 0.57) return waterId;
    return B.AIR;
  }

  function sampleTriangularHeight(seed, salt, sx, sz, attempt, minY, maxY, peakY) {
    if (maxY <= minY) return minY;
    const range = maxY - minY;
    const peak = clamp(peakY, minY, maxY);
    const split = (peak - minY) / range;
    const r = rand3(seed + salt + 31, sx, attempt, sz);
    const value = split > 0 && r < split
      ? minY + Math.sqrt(r * range * (peak - minY))
      : maxY - Math.sqrt((1 - r) * range * (maxY - peak));
    return clamp(Math.round(value), minY, maxY);
  }

  // Ore profiles for saved v4 worlds. These are deliberately dense; v6 replaces
  // them with vanilla-scaled counts (see ORE_PROFILES_V6) so that ore is a rare
  // find in rock instead of the dominant underground material.
  const ORE_PROFILES_V4 = [
    { token: "coal_ore", deep: "deepslate_coal_ore", salt: 1103, tries: 7, minY: 3, max: h => h - 4, peak: h => Math.min(h - 5, H * 0.52), minSize: 6, maxSize: 13, radius: 1.12 },
    { token: "iron_ore", deep: "deepslate_iron_ore", salt: 2207, tries: 5, minY: 3, max: h => Math.min(h - 4, H * 0.62), peak: h => Math.min(H * 0.27, h - 5), minSize: 5, maxSize: 10, radius: 1.02 },
    { token: "copper_ore", deep: "deepslate_copper_ore", salt: 3301, tries: 6, minY: 4, max: h => Math.min(h - 4, H * 0.57), peak: h => Math.min(H * 0.36, h - 5), minSize: 7, maxSize: 13, radius: 1.22 },
    { token: "gold_ore", deep: "deepslate_gold_ore", salt: 4409, tries: 4, minY: 2, max: h => Math.min(h - 4, H * 0.36), peak: h => Math.min(H * 0.11, h - 5), minSize: 4, maxSize: 8, radius: 0.94 },
    { token: "redstone_ore", deep: "deepslate_redstone_ore", salt: 5519, tries: 5, minY: 2, max: h => Math.min(h - 3, H * 0.22), peak: h => Math.min(H * 0.045, h - 4), minSize: 4, maxSize: 8, radius: 0.88 },
    { token: "diamond_ore", deep: "deepslate_diamond_ore", salt: 6637, tries: 4, minY: 2, max: h => Math.min(h - 4, H * 0.18), peak: h => Math.min(H * 0.035, h - 5), minSize: 2, maxSize: 5, radius: 0.72, exposureDiscard: 0.62 },
    { token: "lapis_ore", deep: "deepslate_lapis_ore", salt: 7753, tries: 3, minY: 3, max: h => Math.min(h - 4, H * 0.38), peak: h => Math.min(H * 0.16, h - 5), minSize: 4, maxSize: 8, radius: 0.9 },
    { token: "emerald_ore", deep: "deepslate_emerald_ore", salt: 8861, tries: 5, minY: 5, max: h => h - 3, peak: h => h - 6, minSize: 1, maxSize: 1, radius: 0.2, mountainOnly: true, spawnChance: 0.32 },
  ];

  // v6 ore profiles. Vanilla Java ore placements live in a 384-block world
  // (-64..319, sea level 63); Koruva is 128 blocks tall with sea level 22, so a
  // vanilla Y is mapped with yKoruva = (yVanilla + 64) / 3 and every band is
  // clamped below the local surface. Vein counts are scaled down so ore is a
  // sparse find in rock (about 2% of solids, versus the ~20% the v4 table
  // produced) and the relative rarity of each ore still follows vanilla order:
  // coal > iron > copper > redstone > lapis > gold > diamond > emerald.
  const ORE_PROFILES_V6 = [
    { token: "coal_ore", deep: "deepslate_coal_ore", salt: 1103, tries: 4, minY: 3, max: h => h - 4, peak: h => Math.min(h - 5, H * 0.62), minSize: 4, maxSize: 10, radius: 0.62 },
    { token: "iron_ore", deep: "deepslate_iron_ore", salt: 2207, tries: 4, minY: 2, max: h => Math.min(h - 4, H * 0.80), peak: h => Math.min(H * 0.42, h - 5), minSize: 3, maxSize: 7, radius: 0.55 },
    { token: "copper_ore", deep: "deepslate_copper_ore", salt: 3301, tries: 1, minY: 4, max: h => Math.min(h - 4, H * 0.55), peak: h => Math.min(H * 0.30, h - 5), minSize: 5, maxSize: 10, radius: 0.68 },
    { token: "gold_ore", deep: "deepslate_gold_ore", salt: 4409, tries: 1, minY: 2, max: h => Math.min(h - 4, H * 0.20), peak: h => Math.min(H * 0.08, h - 5), minSize: 3, maxSize: 6, radius: 0.45 },
    { token: "redstone_ore", deep: "deepslate_redstone_ore", salt: 5519, tries: 2, minY: 2, max: h => Math.min(h - 3, H * 0.16), peak: h => Math.min(H * 0.035, h - 4), minSize: 3, maxSize: 6, radius: 0.44 },
    { token: "diamond_ore", deep: "deepslate_diamond_ore", salt: 6637, tries: 1, minY: 2, max: h => Math.min(h - 4, H * 0.10), peak: h => Math.min(H * 0.02, h - 5), minSize: 2, maxSize: 4, radius: 0.45, exposureDiscard: 0.5 },
    { token: "lapis_ore", deep: "deepslate_lapis_ore", salt: 7753, tries: 1, minY: 3, max: h => Math.min(h - 4, H * 0.22), peak: h => Math.min(H * 0.09, h - 5), minSize: 3, maxSize: 6, radius: 0.42 },
    { token: "emerald_ore", deep: "deepslate_emerald_ore", salt: 8861, tries: 2, minY: 5, max: h => h - 3, peak: h => h - 6, minSize: 1, maxSize: 1, radius: 0.2, mountainOnly: true, spawnChance: 0.3 },
  ];

  // v6 deepslate boundary. A constant level would put deepslate at the grass line
  // because Koruva's land sits around y=23 in a 128-block world. The v6 boundary
  // is therefore a low, noisy surface (roughly y=7..13) so stone stays the normal
  // underground layer and deepslate only appears in the deep dark.
  function deepslateLevelAt(seed, x, z) {
    const warp = noise3(seed + 6101, x / 41, 0.5, z / 41) - 0.5;
    const fine = noise3(seed + 6103, x / 17, 2.5, z / 17) - 0.5;
    return clamp(Math.round(H * 0.055 + warp * 7 + fine * 2.2), 5, Math.max(6, Math.round(H * 0.115)));
  }

  function generateOreVeinsV4(data, ox, oz, seed, chunkCx, chunkCz, surfaceHeights, caveAt, options = {}) {
    const stone = block("stone", B.STONE);
    const deepslate = block("deepslate", stone);
    const tuff = block("tuff", stone);
    const granite = block("granite", stone);
    const diorite = block("diorite", stone);
    const andesite = block("andesite", stone);
    const replaceable = new Set([stone, deepslate, tuff, granite, diorite, andesite].filter(id => id > 0));
    const flatDeepLevel = Number.isInteger(options.deepLevel)
      ? options.deepLevel
      : Math.max(4, Math.min(H - 8, Math.round(H * 0.17)));
    const deepLevelAt = typeof options.deepLevelAt === "function"
      ? options.deepLevelAt
      : () => flatDeepLevel;
    const profiles = options.profiles || ORE_PROFILES_V4;
    const badlandsBonus = options.badlandsBonus !== false;
    const mountainBiomes = new Set(["meadow", "grove", "snowy_slopes", "frozen_peaks", "jagged_peaks", "stony_peaks", "windswept_hills", "windswept_gravelly_hills", "windswept_savanna"]);
    const localIndex = (x, y, z) => (y * S + z) * S + x;
    const water = block("water", B.WATER);
    const lava = block("lava", B.LAVA);
    const exposesCave = (x, y, z) => {
      const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
      for (const [dx, dy, dz] of dirs) {
        const nx = x + dx, ny = y + dy, nz = z + dz;
        if (ny < 1 || ny >= H) continue;
        const lx = nx - ox, lz = nz - oz;
        if (lx >= 0 && lx < S && lz >= 0 && lz < S) {
          const neighbour = data[localIndex(lx, ny, lz)];
          if (neighbour === B.AIR || neighbour === water || neighbour === lava) return true;
        } else if (caveAt(seed, nx, ny, nz, heightAt(seed, nx, nz))) return true;
      }
      return false;
    };

    // Process veins whose origin is in the target or one of its eight neighbours.
    // Each vein is seeded by its origin chunk, so adjacent chunk generation order cannot change it.
    for (const profile of profiles) {
      const normalId = block(profile.token, 0);
      if (!normalId) continue;
      const deepId = block(profile.deep, normalId);
      for (let sourceCz = chunkCz - 1; sourceCz <= chunkCz + 1; sourceCz++) {
        for (let sourceCx = chunkCx - 1; sourceCx <= chunkCx + 1; sourceCx++) {
          for (let attempt = 0; attempt < profile.tries; attempt++) {
            const salt = profile.salt + attempt * 37;
            const sourceX = sourceCx * S + Math.floor(rand3(seed + salt, sourceCx, attempt, sourceCz) * S);
            const sourceZ = sourceCz * S + Math.floor(rand3(seed + salt + 1, sourceCx, attempt, sourceCz) * S);
            const surface = heightAt(seed, sourceX, sourceZ);
            const biome = biomeAt(seed, sourceX, sourceZ, WORLDGEN_VERSION);
            if (profile.mountainOnly && !mountainBiomes.has(biome)) continue;
            if (profile.spawnChance && rand3(seed + salt + 2, sourceCx, attempt, sourceCz) > profile.spawnChance) continue;
            const minY = profile.minY;
            const maxY = Math.floor(profile.max(surface));
            if (maxY < minY) continue;
            const centerY = sampleTriangularHeight(seed, salt, sourceCx, sourceZ, attempt, minY, maxY, profile.peak(surface));
            const length = profile.minSize + Math.floor(rand3(seed + salt + 3, sourceCx, attempt, sourceCz) * (profile.maxSize - profile.minSize + 1));
            const angle = rand3(seed + salt + 4, sourceCx, attempt, sourceCz) * Math.PI * 2;
            const slope = (rand3(seed + salt + 5, sourceCx, attempt, sourceCz) - 0.5) * 0.46;
            const norm = Math.sqrt(1 + slope * slope);
            const dxv = Math.cos(angle) / norm, dzv = Math.sin(angle) / norm, dyv = slope / norm;
            for (let step = 0; step <= length; step++) {
              const vx = Math.round(sourceX + dxv * step), vy = Math.round(centerY + dyv * step), vz = Math.round(sourceZ + dzv * step);
              const envelope = Math.sin(Math.PI * (step + 0.5) / (length + 1));
              const radius = 0.62 + envelope * profile.radius;
              const spread = Math.ceil(radius);
              for (let dz = -spread; dz <= spread; dz++) for (let dy = -spread; dy <= spread; dy++) for (let dx = -spread; dx <= spread; dx++) {
                const x = vx + dx, y = vy + dy, z = vz + dz;
                if (y < 1 || y >= H) continue;
                const distance = (dx * dx + dz * dz) / (radius * radius) + (dy * dy) / ((radius * 0.82) * (radius * 0.82));
                if (distance > 1.18) continue;
                const lx = x - ox, lz = z - oz;
                if (lx < 0 || lx >= S || lz < 0 || lz >= S) continue;
                const index = localIndex(lx, y, lz);
                if (!replaceable.has(data[index])) continue;
                if (profile.exposureDiscard && exposesCave(x, y, z) && rand3(seed + salt + 19, x, y, z) < profile.exposureDiscard) continue;
                data[index] = y <= deepLevelAt(x, z) || data[index] === deepslate ? deepId : normalId;
              }
            }
          }
        }
      }
    }

    // Badlands receive an additional higher gold distribution.
    for (let sourceCz = chunkCz - 1; sourceCz <= chunkCz + 1; sourceCz++) for (let sourceCx = chunkCx - 1; sourceCx <= chunkCx + 1; sourceCx++) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const salt = 9929 + attempt * 41;
        const x = sourceCx * S + Math.floor(rand3(seed + salt, sourceCx, attempt, sourceCz) * S);
        const z = sourceCz * S + Math.floor(rand3(seed + salt + 1, sourceCx, attempt, sourceCz) * S);
        const biome = biomeAt(seed, x, z, WORLDGEN_VERSION);
        if (!["badlands", "eroded_badlands", "wooded_badlands"].includes(biome)) continue;
        const surface = heightAt(seed, x, z);
        const minY = Math.floor(H * 0.18), maxY = surface - 4;
        if (maxY < minY) continue;
        const y = sampleTriangularHeight(seed, salt, sourceCx, z, attempt, minY, maxY, maxY - 3);
        const lx = x - ox, lz = z - oz;
        if (lx < 0 || lx >= S || lz < 0 || lz >= S) continue;
        const index = localIndex(lx, y, lz);
        const existing = data[index];
        if (replaceable.has(existing)) data[index] = y <= deepLevelAt(x, z) ? block("deepslate_gold_ore", block("gold_ore", 0)) : block("gold_ore", 0);
      }
    }
  }

  function decorateCavesV4(data, caveKinds, ox, oz, seed, rockIds) {
    const moss = block("moss_block", 0), mossCarpet = block("moss_carpet", 0);
    const sporeBlossom = block("spore_blossom", 0);
    const dripstoneBlock = block("dripstone_block", 0);
    const sulfur = block("sulfur_block", 0);
    const sulfurSpikeBlock = block("sulfur_spike", 0);
    const sculk = block("sculk", 0);
    const caveVineTop = minecraftBlockVariantId("minecraft:cave_vines", { berries: false }) || block("cave_vines", 0);
    const caveVinePlant = minecraftBlockVariantId("minecraft:cave_vines_plant", { berries: false }) || block("cave_vines_plant", 0);
    const pointedUp = ["base", "middle", "tip"].map(thickness => minecraftBlockVariantId("minecraft:pointed_dripstone", { thickness, vertical_direction: "up" }) || block("pointed_dripstone", 0));
    const pointedDown = ["base", "middle", "tip"].map(thickness => minecraftBlockVariantId("minecraft:pointed_dripstone", { thickness, vertical_direction: "down" }) || block("pointed_dripstone", 0));
    const sulfurUp = ["base", "middle", "tip"].map(thickness => minecraftBlockVariantId("minecraft:sulfur_spike", { thickness, vertical_direction: "up" }) || sulfurSpikeBlock);
    const sulfurDown = ["base", "middle", "tip"].map(thickness => minecraftBlockVariantId("minecraft:sulfur_spike", { thickness, vertical_direction: "down" }) || sulfurSpikeBlock);
    const idx3 = (x, y, z) => (y * S + z) * S + x;

    for (let y = 4; y < H - 2; y++) for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const i = idx3(x, y, z), kind = caveKinds[i];
      if (!kind || data[i] !== B.AIR) continue;
      const floorIndex = idx3(x, y - 1, z), ceilingIndex = idx3(x, y + 1, z);
      const floorBlock = data[floorIndex], ceilingBlock = data[ceilingIndex];
      const floor = rockIds.has(floorBlock), ceiling = rockIds.has(ceilingBlock);
      const wx = ox + x, wz = oz + z;
      const roll = rand3(seed + 15001 + kind * 23, wx, y, wz);

      if (kind === 1 && floor) {
        if (moss && roll < 0.17) data[floorIndex] = moss;
        else if (mossCarpet && roll < 0.21) data[i] = mossCarpet;
        if (ceiling && roll > 0.989 && sporeBlossom) data[i] = sporeBlossom;
        if (ceiling && roll < 0.025 && caveVineTop && caveVinePlant) {
          const length = 2 + Math.floor(rand3(seed + 15007, wx, y, wz) * 4);
          data[i] = caveVineTop;
          for (let step = 1; step < length && y - step > 2; step++) {
            const vi = idx3(x, y - step, z);
            if (data[vi] !== B.AIR) break;
            data[vi] = caveVinePlant;
          }
        }
      } else if (kind === 2) {
        if (floor && roll < 0.055) {
          if (dripstoneBlock) data[floorIndex] = dripstoneBlock;
          data[i] = pointedUp[2];
        } else if (ceiling && roll > 0.94) {
          if (dripstoneBlock) data[ceilingIndex] = dripstoneBlock;
          data[i] = pointedDown[2];
        }
      } else if (kind === 3 && floor && sculk && roll < 0.14) {
        data[floorIndex] = sculk;
      } else if (kind === 4 && floor) {
        if (sulfur && roll < 0.10) data[floorIndex] = sulfur;
        if (sulfurSpikeBlock && roll > 0.968) {
          const length = 1 + Math.floor(rand3(seed + 15029, wx, y, wz) * 3);
          for (let step = 0; step < length && y + step < H - 1; step++) {
            const vi = idx3(x, y + step, z);
            if (data[vi] !== B.AIR) break;
            data[vi] = sulfurUp[Math.min(2, step === length - 1 ? 2 : step)];
          }
        }
      }
    }
  }

  // Amethyst geodes follow the 26.3 feature palette. Origin cells, not target
  // chunks, own the seed so the shell stays identical when chunks load in any order.
  function decorateAmethystGeodesV5(data, ox, oz, seed, rockIds) {
    const smoothBasalt = block("smooth_basalt", 0);
    const calcite = block("calcite", 0);
    const amethyst = block("amethyst_block", 0);
    const budding = block("budding_amethyst", 0);
    const cluster = block("amethyst_cluster", 0);
    if (!smoothBasalt || !calcite || !amethyst || !budding) return;

    const cellSize = 32, radius = 5.15;
    const minCellX = Math.floor((ox - radius - cellSize / 2) / cellSize);
    const maxCellX = Math.floor((ox + S + radius - cellSize / 2) / cellSize);
    const minCellZ = Math.floor((oz - radius - cellSize / 2) / cellSize);
    const maxCellZ = Math.floor((oz + S + radius - cellSize / 2) / cellSize);
    const crystalFacing = Object.fromEntries(["north", "south", "east", "west", "up", "down"].map(facing => [
      facing,
      minecraftBlockVariantId("minecraft:amethyst_cluster", { facing }) || cluster,
    ]));
    const dirs = [
      [0, 0, -1, "north"], [0, 0, 1, "south"],
      [1, 0, 0, "east"], [-1, 0, 0, "west"],
      [0, 1, 0, "up"], [0, -1, 0, "down"],
    ];
    for (let gz = minCellZ; gz <= maxCellZ; gz++) for (let gx = minCellX; gx <= maxCellX; gx++) {
      if (rand2(seed + 17003, gx, gz) >= 0.22) continue;
      const cx = gx * cellSize + cellSize / 2 + (rand2(seed + 17005, gx, gz) - 0.5) * 10;
      const cz = gz * cellSize + cellSize / 2 + (rand2(seed + 17006, gx, gz) - 0.5) * 10;
      const surface = heightAt(seed, Math.floor(cx), Math.floor(cz));
      const minY = Math.max(6, Math.floor(H * 0.10));
      const maxY = Math.min(Math.floor(H * 0.49), surface - 8);
      if (maxY < minY) continue;
      const cy = minY + Math.floor(rand2(seed + 17007, gx, gz) * (maxY - minY + 1));
      const x0 = Math.floor(cx), y0 = cy, z0 = Math.floor(cz);
      const r2 = radius * radius;

      for (let y = Math.max(2, y0 - 6); y <= Math.min(H - 3, y0 + 6); y++) {
        for (let z = z0 - 6; z <= z0 + 6; z++) for (let x = x0 - 6; x <= x0 + 6; x++) {
          const dx = (x - cx) / 1.02, dy = (y - cy) / 0.94, dz = (z - cz) / 1.02;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > r2) continue;
          const lx = x - ox, lz = z - oz;
          if (lx < 0 || lx >= S || lz < 0 || lz >= S) continue;
          const i = idx(lx, y, lz), existing = data[i];
          if (!rockIds.has(existing)) continue;

          if (d2 >= 17.6) data[i] = smoothBasalt;
          else if (d2 >= 11.8) data[i] = calcite;
          else if (d2 >= 7.2) data[i] = rand3(seed + 17011, x, y, z) < 0.34 ? budding : amethyst;
          else data[i] = B.AIR;
        }
      }

      if (!cluster) continue;
      for (let y = Math.max(2, y0 - 5); y <= Math.min(H - 3, y0 + 5); y++) {
        for (let z = z0 - 5; z <= z0 + 5; z++) for (let x = x0 - 5; x <= x0 + 5; x++) {
          const dx = (x - cx) / 1.02, dy = (y - cy) / 0.94, dz = (z - cz) / 1.02;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < 7.2 || d2 >= 9.2 || rand3(seed + 17013, x, y, z) > 0.24) continue;
          const lx = x - ox, lz = z - oz;
          if (lx < 0 || lx >= S || lz < 0 || lz >= S) continue;
          const supportIndex = idx(lx, y, lz);
          // A geode's curved shell can overlap pre-carved air. Only budding
          // amethyst is a valid growth support; do not leave floating clusters
          // just because the adjacent cavity cell happens to be empty.
          if (data[supportIndex] !== budding) continue;
          const innerDirs = dirs.map(([vx, vy, vz, facing]) => {
            const nx = x + vx, ny = y + vy, nz = z + vz;
            const ndx = (nx - cx) / 1.02, ndy = (ny - cy) / 0.94, ndz = (nz - cz) / 1.02;
            return { vx, vy, vz, facing, distance: ndx * ndx + ndy * ndy + ndz * ndz };
          }).filter(direction => direction.distance < 7.0)
            .sort((a, b) => a.distance - b.distance);
          for (const { vx, vy, vz, facing } of innerDirs) {
            const nx = x + vx, ny = y + vy, nz = z + vz;
            if (ny < 2 || ny >= H - 2) continue;
            const nlx = nx - ox, nlz = nz - oz;
            if (nlx < 0 || nlx >= S || nlz < 0 || nlz >= S) continue;
            const ni = idx(nlx, ny, nlz);
            if (data[ni] !== B.AIR) continue;
            data[ni] = crystalFacing[facing] || cluster;
            break;
          }
        }
      }
    }
  }

  function decorateCaveBiomeBlocksV11(data, caveKinds, ox, oz, seed, rockIds) {
    const moss = block("moss_block", 0), mossCarpet = block("moss_carpet", 0);
    const rootedDirt = block("rooted_dirt", 0), hangingRoots = block("hanging_roots", 0);
    const sporeBlossom = block("spore_blossom", 0), clay = block("clay", 0);
    const caveVines = block("cave_vines", 0), caveVinesPlant = block("cave_vines_plant", 0);
    const glowLichen = block("glow_lichen", 0), sculk = block("sculk", 0);
    const sculkVein = block("sculk_vein", 0), sculkCatalyst = block("sculk_catalyst", 0);
    const sculkSensor = block("sculk_sensor", 0), sculkShrieker = block("sculk_shrieker", 0);
    const dripstoneBlock = block("dripstone_block", 0);
    const sulfur = block("sulfur", 0), cinnabar = block("cinnabar", 0);

    const ids = names => new Set(names.map(name => block(name, 0)).filter(id => id > 0));
    const glowLichenSupports = new Set([
      ...rockIds, ...[dripstoneBlock, block("calcite",0), sulfur, cinnabar].filter(id => id > 0),
    ]);
    const sculkVeinSupports = new Set([
      ...rockIds, ...[dripstoneBlock, block("calcite",0)].filter(id => id > 0),
    ]);
    const sturdyCeilings = new Set([
      ...glowLichenSupports,
      ...[block("smooth_basalt",0), block("amethyst_block",0), block("budding_amethyst",0),
        block("clay",0), block("mud",0)].filter(id => id > 0),
    ]);
    const mossReplaceable = new Set([
      ...rockIds,
      ...[block("dirt",0), block("coarse_dirt",0), rootedDirt, block("mud",0),
        block("grass_block",0), block("podzol",0), block("mycelium",0)].filter(id => id > 0),
    ]);
    const sculkReplaceable = new Set([
      ...rockIds,
      ...["calcite","smooth_basalt","clay","dripstone_block","end_stone","sand","red_sand",
        "gravel","soul_sand","soul_soil","sulfur","cinnabar","sandstone","red_sandstone"]
        .map(name => block(name,0)).filter(id => id > 0),
    ]);
    const sulfurSpikeSupports = new Set([sulfur, cinnabar].filter(id => id > 0));
    const water = block("water", B.WATER);
    const faceDirs = [
      [1,0,0,"east"], [-1,0,0,"west"], [0,1,0,"up"],
      [0,-1,0,"down"], [0,0,1,"south"], [0,0,-1,"north"],
    ];
    const inside = (x,y,z) => x >= 0 && x < S && z >= 0 && z < S && y >= 0 && y < H;
    const localBlock = (x,y,z) => inside(x,y,z) ? data[idx(x,y,z)] : B.AIR;
    const variant = (name,state) => {
      const id = minecraftBlockVariantId("minecraft:" + name, state);
      return Number.isInteger(id) && id > 0 ? id : 0;
    };
    const faceStateCache = new Map();
    const faceState = (name, faces) => {
      const state = {
        north: faces.north ? "true" : "false",
        south: faces.south ? "true" : "false",
        east: faces.east ? "true" : "false",
        west: faces.west ? "true" : "false",
        up: faces.up ? "true" : "false",
        down: faces.down ? "true" : "false",
      };
      const key = name + "|" + Object.values(state).join(",");
      if (!faceStateCache.has(key)) faceStateCache.set(key, variant(name,state));
      return faceStateCache.get(key);
    };
    // These are the exact thickness states present in the supplied 26.3 blockstates.
    const thicknesses = ["base","frustum","middle","tip"];
    const pointedUp = thicknesses.map(thickness => variant("pointed_dripstone",{thickness,vertical_direction:"up"}));
    const pointedDown = thicknesses.map(thickness => variant("pointed_dripstone",{thickness,vertical_direction:"down"}));
    const sulfurUp = thicknesses.map(thickness => variant("sulfur_spike",{thickness,vertical_direction:"up"}));
    const sulfurDown = thicknesses.map(thickness => variant("sulfur_spike",{thickness,vertical_direction:"down"}));
    const vineHead = berries => variant("cave_vines",{berries:berries ? "true" : "false"}) || caveVines;
    const vineBody = berries => variant("cave_vines_plant",{berries:berries ? "true" : "false"}) || caveVinesPlant;

    const hasWaterNear = (x,y,z) => faceDirs.some(([dx,dy,dz]) => localBlock(x+dx,y+dy,z+dz) === water);
    const growSpike = (x,z,anchorY,supports,supportId,direction,variants,length) => {
      if (!inside(x,anchorY,z) || !supports.has(data[idx(x,anchorY,z)])) return false;
      const supportIndex = idx(x,anchorY,z);
      if (supportId) data[supportIndex] = supportId;
      for (let step = 0; step < length; step++) {
        const yy = anchorY + direction * (step + 1);
        if (yy < 2 || yy >= H - 2) break;
        const target = idx(x,yy,z);
        if (data[target] !== B.AIR) break;
        // Vanilla-like chain: a lone point uses tip; longer chains start at
        // base, transition through frustum, then middle, and end at tip.
        const thickness = length === 1 ? 3
          : step === 0 ? 0
            : step === length - 1 ? 3
              : length >= 4 && step === 1 ? 1 : 2;
        const stateId = variants[thickness];
        if (!stateId) break;
        data[target] = stateId;
      }
      return true;
    };

    for (let y = 4; y < H - 2; y++) for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const i = idx(x,y,z), kind = caveKinds[i];
      if (!kind || data[i] !== B.AIR) continue;
      const floorIndex = idx(x,y-1,z), ceilingIndex = idx(x,y+1,z);
      const floorBlock = data[floorIndex], ceilingBlock = data[ceilingIndex];
      const floor = mossReplaceable.has(floorBlock);
      const ceiling = sturdyCeilings.has(ceilingBlock);
      const wx = ox + x, wz = oz + z;
      const roll = rand3(seed + 18001 + kind * 31, wx, y, wz);

      if (kind === 1) {
        if (floor && moss && roll < 0.18) data[floorIndex] = moss;
        else if (floor && mossCarpet && roll < 0.235) data[i] = mossCarpet;
        else if (floor && rootedDirt && roll > 0.86 && roll < 0.90) {
          data[floorIndex] = rootedDirt;
          if (hangingRoots && y > 5 && data[idx(x,y-2,z)] === B.AIR) data[idx(x,y-2,z)] = hangingRoots;
        }
        if (floor && clay && hasWaterNear(x,y-1,z) && rand3(seed+18007,wx,y,wz) < 0.12) data[floorIndex] = clay;
        if (ceiling && sporeBlossom && rand3(seed+18011,wx,y,wz) > 0.986) data[i] = sporeBlossom;
        else if (ceiling && hangingRoots && rand3(seed+18013,wx,y,wz) < 0.035) {
          const length = 1 + Math.floor(rand3(seed+18017,wx,y,wz) * 4);
          for (let step = 0; step < length && y-step > 2; step++) {
            const vi = idx(x,y-step,z);
            if (data[vi] !== B.AIR) break;
            data[vi] = hangingRoots;
          }
        } else if (ceiling && caveVines && caveVinesPlant && rand3(seed+18019,wx,y,wz) < 0.052) {
          const length = 2 + Math.floor(rand3(seed+18023,wx,y,wz) * 5);
          const berries = rand3(seed+18029,wx,y,wz) < 0.22;
          data[i] = vineHead(berries);
          for (let step = 1; step < length && y-step > 2; step++) {
            const vi = idx(x,y-step,z);
            if (data[vi] !== B.AIR) break;
            data[vi] = vineBody(berries);
          }
        }
      } else if (kind === 2) {
        if (rockIds.has(floorBlock) && dripstoneBlock && roll < 0.045) {
          const length = 1 + Math.floor(rand3(seed+18031,wx,y,wz) * 4);
          growSpike(x,z,y-1,rockIds,dripstoneBlock,1,pointedUp,length);
        } else if (rockIds.has(ceilingBlock) && dripstoneBlock && roll > 0.955) {
          const length = 1 + Math.floor(rand3(seed+18037,wx,y,wz) * 5);
          growSpike(x,z,y+1,rockIds,dripstoneBlock,-1,pointedDown,length);
        }
      } else if (kind === 3) {
        if (sculkReplaceable.has(floorBlock) && sculk && roll < 0.12) {
          data[floorIndex] = sculkCatalyst && roll > 0.108 ? sculkCatalyst : sculk;
        }
        if (sculkReplaceable.has(floorBlock) && sculkSensor && roll > 0.994) data[floorIndex] = sculkSensor;
        if (sculkReplaceable.has(floorBlock) && sculkShrieker && roll > 0.9985) data[floorIndex] = sculkShrieker;
      } else if (kind === 4) {
        if (rockIds.has(floorBlock) && sulfur && roll < 0.13) data[floorIndex] = sulfur;
        if (sulfur && roll > 0.92) {
          const length = 1 + Math.floor(rand3(seed+18041,wx,y,wz) * 3);
          growSpike(x,z,y-1,new Set([...rockIds,sulfur,cinnabar]),sulfur,1,sulfurUp,length);
        } else if (sulfur && roll < 0.08 && ceiling) {
          const length = 1 + Math.floor(rand3(seed+18043,wx,y,wz) * 3);
          growSpike(x,z,y+1,new Set([...rockIds,sulfur,cinnabar]),sulfur,-1,sulfurDown,length);
        }
      }

      if (data[i] !== B.AIR) continue;
      const lichenFaces = Object.create(null);
      const veinFaces = Object.create(null);
      for (const [dx,dy,dz,face] of faceDirs) {
        const nx = x+dx, ny = y+dy, nz = z+dz;
        // Do not let a local x/z overflow wrap into an unrelated row or height.
        // A neighbouring chunk is not available to this synchronous chunk pass,
        // so its face is left unset rather than guessed.
        if (!inside(nx,ny,nz)) continue;
        const support = data[idx(nx,ny,nz)];
        // The 26.3 glow_lichen feature can attach to walls and ceilings,
        // but not floors. A support block below the target would create a
        // floor-facing (down) face, so deliberately exclude it here.
        if (face !== "down" && glowLichenSupports.has(support)
          && rand3(seed+18047+face.length*17,wx+dx*3,y+dy*5,wz+dz*7) < 0.38) {
          lichenFaces[face] = true;
        }
        if (sculkVeinSupports.has(support)
          && rand3(seed+18051+face.length*19,wx+dx*5,y+dy*3,wz+dz*11) < 0.38) {
          veinFaces[face] = true;
        }
      }
      if (kind === 3 && sculkVein && Object.keys(veinFaces).length
        && rand3(seed+18053,wx,y,wz) < 0.48) {
        const stateId = faceState("sculk_vein",veinFaces);
        if (stateId) data[i] = stateId;
      } else if (glowLichen && Object.keys(lichenFaces).length
        && rand3(seed+18059,wx,y,wz) < 0.24) {
        const stateId = faceState("glow_lichen",lichenFaces);
        if (stateId) data[i] = stateId;
      }
    }

    // Reconcile all multiface attachments after every cave feature has finished.
    // Later flora/mineral placement can replace an earlier support block (for
    // example stone -> sculk); remove that stale face instead of leaving a
    // lichen/vein floating or pointing at a non-supporting block.
    for (let y=2; y<H-2; y++) for (let z=0; z<S; z++) for (let x=0; x<S; x++) {
      const i = idx(x,y,z);
      const placedState = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[data[i]];
      if (!placedState || (placedState.token !== "glow_lichen" && placedState.token !== "sculk_vein")) continue;
      const allowedSupports = placedState.token === "glow_lichen" ? glowLichenSupports : sculkVeinSupports;
      const validFaces = Object.create(null);
      for (const [dx,dy,dz,face] of faceDirs) {
        if (String(placedState.state?.[face]) !== "true") continue;
        const nx=x+dx, ny=y+dy, nz=z+dz;
        if (!inside(nx,ny,nz)) continue;
        if (allowedSupports.has(data[idx(nx,ny,nz)])) validFaces[face] = true;
      }
      if (!Object.keys(validFaces).length) {
        data[i] = B.AIR;
        continue;
      }
      const reconciledId = faceState(placedState.token,validFaces);
      data[i] = reconciledId || B.AIR;
    }
  }

  function decorateCaveBiomeBlocksV5(data, caveKinds, ox, oz, seed, rockIds) {
    const moss = block("moss_block", 0), mossCarpet = block("moss_carpet", 0);
    const rootedDirt = block("rooted_dirt", 0), hangingRoots = block("hanging_roots", 0);
    const sporeBlossom = block("spore_blossom", 0);
    const clay = block("clay", 0);
    const caveVine = block("cave_vines", 0), caveVinePlant = block("cave_vines_plant", 0);
    const glowLichen = block("glow_lichen", 0), sculk = block("sculk", 0);
    const sculkVein = block("sculk_vein", 0), sculkCatalyst = block("sculk_catalyst", 0);
    const sculkSensor = block("sculk_sensor", 0), sculkShrieker = block("sculk_shrieker", 0);
    const dripstoneBlock = block("dripstone_block", 0), sulfur = block("sulfur", 0);
    const pointedUp = ["base", "middle", "tip"].map(thickness => minecraftBlockVariantId("minecraft:pointed_dripstone", { thickness, vertical_direction: "up" }) || block("pointed_dripstone", 0));
    const pointedDown = ["base", "middle", "tip"].map(thickness => minecraftBlockVariantId("minecraft:pointed_dripstone", { thickness, vertical_direction: "down" }) || block("pointed_dripstone", 0));
    const sulfurUp = ["base", "middle", "tip"].map(thickness => minecraftBlockVariantId("minecraft:sulfur_spike", { thickness, vertical_direction: "up" }) || block("sulfur_spike", 0));
    const sulfurDown = ["base", "middle", "tip"].map(thickness => minecraftBlockVariantId("minecraft:sulfur_spike", { thickness, vertical_direction: "down" }) || block("sulfur_spike", 0));
    const faceDirs = [
      [1, 0, 0, "east"], [-1, 0, 0, "west"],
      [0, 1, 0, "up"], [0, -1, 0, "down"],
      [0, 0, 1, "south"], [0, 0, -1, "north"],
    ];
    const faceState = (name, faces, fallback) => minecraftBlockVariantId("minecraft:" + name, {
      north: faces.north ? "true" : "false", south: faces.south ? "true" : "false",
      east: faces.east ? "true" : "false", west: faces.west ? "true" : "false",
      up: faces.up ? "true" : "false", down: faces.down ? "true" : "false",
    }) || fallback;
    const growSpike = (x, y, z, anchorY, supportId, direction, variants, length) => {
      const supportIndex = idx(x, anchorY, z);
      if (!rockIds.has(data[supportIndex]) && data[supportIndex] !== supportId) return;
      if (supportId) data[supportIndex] = supportId;
      for (let step = 0; step < length; step++) {
        const yy = anchorY + direction * (step + 1);
        if (yy < 2 || yy >= H - 2) break;
        const target = idx(x, yy, z);
        if (data[target] !== B.AIR) break;
        const thickness = length === 1 ? 2 : step === 0 ? 0 : step === length - 1 ? 2 : 1;
        const id = variants[thickness];
        if (!id) break;
        data[target] = id;
      }
    };
    const idx3 = idx;
    const hasWaterNear = (x, y, z) => faceDirs.some(([dx, dy, dz]) => {
      const yy = y + dy;
      return yy >= 0 && yy < H && data[idx3(x + dx, yy, z + dz)] === block("water", B.WATER);
    });
    const vineHead = (berries) => minecraftBlockVariantId("minecraft:cave_vines", { berries: berries ? "true" : "false" }) || caveVine;
    const vineBody = (berries) => minecraftBlockVariantId("minecraft:cave_vines_plant", { berries: berries ? "true" : "false" }) || caveVinePlant;

    for (let y = 4; y < H - 2; y++) for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const i = idx3(x, y, z), kind = caveKinds[i];
      if (!kind || data[i] !== B.AIR) continue;
      const floorIndex = idx3(x, y - 1, z), ceilingIndex = idx3(x, y + 1, z);
      const floor = rockIds.has(data[floorIndex]), ceiling = rockIds.has(data[ceilingIndex]);
      const wx = ox + x, wz = oz + z;
      const roll = rand3(seed + 18001 + kind * 31, wx, y, wz);

      if (kind === 1) {
        if (floor && moss && roll < 0.18) data[floorIndex] = moss;
        else if (floor && mossCarpet && roll < 0.235) data[i] = mossCarpet;
        else if (floor && rootedDirt && roll > 0.86 && roll < 0.90) {
          data[floorIndex] = rootedDirt;
          if (hangingRoots && y > 5 && data[idx3(x, y - 2, z)] === B.AIR) data[idx3(x, y - 2, z)] = hangingRoots;
        }
        if (floor && clay && hasWaterNear(x, y - 1, z) && rand3(seed + 18007, wx, y, wz) < 0.12) data[floorIndex] = clay;
        if (ceiling && sporeBlossom && rand3(seed + 18011, wx, y, wz) > 0.986) data[i] = sporeBlossom;
        else if (ceiling && hangingRoots && rand3(seed + 18013, wx, y, wz) < 0.035) {
          const length = 1 + Math.floor(rand3(seed + 18017, wx, y, wz) * 4);
          for (let step = 0; step < length && y - step > 2; step++) {
            const vi = idx3(x, y - step, z);
            if (data[vi] !== B.AIR) break;
            data[vi] = hangingRoots;
          }
        } else if (ceiling && caveVine && caveVinePlant && rand3(seed + 18019, wx, y, wz) < 0.052) {
          const length = 2 + Math.floor(rand3(seed + 18023, wx, y, wz) * 5);
          const berries = rand3(seed + 18029, wx, y, wz) < 0.22;
          data[i] = vineHead(berries);
          for (let step = 1; step < length && y - step > 2; step++) {
            const vi = idx3(x, y - step, z);
            if (data[vi] !== B.AIR) break;
            data[vi] = vineBody(berries);
          }
        }
      } else if (kind === 2) {
        if (floor && dripstoneBlock && roll < 0.045) {
          const length = 1 + Math.floor(rand3(seed + 18031, wx, y, wz) * 4);
          growSpike(x, y, z, y - 1, dripstoneBlock, 1, pointedUp, length);
        } else if (ceiling && dripstoneBlock && roll > 0.955) {
          const length = 1 + Math.floor(rand3(seed + 18037, wx, y, wz) * 5);
          growSpike(x, y, z, y + 1, dripstoneBlock, -1, pointedDown, length);
        }
      } else if (kind === 3) {
        if (floor && roll < 0.12) data[floorIndex] = sculkCatalyst && roll > 0.108 ? sculkCatalyst : sculk;
        if (floor && sculkSensor && roll > 0.994) data[floorIndex] = sculkSensor;
        if (floor && sculkShrieker && roll > 0.9985) data[floorIndex] = sculkShrieker;
      } else if (kind === 4) {
        if (floor && sulfur && roll < 0.13) data[floorIndex] = sulfur;
        if (floor && sulfur && sulfurUp[0] && roll > 0.92) {
          const length = 1 + Math.floor(rand3(seed + 18041, wx, y, wz) * 3);
          growSpike(x, y, z, y - 1, sulfur, 1, sulfurUp, length);
        } else if (ceiling && sulfur && sulfurDown[0] && roll < 0.08) {
          const length = 1 + Math.floor(rand3(seed + 18043, wx, y, wz) * 3);
          growSpike(x, y, z, y + 1, sulfur, -1, sulfurDown, length);
        }
      }

      if (data[i] !== B.AIR) continue;
      const faces = Object.create(null);
      for (const [dx, dy, dz, face] of faceDirs) {
        const ny = y + dy;
        if (ny < 1 || ny >= H || !rockIds.has(data[idx3(x + dx, ny, z + dz)])) continue;
        if (rand3(seed + 18047 + face.length * 17, wx + dx * 3, y + dy * 5, wz + dz * 7) < 0.38) faces[face] = true;
      }
      if (kind === 3 && sculkVein && Object.keys(faces).length && rand3(seed + 18053, wx, y, wz) < 0.48) {
        data[i] = faceState("sculk_vein", faces, sculkVein);
      } else if (glowLichen && Object.keys(faces).length && rand3(seed + 18059, wx, y, wz) < 0.24) {
        data[i] = faceState("glow_lichen", faces, glowLichen);
      }
    }
  }

  function generateOreVeinsV12(data, ox, oz, seed, rockIds) {
    const noises = caveNoisesFor(seed);
    const copperOre = block("copper_ore", 0);
    const rawCopper = block("raw_copper_block", 0);
    const granite = block("granite", B.STONE);
    const ironOre = block("deepslate_iron_ore", block("iron_ore", 0));
    const rawIron = block("raw_iron_block", 0);
    const tuff = block("tuff", B.STONE);
    if (!copperOre && !ironOre) return;
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const wx = ox + x, wz = oz + z;
      for (let y = 1; y < H - 1; y++) {
        const index = idx(x, y, z);
        if (!rockIds.has(data[index])) continue;
        const sourceY = Math.round(sourceYFromLocalV12(y));
        if (!((sourceY >= -60 && sourceY < -8) || (sourceY >= 0 && sourceY < 50))) continue;
        const vein = noises.sampleOreVeinInputs(wx, sourceY, wz);
        const copper = vein.copperDensity > 0;
        const density = copper ? vein.copperDensity : vein.ironDensity;
        if (density <= 0) continue;
        const random = noises.positionalRandomAt(wx, sourceY, wz);
        if (random.nextFloat() > density) continue;
        if (vein.richness > random.nextFloat() && vein.gap < 0) {
          if (random.nextFloat() < 0.02) data[index] = copper ? (rawCopper || copperOre) : (rawIron || ironOre);
          else data[index] = copper ? copperOre : ironOre;
        } else {
          data[index] = copper ? granite : tuff;
        }
      }
    }
  }

  function generateChunkV4(seed, cx, cz, version = 4) {
    const data = new Uint16Array(V);
    const caveKinds = new Uint8Array(V);
    const ox = cx * S, oz = cz * S;
    const stone = block("stone", B.STONE);
    const deepslate = block("deepslate", stone);
    const tuff = block("tuff", stone);
    const granite = block("granite", stone);
    const diorite = block("diorite", stone);
    const andesite = block("andesite", stone);
    const bedrock = block("bedrock", B.BEDROCK);
    const water = block("water", B.WATER);
    const lava = block("lava", B.LAVA);
    const v6Deepslate = version >= 6;
    const deepLevel = Math.max(4, Math.min(H - 8, Math.round(H * 0.17)));
    const rockIds = new Set([stone, deepslate, tuff, granite, diorite, andesite].filter(id => id > 0));
    // Koruva applies surface blocks before cave carving, unlike the vanilla
    // density pipeline. Include its natural top/subsurface materials only for
    // the v12 density pass so cave entrances can cut through the grass/dirt cap.
    const densityRockIds = new Set([
      ...rockIds,
      block("grass_block", B.GRASS), block("dirt", B.DIRT),
      block("sand", B.SAND), block("red_sand", B.SAND),
      block("sandstone", B.SANDSTONE), block("red_sandstone", B.SANDSTONE),
      block("snow_block", B.SNOW), block("mycelium", B.GRASS),
      block("mud", B.DIRT), block("podzol", B.GRASS),
      block("coarse_dirt", B.DIRT), block("rooted_dirt", B.DIRT),
      block("clay", B.DIRT),
    ].filter(id => id > 0));
    const surfaceHeights = new Uint16Array(S * S);

    // Solid terrain and geological transition from stone to deepslate.
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const wx = ox + x, wz = oz + z;
      const h = heightAt(seed, wx, wz);
      surfaceHeights[z * S + x] = h;
      const biome = biomeAt(seed, wx, wz, WORLDGEN_VERSION);
      const coast = h <= SEA + 3;
      const [topBlock, subBlock] = surfaceFor(biome);
      // v6 keeps stone as the normal underground layer and pushes deepslate down
      // to a low, noisy boundary; v4/v5 keep their single flat boundary.
      const columnDeepLevel = v6Deepslate ? Math.min(deepslateLevelAt(seed, wx, wz), Math.max(4, h - 6)) : deepLevel;
      for (let y = 0; y <= h; y++) {
        let id = stone;
        if (y === 0) id = bedrock;
        else if (y === h) id = coast && !biome.includes("desert") ? block("sand", B.SAND) : topBlock;
        else if (y >= h - 3) id = y === h - 1 && (biome === "desert" || biome.includes("badlands")) ? block("sandstone", B.SANDSTONE) : subBlock;
        else if (y <= columnDeepLevel) {
          const tuffPocket = noise3(seed + 5003, wx / 23, y / 11, wz / 23) > 0.80 && y > 3;
          id = tuffPocket ? tuff : deepslate;
        } else {
          const geology = noise3(seed + 5009, wx / 27, y / 13, wz / 27);
          if (geology > 0.77) id = granite;
          else if (geology < 0.22) id = diorite;
          else if (geology > 0.70 && rand3(seed + 5011, wx, y, wz) < 0.12) id = andesite;
        }
        data[idx(x, y, z)] = id;
      }
      for (let y = h + 1; y <= SEA; y++) data[idx(x, y, z)] = water;
    }

    // Koruva's prior 3D cave field remains the broad base network. Minecraft
    // 26.3 final_density cave functions are layered over it, then the actual
    // CaveWorldCarver/CanyonWorldCarver stage runs below. This keeps the existing
    // cavern volume while adding vanilla cheese caverns, spaghetti, noodle and pillars.
    const caveAt = version >= 12 ? (() => false) : version >= 6 ? caveV6 : caveV4;
    const caveBiomeSelector = version >= 12 ? caveBiomeAtV12 : version >= 11 ? caveBiomeAtV11 : version >= 10 ? caveBiomeAtV10 : version >= 9 ? caveBiomeAtV9 : version >= 8 ? caveBiomeAtV8 : caveBiomeAtV4;
    const aquifer = version >= 8 ? aquiferFor(seed, version) : null;
    const carverMapping = version >= 12 ? { sourceToLocalY: localYFromSourceV12, localScaleAt: localBlocksPerSourceYV12 } : null;
    const fluidFor = aquifer ? (x, y, z) => aquifer.computeSubstance(x, y, z, 0) : null;
    if (version >= 12) generateOreVeinsV12(data, ox, oz, seed, rockIds);
    if (version < 12) for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const wx = ox + x, wz = oz + z, h = surfaceHeights[z * S + x];
      for (let y = 3; y <= h - 4; y++) {
        const index = idx(x, y, z);
        if (!rockIds.has(data[index]) || !caveAt(seed, wx, y, wz, h)) continue;
        if (aquifer) {
          const substance = aquifer.computeSubstance(wx, y, wz, -0.01);
          if (substance === null) continue;
          data[index] = aquiferBlockId(substance);
        } else {
          data[index] = caveFluidV4(seed, wx, y, wz, water, lava);
        }
        caveKinds[index] = caveBiomeKind(caveBiomeSelector(seed, wx, y, wz));
      }
    }
    if (version >= 8) {
      carveMinecraft263DensityCavesV8(data, caveKinds, version >= 12 ? densityRockIds : rockIds, seed, cx, cz, ox, oz, surfaceHeights, aquifer, caveBiomeSelector, version >= 12 ? { sourceYFromLocal: sourceYFromLocalV12 } : null);
    }
    if (version >= 7) {
      // Keep actual 26.3 CaveWorldCarver/CanyonWorldCarver after density caves.
      carveMinecraft263CavesV7(
        data, caveKinds, rockIds, seed, cx, cz, ox, oz,
        caveBiomeSelector,
        fluidFor,
        carverMapping,
      );
    }

    // Geodes are a dedicated underground feature step and run only for new v5 chunks.
    if (version >= 5) decorateAmethystGeodesV5(data, ox, oz, seed, rockIds);

    // 26.3 placed ore features are applied after carvers so cave walls can expose ores.
    if (version >= 12) {
      generateMinecraft263OverworldOres({
        data, chunkX: cx, chunkZ: cz, seed, chunkSize: S, worldHeight: H,
        blockIds, sourceToLocalY: localYFromSourceV12,
        localToSourceY: sourceYFromLocalV12,
        biomeAt: (worldSeed, x, z) => biomeAt(worldSeed, x, z, version),
        caveBiomeAt: (worldSeed, x, y, z) => caveBiomeAtV12(worldSeed, x, y, z),
        // OCEAN_FLOOR_WG returns the first free Y above the top solid block.
        surfaceHeightAt: (worldSeed, x, z) => heightAt(worldSeed, x, z) + 1,
      });
    } else if (version >= 6) {
      generateOreVeinsV4(data, ox, oz, seed, cx, cz, surfaceHeights, caveAt, {
        profiles: ORE_PROFILES_V6,
        badlandsBonus: false,
        deepLevelAt: (x, z) => Math.min(deepslateLevelAt(seed, x, z), Math.max(4, heightAt(seed, x, z) - 4)),
      });
    } else {
      generateOreVeinsV4(data, ox, oz, seed, cx, cz, surfaceHeights, caveAt);
    }

    // v11 uses bounds-safe, support-tag-aware block states. Older saved versions
    // retain their original decoration path and byte-for-byte generation.
    if (version >= 11) decorateCaveBiomeBlocksV11(data, caveKinds, ox, oz, seed, rockIds);
    else {
      if (version >= 5) decorateCaveBiomeBlocksV5(data, caveKinds, ox, oz, seed, rockIds);
      decorateCavesV4(data, caveKinds, ox, oz, seed, rockIds);
    }

    for (let z = oz - 2; z < oz + S + 2; z++) for (let x = ox - 2; x < ox + S + 2; x++) {
      const h = heightAt(seed, x, z), biome = biomeAt(seed, x, z, WORLDGEN_VERSION);
      addTree(data, ox, oz, seed, x, z, h, biome, WORLDGEN_VERSION);
    }
    addStructures(data, ox, oz, seed);
    return data;
  }

  function surfaceFor(biome) {
    if (/^(?:desert|badlands|eroded_badlands|wooded_badlands|beach|ocean|deep_.*ocean|warm_ocean|lukewarm_ocean|cold_ocean|frozen_ocean|snowy_beach)$/.test(biome)) return [block("sand", B.SAND), block("sandstone", B.SANDSTONE)];
    if (/^(?:snow|frozen|ice_spikes|grove)/.test(biome)) return [block("snow_block", B.SNOW), block("dirt", B.DIRT)];
    if (/^(?:stony|windswept_gravelly)/.test(biome)) return [block("stone", B.STONE), block("stone", B.STONE)];
    if (biome === "mushroom_fields") return [block("mycelium", B.GRASS), block("dirt", B.DIRT)];
    if (biome.includes("swamp")) return [block("mud", B.DIRT), block("mud", B.DIRT)];
    return [block("grass_block", B.GRASS), block("dirt", B.DIRT)];
  }

  function addTree(d, ox, oz, seed, x, z, h, biome, version) {
    const height = treeAt(seed, x, z, h, version); if (!height) return;
    const species = biome === "cherry_grove" ? ["cherry_log", "cherry_leaves"]
      : biome === "pale_garden" ? ["pale_oak_log", "pale_oak_leaves"]
        : biome.includes("birch") ? ["birch_log", "birch_leaves"]
          : biome.includes("taiga") || biome === "grove" ? ["spruce_log", "spruce_leaves"]
            : biome === "jungle" || biome === "bamboo_jungle" || biome === "sparse_jungle" ? ["jungle_log", "jungle_leaves"]
              : biome === "dark_forest" ? ["dark_oak_log", "dark_oak_leaves"] : ["oak_log", "oak_leaves"];
    const log = block(species[0], B.LOG), leaves = block(species[1], B.LEAVES);
    for (let i = 1; i <= height; i++) put(d, ox, oz, x, h + i, z, log, true);
    for (let dy = height - 2; dy <= height + 1; dy++) {
      const radius = dy >= height ? 1 : 2;
      for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
        if (radius === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        put(d, ox, oz, x + dx, h + dy + 1, z + dz, leaves, false);
      }
    }
  }

  function buildStructure(d, ox, oz, seed, cx, cz, kind, baseY) {
    const sand = block("sandstone", B.SANDSTONE), smooth = block("smooth_sandstone", sand), bricks = block("stone_bricks", B.BRICK), mossy = block("mossy_stone_bricks", bricks);
    const cobble = block("cobblestone", B.COBBLE), planks = block("oak_planks", B.PLANKS), log = block("oak_log", B.LOG), glass = block("glass", B.GLASS);
    const snow = block("snow_block", B.SNOW), water = block("water", B.WATER), dirt = block("dirt", B.DIRT);
    const set = (x, y, z, id) => put(d, ox, oz, x, y, z, id, true);
    const floor = (x0, z0, w, dep, id) => { for (let z = z0; z < z0 + dep; z++) for (let x = x0; x < x0 + w; x++) set(x, baseY, z, id); };

    if (kind === "desert_well") {
      floor(cx - 2, cz - 2, 5, 5, sand);
      for (let y = 1; y <= 3; y++) for (const [dx, dz] of [[-2,-2],[2,-2],[-2,2],[2,2]]) set(cx + dx, baseY + y, cz + dz, smooth);
      for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) set(cx + x, baseY + 1, cz + z, water);
      for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) if (Math.abs(x) === 2 || Math.abs(z) === 2) set(cx + x, baseY + 4, cz + z, smooth);
    } else if (kind === "desert_pyramid") {
      for (let tier = 0; tier < 5; tier++) {
        const r = 6 - tier;
        for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) set(cx + x, baseY + tier, cz + z, tier === 4 ? smooth : sand);
      }
      for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) {
        set(cx + x, baseY + 1, cz + z, block("orange_terracotta", sand));
        if (Math.abs(x) === 2 || Math.abs(z) === 2) set(cx + x, baseY + 2, cz + z, sand);
      }
      set(cx, baseY + 1, cz, block("tnt", cobble));
    } else if (kind === "igloo") {
      for (let y = 0; y <= 4; y++) {
        const radius = Math.max(1, Math.round(Math.sqrt(16 - y * y)));
        for (let z = -radius; z <= radius; z++) for (let x = -radius; x <= radius; x++) if (x*x + z*z <= radius*radius + 1) set(cx + x, baseY + y, cz + z, snow);
      }
      for (let y = 1; y <= 2; y++) set(cx, baseY + y, cz - 4, B.AIR);
      floor(cx - 2, cz - 2, 5, 5, snow);
    } else if (kind === "jungle_temple") {
      floor(cx - 4, cz - 5, 9, 11, mossy);
      for (let y = 1; y <= 7; y++) for (let z = -5; z <= 5; z++) for (let x = -4; x <= 4; x++) {
        if (Math.abs(x) === 4 || Math.abs(z) === 5) set(cx + x, baseY + y, cz + z, (rand2(seed + 8821, x, z) < .3) ? mossy : bricks);
      }
      for (let y = 1; y <= 5; y++) { set(cx, baseY + y, cz - 5, B.AIR); set(cx, baseY + y, cz + 5, B.AIR); }
      for (let z = -3; z <= 3; z++) for (let x = -2; x <= 2; x++) set(cx + x, baseY + 8, cz + z, bricks);
    } else if (kind === "village") {
      floor(cx - 8, cz - 3, 16, 7, cobble);
      for (const [hx, hz] of [[-5,-1],[4,-1],[0,2]]) {
        for (let y = 1; y <= 3; y++) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) {
          const edge = Math.abs(x) === 2 || Math.abs(z) === 2;
          set(cx + hx + x, baseY + y, cz + hz + z, edge ? planks : B.AIR);
        }
        for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) if (Math.abs(x) === 2 || Math.abs(z) === 2) set(cx + hx + x, baseY + 4, cz + hz + z, log);
        set(cx + hx, baseY + 1, cz + hz - 2, B.AIR);
        set(cx + hx + 1, baseY + 2, cz + hz - 2, glass);
      }
    } else if (kind === "ruined_portal") {
      const obsidian = block("obsidian", B.BLACKSTONE), crying = block("crying_obsidian", obsidian), netherrack = block("netherrack", B.STONE), magma = block("magma_block", B.STONE);
      floor(cx - 4, cz - 3, 9, 7, block("blackstone", B.BLACKSTONE));
      for (let y = 1; y <= 6; y++) for (const x of [-3, 3]) set(cx + x, baseY + y, cz, (y === 3 && x === 3) ? crying : obsidian);
      for (let x = -3; x <= 3; x++) for (const y of [1, 6]) set(cx + x, baseY + y, cz, obsidian);
      set(cx - 3, baseY + 1, cz, crying); set(cx + 3, baseY + 6, cz, crying);
      for (let x = -1; x <= 1; x++) set(cx + x, baseY + 1, cz + 2, netherrack);
      set(cx, baseY + 1, cz + 2, magma);
    } else if (kind === "swamp_hut") {
      const dark = block("spruce_planks", planks), fence = block("spruce_fence", log);
      floor(cx - 3, cz - 3, 7, 7, dark);
      for (let y = 1; y <= 4; y++) for (const [x,z] of [[-3,-3],[3,-3],[-3,3],[3,3]]) set(cx+x,baseY+y,cz+z,log);
      for (let z=-2;z<=2;z++) for(let x=-2;x<=2;x++) if(Math.abs(x)===2||Math.abs(z)===2) set(cx+x,baseY+3,cz+z,dark);
      for (let z=-3;z<=3;z++) for(let x=-3;x<=3;x++) if(Math.abs(x)+Math.abs(z)<=5) set(cx+x,baseY+5,cz+z,block("spruce_stairs",dark));
      for (const [x,z] of [[-4,-3],[4,-3],[-4,3],[4,3]]) { set(cx+x,baseY+1,cz+z,fence); set(cx+x,baseY+2,cz+z,fence); }
    } else if (kind === "pillager_outpost") {
      const stripped = block("stripped_spruce_log", log), fence = block("dark_oak_fence", planks);
      floor(cx-3,cz-3,7,7,cobble);
      for(let y=1;y<=10;y++) for(const [x,z] of [[-3,-3],[3,-3],[-3,3],[3,3]]) set(cx+x,baseY+y,cz+z,stripped);
      for(let y=1;y<=7;y++) for(let z=-2;z<=2;z++) for(let x=-2;x<=2;x++) if(Math.abs(x)===2||Math.abs(z)===2) set(cx+x,baseY+y,cz+z,planks);
      for(let z=-3;z<=3;z++) for(let x=-3;x<=3;x++) set(cx+x,baseY+10,cz+z,block("dark_oak_planks",planks));
      for(let x=-2;x<=2;x++) for(let z=-2;z<=2;z++) if(x===-2||x===2||z===-2||z===2) set(cx+x,baseY+11,cz+z,fence);
    } else if (kind === "shipwreck") {
      const wood = block("spruce_planks", planks), log = block("spruce_log", B.LOG);
      for(let y=0;y<=3;y++) for(let z=-6;z<=6;z++) for(let x=-3;x<=3;x++) {
        const edge=Math.abs(x), taper=Math.abs(z)>4?1:3;
        if(edge<=Math.max(1,taper-y/2) && (y===0 || edge>=Math.max(1,taper-y/2)-1)) set(cx+x,baseY+y,cz+z,wood);
      }
      for(let y=1;y<=5;y++) set(cx,baseY+y,cz,log);
      for(let x=-4;x<=4;x++) set(cx+x,baseY+5,cz,block("white_wool",snow));
    } else if (kind === "ocean_ruin") {
      const brick = block("stone_bricks", B.BRICK), moss = block("mossy_stone_bricks", brick), cracked = block("cracked_stone_bricks", brick);
      floor(cx-4,cz-4,9,9,moss);
      for(let y=1;y<=4;y++) for(let z=-4;z<=4;z++) for(let x=-4;x<=4;x++) if((Math.abs(x)===4||Math.abs(z)===4) && rand2(seed+9203,x+cx,z+cz)>.25) set(cx+x,baseY+y,cz+z,rand2(seed+9209,x+cx,z+cz)<.45?moss:brick);
      for(const [x,z] of [[-2,-2],[2,-2],[-2,2],[2,2]]) set(cx+x,baseY+5,cz+z,cracked);
    } else if (kind === "mineshaft") {
      const beam = block("oak_fence", log), rail = block("rail", planks);
      for(let x=-7;x<=7;x++) { set(cx+x,baseY+3,cz-2,log); set(cx+x,baseY+3,cz+2,log); set(cx+x,baseY+4,cz-2,beam); set(cx+x,baseY+4,cz+2,beam); if(x%3===0) set(cx+x,baseY+5,cz,log); }
      for(let x=-7;x<=7;x++) set(cx+x,baseY,cz,rail);
    } else if (kind === "stronghold") {
      const strongholdBrick = block("stone_bricks", B.BRICK);
      // The portal floor is placed at the local surface height, never 16 blocks below it.
      const y0 = baseY;
      // Flatten/support the room footprint and the three-wide approach path. This
      // removes overburden above the roof and connects the corridor to open terrain.
      for (let z = -5; z <= 5; z++) for (let x = -7; x <= 7; x++) {
        const terrainY = heightAt(seed, cx + x, cz + z);
        if (terrainY < y0) for (let y = terrainY + 1; y < y0; y++) set(cx + x, y, cz + z, strongholdBrick);
        else if (terrainY > y0 + 5) for (let y = y0 + 6; y <= terrainY + 1; y++) set(cx + x, y, cz + z, B.AIR);
      }
      for (let z = -6; z >= -24; z--) for (let x = -1; x <= 1; x++) {
        const terrainY = heightAt(seed, cx + x, cz + z);
        if (terrainY < y0) for (let y = terrainY + 1; y <= y0; y++) set(cx + x, y, cz + z, strongholdBrick);
        else if (terrainY > y0) for (let y = y0 + 1; y <= terrainY + 1; y++) set(cx + x, y, cz + z, B.AIR);
        for (let y = y0 + 1; y <= y0 + 3; y++) set(cx + x, y, cz + z, B.AIR);
      }
      const frameForFacing = (facing) =>
        minecraftBlockVariantId("minecraft:end_portal_frame", { eye: "false", facing })
        ?? block("end_portal_frame", strongholdBrick);
      for (const [x, y, z, id] of strongholdPortalRoomPlacements(cx, cz, y0, strongholdBrick, frameForFacing)) {
        set(x, y, z, id);
      }
    } else if (kind === "trial_chambers" || kind === "ancient_city") {
      const deepBrick = kind === "ancient_city" ? block("deepslate_bricks", bricks) : block("tuff_bricks", bricks);
      const accent = kind === "ancient_city" ? block("sculk", B.BLACKSTONE) : block("copper_block", smooth);
      const y0 = baseY - (kind === "ancient_city" ? 18 : 12);
      for (let z = -5; z <= 5; z++) for (let x = -7; x <= 7; x++) {
        set(cx + x, y0, cz + z, deepBrick);
        if (Math.abs(x) === 7 || Math.abs(z) === 5) for (let y = 1; y <= 4; y++) set(cx + x, y0 + y, cz + z, deepBrick);
      }
      for (let x = -2; x <= 2; x++) { set(cx + x, y0 + 1, cz - 5, B.AIR); set(cx + x, y0 + 2, cz - 5, B.AIR); }
      for (let x = -5; x <= 5; x += 5) for (let z = -3; z <= 3; z += 3) set(cx + x, y0 + 4, cz + z, accent);
    } else if (kind === "monument") {
      const prism = block("prismarine", bricks), dark = block("dark_prismarine", mossy), seaLantern = block("sea_lantern", glass);
      floor(cx-6,cz-6,13,13,prism);
      for(let y=1;y<=7;y++) for(const [x,z] of [[-6,-6],[6,-6],[-6,6],[6,6]]) set(cx+x,baseY+y,cz+z,dark);
      for(let y=1;y<=4;y++) for(let x=-4;x<=4;x++) { set(cx+x,baseY+y,cz-4,prism); set(cx+x,baseY+y,cz+4,prism); }
      set(cx,baseY+5,cz,seaLantern);
    } else if (kind === "mansion") {
      const wood = block("dark_oak_planks", planks), log = block("dark_oak_log", B.LOG);
      for(let floorNo=0;floorNo<3;floorNo++) {
        const y=baseY+floorNo*4;
        floor(cx-7,cz-5,15,11,wood);
        for(let z=-5;z<=5;z++) for(let x=-7;x<=7;x++) if(Math.abs(x)===7||Math.abs(z)===5) for(let dy=1;dy<=3;dy++) set(cx+x,y+dy,cz+z,dy===3?log:wood);
      }
      for(let x=-8;x<=8;x++) for(let z=-6;z<=6;z++) if(Math.abs(x)===8||Math.abs(z)===6) set(cx+x,baseY+12,cz+z,wood);
    } else if (kind === "abandoned_camp") {
      floor(cx - 4, cz - 3, 9, 7, dirt);
      for (let side = -1; side <= 1; side += 2) for (let z = -2; z <= 2; z++) set(cx + side * 3, baseY + 2, cz + z, planks);
      for (let z = -2; z <= 2; z++) for (let x = -3; x <= 3; x++) if (Math.abs(x) + Math.abs(z) <= 4) set(cx + x, baseY + 3, cz + z, block("white_wool", snow));
      set(cx, baseY + 1, cz, block("campfire", cobble));
    }
  }

  function addStructures(d, ox, oz, seed) {
    const region = 128, minGX = Math.floor((ox - 32) / region), maxGX = Math.floor((ox + S + 31) / region);
    const minGZ = Math.floor((oz - 32) / region), maxGZ = Math.floor((oz + S + 31) / region);
    for (let gz = minGZ; gz <= maxGZ; gz++) for (let gx = minGX; gx <= maxGX; gx++) {
      const roll = rand2(seed + 14001, gx, gz); if (roll > .24) continue;
      const cx = gx * region + 24 + Math.floor(rand2(seed + 14003, gx, gz) * 80);
      const cz = gz * region + 24 + Math.floor(rand2(seed + 14009, gx, gz) * 80);
      const biome = biomeAt(seed, cx, cz), h = heightAt(seed, cx, cz);
      let kind = null;
      if (["desert", "badlands", "eroded_badlands", "wooded_badlands"].includes(biome)) kind = roll < .06 ? "desert_pyramid" : "desert_well";
      else if (["snowy_plains", "snowy_taiga", "ice_spikes", "grove"].includes(biome)) kind = "igloo";
      else if (["jungle", "bamboo_jungle", "sparse_jungle"].includes(biome)) kind = "jungle_temple";
      else if (["swamp", "mangrove_swamp"].includes(biome)) kind = "swamp_hut";
      else if (["beach", "stony_shore", "ocean", "deep_ocean", "cold_ocean", "warm_ocean", "lukewarm_ocean"].includes(biome)) kind = roll < .12 ? "shipwreck" : "ocean_ruin";
      else if (["pale_garden", "dappled_forest"].includes(biome)) kind = "abandoned_camp";
      else if (biome === "dark_forest" && roll < .08) kind = "mansion";
      else if (["plains", "forest", "birch_forest", "taiga", "savanna", "meadow"].includes(biome)) kind = roll < .06 ? "pillager_outpost" : "village";
      else if (["windswept_forest", "old_growth_birch_forest", "old_growth_pine_taiga", "old_growth_spruce_taiga"].includes(biome)) kind = "mineshaft";
      else if (roll < .04) kind = "ruined_portal";
      else if (roll < .10) kind = "stronghold";
      else if (roll < .18) kind = "trial_chambers";
      const underwater = ["shipwreck", "ocean_ruin"].includes(kind);
      if (!kind || (!underwater && h <= SEA + 1) || h >= H - 12) continue;
      // Avoid dramatically sloped foundations; structure placement remains deterministic at chunk borders.
      let minH = h, maxH = h;
      for (const [dx, dz] of [[-5,0],[5,0],[0,-5],[0,5],[-3,-3],[3,3]]) { const y = heightAt(seed, cx + dx, cz + dz); minH = Math.min(minH, y); maxH = Math.max(maxH, y); }
      if (maxH - minH > 4) continue;
      // Stronghold portal entrance extends 24 blocks from its deterministic center.
      if (cx + 24 < ox || cx - 24 >= ox + S || cz + 24 < oz || cz - 24 >= oz + S) continue;
      buildStructure(d, ox, oz, seed, cx, cz, kind, h);
    }
  }

  function generateChunkLegacy(seed, cx, cz, v) {
    const data = new Uint16Array(V), ox = cx * S, oz = cz * S;
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const wx = ox + x, wz = oz + z, h = heightAt(seed, wx, wz), biome = biomeAt(seed, wx, wz, v), coast = h <= SEA + 3;
      for (let y = 0; y <= h; y++) {
        let id = B.STONE;
        if (y === 0) id = B.BEDROCK;
        else if (y === h) id = v === 1 ? (h >= 46 ? B.SNOW : h <= SEA + 1 ? B.SAND : B.GRASS) : (coast || biome === "desert" ? B.SAND : biome === "snowy" ? B.SNOW : B.GRASS);
        else if (y >= h - 3) id = v === 1 ? (h <= SEA + 1 ? B.SAND : h >= 46 ? B.STONE : B.DIRT) : (coast || biome === "desert" ? B.SAND : h >= 46 ? B.STONE : B.DIRT);
        else if (v === 1 && y < h - 3 && y > 1 && rand2(seed + 5, wx + y * 7919, wz - y * 104729) < .012) id = B.ORE;
        else if (v === 1 && y < h - 4 && y > 1 && rand2(seed + 6, wx - y * 3571, wz + y * 6803) < .006) id = B.GRAVEL;
        else if (v !== 1 && y > 1 && rand3(seed + 6, wx, y, wz) < .007) id = B.GRAVEL;
        data[idx(x, y, z)] = id;
      }
      for (let y = h + 1; y <= SEA; y++) data[idx(x, y, z)] = B.WATER;
    }
    if (v !== 1) {
      veins(data, ox, oz, seed, B.COAL_ORE, 1103, .095, Math.min(42, H - 8));
      veins(data, ox, oz, seed, B.IRON_ORE, 2207, .066, Math.min(31, H - 8));
      veins(data, ox, oz, seed, B.GOLD_ORE, 3313, .032, Math.min(17, H - 8));
      for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
        const wx = ox + x, wz = oz + z, h = heightAt(seed, wx, wz);
        for (let y = 4; y < h - 4; y++) if (cave(seed, wx, y, wz)) data[idx(x, y, z)] = B.AIR;
      }
    }
    for (let z = oz - 2; z < oz + S + 2; z++) for (let x = ox - 2; x < ox + S + 2; x++) {
      const h = heightAt(seed, x, z), th = treeAt(seed, x, z, h, v); if (!th) continue;
      for (let i = 1; i <= th; i++) put(data, ox, oz, x, h + i, z, B.LOG, true);
      for (let dy = th - 2; dy <= th + 1; dy++) {
        const radius = dy >= th ? 1 : 2;
        for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
          if (radius === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
          put(data, ox, oz, x + dx, h + dy + 1, z + dz, B.LEAVES, false);
        }
      }
    }
    return data;
  }

  function generateChunkV3(seed, cx, cz, version = 3) {
    const v = normalizeWorldgenVersion(version);
    if (v !== 3) return generateChunkLegacy(seed, cx, cz, v);
    const data = new Uint16Array(V), ox = cx * S, oz = cz * S;
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const wx = ox + x, wz = oz + z, h = heightAt(seed, wx, wz), biome = v === 1 ? "legacy" : biomeAt(seed, wx, wz, v), coast = h <= SEA + 3;
      const [topBlock, subBlock] = v === 1 ? [h >= 46 ? B.SNOW : h <= SEA + 1 ? B.SAND : B.GRASS, h <= SEA + 1 ? B.SAND : h >= 46 ? B.STONE : B.DIRT] : surfaceFor(biome);
      const baseStone = block("stone", B.STONE), bedrock = block("bedrock", B.BEDROCK);
      for (let y = 0; y <= h; y++) {
        let id = baseStone;
        if (y === 0) id = bedrock;
        else if (y === h) id = v === 1 ? topBlock : (coast && !biome.includes("desert") ? block("sand", B.SAND) : topBlock);
        else if (y >= h - 3) id = y === h - 1 && (biome === "desert" || biome.includes("badlands")) ? block("sandstone", B.SANDSTONE) : subBlock;
        else if (v === 1 && y > 1 && rand2(seed + 5, wx + y * 7919, wz - y * 104729) < .012) id = B.ORE;
        else if (v !== 1 && y > 1 && rand3(seed + 6, wx, y, wz) < .007) id = B.GRAVEL;
        data[idx(x, y, z)] = id;
      }
      for (let y = h + 1; y <= SEA; y++) data[idx(x, y, z)] = block("water", B.WATER);
    }

    if (v !== 1) {
      veins(data, ox, oz, seed, block("coal_ore", B.COAL_ORE), 1103, .095, Math.min(42, H - 8));
      veins(data, ox, oz, seed, block("iron_ore", B.IRON_ORE), 2207, .066, Math.min(31, H - 8));
      veins(data, ox, oz, seed, block("gold_ore", B.GOLD_ORE), 3313, .032, Math.min(17, H - 8));
      for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
        const wx = ox + x, wz = oz + z, h = heightAt(seed, wx, wz);
        for (let y = 4; y < h - 4; y++) if (cave(seed, wx, y, wz)) {
          data[idx(x, y, z)] = B.AIR;
          const caveBiome = caveBiomeAt(seed, wx, y, wz);
          if (caveBiome === "lush_caves" && y > 4 && data[idx(x, y - 1, z)] !== B.AIR && rand3(seed + 15001, wx, y, wz) < .08) data[idx(x, y - 1, z)] = block("moss_block", B.GRASS);
          else if (caveBiome === "dripstone_caves" && y > 4 && data[idx(x, y - 1, z)] !== B.AIR && rand3(seed + 15007, wx, y, wz) < .04) data[idx(x, y - 1, z)] = block("pointed_dripstone", B.STONE);
          else if (caveBiome === "deep_dark" && y > 4 && data[idx(x, y - 1, z)] !== B.AIR && rand3(seed + 15011, wx, y, wz) < .06) data[idx(x, y - 1, z)] = block("sculk", B.BLACKSTONE);
          else if (caveBiome === "sulfur_caves" && y > 4 && data[idx(x, y - 1, z)] !== B.AIR && rand3(seed + 15013, wx, y, wz) < .04) data[idx(x, y - 1, z)] = block("sulfur_block", B.GLOWSTONE);
        }
      }
    }

    for (let z = oz - 2; z < oz + S + 2; z++) for (let x = ox - 2; x < ox + S + 2; x++) {
      const h = heightAt(seed, x, z), biome = v === 1 ? "legacy" : biomeAt(seed, x, z, v);
      addTree(data, ox, oz, seed, x, z, h, biome, v);
    }
    if (v !== 1) addStructures(data, ox, oz, seed);
    return data;
  }

  function generateChunk(seed, cx, cz, version = WORLDGEN_VERSION) {
    const v = normalizeWorldgenVersion(version);
    if (v === 1 || v === 2) return generateChunkLegacy(seed, cx, cz, v);
    if (v === 3) return generateChunkV3(seed, cx, cz, 3);
    return generateChunkV4(seed, cx, cz, v);
  }
  function caveBiomeAt(seed, x, y, z, version = WORLDGEN_VERSION) {
    const normalized = normalizeWorldgenVersion(version);
    return normalized >= 12 ? caveBiomeAtV12(seed, x, y, z)
      : normalized >= 11 ? caveBiomeAtV11(seed, x, y, z)
        : normalized >= 10 ? caveBiomeAtV10(seed, x, y, z)
        : normalized >= 9 ? caveBiomeAtV9(seed, x, y, z)
        : normalized >= 8 ? caveBiomeAtV8(seed, x, y, z)
          : caveBiomeAtV4(seed, x, y, z);
  }
  return { rand2, heightAt, biomeAt, treeAt, caveBiomeAt, caveAt: caveV4, generateChunk, biomeIds: MINECRAFT_BIOME_IDS };
}

// Simplified, deterministic dimension generators; biome registry IDs are vanilla 26.3 names.
export function createDimensionWorldgen({ blocks: B, blockIds = {}, chunkSize: S, chunkVolume: V, worldHeight: H }) {
  const idx = (x, y, z) => (y * S + z) * S + x, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const block = (name, fallback) => Number.isInteger(blockIds[`minecraft:${name}`]) ? blockIds[`minecraft:${name}`] : fallback;
  let netherDensitySeed = null;
  let netherDensityRuntime = null;
  function netherDensityFor(seed) {
    if (netherDensitySeed !== seed || !netherDensityRuntime) {
      netherDensityRuntime = createMinecraft263NetherDensity(seed);
      netherDensitySeed = seed;
    }
    return netherDensityRuntime;
  }
  function netherBiome(seed, x, z) {
    const heat = fbm(seed + 5101, x / 180, z / 180, 3), moisture = fbm(seed + 7103, x / 140, z / 140, 3), ridge = Math.abs(fbm(seed + 9109, x / 42, z / 42, 3) - .5);
    if (ridge > .24) return "basalt_deltas"; if (moisture < .35) return "soul_sand_valley"; if (heat > .58) return "crimson_forest"; if (heat < .43) return "warped_forest"; return "nether_wastes";
  }
  function islandColumn(seed, x, z) {
    const radial = Math.hypot(x, z), warp = (fbm(seed + 2201, x / 28, z / 28, 3) - .5) * 9, d = radial + warp, radius = END_CONTINENT_RADIUS;
    if (d < radius) return { d, radius, center: END_CENTER_SURFACE_Y, main: true };
    const cell = 128, gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    for (let cz = gz - 1; cz <= gz + 1; cz++) for (let cx = gx - 1; cx <= gx + 1; cx++) {
      const px = cx * cell + (rand2(seed + 2309, cx, cz) - .5) * 70, pz = cz * cell + (rand2(seed + 2311, cx, cz) - .5) * 70;
      if (Math.hypot(px, pz) < END_OUTER_ISLAND_MIN_DISTANCE) continue;
      const r = 9 + rand2(seed + 2317, cx, cz) * 14, dd = Math.hypot(x - px, z - pz) + (fbm(seed + 2323, x / 15, z / 15, 2) - .5) * 4;
      if (dd < r) return { d: dd, radius: r, center: 29 + Math.floor((rand2(seed + 2333, cx, cz) - .5) * 10), outer: true };
    }
    return null;
  }
  function addNetherStructures(data, seed, ox, oz) {
    const region = 192, minGX = Math.floor((ox - 24) / region), maxGX = Math.floor((ox + S + 23) / region);
    const minGZ = Math.floor((oz - 24) / region), maxGZ = Math.floor((oz + S + 23) / region);
    const set = (x,y,z,id) => { const lx=x-ox,lz=z-oz; if(lx>=0&&lx<S&&lz>=0&&lz<S&&y>=1&&y<H) data[idx(lx,y,lz)]=id; };
    for(let gz=minGZ;gz<=maxGZ;gz++) for(let gx=minGX;gx<=maxGX;gx++) {
      const roll=rand2(seed+42001,gx,gz); if(roll>.075) continue;
      const x=gx*region+48+Math.floor(rand2(seed+42003,gx,gz)*96), z=gz*region+48+Math.floor(rand2(seed+42007,gx,gz)*96);
      const biome=netherBiome(seed,x,z), y=24+Math.floor(rand2(seed+42011,gx,gz)*12);
      if(Math.abs(fbm(seed+42013,x/40,z/40,2)-.5)>.22) continue;
      if(roll<.025) {
        const black=block("blackstone",B.BLACKSTONE), bricks=block("polished_blackstone_bricks",black), gold=block("gold_block",block("glowstone",B.GLOWSTONE));
        for(let dz=-6;dz<=6;dz++) for(let dx=-6;dx<=6;dx++) set(x+dx,y,z+dz,black);
        for(let dy=1;dy<=7;dy++) for(const [dx,dz] of [[-5,-5],[5,-5],[-5,5],[5,5]]) set(x+dx,y+dy,z+dz,bricks);
        for(let dx=-2;dx<=2;dx++) set(x+dx,y+3,z,gold);
        for(let dz=-5;dz<=5;dz++) { set(x-5,y+8,z+dz,bricks); set(x+5,y+8,z+dz,bricks); }
      } else if(roll<.055) {
        const brick=block("nether_bricks",B.NETHERRACK), fence=block("nether_brick_fence",brick);
        for(let dx=-10;dx<=10;dx++) { set(x+dx,y,z,brick); if(dx%5===0) { set(x+dx,y+1,z-1,fence); set(x+dx,y+1,z+1,fence); } }
        for(const dx of [-8,8]) for(let dy=1;dy<=8;dy++) for(let dz=-3;dz<=3;dz++) { set(x+dx,y+dy,z+dz,brick); if(dy===8) set(x+dx,y+dy+1,z+dz,fence); }
      } else if(biome!="basalt_deltas") {
        const bone=block("bone_block",B.NETHERRACK);
        for(let n=-5;n<=5;n++) { set(x+n,y,z,bone); if(n%3===0) set(x+n,y+1,z+2,bone); }
      }
    }
  }

  function addEndStructures(data, seed, ox, oz) {
    const region=128,minGX=Math.floor((ox-30)/region),maxGX=Math.floor((ox+S+29)/region),minGZ=Math.floor((oz-30)/region),maxGZ=Math.floor((oz+S+29)/region);
    const set=(x,y,z,id)=>{const lx=x-ox,lz=z-oz;if(lx>=0&&lx<S&&lz>=0&&lz<S&&y>=1&&y<H)data[idx(lx,y,lz)]=id;};
    const brick=block("end_stone_bricks",B.END_STONE),purpur=block("purpur_block",brick),pillar=block("purpur_pillar",purpur),rod=block("end_rod",B.GLOWSTONE);
    for(let gz=minGZ;gz<=maxGZ;gz++) for(let gx=minGX;gx<=maxGX;gx++) {
      if(rand2(seed+43001,gx,gz)>.18) continue;
      const x=gx*region+(rand2(seed+43003,gx,gz)-.5)*70,z=gz*region+(rand2(seed+43007,gx,gz)-.5)*70;
      if(Math.hypot(x,z)<END_OUTER_ISLAND_MIN_DISTANCE) continue;
      const col=islandColumn(seed,x,z); if(!col?.outer) continue;
      const base=clamp(col.center+Math.floor((fbm(seed+2401,x/11,z/11,2)-.5)*3)+col.radius*.65,12,H-15);
      for(let dz=-4;dz<=4;dz++) for(let dx=-4;dx<=4;dx++) set(x+dx,base,z+dz,brick);
      for(let dy=1;dy<=10;dy++) for(const [dx,dz] of [[-3,-3],[3,-3],[-3,3],[3,3]]) set(x+dx,base+dy,z+dz,purpur);
      for(let dx=-2;dx<=2;dx++) for(let dz=-2;dz<=2;dz++) if(Math.abs(dx)+Math.abs(dz)<=3) set(x+dx,base+11,z+dz,pillar);
      set(x,base+12,z,rod);
    }
  }

  // 26.3 nether_cave.json uses the same CaveWorldCarver algorithm, with
  // nether-specific height and radius settings.
  function carveMinecraft263NetherCaves(data, seed, targetCx, targetCz, ox, oz) {
    const maxDistance = (4 * 2 - 1) * 16;
    const netherrack = block("netherrack", B.NETHERRACK);
    const basalt = block("basalt", B.BASALT);
    const blackstone = block("blackstone", B.BLACKSTONE);
    const lava = block("lava", B.LAVA);
    const replaceable = new Set([netherrack, basalt, blackstone].filter(Boolean));
    const targetMiddleX = targetCx * S + Math.floor(S / 2);
    const targetMiddleZ = targetCz * S + Math.floor(S / 2);
    const minSourceX = targetCx - 8, maxSourceX = targetCx + 8;
    const minSourceZ = targetCz - 8, maxSourceZ = targetCz + 8;

    const carveEllipsoid = (centerX, centerY, centerZ, horizontalRadius, verticalRadius, floorLevel) => {
      if (!(horizontalRadius > 0) || !(verticalRadius > 0)) return;
      const padding = 16 + 2 * horizontalRadius;
      if (Math.abs(centerX - targetMiddleX) > padding || Math.abs(centerZ - targetMiddleZ) > padding) return;
      const minX = Math.max(Math.floor(centerX - horizontalRadius) - ox - 1, 0);
      const maxX = Math.min(Math.floor(centerX + horizontalRadius) - ox, S - 1);
      const minZ = Math.max(Math.floor(centerZ - horizontalRadius) - oz - 1, 0);
      const maxZ = Math.min(Math.floor(centerZ + horizontalRadius) - oz, S - 1);
      const minY = Math.max(Math.floor(centerY - verticalRadius) - 1, 1);
      const maxY = Math.min(Math.floor(centerY + verticalRadius) + 1, H - 8);
      for (let lx = minX; lx <= maxX; lx++) {
        const nx = (ox + lx + 0.5 - centerX) / horizontalRadius;
        for (let lz = minZ; lz <= maxZ; lz++) {
          const nz = (oz + lz + 0.5 - centerZ) / horizontalRadius;
          if (nx * nx + nz * nz >= 1) continue;
          for (let y = maxY; y > minY; y--) {
            const ny = (y - 0.5 - centerY) / verticalRadius;
            if (ny <= floorLevel || nx * nx + ny * ny + nz * nz >= 1) continue;
            const at = idx(lx, y, lz);
            if (!replaceable.has(data[at])) continue;
            data[at] = y <= 32 ? lava : B.AIR;
          }
        }
      }
    };

    const createTunnel = (random, x, y, z, thickness, yaw, pitch, startStep, steps, startVerticalMultiplier, floorLevel, horizontalMultiplier = 1.0, verticalMultiplier = 1.0) => {
      const maxStep = random.nextInt(Math.floor(steps / 2)) + Math.floor(steps / 4);
      const carveWide = random.nextInt(6) === 0;
      let yawDelta = 0, pitchDelta = 0;
      for (let step = startStep; step < steps; step++) {
        const progress = f32(f32(PI_F * step) / steps);
        const horizontalRadius = 1.5 + f32(sinF(progress) * thickness);
        const verticalRadius = horizontalRadius * startVerticalMultiplier * verticalMultiplier;
        const cosPitch = cosF(pitch);
        x += f32(cosF(yaw) * cosPitch);
        y += sinF(pitch);
        z += f32(sinF(yaw) * cosPitch);
        pitch = f32(pitch * (carveWide ? 0.92 : 0.7));
        pitch = f32(pitch + f32(pitchDelta * 0.1));
        yaw = f32(yaw + f32(yawDelta * 0.1));
        yawDelta = f32(yawDelta * 0.9);
        pitchDelta = f32(pitchDelta * 0.75);
        yawDelta = f32(yawDelta + f32(f32(f32(random.nextFloat() - random.nextFloat()) * random.nextFloat()) * 2));
        pitchDelta = f32(pitchDelta + f32(f32(f32(random.nextFloat() - random.nextFloat()) * random.nextFloat()) * 4));
        if (step === maxStep && thickness > 1) {
          const firstSeed = random.nextLong();
          const firstThickness = f32(f32(random.nextFloat() * 0.5) + 0.5);
          createTunnel(createLegacyRandom(firstSeed), x, y, z, firstThickness, f32(yaw - HALF_PI_F), f32(pitch / 3), step, steps, 1.0, floorLevel, horizontalMultiplier, verticalMultiplier);
          const secondSeed = random.nextLong();
          const secondThickness = f32(f32(random.nextFloat() * 0.5) + 0.5);
          createTunnel(createLegacyRandom(secondSeed), x, y, z, secondThickness, f32(yaw + HALF_PI_F), f32(pitch / 3), step, steps, 1.0, floorLevel, horizontalMultiplier, verticalMultiplier);
          return;
        }
        if (random.nextInt(4) === 0) continue;
        const dx = targetMiddleX - x, dz = targetMiddleZ - z;
        const remaining = steps - step;
        if (dx * dx + dz * dz - remaining * remaining > (thickness + 18) * (thickness + 18)) return;
        carveEllipsoid(x, y, z, horizontalRadius * horizontalMultiplier, verticalRadius, floorLevel);
      }
    };

    for (let sourceCx = minSourceX; sourceCx <= maxSourceX; sourceCx++) {
      for (let sourceCz = minSourceZ; sourceCz <= maxSourceZ; sourceCz++) {
        const random = createLargeFeatureRandom(seed, sourceCx, sourceCz);
        if (random.nextFloat() > 0.2) continue;
        const count = veryBiasedToBottomInt(random, 0, 9);
        for (let attempt = 0; attempt < count; attempt++) {
          const x = sourceCx * S + random.nextInt(16);
          const y = random.nextInt(Math.max(1, H - 1));
          const z = sourceCz * S + random.nextInt(16);
          let branchCount = 1;
          if (random.nextInt(4) === 0) {
            const roomRadius = f32(1 + f32(random.nextFloat() * 6));
            const roomVerticalMultiplier = uniformFloat(random, 0.5, 0.5);
            const roomHorizontalRadius = 1.5 + sinF(f32(1.5707963705062866)) * roomRadius;
            carveEllipsoid(x, y + 1, z, roomHorizontalRadius, roomHorizontalRadius * roomVerticalMultiplier, -0.7);
            branchCount += 1 + random.nextInt(4);
          }
          for (let branch = 0; branch < branchCount; branch++) {
            const yaw = f32(random.nextFloat() * TWO_PI_F);
            const pitch = f32(f32(random.nextFloat() - 0.5) / 4);
            const horizontalMultiplier = uniformFloat(random, 1.0, 1.0);
            const verticalMultiplier = uniformFloat(random, 1.0, 1.0);
            const floorLevel = uniformFloat(random, -0.7, -0.7);
            const thickness = trapezoidFloat(random, 0, 6, 2);
            const steps = maxDistance - random.nextInt(Math.floor(maxDistance / 4));
            const tunnelSeed = random.nextLong();
            createTunnel(createLegacyRandom(tunnelSeed), x, y, z, thickness, yaw, pitch, 0, steps, 5.0, floorLevel, horizontalMultiplier, verticalMultiplier);
          }
        }
      }
    }
  }

  function generateNether(seed, cx, cz) {
    const data = new Uint16Array(V), ox = cx * S, oz = cz * S;
    const density = netherDensityFor(seed);
    const gridX = Math.ceil(S / 4) + 1;
    const gridZ = Math.ceil(S / 4) + 1;
    const gridY = 17;
    const grid = new Float32Array(gridX * gridZ * gridY);
    const gridIndex = (gx, gy, gz) => (gy * gridZ + gz) * gridX + gx;

    // NoiseChunk's Nether final_density interpolates the pre-squeeze density
    // over the official 4x4x8 cells, then applies squeeze per block.
    for (let gy = 0; gy < gridY; gy++) {
      const sourceY = gy * 8;
      for (let gz = 0; gz < gridZ; gz++) {
        const worldZ = oz + gz * 4;
        for (let gx = 0; gx < gridX; gx++) {
          const worldX = ox + gx * 4;
          grid[gridIndex(gx, gy, gz)] = density.sampleDensityInput(worldX, sourceY, worldZ);
        }
      }
    }
    const lerp = (t, a, b) => Math.fround(a + Math.fround(t * Math.fround(b - a)));
    const interpolateDensity = (gx, gy, gz, tx, ty, tz) => {
      const i000 = grid[gridIndex(gx, gy, gz)];
      const i100 = grid[gridIndex(gx + 1, gy, gz)];
      const i010 = grid[gridIndex(gx, gy + 1, gz)];
      const i110 = grid[gridIndex(gx + 1, gy + 1, gz)];
      const i001 = grid[gridIndex(gx, gy, gz + 1)];
      const i101 = grid[gridIndex(gx + 1, gy, gz + 1)];
      const i011 = grid[gridIndex(gx, gy + 1, gz + 1)];
      const i111 = grid[gridIndex(gx + 1, gy + 1, gz + 1)];
      const z0 = lerp(tz, lerp(ty, lerp(tx, i000, i100), lerp(tx, i010, i110)),
        lerp(ty, lerp(tx, i001, i101), lerp(tx, i011, i111)));
      return z0;
    };
    const squeeze = value => {
      const v = Math.max(-1, Math.min(1, value));
      return v / 2 - (v * v * v) / 24;
    };
    const netherrack = block("netherrack", B.NETHERRACK);
    const lava = block("lava", B.LAVA);
    const bedrock = block("bedrock", B.BEDROCK);

    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const gxFloat = x / 4;
      const gzFloat = z / 4;
      const gx = Math.min(gridX - 2, Math.floor(gxFloat));
      const gz = Math.min(gridZ - 2, Math.floor(gzFloat));
      const tx = gxFloat - gx;
      const tz = gzFloat - gz;
      for (let y = 0; y < H; y++) {
        if (y === 0 || y === H - 1) {
          data[idx(x, y, z)] = bedrock;
          continue;
        }
        const sourceY = y * 128 / H;
        const gyFloat = sourceY / 8;
        const gy = Math.min(gridY - 2, Math.floor(gyFloat));
        const ty = gyFloat - gy;
        const finalDensity = squeeze(interpolateDensity(gx, gy, gz, tx, ty, tz));
        data[idx(x, y, z)] = finalDensity > 0
          ? netherrack
          : sourceY < 32 ? lava : B.AIR;
      }
    }

    // Apply the biome's Nether floor material to exposed upward-facing
    // netherrack surfaces. Cave floors are included, ceilings are untouched.
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const wx = ox + x, wz = oz + z;
      const biome = netherBiome(seed, wx, wz);
      for (let y = 1; y < H - 1; y++) {
        const at = idx(x, y, z);
        if (data[at] !== netherrack) continue;
        const above = data[idx(x, y + 1, z)];
        if (above !== B.AIR && above !== lava) continue;
        if (biome === "soul_sand_valley") {
          data[at] = rand3(seed + 4409, wx, y, wz) < 0.58
            ? block("soul_sand", netherrack)
            : block("soul_soil", netherrack);
        } else if (biome === "basalt_deltas") {
          data[at] = block("basalt", netherrack);
        } else if (biome === "crimson_forest") {
          data[at] = block("crimson_nylium", netherrack);
        } else if (biome === "warped_forest") {
          data[at] = block("warped_nylium", netherrack);
        }
      }
    }
    carveMinecraft263NetherCaves(data, seed, cx, cz, ox, oz);
    generateMinecraft263NetherOres({
      data, chunkX: cx, chunkZ: cz, seed, chunkSize: S, worldHeight: H, blockIds,
      sourceToLocalY: sourceY => sourceY,
      localToSourceY: localY => localY,
      biomeAt: (worldSeed, x, z) => netherBiome(worldSeed, x, z),
      // Nether's top bedrock is included in OCEAN_FLOOR_WG.
      surfaceHeightAt: () => H,
    });
    addNetherStructures(data, seed, ox, oz);
    return data;
  }
  function generateEnd(seed, cx, cz) {
    const data = new Uint16Array(V), ox = cx * S, oz = cz * S;
    const endStone = block("end_stone", B.END_STONE);
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const wx = ox + x, wz = oz + z, col = islandColumn(seed, wx, wz); if (!col) continue;
      if (col.main) {
        // Broad central continent: one constant walkable surface elevation, with
        // a thicker center and a tapered underside toward the coast.
        const taper = clamp(1 - col.d / col.radius, 0, 1);
        const depth = 7 + Math.floor(taper * 11);
        const bottom = Math.max(1, END_CENTER_SURFACE_Y - depth);
        for (let y = bottom; y <= END_CENTER_SURFACE_Y; y++) data[idx(x, y, z)] = endStone;
        continue;
      }
      const taper = clamp(1 - col.d / col.radius, 0, 1), thickness = 2 + Math.floor(taper * 15);
      const center = clamp(col.center + Math.floor((fbm(seed + 2401, wx / 11, wz / 11, 2) - .5) * 3), 8, H - 8), lo = Math.max(1, center - thickness), hi = Math.min(H - 1, center + thickness);
      for (let y = lo; y <= hi; y++) { const edge = Math.abs(y - center) / Math.max(1, thickness), hollow = Math.abs(noise3(seed + 2411, wx / 16, y / 10, wz / 16) - .5) > .39; if (edge < 1 && !hollow) data[idx(x, y, z)] = endStone; }
    }
    // Ten deterministic obsidian pillars around the central island; End Crystal
    // entities are spawned and persisted by the server when the dragon fight begins.
    const set=(x,y,z,id)=>{const lx=x-ox,lz=z-oz;if(lx>=0&&lx<S&&lz>=0&&lz<S&&y>=1&&y<H)data[idx(lx,y,lz)]=id;};
    const obsidian=block("obsidian",B.END_STONE),bars=block("iron_bars",B.END_STONE);
    const pillars=[[-36,-20,10],[-36,20,13],[-20,-36,16],[-20,36,9],[0,-42,18],[0,42,12],[20,-36,11],[20,36,17],[36,-20,14],[36,20,10]];
    for(const [px,pz,height] of pillars){
      for(let y=END_CENTER_SURFACE_Y;y<=END_CENTER_SURFACE_Y+height;y++)for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)set(px+dx,y,pz+dz,obsidian);
      if(bars){const cageY=END_CENTER_SURFACE_Y+height+1;for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)if(Math.abs(dx)+Math.abs(dz)===2)set(px+dx,cageY,pz+dz,bars);}
    }
    addEndStructures(data, seed, ox, oz);
    return data;
  }
  function biomeAt(seed, x, z, dimension) {
    if (dimension === "minecraft:the_nether") return netherBiome(seed, x, z);
    if (dimension === "minecraft:the_end") {
      const col = islandColumn(seed, x, z); if (!col) return "the_void";
      if (col.outer) return "small_end_islands";
      if (col.d < 10) return "end_highlands"; if (col.d < 25) return "end_midlands"; return "end_barrens";
    }
    return "plains";
  }
  function generateChunk(seed, cx, cz, dimension) {
    if (dimension === "minecraft:the_nether") return generateNether(seed, cx, cz);
    if (dimension === "minecraft:the_end") return generateEnd(seed, cx, cz);
    throw new RangeError("dimension generator only accepts Nether or End");
  }
  return { biomeAt, generateChunk };
}
