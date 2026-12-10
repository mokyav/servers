// Minecraft Java 26.3 placed ore features.
// Feature settings and placement modifiers are ported from the supplied 26.3 client data.
// The OreFeature/ScatteredOreFeature placement algorithms and WorldgenRandom seeding
// follow the 26.3 client classes; only the source-Y -> local-Y adapter is Koruva-specific.

const JAVA_MULTIPLIER = 25214903917n;
const JAVA_ADDEND = 11n;
const JAVA_MASK = (1n << 48n) - 1n;
const INT32_RANGE = 2147483648;

function javaRandom(seed) {
  let state = (BigInt.asIntN(64, BigInt(seed)) ^ JAVA_MULTIPLIER) & JAVA_MASK;
  const nextBits = bits => {
    state = (state * JAVA_MULTIPLIER + JAVA_ADDEND) & JAVA_MASK;
    return Number(state >> BigInt(48 - bits));
  };
  const nextInt = bound => {
    if (!Number.isInteger(bound) || bound <= 0) {
      throw new RangeError("Java Random.nextInt bound must be positive");
    }
    if ((bound & -bound) === bound) {
      return Math.floor((bound * nextBits(31)) / INT32_RANGE);
    }
    let bits;
    let value;
    do {
      bits = nextBits(31);
      value = bits % bound;
    } while (bits - value + bound - 1 >= INT32_RANGE);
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
    nextFloat: () => nextBits(24) / 16777216,
    nextDouble: () => (nextBits(26) * 134217728 + nextBits(27)) / 9007199254740992,
  };
}

// WorldgenRandom#setDecorationSeed and #setFeatureSeed.
function decorationSeed(worldSeed, blockX, blockZ) {
  const seed = BigInt.asIntN(64, BigInt(worldSeed));
  const random = javaRandom(seed);
  const xMultiplier = BigInt.asIntN(64, random.nextLong() | 1n);
  const zMultiplier = BigInt.asIntN(64, random.nextLong() | 1n);
  return BigInt.asIntN(
    64,
    (BigInt(blockX) * xMultiplier + BigInt(blockZ) * zMultiplier) ^ seed,
  );
}

function featureRandom(worldSeed, blockX, blockZ, featureIndex, step) {
  const decorated = decorationSeed(worldSeed, blockX, blockZ);
  const featureSeed = BigInt.asIntN(
    64,
    decorated + BigInt(featureIndex) + 10000n * BigInt(step),
  );
  return javaRandom(featureSeed);
}

function randomBetweenInclusive(random, min, max) {
  if (max < min) throw new RangeError("Invalid inclusive random range");
  return min + random.nextInt(max - min + 1);
}

function sampleTrapezoidInt(random, min, max, plateau = 0) {
  if (plateau === 0 && max === -min) {
    return random.nextInt(max + 1) - random.nextInt(max + 1);
  }
  const difference = max - min;
  if (plateau === difference) return randomBetweenInclusive(random, min, max);
  const lowerSpan = Math.trunc((difference - plateau) / 2);
  const upperSpan = difference - lowerSpan;
  return min + random.nextInt(upperSpan + 1) + random.nextInt(lowerSpan + 1);
}

function sampleHeight(random, height) {
  const min = resolveAnchor(height.min);
  const max = resolveAnchor(height.max);
  return height.shape === "trapezoid"
    ? sampleTrapezoidInt(random, min, max, height.plateau ?? 0)
    : randomBetweenInclusive(random, min, max);
}

function resolveAnchor(anchor) {
  if (anchor.kind === "absolute") return anchor.value;
  if (anchor.kind === "above_bottom") return anchor.minY + anchor.value;
  if (anchor.kind === "below_top") return anchor.maxY - anchor.value;
  throw new RangeError("Unknown Minecraft vertical anchor: " + anchor.kind);
}

const ABS = value => ({kind:"absolute",value});
const BOTTOM = value => ({kind:"above_bottom",value});
const TOP = value => ({kind:"below_top",value});
const UNIFORM = (min,max) => ({shape:"uniform",min,max});
const TRAPEZOID = (min,max) => ({shape:"trapezoid",min,max,plateau:0});

// FeatureSorter step indices are shared by every biome using that placed feature.
// The common Overworld chain and the Nether step-7 chain retain the 26.3 ordering.
// Koruva's source biome classifier is not the vanilla MultiNoiseBiomeSource, so
// feature presence is checked against the actual local biome at each candidate.
const OVERWORLD_FEATURES = Object.freeze([
  {placed:"ore_dirt", index:6, step:6, config:"dirt", count:7, height:UNIFORM(ABS(0),ABS(160))},
  {placed:"ore_gravel", index:7, step:6, config:"gravel", count:14, height:UNIFORM(BOTTOM(0),TOP(0))},
  {placed:"ore_granite_upper", index:8, step:6, config:"granite", rarity:6, height:UNIFORM(ABS(64),ABS(128))},
  {placed:"ore_granite_lower", index:9, step:6, config:"granite", count:2, height:UNIFORM(ABS(0),ABS(60))},
  {placed:"ore_diorite_upper", index:10, step:6, config:"diorite", rarity:6, height:UNIFORM(ABS(64),ABS(128))},
  {placed:"ore_diorite_lower", index:11, step:6, config:"diorite", count:2, height:UNIFORM(ABS(0),ABS(60))},
  {placed:"ore_andesite_upper", index:12, step:6, config:"andesite", rarity:6, height:UNIFORM(ABS(64),ABS(128))},
  {placed:"ore_andesite_lower", index:13, step:6, config:"andesite", count:2, height:UNIFORM(ABS(0),ABS(60))},
  {placed:"ore_tuff", index:14, step:6, config:"tuff", count:2, height:UNIFORM(BOTTOM(0),ABS(0))},
  {placed:"ore_coal_upper", index:15, step:6, config:"coal", count:30, height:UNIFORM(ABS(136),TOP(0))},
  {placed:"ore_coal_lower", index:16, step:6, config:"coal_buried", count:20, height:TRAPEZOID(ABS(0),ABS(192))},
  {placed:"ore_iron_upper", index:17, step:6, config:"iron", count:90, height:TRAPEZOID(ABS(80),ABS(384))},
  {placed:"ore_iron_middle", index:18, step:6, config:"iron", count:10, height:TRAPEZOID(ABS(-24),ABS(56))},
  {placed:"ore_iron_small", index:19, step:6, config:"iron_small", count:10, height:UNIFORM(BOTTOM(0),ABS(72))},
  {placed:"ore_gold", index:20, step:6, config:"gold_buried", count:4, height:TRAPEZOID(ABS(-64),ABS(32))},
  {placed:"ore_gold_lower", index:21, step:6, config:"gold_buried", count:{min:0,max:1}, height:UNIFORM(ABS(-64),ABS(-48))},
  {placed:"ore_redstone", index:22, step:6, config:"redstone", count:4, height:UNIFORM(BOTTOM(0),ABS(15))},
  {placed:"ore_redstone_lower", index:23, step:6, config:"redstone", count:8, height:TRAPEZOID(BOTTOM(-32),BOTTOM(32))},
  {placed:"ore_diamond", index:24, step:6, config:"diamond_small", count:7, height:TRAPEZOID(BOTTOM(-80),BOTTOM(80))},
  {placed:"ore_diamond_medium", index:25, step:6, config:"diamond_medium", count:2, height:UNIFORM(ABS(-64),ABS(-4))},
  {placed:"ore_diamond_large", index:26, step:6, config:"diamond_large", rarity:9, height:TRAPEZOID(BOTTOM(-80),BOTTOM(80))},
  {placed:"ore_diamond_buried", index:27, step:6, config:"diamond_buried", count:4, height:TRAPEZOID(BOTTOM(-80),BOTTOM(80))},
  {placed:"ore_lapis", index:28, step:6, config:"lapis", count:2, height:TRAPEZOID(ABS(-32),ABS(32))},
  {placed:"ore_lapis_buried", index:29, step:6, config:"lapis_buried", count:4, height:UNIFORM(BOTTOM(0),ABS(64))},
  {placed:"ore_copper", index:30, step:6, config:"copper_small", count:16, height:TRAPEZOID(ABS(-16),ABS(112)), condition:"not_dripstone"},
  {placed:"ore_copper_large", index:155, step:6, config:"copper_large", count:16, height:TRAPEZOID(ABS(-16),ABS(112)), condition:"dripstone"},
  {placed:"ore_clay", index:158, step:6, config:"clay", count:46, height:UNIFORM(BOTTOM(0),ABS(256)), condition:"lush"},
  {placed:"ore_gold_extra", index:124, step:6, config:"gold", count:50, height:UNIFORM(ABS(32),ABS(256)), condition:"badlands"},
  {placed:"ore_emerald", index:110, step:6, config:"emerald", count:100, height:TRAPEZOID(ABS(-16),ABS(480)), condition:"mountains"},
  {placed:"ore_infested", index:111, step:7, config:"infested", count:14, height:UNIFORM(BOTTOM(0),ABS(63)), condition:"mountains"},
]);

const NETHER_FEATURES = Object.freeze([
  {placed:"ore_magma", index:179, step:7, config:"magma", count:4, height:UNIFORM(ABS(27),ABS(36))},
  {placed:"ore_gold_deltas", index:204, step:7, config:"nether_gold", count:20, height:UNIFORM(BOTTOM(10),TOP(10)), condition:"basalt_deltas"},
  {placed:"ore_quartz_deltas", index:205, step:7, config:"quartz", count:32, height:UNIFORM(BOTTOM(10),TOP(10)), condition:"basalt_deltas"},
  {placed:"ore_soul_sand", index:196, step:7, config:"soul_sand", count:12, height:UNIFORM(BOTTOM(0),ABS(31)), condition:"soul_sand_valley"},
  {placed:"ore_gravel_nether", index:181, step:7, config:"gravel_nether", count:2, height:UNIFORM(ABS(5),ABS(41)), condition:"nether_non_basalt"},
  {placed:"ore_blackstone", index:182, step:7, config:"blackstone", count:2, height:UNIFORM(ABS(5),ABS(31)), condition:"nether_non_basalt"},
  {placed:"ore_gold_nether", index:183, step:7, config:"nether_gold", count:10, height:UNIFORM(BOTTOM(10),TOP(10)), condition:"nether_non_basalt"},
  {placed:"ore_quartz_nether", index:184, step:7, config:"quartz", count:16, height:UNIFORM(BOTTOM(10),TOP(10)), condition:"nether_non_basalt"},
  {placed:"ore_ancient_debris_large", index:185, step:7, config:"ancient_debris_large", count:1, height:TRAPEZOID(ABS(8),ABS(24)), noCount:true},
  {placed:"ore_debris_small", index:186, step:7, config:"ancient_debris_small", count:1, height:UNIFORM(BOTTOM(8),TOP(8)), noCount:true},
]);

const ORE_CONFIGS = Object.freeze({
  dirt: {size:33,discard:0,targets:[{state:"dirt",rule:"base_overworld"}]},
  gravel: {size:33,discard:0,targets:[{state:"gravel",rule:"base_overworld"}]},
  granite: {size:64,discard:0,targets:[{state:"granite",rule:"base_overworld"}]},
  diorite: {size:64,discard:0,targets:[{state:"diorite",rule:"base_overworld"}]},
  andesite: {size:64,discard:0,targets:[{state:"andesite",rule:"base_overworld"}]},
  tuff: {size:64,discard:0,targets:[{state:"tuff",rule:"base_overworld"}]},
  coal: {size:17,discard:0,targets:[{state:"coal_ore",rule:"normal_ore"},{state:"deepslate_coal_ore",rule:"deepslate_ore"}]},
  coal_buried: {size:17,discard:0.5,targets:[{state:"coal_ore",rule:"normal_ore"},{state:"deepslate_coal_ore",rule:"deepslate_ore"}]},
  iron: {size:9,discard:0,targets:[{state:"iron_ore",rule:"normal_ore"},{state:"deepslate_iron_ore",rule:"deepslate_ore"}]},
  iron_small: {size:4,discard:0,targets:[{state:"iron_ore",rule:"normal_ore"},{state:"deepslate_iron_ore",rule:"deepslate_ore"}]},
  copper_small: {size:10,discard:0,targets:[{state:"copper_ore",rule:"normal_ore"},{state:"deepslate_copper_ore",rule:"deepslate_ore"}]},
  copper_large: {size:20,discard:0,targets:[{state:"copper_ore",rule:"normal_ore"},{state:"deepslate_copper_ore",rule:"deepslate_ore"}]},
  gold: {size:9,discard:0,targets:[{state:"gold_ore",rule:"normal_ore"},{state:"deepslate_gold_ore",rule:"deepslate_ore"}]},
  gold_buried: {size:9,discard:0.5,targets:[{state:"gold_ore",rule:"normal_ore"},{state:"deepslate_gold_ore",rule:"deepslate_ore"}]},
  redstone: {size:8,discard:0,targets:[{state:"redstone_ore",rule:"normal_ore"},{state:"deepslate_redstone_ore",rule:"deepslate_ore"}]},
  lapis: {size:7,discard:0,targets:[{state:"lapis_ore",rule:"normal_ore"},{state:"deepslate_lapis_ore",rule:"deepslate_ore"}]},
  lapis_buried: {size:7,discard:1,targets:[{state:"lapis_ore",rule:"normal_ore"},{state:"deepslate_lapis_ore",rule:"deepslate_ore"}]},
  diamond_small: {size:4,discard:0.5,targets:[{state:"diamond_ore",rule:"normal_ore"},{state:"deepslate_diamond_ore",rule:"deepslate_ore"}]},
  diamond_medium: {size:8,discard:0.5,targets:[{state:"diamond_ore",rule:"normal_ore"},{state:"deepslate_diamond_ore",rule:"deepslate_ore"}]},
  diamond_large: {size:12,discard:0.7,targets:[{state:"diamond_ore",rule:"normal_ore"},{state:"deepslate_diamond_ore",rule:"deepslate_ore"}]},
  diamond_buried: {size:8,discard:1,targets:[{state:"diamond_ore",rule:"normal_ore"},{state:"deepslate_diamond_ore",rule:"deepslate_ore"}]},
  emerald: {size:3,discard:0,targets:[{state:"emerald_ore",rule:"normal_ore"},{state:"deepslate_emerald_ore",rule:"deepslate_ore"}]},
  infested: {size:9,discard:0,targets:[{state:"infested_stone",rule:"normal_ore"},{state:"infested_deepslate",rule:"deepslate_ore"}]},
  clay: {size:33,discard:0,targets:[{state:"clay",rule:"base_overworld"}]},
  nether_gold: {size:10,discard:0,targets:[{state:"nether_gold_ore",rule:"netherrack"}]},
  quartz: {size:14,discard:0,targets:[{state:"nether_quartz_ore",rule:"netherrack"}]},
  magma: {size:33,discard:0,targets:[{state:"magma_block",rule:"netherrack"}]},
  soul_sand: {size:12,discard:0,targets:[{state:"soul_sand",rule:"netherrack"}]},
  gravel_nether: {size:33,discard:0,targets:[{state:"gravel",rule:"netherrack"}]},
  blackstone: {size:33,discard:0,targets:[{state:"blackstone",rule:"netherrack"}]},
  ancient_debris_large: {size:3,discard:1,scattered:true,targets:[{state:"ancient_debris",rule:"base_nether"}]},
  ancient_debris_small: {size:2,discard:1,scattered:true,targets:[{state:"ancient_debris",rule:"base_nether"}]},
});

const NORMAL_STONE = new Set(["stone","granite","diorite","andesite"]);
const BASE_OVERWORLD = new Set(["stone","granite","diorite","andesite","tuff","deepslate"]);
const BASE_NETHER = new Set(["netherrack","basalt","blackstone"]);
// Biomes that actually reference ore_emerald and ore_infested in their
// 26.3 placed-feature lists. This is intentionally broader than the is_mountain tag.
export const MINECRAFT_263_EMERALD_ORE_BIOMES = Object.freeze([
  "cherry_grove","windswept_gravelly_hills","snowy_slopes","meadow","grove",
  "jagged_peaks","stony_peaks","windswept_forest","windswept_hills","frozen_peaks",
]);
const MOUNTAIN_BIOMES = new Set(MINECRAFT_263_EMERALD_ORE_BIOMES);
const NETHER_NON_BASALT_BIOMES = new Set([
  "nether_wastes","crimson_forest","soul_sand_valley","warped_forest",
]);
const BADLANDS_BIOMES = new Set(["badlands","eroded_badlands","wooded_badlands"]);
const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
const lerp = (t,a,b) => a + t * (b-a);
const f32 = Math.fround;

// Minecraft Mth.sin(double) uses the 65,536-entry sine lookup table.
const SIN_TABLE = new Float32Array(65536);
for (let i=0;i<SIN_TABLE.length;i++) {
  SIN_TABLE[i] = Math.fround(Math.sin(i / 10430.378350470453));
}
function minecraftSin(value) {
  return SIN_TABLE[Math.trunc(value * 10430.378350470453) & 65535];
}
function minecraftCos(value) {
  return SIN_TABLE[Math.trunc(value * 10430.378350470453 + 16384) & 65535];
}

function getBlockId(blockIds,name) {
  const id = blockIds["minecraft:"+name];
  return Number.isInteger(id) && id > 0 ? id : 0;
}

function makeWorldView({data,chunkX,chunkZ,chunkSize,worldHeight,blockIds,hostKind,localToSourceY}) {
  const ox=chunkX*chunkSize, oz=chunkZ*chunkSize;
  const index=(x,y,z)=>(y*chunkSize+z)*chunkSize+x;
  const hostNames=new Map();
  for(const name of [
    "stone","granite","diorite","andesite","deepslate","tuff",
    "netherrack","basalt","blackstone",
  ]) {
    const id=getBlockId(blockIds,name);
    if(id) hostNames.set(id,name);
  }
  const inChunk=(x,y,z)=>
    x>=ox && x<ox+chunkSize && z>=oz && z<oz+chunkSize && y>=0 && y<worldHeight;
  const isAir=(x,y,z)=>{
    if(!inChunk(x,y,z)) return false;
    const id=data[index(x-ox,y,z-oz)];
    return id===0 || id===getBlockId(blockIds,"air")
      || id===getBlockId(blockIds,"cave_air") || id===getBlockId(blockIds,"void_air");
  };
  const matches=(id,rule,sourceY)=>{
    const host=hostNames.get(id);
    switch(rule) {
      case "normal_ore":
        if(host==="tuff") return sourceY>=0 && sourceY<=2031;
        return NORMAL_STONE.has(host);
      case "deepslate_ore":
        if(host==="tuff") return sourceY>=-2032 && sourceY<=8;
        return host==="deepslate";
      case "base_overworld":
        return BASE_OVERWORLD.has(host);
      case "base_nether":
        return BASE_NETHER.has(host);
      case "netherrack":
        return host==="netherrack";
      default:
        return false;
    }
  };
  return {ox,oz,index,inChunk,isAir,matches,hostNames,chunkSize,worldHeight};
}

function exposedToAir(view,x,y,z) {
  return view.isAir(x,y-1,z) || view.isAir(x,y+1,z)
    || view.isAir(x,y,z-1) || view.isAir(x,y,z+1)
    || view.isAir(x-1,y,z) || view.isAir(x+1,y,z);
}

function canPlaceTarget({data,view,blockIds,target,random,x,y,z}) {
  const stateId=getBlockId(blockIds,target.state);
  if(!stateId) return false;
  const at=view.index(x-view.ox,y,z-view.oz);
  const existing=data[at];
  const sourceY=target.sourceY;
  if(!view.matches(existing,target.rule,sourceY)) return false;

  const discard=target.discard;
  let skipAirCheck;
  if(discard<=0) skipAirCheck=true;
  else if(discard>=1) skipAirCheck=false;
  else skipAirCheck=random.nextFloat()>=discard;

  if(!skipAirCheck && exposedToAir(view,x,y,z)) return false;
  data[at]=stateId;
  return true;
}

function placeScatteredFeature({data,view,blockIds,config,random,centerX,centerY,centerZ,localToSourceY}) {
  const count=random.nextInt(config.size+1);
  let placed=0;
  for(let i=0;i<count;i++) {
    const spread=Math.min(i,7);
    const offset=()=>Math.round((random.nextFloat()-random.nextFloat())*spread);
    const x=centerX+offset();
    const y=centerY+offset();
    const z=centerZ+offset();
    if(!view.inChunk(x,y,z)) continue;
    const sourceY=Math.round(localToSourceY(y));
    for(const rawTarget of config.targets) {
      const target={...rawTarget,discard:config.discard,sourceY};
      if(canPlaceTarget({data,view,blockIds,target,random,x,y,z})) {
        placed++;
        break;
      }
    }
  }
  return placed;
}

function placeOreFeature({data,view,blockIds,config,random,originX,originY,originZ,localToSourceY,surfaceHeightAt,seed}) {
  const size=config.size;
  const angle=f32(random.nextFloat()*f32(3.1415927));
  const scale=f32(size/8);
  // OreFeature#place uses java.lang.Math.sin/cos for the initial segment;
  // only the sphere radius uses Minecraft's Mth sine lookup table.
  const sin=Math.sin(angle);
  const cos=Math.cos(angle);
  const startX=originX+sin*scale;
  const endX=originX-sin*scale;
  const startZ=originZ+cos*scale;
  const endZ=originZ-cos*scale;
  const startY=originY+random.nextInt(3)-2;
  const endY=originY+random.nextInt(3)-2;
  const j=Math.ceil(((f32(f32(size/16)*2)+1)/2));
  const half=Math.ceil(size/8);
  const minX=originX-half-j;
  const minY=originY-2-j;
  const minZ=originZ-half-j;
  const lenY=4+2*j;
  const lenXZ=2*half+2*j;
  const lenZ=lenXZ;

  // OreFeature#place checks OCEAN_FLOOR_WG in the whole X/Z placement box
  // after consuming angle and endpoint offsets, but before drawing sphere radii.
  // Keep this early exit: it preserves the feature RNG stream for later attempts.
  if(typeof surfaceHeightAt==="function") {
    let intersectsTerrain=false;
    for(let x=minX;x<=minX+lenXZ;x++) {
      for(let z=minZ;z<=minZ+lenXZ;z++) {
        if(minY<=surfaceHeightAt(seed,x,z)) {
          intersectsTerrain=true;
          break;
        }
      }
      if(intersectsTerrain) break;
    }
    if(!intersectsTerrain) return 0;
  }

  const visited=new Set();
  const spheres=new Array(size);

  for(let i=0;i<size;i++) {
    const t=f32(i/size);
    const cx=lerp(t,startX,endX);
    const cy=lerp(t,startY,endY);
    const cz=lerp(t,startZ,endZ);
    const randomRadius=random.nextDouble()*size/16;
    const sinePlusOne=f32(minecraftSin(f32(f32(3.1415927)*t))+1);
    const radius=(sinePlusOne*randomRadius+1)/2;
    spheres[i]={x:cx,y:cy,z:cz,r:radius};
  }

  // OreFeature removes spheres completely contained in another sphere.
  for(let i=0;i<size-1;i++) {
    if(spheres[i].r<=0) continue;
    for(let j2=i+1;j2<size;j2++) {
      if(spheres[j2].r<=0) continue;
      const a=spheres[i], b=spheres[j2];
      const dx=a.x-b.x,dy=a.y-b.y,dz=a.z-b.z,dr=a.r-b.r;
      if(dr*dr>dx*dx+dy*dy+dz*dz) {
        if(dr>0) b.r=-1;
        else a.r=-1;
      }
    }
  }

  let placed=0;
  for(const sphere of spheres) {
    const radius=sphere.r;
    if(radius<0) continue;
    const x0=Math.max(Math.floor(sphere.x-radius),minX,view.ox);
    const x1=Math.min(Math.floor(sphere.x+radius),minX+2*half+2*j,view.ox+view.chunkSize-1);
    const y0=Math.max(Math.floor(sphere.y-radius),minY,0);
    const y1=Math.min(Math.floor(sphere.y+radius),minY+lenY,view.worldHeight-1);
    const z0=Math.max(Math.floor(sphere.z-radius),minZ,view.oz);
    const z1=Math.min(Math.floor(sphere.z+radius),minZ+lenZ,view.oz+view.chunkSize-1);
    if(x1<x0 || y1<y0 || z1<z0) continue;
    for(let x=x0;x<=x1;x++) {
      const nx=(x+0.5-sphere.x)/radius;
      if(nx*nx>=1) continue;
      for(let y=y0;y<=y1;y++) {
        const ny=(y+0.5-sphere.y)/radius;
        if(nx*nx+ny*ny>=1) continue;
        for(let z=z0;z<=z1;z++) {
          const nz=(z+0.5-sphere.z)/radius;
          if(nx*nx+ny*ny+nz*nz>=1) continue;
          const bit=((x-minX)*lenY+(y-minY))*lenZ+(z-minZ);
          if(visited.has(bit)) continue;
          visited.add(bit);
          if(!view.inChunk(x,y,z)) continue;
          const sourceY=localToSourceY(y);
          for(const rawTarget of config.targets) {
            const target={...rawTarget,discard:config.discard,sourceY};
            if(canPlaceTarget({data,view,blockIds,target,random,x,y,z})) {
              placed++;
              break;
            }
          }
        }
      }
    }
  }
  return placed;
}

function conditionMatches(feature,biome,caveBiome) {
  switch(feature.condition) {
    case undefined: return true;
    case "badlands": return BADLANDS_BIOMES.has(biome);
    case "mountains": return MOUNTAIN_BIOMES.has(biome);
    case "dripstone": return caveBiome==="dripstone_caves";
    case "not_dripstone": return caveBiome!=="dripstone_caves";
    case "lush": return caveBiome==="lush_caves";
    case "basalt_deltas": return biome==="basalt_deltas";
    case "soul_sand_valley": return biome==="soul_sand_valley";
    case "nether_non_basalt": return NETHER_NON_BASALT_BIOMES.has(biome);
    default: return false;
  }
}

function generateFeatures({
  data,chunkX,chunkZ,seed,chunkSize,worldHeight,blockIds,features,
  sourceToLocalY,localToSourceY,biomeAt,caveBiomeAt,surfaceHeightAt,hostKind,
}) {
  const view=makeWorldView({
    data,chunkX,chunkZ,chunkSize,worldHeight,blockIds,hostKind,localToSourceY,
  });
  let placed=0;
  // Ore veins can touch an adjacent chunk. Re-run the deterministic feature
  // stream for the eight surrounding origin chunks and write only this chunk.
  for(let sourceZ=chunkZ-1;sourceZ<=chunkZ+1;sourceZ++) {
    for(let sourceX=chunkX-1;sourceX<=chunkX+1;sourceX++) {
      const originBlockX=sourceX*chunkSize;
      const originBlockZ=sourceZ*chunkSize;
      for(const feature of features) {
        const random=featureRandom(seed,originBlockX,originBlockZ,feature.index,feature.step);
        // RarityFilter#shouldPlace consumes nextInt(chance) and accepts zero.
        if(feature.rarity && random.nextInt(feature.rarity)!==0) continue;
        let count=feature.noCount?1:feature.count;
        if(count && typeof count==="object") {
          count=randomBetweenInclusive(random,count.min,count.max);
        }
        const attempts=count??1;
        for(let attempt=0;attempt<attempts;attempt++) {
          // InSquarePlacement consumes X first, then Z.
          const x=originBlockX+random.nextInt(16);
          const z=originBlockZ+random.nextInt(16);
          const sourceY=sampleHeight(random,{
            ...feature.height,
            min:resolveAnchorWithDimension(feature.height.min,hostKind),
            max:resolveAnchorWithDimension(feature.height.max,hostKind),
          });
          const y=Math.round(sourceToLocalY(sourceY));
          if(y<0 || y>=worldHeight) continue;
          const biome=biomeAt(seed,x,z);
          let caveBiome="surface";
          if(feature.condition==="dripstone" || feature.condition==="not_dripstone" || feature.condition==="lush") {
            caveBiome=typeof caveBiomeAt==="function" ? caveBiomeAt(seed,x,y,z) : "cave";
          }
          if(!conditionMatches(feature,biome,caveBiome)) continue;
          const config=ORE_CONFIGS[feature.config];
          if(!config) continue;
          const options={
            data,view,blockIds,config,random,
            centerX:x,centerY:y,centerZ:z,
            originX:x,originY:y,originZ:z,localToSourceY,
            surfaceHeightAt,seed,
          };
          placed+=config.scattered
            ? placeScatteredFeature(options)
            : placeOreFeature(options);
        }
      }
    }
  }
  return placed;
}

function resolveAnchorWithDimension(anchor,hostKind) {
  const minY=hostKind==="nether"?0:-64;
  const maxY=hostKind==="nether"?127:319;
  if(anchor.kind==="absolute") return anchor;
  if(anchor.kind==="above_bottom") return {...anchor,minY};
  if(anchor.kind==="below_top") return {...anchor,maxY};
  return anchor;
}

export function generateMinecraft263OverworldOres(options) {
  return generateFeatures({...options,features:OVERWORLD_FEATURES,hostKind:"overworld"});
}

export function generateMinecraft263NetherOres(options) {
  return generateFeatures({...options,features:NETHER_FEATURES,hostKind:"nether"});
}

export const MINECRAFT_263_ORE_FEATURE_COUNTS=Object.freeze({
  configured:32,
  overworld:30,
  nether:10,
  placedFeatures:40,
});
export const MINECRAFT_263_ORE_FEATURE_INDEXES=Object.freeze({
  overworld:Object.freeze(OVERWORLD_FEATURES.map(feature=>({placed:feature.placed,index:feature.index,step:feature.step}))),
  nether:Object.freeze(NETHER_FEATURES.map(feature=>({placed:feature.placed,index:feature.index,step:feature.step}))),
});
