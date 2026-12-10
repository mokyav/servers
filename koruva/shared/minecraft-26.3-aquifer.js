// Minecraft Java 26.3 NoiseBasedAquifer fluid placement.
// Source: client(3).zip Aquifer$NoiseBasedAquifer, Aquifer$FluidStatus,
// Aquifer$FluidPicker, NoiseBasedChunkGenerator and NoiseRouterData bytecode.
// Koruva adaptation: source Y is mapped as sourceY = gameY*3 - 64;
// the global sea level is anchored to Koruva's existing SEA_LEVEL.
import { createMinecraft263CaveNoises } from "./minecraft-26.3-cave-density.js";

const FLOWING_UPDATE_SIMILARITY = 1 - Math.abs(100 - 144) / 25;
const SURFACE_OFFSETS = [
  [0,0],[-2,-1],[-1,-1],[0,-1],[1,-1],[-3,0],[-2,0],[-1,0],[1,0],
  [-2,1],[-1,1],[0,1],[1,1],
];
const floorDiv = (n,d) => Math.floor(n/d);
const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
const map = (v,inMin,inMax,outMin,outMax) => outMin+(v-inMin)/(inMax-inMin)*(outMax-outMin);
const quantize = (v,step) => Math.floor(v/step)*step;
const key3 = (x,y,z) => x+","+y+","+z;

/**
 * Uses the real 26.3 aquifer cell spacing, positional seeding, nearest-four
 * center selection, pressure calculation, floodedness/spread and lava rule.
 */
export function createMinecraft263Aquifer({ seed, seaLevel, heightAt, localToSourceY = y => y * 3 - 64, sourceToLocalY = y => (y + 64) / 3 }) {
  if (!Number.isFinite(seed) || typeof heightAt !== "function") throw new TypeError("Aquifer requires a finite seed and heightAt");
  const noises = createMinecraft263CaveNoises(seed);
  const sourceSeaLevel = localToSourceY(seaLevel);
  const statusCache = new Map();
  const locationCache = new Map();
  const surfaceCache = new Map();
  const exclusionCache = new Map();

  // RandomState#create uses Xoroshiro128++ and forks one positional factory.
  const positionalRandom = noises.positionalRandomAt;
  const sourceY = y => localToSourceY(y);
  const gameY = y => Math.floor(sourceToLocalY(y));
  const fluidStatus = (level,type) => ({ level, type });
  const globalFluidAt = (x,y,z) =>
    y < Math.min(-54,sourceSeaLevel)
      ? fluidStatus(-54,"lava")
      : fluidStatus(sourceSeaLevel,"water");
  const stateAt = (status,y) => y <= status.level ? status.type : "air";
  const blockSeed = (x,y,z) => key3(x,y,z);

  function surfaceLevel(x,z) {
    const qx=floorDiv(x,4)*4,qz=floorDiv(z,4)*4,key=qx+","+qz;
    let value=surfaceCache.get(key);
    if(value===undefined) {
      value=localToSourceY(heightAt(seed,qx,qz));
      surfaceCache.set(key,value);
      if(surfaceCache.size>16384) surfaceCache.clear();
    }
    return value;
  }

  function exclusionAt(x,y,z) {
    const key=blockSeed(x,y,z);
    let value=exclusionCache.get(key);
    if(value!==undefined) return value;
    const climate=noises.sampleClimate(x,z);
    const depth=1.5-(y+64)/128;
    value=Math.min(-0.225-climate.erosion,Math.max(depth-0.9,0));
    exclusionCache.set(key,value);
    if(exclusionCache.size>32768) exclusionCache.clear();
    return value;
  }

  function getCellLocation(gx,gy,gz) {
    const key=key3(gx,gy,gz);
    let point=locationCache.get(key);
    if(point) return point;
    const random=positionalRandom(gx,gy,gz);
    point={
      x:gx*16+random.nextInt(10),
      y:gy*12+random.nextInt(9),
      z:gz*16+random.nextInt(10),
    };
    locationCache.set(key,point);
    return point;
  }

  function computeRandomizedFluidSurfaceLevel(x,y,z,lowestSurface) {
    const gx=floorDiv(x,16),gy=floorDiv(y,40),gz=floorDiv(z,16);
    const spread=noises.sampleAquifer(gx,gy,gz).spread*10;
    const randomized=gy*40+20+quantize(spread,3);
    return Math.min(lowestSurface,randomized);
  }

  function computeFluidType(x,y,z,global,level) {
    let type=global.type;
    if(level<=-10&&level!==-128&&type!=="lava") {
      const lavaX=floorDiv(x,64),lavaY=floorDiv(y,40),lavaZ=floorDiv(z,64);
      if(Math.abs(noises.sampleAquifer(lavaX,lavaY,lavaZ).lava)>0.3) type="lava";
    }
    return type;
  }

  function computeSurfaceLevel(x,y,z,global,lowestSurface,hasFluid) {
    if(exclusionAt(x,y,z)>0) return -128;
    const delta=lowestSurface+8-y;
    const level=hasFluid?map(clamp(delta,0,64),0,64,1,0):0;
    const floodedness=clamp(noises.sampleAquifer(x,y,z).floodedness,-1,1);
    const floodedA=map(level,1,0,-0.3,0.8);
    const floodedB=map(level,1,0,-0.8,0.4);
    if(floodedness-floodedA>0) return global.level;
    if(floodedness-floodedB>0) return computeRandomizedFluidSurfaceLevel(x,y,z,lowestSurface);
    return -128;
  }

  function computeFluidStatus(gx,gy,gz) {
    const key=key3(gx,gy,gz);
    const cached=statusCache.get(key);
    if(cached) return cached;
    const center=getCellLocation(gx,gy,gz);
    const global=globalFluidAt(center.x,center.y,center.z);
    let lowestSurface=2147483647,hasFluidAtCenter=false;
    const minY=center.y-12,maxY=center.y+12;
    for(const [dx,dz] of SURFACE_OFFSETS) {
      const x=center.x+dx*16,z=center.z+dz*16;
      const surface=surfaceLevel(x,z);
      const adjusted=surface+8;
      const isCenter=dx===0&&dz===0;
      if(isCenter&&minY>adjusted) {
        const picked=globalFluidAt(x,adjusted,z);
        statusCache.set(key,picked);
        return picked;
      }
      const isAbove=maxY>adjusted;
      if(!isAbove&&!isCenter) continue;
      const picked=globalFluidAt(x,adjusted,z);
      if(stateAt(picked,adjusted)!=="air") {
        if(isCenter) hasFluidAtCenter=true;
        if(isAbove) {
          statusCache.set(key,picked);
          return picked;
        }
      }
      lowestSurface=Math.min(lowestSurface,surface);
    }
    const level=computeSurfaceLevel(center.x,center.y,center.z,global,lowestSurface,hasFluidAtCenter);
    const result=fluidStatus(level,computeFluidType(center.x,center.y,center.z,global,level));
    statusCache.set(key,result);
    if(statusCache.size>8192) statusCache.clear();
    return result;
  }

  function calculatePressure(x,y,z,statusA,statusB) {
    const stateA=stateAt(statusA,y),stateB=stateAt(statusB,y);
    if((stateA==="lava"&&stateB==="water")||(stateA==="water"&&stateB==="lava")) return 2;
    const difference=Math.abs(statusA.level-statusB.level);
    if(difference===0) return 0;
    const middle=0.5*(statusA.level+statusB.level);
    const relative=y+0.5-middle;
    const halfDifference=difference/2;
    const distance=halfDifference-Math.abs(relative);
    let pressure;
    if(relative>0) pressure=distance>0?distance/1.5:distance/2.5;
    else {
      const shifted=3+distance;
      pressure=shifted>0?shifted/3:shifted/10;
    }
    let barrier=0;
    if(pressure>=-2&&pressure<=2) barrier=noises.sampleAquifer(x,y,z).barrier;
    return 2*(barrier+pressure);
  }

  function similarity(a,b) { return 1-Math.abs(b-a)/25; }

  /** Returns "water", "lava", "air", or null (the source aquifer leaves the cell solid). */
  function computeSubstance(x,gameBlockY,z,density=-1) {
    if(density>0) return null;
    const y=sourceY(gameBlockY);
    const global=globalFluidAt(x,y,z);
    if(y>3*128-64) return stateAt(global,y);
    if(stateAt(global,y)==="lava") return "lava";

    const gx=floorDiv(x-5,16),gy=floorDiv(y+1,12),gz=floorDiv(z-5,16);
    const candidates=[];
    for(let dx=0;dx<=1;dx++) for(let dy=-1;dy<=1;dy++) for(let dz=0;dz<=1;dz++) {
      const cellX=gx+dx,cellY=gy+dy,cellZ=gz+dz;
      const point=getCellLocation(cellX,cellY,cellZ);
      const ox=point.x-x,oy=point.y-y,oz=point.z-z;
      const distance=ox*ox+oy*oy+oz*oz;
      candidates.push({distance,cellX,cellY,cellZ});
    }
    candidates.sort((a,b)=>a.distance-b.distance);
    const first=candidates[0],second=candidates[1],third=candidates[2],fourth=candidates[3];
    const s1=computeFluidStatus(first.cellX,first.cellY,first.cellZ);
    const sim12=similarity(first.distance,second.distance);
    const primary=stateAt(s1,y);
    if(sim12<=0) return primary;
    if(primary==="water"&&stateAt(globalFluidAt(x,y-1,z),y-1)==="lava") return primary;
    const s2=computeFluidStatus(second.cellX,second.cellY,second.cellZ);
    const density12=density+sim12*calculatePressure(x,y,z,s1,s2);
    if(density12>0) return null;

    const s3=computeFluidStatus(third.cellX,third.cellY,third.cellZ);
    const sim13=similarity(first.distance,third.distance);
    if(sim13>0) {
      const density13=density+(sim12*sim13)*calculatePressure(x,y,z,s1,s3);
      if(density13>0) return null;
    }
    const s4=computeFluidStatus(fourth.cellX,fourth.cellY,fourth.cellZ);
    const sim23=similarity(second.distance,third.distance);
    if(sim23>0) {
      const density23=density+(sim12*sim23)*calculatePressure(x,y,z,s2,s3);
      if(density23>0) return null;
    }
    return primary;
  }

  return Object.freeze({
    computeSubstance,
    sourceY,
    cacheSizes:()=>({centers:locationCache.size,fluidStatuses:statusCache.size,surfaces:surfaceCache.size}),
  });
}
