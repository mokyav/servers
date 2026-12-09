// Minecraft Java 26.3 Nether world generation adapted to Koruva's 16×16×128 chunks.
// Source settings are from the supplied client.zip (data version 5023):
// noise_settings/nether, nether/{temperature,vegetation}, nether/base_3d_noise,
// carver/nether_cave, material_rule/nether and the five Nether biome feature lists.
// Old versions remain on the legacy generator; this module is selected by worldgen version 12.
import { MINECRAFT_BIOME_DATA } from "../../shared/minecraft-worldgen-catalog.js";

const F = Math.fround;
const PI = Math.PI;
const PI_F = F(Math.PI);
const TWO_PI_F = F(Math.PI * 2);
const MASK64 = (1n << 64n) - 1n;
const GOLDEN = -7046029254386353131n;
const SILVER = 7640891576956012809n;
const MIX1 = -4658895280553007687n;
const MIX2 = -7723592293110705685n;
const INPUT_FACTOR = 1.0181268882175227;
const GRADIENTS = [
  [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
  [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
  [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1],
  [1,1,0],[0,-1,1],[-1,1,0],[0,-1,-1],
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const lerpF = (a, b, t) => F(b + F(t * F(a - b)));
const floorDiv = (n, d) => Math.floor(n / d);
const asU64 = value => BigInt.asUintN(64, value);
const asI64 = value => BigInt.asIntN(64, value);
const rotateLeft = (value, count) => {
  const x = asU64(value), n = BigInt(count);
  return asU64((x << n) | (x >> (64n - n)));
};
function mixStafford13(value) {
  let z = asU64(value);
  z = asU64((z ^ (z >> 30n)) * asU64(MIX1));
  z = asU64((z ^ (z >> 27n)) * asU64(MIX2));
  return asI64(z ^ (z >> 31n));
}
function upgradedSeed(seed) {
  const lo = asI64(asI64(seed) ^ SILVER);
  const hi = asI64(lo + GOLDEN);
  return [mixStafford13(lo), mixStafford13(hi)];
}
function createXoroshiro(seed) {
  const [lo, hi] = upgradedSeed(seed);
  let s0 = lo, s1 = hi;
  if ((s0 | s1) === 0n) { s0 = GOLDEN; s1 = SILVER; }
  const nextLong = () => {
    const a = s0, b = s1;
    const result = asI64(rotateLeft(asI64(a + b), 17) + a);
    const mixed = asI64(b ^ a);
    s0 = asI64(rotateLeft(a, 49) ^ mixed ^ (mixed << 21n));
    s1 = rotateLeft(mixed, 28);
    return result;
  };
  const nextBits = bits => asU64(nextLong()) >> BigInt(64 - bits);
  const nextFloat = () => F(Number(nextBits(24)) * 5.960464477539063e-8);
  const nextDouble = () => Number(nextBits(53)) * 1.1102230246251565e-16;
  const nextInt = bound => {
    if (!Number.isInteger(bound) || bound <= 0) throw new RangeError("Xoroshiro bound must be positive");
    const b = BigInt(bound);
    for (;;) {
      const bits = BigInt.asUintN(32, nextLong());
      const product = bits * b;
      const low = product & 0xffffffffn;
      if (low < b) {
        const threshold = (0x100000000n - b) % b;
        if (low < threshold) continue;
      }
      return Number(product >> 32n);
    }
  };
  return { nextLong, nextFloat, nextDouble, nextInt };
}
function createFeatureRandom(worldSeed, chunkX, chunkZ, featureIndex, step) {
  const base = createXoroshiro(worldSeed);
  const xMultiplier = base.nextLong() | 1n;
  const zMultiplier = base.nextLong() | 1n;
  const blockX = BigInt(chunkX * 16), blockZ = BigInt(chunkZ * 16);
  const decorationSeed = asI64((blockX * xMultiplier + blockZ * zMultiplier) ^ asI64(worldSeed));
  return createXoroshiro(asI64(decorationSeed + BigInt(featureIndex + 10000 * step)));
}

function createLegacyRandom(seed) {
  let state = (asI64(seed) ^ 25214903917n) & ((1n << 48n) - 1n);
  const nextBits = bits => {
    state = (state * 25214903917n + 11n) & ((1n << 48n) - 1n);
    return Number(state >> BigInt(48 - bits));
  };
  const nextInt = bound => {
    if (!Number.isInteger(bound) || bound <= 0) throw new RangeError("LegacyRandom bound must be positive");
    if ((bound & -bound) === bound) return Math.floor((bound * nextBits(31)) / 2147483648);
    let bits, value;
    do { bits = nextBits(31); value = bits % bound; }
    while (bits - value + (bound - 1) >= 2147483648);
    return value;
  };
  const nextLong = () => {
    const high = BigInt.asIntN(32, BigInt(nextBits(32)));
    const low = BigInt.asIntN(32, BigInt(nextBits(32)));
    return asI64((high << 32n) + low);
  };
  const nextFloat = () => F(nextBits(24) / 16777216);
  const nextDouble = () => (nextBits(26) * 134217728 + nextBits(27)) / 9007199254740992;
  const consumeCount = n => { for (let i = 0; i < n; i++) nextBits(32); };
  return { nextInt, nextLong, nextFloat, nextDouble, consumeCount };
}
function createLargeFeatureRandom(seed, chunkX, chunkZ) {
  const random = createLegacyRandom(seed);
  const a = random.nextLong(), b = random.nextLong();
  return createLegacyRandom(asI64((BigInt(chunkX) * a) ^ (BigInt(chunkZ) * b) ^ asI64(seed)));
}

function wrapNoise(value) {
  return Math.abs(value) < 16777215.999999998
    ? value
    : value - Math.floor(value / 33554432 + 0.5) * 33554432;
}
function smoothstep(value) {
  const t3 = F(F(value * value) * value);
  return F(t3 * F(F(value * F(F(value * 6) - 15)) + 10));
}
function noiseLerp(delta, start, end) {
  return F(start + F(delta * F(end - start)));
}
function computeFudgeY(originalY, relativeY, scale) {
  const limit = originalY >= 0 && originalY < relativeY ? originalY : relativeY;
  return Math.floor(limit / scale + 1e-7) * scale;
}
function createPerlin(random, smearY = 0) {
  const ox = random.nextDouble() * 256;
  const oy = random.nextDouble() * 256;
  const oz = random.nextDouble() * 256;
  const permutation = new Uint8Array(256);
  for (let i = 0; i < 256; i++) permutation[i] = i;
  for (let i = 0; i < 256; i++) {
    const j = random.nextInt(256 - i);
    const a = permutation[i];
    permutation[i] = permutation[i + j];
    permutation[i + j] = a;
  }
  const perm = value => permutation[value & 255];
  const dot = (index, x, y, z) => {
    const g = GRADIENTS[index & 15];
    return F(F(g[0] * x + g[1] * y) + g[2] * z);
  };
  function sampleAndLerp(ix, iy, iz, rx, ry, rz, smoothY) {
    const x0 = perm(ix), x1 = perm(ix + 1);
    const xy00 = perm(x0 + iy), xy01 = perm(x0 + iy + 1);
    const xy10 = perm(x1 + iy), xy11 = perm(x1 + iy + 1);
    const rx1 = F(rx - 1), ry1 = F(ry - 1), rz1 = F(rz - 1);
    const g000 = dot(perm(xy00 + iz), rx, ry, rz);
    const g100 = dot(perm(xy10 + iz), rx1, ry, rz);
    const g010 = dot(perm(xy01 + iz), rx, ry1, rz);
    const g110 = dot(perm(xy11 + iz), rx1, ry1, rz);
    const g001 = dot(perm(xy00 + iz + 1), rx, ry, rz1);
    const g101 = dot(perm(xy10 + iz + 1), rx1, ry, rz1);
    const g011 = dot(perm(xy01 + iz + 1), rx, ry1, rz1);
    const g111 = dot(perm(xy11 + iz + 1), rx1, ry1, rz1);
    const ax = smoothstep(rx), ay = smoothstep(smoothY), az = smoothstep(rz);
    const x00 = noiseLerp(ax, g000, g100), x10 = noiseLerp(ax, g010, g110);
    const x01 = noiseLerp(ax, g001, g101), x11 = noiseLerp(ax, g011, g111);
    return noiseLerp(az, noiseLerp(ay, x00, x10), noiseLerp(ay, x01, x11));
  }
  return {
    get(x, y, z) {
      const px = wrapNoise(x) + ox;
      const py = wrapNoise(y) + oy;
      const pz = wrapNoise(z) + oz;
      const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
      const rx = F(px - ix), ryDouble = py - iy, rz = F(pz - iz);
      const ry = smearY ? F(ryDouble - computeFudgeY(y, ryDouble, smearY)) : F(ryDouble);
      return sampleAndLerp(ix | 0, iy | 0, iz | 0, rx, ry, rz, F(ryDouble));
    },
  };
}
function createFbm(random, firstOctave, smearScaleY, valueFactor) {
  const octaveCount = -firstOctave + 1;
  let factor = 1;
  valueFactor /= Math.pow(2, octaveCount) - 1;
  const layers = [];
  for (let i = octaveCount - 1; i >= 0; i--) {
    layers.push({ noise: createPerlin(random, smearScaleY * factor), frequency: factor, amplitude: F(valueFactor) });
    factor /= 2;
    valueFactor *= 2;
  }
  return (x, y, z) => {
    let result = F(0);
    for (const layer of layers) {
      const value = layer.noise.get(x * layer.frequency, y * layer.frequency, z * layer.frequency);
      result = F(result + F(layer.amplitude * value));
    }
    return result;
  };
}
function createOldBlendedNetherNoise(seed) {
  const random = createLegacyRandom(seed);
  const xzMul = 684.412 * 0.25;
  const yMul = 684.412 * 0.375;
  const limitSmear = yMul * 8;
  const mainSmear = limitSmear / 60;
  const limit = 0.9999847412109375;
  const minLimit = createFbm(random, -15, limitSmear, limit);
  const maxLimit = createFbm(random, -15, limitSmear, limit);
  const main = createFbm(random, -7, mainSmear, 12.75);
  const mainXzMul = xzMul / 80;
  const mainYMul = yMul / 60;
  return (x, y, z) => {
    const sx = x * xzMul, sy = y * yMul, sz = z * xzMul;
    const choice = clamp(main(sx / mainXzMul, sy / mainYMul, sz / mainXzMul) + 0.5, 0, 1);
    return lerp(minLimit(sx, sy, sz) / 512, maxLimit(sx, sy, sz) / 512, choice);
  };
}
function normalNoiseNormalization(baseAmplitude, baseOctave, octaveCount, modifiers) {
  let amplitude = baseAmplitude * Math.pow(0.5, 1 - octaveCount) / (Math.pow(0.5, -octaveCount) - 1);
  const octaves = [];
  for (let i = 0; i < octaveCount; i++) {
    const mod = modifiers ? modifiers[i] : 1;
    if (mod !== 0) octaves.push({ index: baseOctave + i, frequency: Math.pow(2, baseOctave + i), amplitude: amplitude * mod });
    amplitude *= 0.5;
  }
  const target = octaves.reduce((sum, o) => sum + Math.abs(o.amplitude), 0);
  const deviation = Math.sqrt(octaves.reduce((sum, o) => {
    const v = 0.2702247831245211 * Math.abs(o.amplitude);
    return sum + v * v;
  }, 0));
  return { octaves, factor: deviation === 0 ? 0 : target / 3 / (deviation * Math.sqrt(2)) };
}
function createLegacyNetherNoise(seed, config) {
  const baseAmp = config.base_amplitude ?? 1;
  const count = config.octave_count ?? 1;
  const octave = config.base_octave;
  const modifiers = config.amplitude_modifiers?.length ? config.amplitude_modifiers : new Array(count).fill(1);
  const norm = normalNoiseNormalization(baseAmp, octave, count, modifiers);
  const random = createLegacyRandom(asI64(seed));
  const createFbmLayers = () => {
    const zero = -octave;
    const levels = new Array(count).fill(null);
    const unused = createPerlin(random);
    if (zero >= 0 && zero < count && modifiers[zero] !== 0) levels[zero] = unused;
    for (let i = zero - 1; i >= 0; i--) {
      if (i < count && modifiers[i] !== 0) levels[i] = createPerlin(random);
      else random.consumeCount(262);
    }
    if (zero < count - 1) throw new Error("Nether noise positive octaves are unsupported");
    let frequency = Math.pow(2, -zero);
    let valueFactor = Math.pow(2, count - 1) / (Math.pow(2, count) - 1);
    const layers = [];
    for (let i = 0; i < count; i++) {
      if (levels[i]) layers.push({ noise: levels[i], frequency, amplitude: F(valueFactor * modifiers[i]) });
      frequency *= 2;
      valueFactor /= 2;
    }
    return layers;
  };
  const first = createFbmLayers();
  const second = createFbmLayers();
  const valueFactor = F(norm.factor * baseAmp);
  const layers = [
    ...first.map(layer => ({ noise: layer.noise, frequency: layer.frequency, amplitude: F(layer.amplitude * valueFactor) })),
    ...second.map(layer => ({ noise: layer.noise, frequency: layer.frequency * INPUT_FACTOR, amplitude: F(layer.amplitude * valueFactor) })),
  ];
  return (x, y, z) => {
    let result = F(0);
    for (const layer of layers) {
      result = F(result + F(layer.amplitude * layer.noise.get(x * layer.frequency, y * layer.frequency, z * layer.frequency)));
    }
    return result;
  };
}

const NETHER_BIOME_NAMES = ["nether_wastes", "soul_sand_valley", "crimson_forest", "warped_forest", "basalt_deltas"];
const NETHER_CLIMATE_POINTS = [
  ["nether_wastes", 0, 0, 0],
  ["soul_sand_valley", 0, -0.5, 0],
  ["crimson_forest", 0.4, 0, 0],
  ["warped_forest", 0, 0.5, 0.375],
  ["basalt_deltas", -0.5, 0, 0.175],
];
function createNetherNoisePack(seed) {
  const key = BigInt.asIntN(64, BigInt(Math.trunc(seed)));
  const terrain = createOldBlendedNetherNoise(key);
  const temperature = createLegacyNetherNoise(key, { base_amplitude: 0.9494731054427981, base_octave: -7, octave_count: 2 });
  const vegetation = createLegacyNetherNoise(key + 1n, { base_amplitude: 0.9494731054427981, base_octave: -7, octave_count: 2 });
  return { terrain, temperature, vegetation };
}
function netherBiomeFromNoise(pack, x, z) {
  const temperature = pack.temperature(x * 0.25, 0, z * 0.25);
  const vegetation = pack.vegetation(x * 0.25, 0, z * 0.25);
  let best = "nether_wastes", bestDistance = Infinity;
  for (const [name, t, v, weirdness] of NETHER_CLIMATE_POINTS) {
    const dt = temperature - t, dv = vegetation - v;
    const distance = dt * dt + dv * dv + weirdness * weirdness;
    if (distance < bestDistance) { bestDistance = distance; best = name; }
  }
  return best;
}

// The Nether's five-biome feature lists are present in the 26.3 biome catalog.
// FeatureSorter supplies the indices used by WorldgenRandom#setFeatureSeed.
function sortNetherFeatures() {
  const nodes = new Map(), indices = new Map();
  let nextIndex = 0, maxStep = 0;
  const order = (a, b) => a.step - b.step || a.index - b.index;
  const node = (feature, step) => {
    const index = indices.get(feature);
    const key = step * 100000 + index;
    let value = nodes.get(key);
    if (!value) nodes.set(key, value = { feature, step, index, edges: [] });
    return value;
  };
  for (const biome of NETHER_BIOME_NAMES) {
    const featureSteps = MINECRAFT_BIOME_DATA[biome]?.features ?? [];
    const list = [];
    maxStep = Math.max(maxStep, featureSteps.length);
    featureSteps.forEach((features, step) => {
      for (const feature of features) {
        if (!indices.has(feature)) indices.set(feature, nextIndex++);
        list.push(node(feature, step));
      }
    });
    for (let i = 0; i < list.length - 1; i++) {
      const edges = list[i].edges;
      if (!edges.includes(list[i + 1])) edges.push(list[i + 1]);
    }
  }
  for (const value of nodes.values()) value.edges.sort(order);
  const all = [...nodes.values()].sort(order);
  const discovered = new Set(), visiting = new Set(), sorted = [];
  const visit = value => {
    if (discovered.has(value)) return false;
    if (visiting.has(value)) return true;
    visiting.add(value);
    for (const next of value.edges) if (visit(next)) return true;
    visiting.delete(value);
    discovered.add(value);
    sorted.push(value);
    return false;
  };
  for (const value of all) if (!discovered.has(value) && visit(value)) throw new Error("Nether feature order cycle");
  sorted.reverse();
  const result = [];
  for (let step = 0; step < maxStep; step++) result.push(sorted.filter(n => n.step === step).map(n => n.feature));
  return result;
}
const NETHER_FEATURE_STEPS = sortNetherFeatures();
const ORE_CONFIG = Object.freeze({
  "minecraft:ore_gold_nether": { count: 10, size: 10, minY: 10, maxY: 117, type: "ore", block: "nether_gold_ore" },
  "minecraft:ore_gold_deltas": { count: 20, size: 10, minY: 10, maxY: 117, type: "ore", block: "nether_gold_ore" },
  "minecraft:ore_quartz_nether": { count: 16, size: 14, minY: 10, maxY: 117, type: "ore", block: "nether_quartz_ore" },
  "minecraft:ore_quartz_deltas": { count: 32, size: 14, minY: 10, maxY: 117, type: "ore", block: "nether_quartz_ore" },
  "minecraft:ore_ancient_debris_large": { count: 1, size: 3, minY: 8, maxY: 24, type: "scattered", block: "ancient_debris", targetNetherStone: true, discardExposure: 1, trapezoid: true },
  "minecraft:ore_debris_small": { count: 1, size: 2, minY: 8, maxY: 119, type: "scattered", block: "ancient_debris", targetNetherStone: true, discardExposure: 1 },
  "minecraft:ore_blackstone": { count: 2, size: 33, minY: 5, maxY: 31, type: "ore", block: "blackstone" },
  "minecraft:ore_gravel_nether": { count: 2, size: 33, minY: 5, maxY: 41, type: "ore", block: "gravel" },
  "minecraft:ore_magma": { count: 4, size: 33, minY: 27, maxY: 36, type: "ore", block: "magma_block" },
  "minecraft:ore_soul_sand": { count: 12, size: 12, minY: 0, maxY: 31, type: "ore", block: "soul_sand" },
});
function featureY(random, profile) {
  if (!profile.trapezoid) return profile.minY + random.nextInt(profile.maxY - profile.minY + 1);
  const half = Math.floor((profile.maxY - profile.minY) / 2) + 1;
  return profile.minY + random.nextInt(half) + random.nextInt(half);
}
function blockAt(data, x, y, z, ox, oz, size, idx) {
  const lx = x - ox, lz = z - oz;
  if (lx < 0 || lx >= size || lz < 0 || lz >= size || y < 0 || y >= 128) return 0;
  return data[idx(lx, y, lz)];
}
function isOreTarget(blockId, profile, ids) {
  if (profile.targetNetherStone) return blockId === ids.netherrack || blockId === ids.basalt || blockId === ids.blackstone;
  return blockId === ids.netherrack;
}
function touchesAir(data, x, y, z, ox, oz, size, ids, idx) {
  for (const [dx,dy,dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
    const id = blockAt(data,x+dx,y+dy,z+dz,ox,oz,size,idx);
    if (id === ids.air || id === ids.lava) return true;
  }
  return false;
}
function placeScatteredOre(data, originX, originY, originZ, profile, random, ids, ox, oz, size, idx) {
  for (let i = 0; i < profile.size; i++) {
    const x = originX + random.nextInt(7) - 3;
    const y = originY + random.nextInt(7) - 3;
    const z = originZ + random.nextInt(7) - 3;
    const blockId = blockAt(data,x,y,z,ox,oz,size,idx);
    if (!isOreTarget(blockId,profile,ids)) continue;
    if (profile.discardExposure && touchesAir(data,x,y,z,ox,oz,size,ids,idx) && random.nextFloat() < profile.discardExposure) continue;
    const lx = x - ox, lz = z - oz;
    if (lx >= 0 && lx < size && lz >= 0 && lz < size && y >= 0 && y < 128) data[idx(lx,y,lz)] = profile.blockId;
  }
}
function placeOreVein(data, originX, originY, originZ, profile, random, ids, ox, oz, size, idx) {
  const angle = random.nextFloat() * PI;
  const x0 = originX + 8 + Math.sin(angle) * profile.size / 8;
  const x1 = originX + 8 - Math.sin(angle) * profile.size / 8;
  const z0 = originZ + 8 + Math.cos(angle) * profile.size / 8;
  const z1 = originZ + 8 - Math.cos(angle) * profile.size / 8;
  const y0 = originY + random.nextInt(3) - 2;
  const y1 = originY + random.nextInt(3) - 2;
  for (let step = 0; step <= profile.size; step++) {
    const t = step / profile.size;
    const cx = lerp(x0, x1, t), cy = lerp(y0, y1, t), cz = lerp(z0, z1, t);
    const scale = random.nextDouble() * profile.size / 16;
    const diameter = (Math.sin(PI * t) + 1) * scale + 1;
    const radius = diameter / 2;
    const minX = Math.floor(cx - radius), maxX = Math.floor(cx + radius);
    const minY = Math.floor(cy - radius), maxY = Math.floor(cy + radius);
    const minZ = Math.floor(cz - radius), maxZ = Math.floor(cz + radius);
    for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) for (let z = minZ; z <= maxZ; z++) {
      if (y < 0 || y >= 128) continue;
      const dx = (x + 0.5 - cx) / radius, dy = (y + 0.5 - cy) / radius, dz = (z + 0.5 - cz) / radius;
      if (dx * dx + dy * dy + dz * dz >= 1) continue;
      const old = blockAt(data,x,y,z,ox,oz,size,idx);
      if (!isOreTarget(old,profile,ids)) continue;
      if (profile.discardExposure && touchesAir(data,x,y,z,ox,oz,size,ids,idx) && random.nextFloat() < profile.discardExposure) continue;
      const lx = x - ox, lz = z - oz;
      if (lx >= 0 && lx < size && lz >= 0 && lz < size) data[idx(lx,y,lz)] = profile.blockId;
    }
  }
}
function placeNetherOreFeatures(data, seed, cx, cz, pack, ids, blockIds, S, idx) {
  const ox = cx * S, oz = cz * S;
  const featureStep = 7, sorted = NETHER_FEATURE_STEPS[featureStep] ?? [];
  const featureIndex = new Map(sorted.map((id, index) => [id, index]));
  const targetFeatures = Object.keys(ORE_CONFIG);
  // A vein can cross a chunk edge. Features are seeded from their source chunk,
  // so evaluate the 3x3 source neighbourhood and only write cells in this chunk.
  for (let sourceCz = cz - 1; sourceCz <= cz + 1; sourceCz++) {
    for (let sourceCx = cx - 1; sourceCx <= cx + 1; sourceCx++) {
      const sourceX = sourceCx * S + 8, sourceZ = sourceCz * S + 8;
      const biome = netherBiomeFromNoise(pack, sourceX, sourceZ);
      const biomeFeatures = MINECRAFT_BIOME_DATA[biome]?.features?.[featureStep] ?? [];
      for (const featureId of sorted) {
        if (!targetFeatures.includes(featureId) || !biomeFeatures.includes(featureId)) continue;
        const profile = ORE_CONFIG[featureId];
        const random = createFeatureRandom(BigInt(Math.trunc(seed)), sourceCx, sourceCz, featureIndex.get(featureId), featureStep);
        const oreId = blockIds["minecraft:" + profile.block] ?? ids.netherrack;
        const configured = { ...profile, blockId: oreId };
        for (let attempt = 0; attempt < profile.count; attempt++) {
          const x = sourceCx * S + random.nextInt(16);
          const z = sourceCz * S + random.nextInt(16);
          const y = featureY(random, profile);
          if (netherBiomeFromNoise(pack, x, z) !== biome) continue;
          if (profile.type === "scattered") placeScatteredOre(data,x,y,z,configured,random,ids,ox,oz,S,idx);
          else placeOreVein(data,x,y,z,configured,random,ids,ox,oz,S,idx);
        }
      }
    }
  }
}

function veryBiasedToBottom(random, min, max) {
  return min + random.nextInt(random.nextInt(random.nextInt(max - min + 1) + 1) + 1);
}
function trapezoidFloat(random, min, max, plateau) {
  const range = F(F(max) - F(min));
  const lowerSpan = F(F(range - F(plateau)) / 2);
  const upperSpan = F(range - lowerSpan);
  return F(F(F(min) + F(random.nextFloat() * upperSpan)) + F(random.nextFloat() * lowerSpan));
}
function carveNetherEllipsoid(data, ox, oz, centerX, centerY, centerZ, horizontalRadius, verticalRadius, floorLevel, ids, S, idx) {
  if (!(horizontalRadius > 0) || !(verticalRadius > 0)) return;
  const minX = Math.max(Math.floor(centerX - horizontalRadius) - ox - 1, 0);
  const maxX = Math.min(Math.floor(centerX + horizontalRadius) - ox, S - 1);
  const minZ = Math.max(Math.floor(centerZ - horizontalRadius) - oz - 1, 0);
  const maxZ = Math.min(Math.floor(centerZ + horizontalRadius) - oz, S - 1);
  const minY = Math.max(Math.floor(centerY - verticalRadius) - 1, 1);
  const maxY = Math.min(Math.floor(centerY + verticalRadius) + 1, 120);
  for (let lx = minX; lx <= maxX; lx++) {
    const nx = (ox + lx + 0.5 - centerX) / horizontalRadius;
    for (let lz = minZ; lz <= maxZ; lz++) {
      const nz = (oz + lz + 0.5 - centerZ) / horizontalRadius;
      if (nx * nx + nz * nz >= 1) continue;
      for (let y = maxY; y > minY; y--) {
        const ny = (y - 0.5 - centerY) / verticalRadius;
        if (ny <= floorLevel || nx * nx + ny * ny + nz * nz >= 1) continue;
        const index = idx(lx,y,lz);
        const old = data[index];
        if (old === ids.netherrack || old === ids.basalt || old === ids.blackstone || old === ids.soulSand || old === ids.soulSoil) {
          data[index] = y < 32 ? ids.lava : ids.air;
        }
      }
    }
  }
}
function carveNetherTunnel(data, seed, tunnelSeed, cx, cz, ox, oz, x, y, z, horizontalMultiplier, thickness, yaw, pitch, steps, ids, S, idx) {
  const random = createLegacyRandom(tunnelSeed);
  const maxStep = random.nextInt(Math.max(1, Math.floor(steps / 2))) + Math.floor(steps / 4);
  const wide = random.nextInt(6) === 0;
  let yawDelta = 0, pitchDelta = 0;
  for (let step = 0; step < steps; step++) {
    const progress = F(F(PI_F * step) / steps);
    const horizontalRadius = 1.5 + F(Math.sin(progress) * thickness);
    const verticalRadius = horizontalRadius * 5;
    const cosPitch = Math.cos(pitch);
    x += Math.cos(yaw) * cosPitch;
    y += Math.sin(pitch);
    z += Math.sin(yaw) * cosPitch;
    pitch = F(pitch * (wide ? 0.92 : 0.7));
    pitch = F(pitch + F(pitchDelta * 0.1));
    yaw = F(yaw + F(yawDelta * 0.1));
    yawDelta = F(yawDelta * 0.9);
    pitchDelta = F(pitchDelta * 0.75);
    yawDelta = F(yawDelta + F(F(random.nextFloat() - random.nextFloat()) * random.nextFloat() * 2));
    pitchDelta = F(pitchDelta + F(F(random.nextFloat() - random.nextFloat()) * random.nextFloat() * 4));
    if (step === maxStep && thickness > 1) {
      const leftSeed = random.nextLong();
      const leftThickness = F(F(random.nextFloat() * 0.5) + 0.5);
      carveNetherTunnel(data,seed,leftSeed,cx,cz,ox,oz,x,y,z,horizontalMultiplier,leftThickness,F(yaw-1.5707964),F(pitch/3),steps-step,ids,S,idx);
      const rightSeed = random.nextLong();
      const rightThickness = F(F(random.nextFloat() * 0.5) + 0.5);
      carveNetherTunnel(data,seed,rightSeed,cx,cz,ox,oz,x,y,z,horizontalMultiplier,rightThickness,F(yaw+1.5707964),F(pitch/3),steps-step,ids,S,idx);
      return;
    }
    if (random.nextInt(4) === 0) continue;
    const targetMiddleX = cx*S + Math.floor(S/2), targetMiddleZ = cz*S + Math.floor(S/2);
    const padding = 16 + 2 * thickness;
    if (Math.abs(x-targetMiddleX)>padding || Math.abs(z-targetMiddleZ)>padding) return;
    carveNetherEllipsoid(data,ox,oz,x,y,z,horizontalRadius*horizontalMultiplier,verticalRadius,-0.7,ids,S,idx);
  }
}
function carveNetherCaves(data, seed, cx, cz, ids, S, idx) {
  const ox = cx * S, oz = cz * S;
  const range = 8;
  for (let sourceCx = cx-range; sourceCx <= cx+range; sourceCx++) {
    for (let sourceCz = cz-range; sourceCz <= cz+range; sourceCz++) {
      const random = createLargeFeatureRandom(BigInt(Math.trunc(seed)),sourceCx,sourceCz);
      if (random.nextFloat() > 0.2) continue;
      const count = veryBiasedToBottom(random,0,9);
      for (let attempt = 0; attempt < count; attempt++) {
        const x = sourceCx*S + random.nextInt(16);
        const y = random.nextInt(127);
        const z = sourceCz*S + random.nextInt(16);
        let branchCount = 1;
        if (random.nextInt(4) === 0) {
          const roomRadius = 1 + random.nextFloat()*6;
          carveNetherEllipsoid(data,ox,oz,x,y+1,z,1.5+roomRadius,(1.5+roomRadius)*0.5,-0.7,ids,S,idx);
          branchCount += 1 + random.nextInt(4);
        }
        for (let branch = 0; branch < branchCount; branch++) {
          const yaw = F(random.nextFloat()*TWO_PI_F);
          const pitch = F((random.nextFloat()-0.5)/4);
          const thickness = trapezoidFloat(random,0,6,2);
          const steps = 112 - random.nextInt(28);
          const tunnelSeed = random.nextLong();
          carveNetherTunnel(data,seed,tunnelSeed,cx,cz,ox,oz,x,y,z,1,thickness,yaw,pitch,steps,ids,S,idx);
        }
      }
    }
  }
}

export function createMinecraft263NetherWorldgen({ blocks: B, blockIds = {}, chunkSize: S, chunkVolume: V, worldHeight: H }) {
  if (S !== 16 || H !== 128) throw new RangeError("Minecraft 26.3 Nether generator expects 16x16x128 chunks");
  const idx = (x,y,z) => (y*S+z)*S+x;
  const block = (name, fallback) => Number.isInteger(blockIds["minecraft:"+name]) ? blockIds["minecraft:"+name] : fallback;
  const ids = {
    air: B.AIR, lava: block("lava",B.LAVA), bedrock: block("bedrock",B.BEDROCK),
    netherrack: block("netherrack",B.NETHERRACK), soulSand: block("soul_sand",B.SOUL_SAND),
    soulSoil: block("soul_soil",B.SOUL_SAND), basalt: block("basalt",B.BASALT),
    blackstone: block("blackstone",B.BLACKSTONE), gravel: block("gravel",B.GRAVEL),
    glowstone: block("glowstone",B.GLOWSTONE), magma: block("magma_block",B.MAGMA_BLOCK),
    crimsonNylium: block("crimson_nylium",B.CRIMSON_NYLIUM), warpedNylium: block("warped_nylium",B.WARPED_NYLIUM),
    warpedWart: block("warped_wart_block",B.NETHERRACK), netherWart: block("nether_wart_block",B.NETHERRACK),
  };
  const noiseCache = new Map();
  function packFor(seed) {
    const key = String(seed);
    let pack = noiseCache.get(key);
    if (pack) { noiseCache.delete(key); noiseCache.set(key,pack); return pack; }
    pack = createNetherNoisePack(seed);
    noiseCache.set(key,pack);
    while (noiseCache.size > 4) noiseCache.delete(noiseCache.keys().next().value);
    return pack;
  }
  const netherBiome = (seed,x,z) => netherBiomeFromNoise(packFor(seed),x,z);

  function applyNetherSurfaceRules(data,seed,ox,oz,pack) {
    for (let z=0;z<S;z++) for (let x=0;x<S;x++) {
      const wx=ox+x,wz=oz+z,biome=netherBiomeFromNoise(pack,wx,wz);
      const floorNoise = Math.abs(noise3(seed+3203,wx/18,0.5,wz/18)-0.5);
      const stateNoise = noise3(seed+3401,wx/37,1.7,wz/37)-0.5;
      const patchNoise = noise3(seed+3403,wx/9,2.1,wz/9)-0.5;
      let floorY=-1,roofY=-1;
      for(let y=1;y<H-1;y++) {
        const at=data[idx(x,y,z)], above=data[idx(x,y+1,z)], below=data[idx(x,y-1,z)];
        if(at!==ids.air&&at!==ids.lava&&floorY<0&&(above===ids.air||above===ids.lava)) floorY=y;
        if(at!==ids.air&&at!==ids.lava&&roofY<0&&(below===ids.air||below===ids.lava)) roofY=y;
      }
      if(floorY>=0) {
        const lo=Math.max(1,floorY-2);
        for(let y=lo;y<=floorY;y++) {
          let id=data[idx(x,y,z)];
          if(id!==ids.netherrack&&id!==ids.basalt&&id!==ids.blackstone&&id!==ids.soulSand&&id!==ids.soulSoil) continue;
          if(biome==="basalt_deltas") {
            if(y>=30&&y<=34&&patchNoise<-.012) id=ids.gravel;
            else id=stateNoise>=0?ids.basalt:ids.blackstone;
          } else if(biome==="soul_sand_valley") {
            if(y>=30&&y<=34&&patchNoise<-.012) id=ids.gravel;
            else id=stateNoise>=0?ids.soulSand:ids.soulSoil;
          } else if(biome==="crimson_forest"&&y===floorY) {
            id=noise3(seed+3405,wx/16,y/9,wz/16)>0.18?ids.crimsonNylium:ids.netherrack;
          } else if(biome==="warped_forest"&&y===floorY) {
            const wart=noise3(seed+3407,wx/16,y/9,wz/16);
            id=wart>0.24?ids.warpedWart:(noise3(seed+3409,wx/16,y/9,wz/16)>0.18?ids.warpedNylium:ids.netherrack);
          }
          data[idx(x,y,z)]=id;
        }
      }
      if(roofY>=0&&roofY>H-16) {
        for(let y=roofY;y<=Math.min(H-2,roofY+1);y++) {
          if(biome==="basalt_deltas") data[idx(x,y,z)]=ids.basalt;
          else if(biome==="soul_sand_valley") data[idx(x,y,z)]=stateNoise>=0?ids.soulSand:ids.soulSoil;
        }
      }
      // Vanilla bedrock_floor / bedrock_roof predicates: independently randomized
      // thicknesses from 0 through 4, seeded per column and dimension seed.
      const bottomThickness=Math.floor(randColumn(seed+4101,wx,wz)*5);
      const topThickness=Math.floor(randColumn(seed+4103,wx,wz)*5);
      for(let y=0;y<=bottomThickness;y++) data[idx(x,y,z)]=ids.bedrock;
      for(let y=H-1-topThickness;y<H;y++) data[idx(x,y,z)]=ids.bedrock;
    }
  }
  function generateNether(seed,cx,cz) {
    const pack=packFor(seed), data=new Uint16Array(V), ox=cx*S, oz=cz*S;
    const gxCount=S/4+1, gzCount=S/4+1, gyCount=H/8+1;
    const densityGrid=new Float32Array(gxCount*gzCount*gyCount);
    const gi=(gx,gy,gz)=>(gy*gzCount+gz)*gxCount+gx;
    for(let gy=0;gy<gyCount;gy++) for(let gz=0;gz<gzCount;gz++) for(let gx=0;gx<gxCount;gx++) {
      const wx=ox+gx*4,wz=oz+gz*4,y=gy*8;
      const base=pack.terrain(wx,y,wz);
      const lowAlpha=clamp((y+8)/32,0,1);
      const highAlpha=1-clamp((y-104)/24,0,1);
      const interior=lerp(0.9375,base,highAlpha);
      densityGrid[gi(gx,gy,gz)]=F(F(lerp(2.5,interior,lowAlpha))*0.64);
    }
    for(let y=0;y<H;y++) {
      const gy=Math.floor(y/8), fy=(y-gy*8)/8;
      for(let z=0;z<S;z++) {
        const gz=Math.floor(z/4), fz=(z-gz*4)/4;
        for(let x=0;x<S;x++) {
          const gx=Math.floor(x/4), fx=(x-gx*4)/4;
          const c000=densityGrid[gi(gx,gy,gz)],c100=densityGrid[gi(gx+1,gy,gz)];
          const c010=densityGrid[gi(gx,gy+1,gz)],c110=densityGrid[gi(gx+1,gy+1,gz)];
          const c001=densityGrid[gi(gx,gy,gz+1)],c101=densityGrid[gi(gx+1,gy,gz+1)];
          const c011=densityGrid[gi(gx,gy+1,gz+1)],c111=densityGrid[gi(gx+1,gy+1,gz+1)];
          const x00=lerp(c000,c100,fx),x10=lerp(c010,c110,fx),x01=lerp(c001,c101,fx),x11=lerp(c011,c111,fx);
          const density=F(lerp(lerp(x00,x10,fy),lerp(x01,x11,fy),fz));
          const squeezed=F(F(clamp(density,-1,1)/2)-F(F(F(clamp(density,-1,1)*clamp(density,-1,1))*clamp(density,-1,1))/24));
          data[idx(x,y,z)]=squeezed>0?ids.netherrack:(y<32?ids.lava:ids.air);
        }
      }
    }
    applyNetherSurfaceRules(data,seed,ox,oz,pack);
    carveNetherCaves(data,seed,cx,cz,ids,S,idx);
    placeNetherOreFeatures(data,seed,cx,cz,pack,ids,blockIds,S,idx);
    return data;
  }

  return {
    biomeAt(seed,x,z) { return netherBiome(seed,x,z); },
    generateChunk(seed,cx,cz) { return generateNether(seed,cx,cz); },
    cacheSizes() { return { seedPacks: noiseCache.size }; },
  };
}

const fadeNoise = value => value * value * (3 - 2 * value);
const hashNoise3 = (seed, x, y, z) => {
  let h = (Number(seed) | 0) ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 1274126177) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 2246822519);
  h = Math.imul(h ^ (h >>> 16), 3266489917);
  return (h ^ (h >>> 15)) >>> 0;
};
const randNoise3 = (seed, x, y, z) => hashNoise3(seed, x, y, z) / 4294967296;
function noise3(seed, x, y, z) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const fx = fadeNoise(x - x0), fy = fadeNoise(y - y0), fz = fadeNoise(z - z0);
  const a = randNoise3(seed, x0, y0, z0), b = randNoise3(seed, x0 + 1, y0, z0);
  const c = randNoise3(seed, x0, y0 + 1, z0), d = randNoise3(seed, x0 + 1, y0 + 1, z0);
  const e = randNoise3(seed, x0, y0, z0 + 1), f = randNoise3(seed, x0 + 1, y0, z0 + 1);
  const g = randNoise3(seed, x0, y0 + 1, z0 + 1), h = randNoise3(seed, x0 + 1, y0 + 1, z0 + 1);
  const x00 = lerp(a, b, fx), x10 = lerp(c, d, fx);
  const x01 = lerp(e, f, fx), x11 = lerp(g, h, fx);
  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
}

function randColumn(seed,x,z) {
  let h=(Number(seed)|0)^Math.imul(x|0,374761393)^Math.imul(z|0,668265263);
  h=Math.imul(h^(h>>>13),1274126177);h=Math.imul(h^(h>>>16),2246822519);
  return ((h^(h>>>15))>>>0)/4294967296;
}
