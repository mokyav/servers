// Minecraft Java 26.3 ore feature placement, adapted to Koruva's chunk format.
// Feature counts, size, placement bands, target host blocks and air-exposure
// discard chances are copied from the supplied 26.3 worldgen data pack.
const MUL = 25214903917n;
const ADD = 11n;
const MASK = (1n << 48n) - 1n;
const CHUNK_X_MULTIPLIER = 341873128712n;
const CHUNK_Z_MULTIPLIER = 132897987541n;

function javaRandom(seed) {
  let state = (BigInt.asIntN(64, BigInt(seed)) ^ MUL) & MASK;
  const nextBits = bits => {
    state = (state * MUL + ADD) & MASK;
    return Number(state >> BigInt(48 - bits));
  };
  const nextInt = bound => {
    if (!Number.isInteger(bound) || bound <= 0) throw new RangeError("Java Random bound must be positive");
    if ((bound & -bound) === bound) return Math.floor((bound * nextBits(31)) / 2147483648);
    let bits, value;
    do {
      bits = nextBits(31);
      value = bits % bound;
    } while (bits - value + bound - 1 >= 2147483648);
    return value;
  };
  return {
    nextInt,
    nextFloat: () => nextBits(24) / 16777216,
    nextDouble: () => (nextBits(26) * 134217728 + nextBits(27)) / 9007199254740992,
  };
}

function featureRandom(seed, blockX, blockZ, salt) {
  // WorldgenRandom#setFeatureSeed uses the minimum block position of the
  // decorated chunk, not its chunk-coordinate pair.
  return javaRandom(
    BigInt(seed)
      + BigInt(blockX) * CHUNK_X_MULTIPLIER
      + BigInt(blockZ) * CHUNK_Z_MULTIPLIER
      + BigInt(salt),
  );
}

const OVERWORLD_FEATURES = Object.freeze([
  { name:"coal_lower", salt:10, count:20, min:0, max:192, shape:"trapezoid", ore:"coal_ore", deep:"deepslate_coal_ore", size:17, discard:0.5 },
  { name:"coal_upper", salt:9, count:30, min:136, max:319, shape:"uniform", ore:"coal_ore", deep:"deepslate_coal_ore", size:17, discard:0 },
  { name:"iron_middle", salt:12, count:10, min:-24, max:56, shape:"trapezoid", ore:"iron_ore", deep:"deepslate_iron_ore", size:9, discard:0 },
  { name:"iron_upper", salt:11, count:90, min:80, max:319, shape:"trapezoid", ore:"iron_ore", deep:"deepslate_iron_ore", size:9, discard:0 },
  { name:"iron_small", salt:13, count:10, min:-64, max:72, shape:"uniform", ore:"iron_ore", deep:"deepslate_iron_ore", size:4, discard:0 },
  { name:"copper_small", salt:24, count:16, min:-16, max:112, shape:"trapezoid", ore:"copper_ore", deep:"deepslate_copper_ore", size:10, discard:0, caveBiome:"not_dripstone_caves" },
  { name:"copper_large", salt:24, count:16, min:-16, max:112, shape:"trapezoid", ore:"copper_ore", deep:"deepslate_copper_ore", size:20, discard:0, caveBiome:"dripstone_caves" },
  { name:"gold", salt:14, count:4, min:-64, max:32, shape:"trapezoid", ore:"gold_ore", deep:"deepslate_gold_ore", size:9, discard:0.5 },
  { name:"gold_lower", salt:15, countMin:0, countMax:1, min:-64, max:-48, shape:"uniform", ore:"gold_ore", deep:"deepslate_gold_ore", size:9, discard:0.5 },
  { name:"gold_extra", salt:26, count:50, min:32, max:256, shape:"uniform", ore:"gold_ore", deep:"deepslate_gold_ore", size:9, discard:0, biome:"badlands" },
  { name:"redstone", salt:16, count:4, min:-64, max:15, shape:"uniform", ore:"redstone_ore", deep:"deepslate_redstone_ore", size:8, discard:0 },
  { name:"redstone_lower", salt:17, count:8, min:-96, max:-32, shape:"trapezoid", ore:"redstone_ore", deep:"deepslate_redstone_ore", size:8, discard:0 },
  { name:"lapis", salt:22, count:2, min:-32, max:32, shape:"trapezoid", ore:"lapis_ore", deep:"deepslate_lapis_ore", size:7, discard:0 },
  { name:"lapis_buried", salt:23, count:4, min:-64, max:64, shape:"uniform", ore:"lapis_ore", deep:"deepslate_lapis_ore", size:7, discard:1 },
  { name:"diamond", salt:18, count:7, min:-64, max:16, shape:"trapezoid", ore:"diamond_ore", deep:"deepslate_diamond_ore", size:4, discard:0.5 },
  { name:"diamond_large", salt:20, rarity:9, min:-64, max:16, shape:"trapezoid", ore:"diamond_ore", deep:"deepslate_diamond_ore", size:12, discard:0.7 },
  { name:"diamond_medium", salt:19, count:2, min:-64, max:-4, shape:"uniform", ore:"diamond_ore", deep:"deepslate_diamond_ore", size:8, discard:0.5 },
  { name:"diamond_buried", salt:21, count:4, min:-64, max:16, shape:"trapezoid", ore:"diamond_ore", deep:"deepslate_diamond_ore", size:8, discard:1 },
  { name:"emerald", salt:29, count:100, min:-16, max:319, shape:"trapezoid", ore:"emerald_ore", deep:"deepslate_emerald_ore", size:3, discard:0, biome:"mountains" },
]);

const NETHER_FEATURES = Object.freeze([
  { name:"quartz", salt:12, saltByBiome:{nether_wastes:12,soul_sand_valley:12,crimson_forest:9,warped_forest:10}, count:16, min:10, max:117, shape:"uniform", ore:"nether_quartz_ore", size:14, discard:0, biome:"any" },
  { name:"quartz_deltas", salt:12, count:32, min:10, max:117, shape:"uniform", ore:"nether_quartz_ore", size:14, discard:0, biome:"basalt_deltas" },
  { name:"nether_gold", salt:11, saltByBiome:{nether_wastes:11,soul_sand_valley:11,crimson_forest:8,warped_forest:9}, count:10, min:10, max:117, shape:"uniform", ore:"nether_gold_ore", size:10, discard:0, biome:"any" },
  { name:"nether_gold_deltas", salt:11, count:20, min:10, max:117, shape:"uniform", ore:"nether_gold_ore", size:10, discard:0, biome:"basalt_deltas" },
  { name:"ancient_debris_large", salt:13, saltByBiome:{nether_wastes:13,soul_sand_valley:13,basalt_deltas:13,crimson_forest:10,warped_forest:11}, count:1, min:8, max:24, shape:"trapezoid", ore:"ancient_debris", size:3, discard:1, scattered:true },
  { name:"ancient_debris_small", salt:14, saltByBiome:{nether_wastes:14,soul_sand_valley:14,basalt_deltas:14,crimson_forest:11,warped_forest:12}, count:1, min:8, max:119, shape:"uniform", ore:"ancient_debris", size:2, discard:1, scattered:true },
]);

const OVERWORLD_STONE_HOSTS = new Set(["stone","granite","diorite","andesite"]);
const OVERWORLD_MOUNTAIN_BIOMES = new Set([
  "meadow","grove","snowy_slopes","frozen_peaks","jagged_peaks","stony_peaks",
  "windswept_hills","windswept_gravelly_hills","windswept_savanna",
]);
const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
const lerp = (t,a,b) => a+(b-a)*t;

function sampleHeight(random, min, max, shape) {
  if (max < min) return min;
  if (shape === "trapezoid") {
    const half = Math.max(1, Math.floor((max-min)/2)+1);
    return clamp(min + random.nextInt(half) + random.nextInt(half), min, max);
  }
  return min + random.nextInt(max-min+1);
}

function getBlockId(blockIds, name) {
  const value = blockIds["minecraft:"+name];
  return Number.isInteger(value) && value > 0 ? value : 0;
}

function makeWorldView({data,ox,oz,chunkSize,worldHeight,blockIds,hostKind}) {
  const index = (x,y,z) => (y*chunkSize+z)*chunkSize+x;
  const hostNames = new Map();
  for (const name of ["stone","granite","diorite","andesite","deepslate","tuff","netherrack","basalt","blackstone"]) {
    const id=getBlockId(blockIds,name);
    if(id) hostNames.set(id,name);
  }
  const inChunk=(x,y,z)=>x>=ox&&x<ox+chunkSize&&z>=oz&&z<oz+chunkSize&&y>=0&&y<worldHeight;
  const canReplace=(id,name,sourceY)=>{
    if(hostKind==="nether") {
      if(name==="nether_quartz_ore"||name==="nether_gold_ore") return hostNames.get(id)==="netherrack";
      return ["netherrack","basalt","blackstone"].includes(hostNames.get(id));
    }
    if(["emerald_ore","coal_ore","iron_ore","copper_ore","gold_ore","redstone_ore","diamond_ore","lapis_ore"].includes(name)) {
      if(hostNames.get(id)==="tuff") {
        if(sourceY>=0&&sourceY<=2031) return "normal";
        if(sourceY>=-2032&&sourceY<=8) return "deepslate";
        return false;
      }
      if(OVERWORLD_STONE_HOSTS.has(hostNames.get(id))) return "normal";
      if(hostNames.get(id)==="deepslate") return "deepslate";
      return false;
    }
    return false;
  };
  const isAir=(x,y,z)=>{
    if(!inChunk(x,y,z)) return false;
    const id=data[index(x-ox,y,z-oz)];
    return id===0 || id===getBlockId(blockIds,"air") || id===getBlockId(blockIds,"cave_air") || id===getBlockId(blockIds,"void_air");
  };
  return {index,inChunk,canReplace,isAir,hostNames};
}

function placeOreBlob({data,view,ox,oz,chunkSize,worldHeight,blockIds,feature,random,centerX,centerY,centerZ}) {
  const oreId=getBlockId(blockIds,feature.ore);
  const deepId=feature.deep ? getBlockId(blockIds,feature.deep) : oreId;
  if(!oreId) return 0;
  if(feature.scattered) {
    let placed=0;
    for(let i=0;i<feature.size;i++) {
      const x=centerX+random.nextInt(3)-1;
      const y=centerY+random.nextInt(3)-1;
      const z=centerZ+random.nextInt(3)-1;
      if(!view.inChunk(x,y,z)) continue;
      const index=view.index(x-ox,y,z-oz);
      const existing=data[index];
      if(!view.canReplace(existing,feature.ore,0)) continue;
      if(feature.discard>0 && random.nextFloat()<feature.discard) {
        let exposed=false;
        for(const [dx,dy,dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
          if(view.isAir(x+dx,y+dy,z+dz)) { exposed=true; break; }
        }
        if(exposed) continue;
      }
      data[index]=oreId;
      placed++;
    }
    return placed;
  }

  const angle=random.nextFloat()*Math.PI;
  const half=feature.size/8;
  const startX=centerX+Math.sin(angle)*half;
  const endX=centerX-Math.sin(angle)*half;
  const startZ=centerZ+Math.cos(angle)*half;
  const endZ=centerZ-Math.cos(angle)*half;
  const startY=centerY+random.nextInt(3)-2;
  const endY=centerY+random.nextInt(3)-2;
  const size=feature.size;
  const bitset=new Set();
  let placed=0;
  for(let step=0;step<size;step++) {
    const t=size===1?0:step/size;
    const cx=lerp(t,startX,endX);
    const cy=lerp(t,startY,endY);
    const cz=lerp(t,startZ,endZ);
    const randomRadius=random.nextDouble()*size/16;
    const radius=(Math.sin(Math.PI*t)+1)*randomRadius+1;
    const halfRadius=radius/2;
    const minX=Math.floor(cx-halfRadius),maxX=Math.floor(cx+halfRadius);
    const minY=Math.floor(cy-halfRadius),maxY=Math.floor(cy+halfRadius);
    const minZ=Math.floor(cz-halfRadius),maxZ=Math.floor(cz+halfRadius);
    for(let x=minX;x<=maxX;x++) for(let y=minY;y<=maxY;y++) for(let z=minZ;z<=maxZ;z++) {
      if(!view.inChunk(x,y,z)) continue;
      const nx=(x+0.5-cx)/halfRadius;
      const ny=(y+0.5-cy)/halfRadius;
      const nz=(z+0.5-cz)/halfRadius;
      if(nx*nx+ny*ny+nz*nz>=1) continue;
      const index=view.index(x-ox,y,z-oz);
      if(bitset.has(index)) continue;
      const existing=data[index];
      const sourceY=feature.localToSourceY(y);
      const match=view.canReplace(existing,feature.ore,sourceY);
      if(!match) continue;
      if(feature.discard>0 && random.nextFloat()<feature.discard) {
        let exposed=false;
        for(const [dx,dy,dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
          if(view.isAir(x+dx,y+dy,z+dz)) { exposed=true; break; }
        }
        if(exposed) continue;
      }
      data[index]=feature.deep && match==="deepslate" ? (deepId||oreId) : oreId;
      bitset.add(index);
      placed++;
    }
  }
  return placed;
}

function generateFeatures({
  data,chunkX,chunkZ,seed,chunkSize,worldHeight,blockIds,features,
  sourceToLocalY,localToSourceY,biomeAt,caveBiomeAt,hostKind,
}) {
  const ox=chunkX*chunkSize,oz=chunkZ*chunkSize;
  const view=makeWorldView({data,ox,oz,chunkSize,worldHeight,blockIds,hostKind});
  let placed=0;
  for(let sourceZ=chunkZ-1;sourceZ<=chunkZ+1;sourceZ++) {
    for(let sourceX=chunkX-1;sourceX<=chunkX+1;sourceX++) {
      for(const feature of features) {
        const originBiome=biomeAt(seed,sourceX*chunkSize+Math.floor(chunkSize/2),sourceZ*chunkSize+Math.floor(chunkSize/2));
        const random=featureRandom(seed,sourceX*chunkSize,sourceZ*chunkSize,feature.saltByBiome?.[originBiome] ?? feature.salt);
        if(feature.biome==="badlands"&&!String(originBiome).includes("badlands")) continue;
        if(feature.biome==="mountains"&&!OVERWORLD_MOUNTAIN_BIOMES.has(originBiome)) continue;
        if(feature.biome==="basalt_deltas"&&originBiome!=="basalt_deltas") continue;
        let count=feature.count??1;
        if(feature.countMin!==undefined) count=feature.countMin+random.nextInt(feature.countMax-feature.countMin+1);
        if(feature.rarity && random.nextInt(feature.rarity)!==0) continue;
        const minSource=Math.max(hostKind==="nether"?0:-64,feature.min);
        const maxSource=Math.min(hostKind==="nether"?255:319,feature.max);
        if(maxSource<minSource) continue;
        for(let attempt=0;attempt<count;attempt++) {
          const x=sourceX*chunkSize+random.nextInt(chunkSize);
          const z=sourceZ*chunkSize+random.nextInt(chunkSize);
          const sourceY=sampleHeight(random,minSource,maxSource,feature.shape);
          const y=Math.round(sourceToLocalY(sourceY));
          if(y<1||y>=worldHeight-1) continue;
          if(feature.caveBiome && typeof caveBiomeAt==="function") {
            const caveBiome=caveBiomeAt(seed,x,y,z);
            if(feature.caveBiome==="dripstone_caves" && caveBiome!=="dripstone_caves") continue;
            if(feature.caveBiome==="not_dripstone_caves" && caveBiome==="dripstone_caves") continue;
          }
          placed+=placeOreBlob({
            data,view,ox,oz,chunkSize,worldHeight,blockIds,
            feature:{...feature,localToSourceY},
            random,centerX:x,centerY:y,centerZ:z,
          });
        }
      }
    }
  }
  return placed;
}

export function generateMinecraft263OverworldOres(options) {
  return generateFeatures({...options,features:OVERWORLD_FEATURES,hostKind:"overworld"});
}

export function generateMinecraft263NetherOres(options) {
  return generateFeatures({...options,features:NETHER_FEATURES,hostKind:"nether"});
}

export const MINECRAFT_263_ORE_FEATURE_COUNTS = Object.freeze({
  overworld: OVERWORLD_FEATURES.length,
  nether: NETHER_FEATURES.length,
});
