// Minecraft Java 26.3 Nether old_blended_noise and final-density input.
// Source: client/data/minecraft/worldgen/noise_settings/nether.json and
// client/data/minecraft/worldgen/density_function/nether/base_3d_noise.json.
// Algorithms follow LegacyRandomSource, GradientNoise, SmearedPerlinNoise,
// NoiseStack and BlendedNoise bytecode from the supplied 26.3 client archive.

const F = Math.fround;
const MASK48 = (1n << 48n) - 1n;
const MULTIPLIER = 25214903917n;
const ADDEND = 11n;
const GRADIENTS = [
  [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
  [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
  [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1],
  [1,1,0],[0,-1,1],[-1,1,0],[0,-1,-1],
];

export const MINECRAFT_263_NETHER_NOISE_SETTINGS = Object.freeze({
  minY: 0,
  height: 128,
  seaLevel: 32,
  cellWidth: 4,
  cellHeight: 8,
  xzScale: 0.25,
  yScale: 0.375,
  xzFactor: 80,
  yFactor: 60,
  smearScaleMultiplier: 8,
  legacyRandomSource: true,
});

function createLegacyRandom(seedValue) {
  const seed = typeof seedValue === "bigint"
    ? BigInt.asIntN(64, seedValue)
    : BigInt.asIntN(64, BigInt(Math.trunc(seedValue)));
  let state = (seed ^ MULTIPLIER) & MASK48;
  const nextBits = bits => {
    state = (state * MULTIPLIER + ADDEND) & MASK48;
    return Number(state >> BigInt(48 - bits));
  };
  const nextInt = bound => {
    if (!Number.isInteger(bound) || bound <= 0) throw new RangeError("LegacyRandomSource bound must be positive");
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
  return {
    nextInt,
    nextLong,
    nextFloat: () => F(nextBits(24) / 16777216),
    nextDouble: () => (nextBits(26) * 134217728 + nextBits(27)) / 9007199254740992,
  };
}

const wrap = value => Math.abs(value) < 16777215.999999998
  ? value
  : value - Math.floor(value / 33554432 + 0.5) * 33554432;

const smoothstep = value => {
  const t = F(value);
  const t3 = F(F(t * t) * t);
  const curve = F(F(t * F(F(t * 6) - 15)) + 10);
  return F(t3 * curve);
};

const lerp = (delta, start, end) =>
  F(start + F(delta * F(end - start)));

function gradDot(index, x, y, z) {
  const g = GRADIENTS[index & 15];
  const gx = F(g[0] * x);
  const gy = F(g[1] * y);
  const gz = F(g[2] * z);
  return F(F(gx + gy) + gz);
}

function createSmearedPerlinNoise(random, fudgeYScale) {
  const offsetX = random.nextDouble() * 256;
  const offsetY = random.nextDouble() * 256;
  const offsetZ = random.nextDouble() * 256;
  const permutations = new Uint8Array(256);
  for (let i = 0; i < 256; i++) permutations[i] = i;
  for (let i = 0; i < 256; i++) {
    const j = i + random.nextInt(256 - i);
    const previous = permutations[i];
    permutations[i] = permutations[j];
    permutations[j] = previous;
  }
  const permute = value => permutations[value & 255];
  const computeFudgeY = (y, fractionY) => {
    const value = y >= 0 && y < fractionY ? y : fractionY;
    return Math.floor(value / fudgeYScale + 1.0000000116860974e-7) * fudgeYScale;
  };
  const lerp2 = (dx, dy, v000, v100, v010, v110) =>
    lerp(dy, lerp(dx, v000, v100), lerp(dx, v010, v110));
  const lerp3 = (dx, dy, dz, values) => {
    const first = lerp2(dx, dy, values[0], values[1], values[2], values[3]);
    const second = lerp2(dx, dy, values[4], values[5], values[6], values[7]);
    return lerp(dz, first, second);
  };

  function get(x, y, z) {
    const px = wrap(x) + offsetX;
    const py = wrap(y) + offsetY;
    const pz = wrap(z) + offsetZ;
    const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    const fx = F(px - ix);
    const fractionY = py - iy;
    const fz = F(pz - iz);
    const fy = F(fractionY - computeFudgeY(y, fractionY));
    const px0 = permute(ix), px1 = permute(ix + 1);
    const pxy00 = permute(px0 + iy), pxy01 = permute(px0 + iy + 1);
    const pxy10 = permute(px1 + iy), pxy11 = permute(px1 + iy + 1);
    const values = [
      gradDot(permute(pxy00 + iz), fx, fy, fz),
      gradDot(permute(pxy10 + iz), F(fx - 1), fy, fz),
      gradDot(permute(pxy01 + iz), fx, F(fy - 1), fz),
      gradDot(permute(pxy11 + iz), F(fx - 1), F(fy - 1), fz),
      gradDot(permute(pxy00 + iz + 1), fx, fy, F(fz - 1)),
      gradDot(permute(pxy10 + iz + 1), F(fx - 1), fy, F(fz - 1)),
      gradDot(permute(pxy01 + iz + 1), fx, F(fy - 1), F(fz - 1)),
      gradDot(permute(pxy11 + iz + 1), F(fx - 1), F(fy - 1), F(fz - 1)),
    ];
    return lerp3(smoothstep(fx), smoothstep(fractionY), smoothstep(fz), values);
  }
  return get;
}

function createFbm(random, firstOctave, fudgeScale, inputAmplitude) {
  const octaveCount = -firstOctave + 1;
  let frequency = 1;
  let amplitude = inputAmplitude / (Math.pow(2, octaveCount) - 1);
  const layers = [];
  for (let octave = octaveCount - 1; octave >= 0; octave--) {
    layers.push({
      frequency,
      amplitude: F(amplitude),
      noise: createSmearedPerlinNoise(random, fudgeScale * frequency),
    });
    frequency /= 2;
    amplitude *= 2;
  }
  return (x, y, z) => {
    let result = F(0);
    for (const layer of layers) {
      const value = layer.noise(
        x * layer.frequency,
        y * layer.frequency,
        z * layer.frequency,
      );
      result = F(result + F(layer.amplitude * value));
    }
    return result;
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function gradient(y, fromY, fromValue, toY, toValue) {
  const minimum = Math.min(fromY, toY);
  const maximum = Math.max(fromY, toY);
  const coordinate = clamp(y, minimum, maximum) - fromY;
  const factor = F(F(toValue - fromValue) / (toY - fromY));
  return F(fromValue + F(F(coordinate) * factor));
}

function squeeze(value) {
  const v = F(clamp(value, -1, 1));
  const half = F(v / 2);
  const cube = F(F(v * v) * v);
  return F(half - F(cube / 24));
}

export function createMinecraft263NetherDensity(worldSeed) {
  if (typeof worldSeed !== "bigint" && !Number.isFinite(worldSeed)) {
    throw new TypeError("Nether density requires a finite world seed");
  }
  const random = createLegacyRandom(worldSeed);
  const settings = MINECRAFT_263_NETHER_NOISE_SETTINGS;
  const xzMultiplier = 684.412 * settings.xzScale;
  const yMultiplier = 684.412 * settings.yScale;
  const smearScale = yMultiplier * settings.smearScaleMultiplier;
  // BlendedNoise creates minLimit, maxLimit, then mainNoise from one
  // LegacyRandomSource in this exact order.
  const minLimit = createFbm(random, -15, smearScale, 0.9999847412109375);
  const maxLimit = createFbm(random, -15, smearScale, 0.9999847412109375);
  const mainNoise = createFbm(
    random,
    -7,
    smearScale / settings.yFactor,
    12.75,
  );
  const sampleBlendedNoise = (x, y, z) => {
    const min = minLimit(x * xzMultiplier, y * yMultiplier, z * xzMultiplier);
    const max = maxLimit(x * xzMultiplier, y * yMultiplier, z * xzMultiplier);
    const main = mainNoise(
      x * xzMultiplier / settings.xzFactor,
      y * yMultiplier / settings.yFactor,
      z * xzMultiplier / settings.xzFactor,
    );
    const alpha = F(clamp(F(main + 0.5), 0, 1));
    return lerp(alpha, min, max);
  };
  const sampleDensityInput = (x, y, z) => {
    const lowerBlend = gradient(y, -8, 0, 24, 1);
    const upperBlend = gradient(y, 104, 1, 128, 0);
    const upperDensity = lerp(
      upperBlend,
      F(0.9375),
      sampleBlendedNoise(x, y, z),
    );
    const rawDensity = lerp(lowerBlend, F(2.5), upperDensity);
    return F(rawDensity * F(0.64));
  };
  const sampleFinalDensity = (x, y, z) => squeeze(sampleDensityInput(x, y, z));
  return Object.freeze({
    sampleBlendedNoise,
    sampleDensityInput,
    sampleFinalDensity,
  });
}
