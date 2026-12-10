// Minecraft Java 26.3 Overworld cave density noises.
// Source: client(3).zip client/data/minecraft/worldgen/noise/*.json
// Algorithms cross-checked against XoroshiroRandomSource, RandomSupport,
// NormalNoise, NoiseStack, PerlinNoise and GradientNoise bytecode.
const F = Math.fround;
const MASK64 = (1n << 64n) - 1n;
const GOLDEN = -7046029254386353131n;
const SILVER = 7640891576956012809n;
const M1 = -4658895280553007687n;
const M2 = -7723592293110705685n;
const PERLIN_GRADIENTS = [
  [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
  [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
  [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1],
  [1,1,0],[0,-1,1],[-1,1,0],[0,-1,-1],
];

// MD5(first 8 bytes, last 8 bytes), interpreted as signed big-endian longs.
// These are the direct RandomSupport.seedFromHashOf() values from 26.3.
const HASHED_NOISE_SEEDS = {
  "minecraft:cave_layer": ["5620043451534219907","6506268541312725510"],
  "minecraft:cave_cheese": ["-5667488503710438832","6029128391830109216"],
  "minecraft:cave_entrance": ["-1080712077951264155","-4819730529638740320"],
  "minecraft:spaghetti_3d_1": ["-6555764053392795584","-8984782917441058889"],
  "minecraft:spaghetti_3d_2": ["-5069304462110044433","-3018309153777972541"],
  "minecraft:spaghetti_3d_rarity": ["-1276910366184201159","-4736147208561791700"],
  "minecraft:spaghetti_3d_thickness": ["-8539353618243048665","-859009563837213269"],
  "minecraft:spaghetti_roughness": ["8857832787093054865","-3128414762446264387"],
  "minecraft:spaghetti_roughness_modulator": ["-2192259254118822230","-3833182080813228029"],
  "minecraft:spaghetti_2d": ["3779800575929599095","3026987529072654797"],
  "minecraft:spaghetti_2d_elevation": ["3016672669024775629","6607299245856183467"],
  "minecraft:spaghetti_2d_modulator": ["-7646988369600686814","158433782627262445"],
  "minecraft:spaghetti_2d_thickness": ["4027848931106223304","-1882105290866315588"],
  "minecraft:noodle": ["-3297513252137212853","7399974921363027187"],
  "minecraft:noodle_ridge_a": ["-8784505538917474266","5361047657610944607"],
  "minecraft:noodle_ridge_b": ["-1503310247173955951","224869257309605468"],
  "minecraft:noodle_thickness": ["3433040058802586130","6882284535972731025"],
  "minecraft:pillar": ["-3107768430481484985","-3695634140662683108"],
  "minecraft:pillar_rareness": ["-8224298701182786352","325922074234395002"],
  "minecraft:pillar_thickness": ["1884979804952342669","-4270642750870317428"],
  "minecraft:temperature": ["6664882324328353151","-587597586455377528"],
  "minecraft:vegetation": ["-9098593809840990578","-1024370184382381107"],
  "minecraft:continentalness": ["-8968799236159986078","-5789877984865097555"],
  "minecraft:erosion": ["-3448470997537165352","5157273775208757888"],
  "minecraft:ridge": ["-1168420988404094156","2012804684704589034"],
  "minecraft:aquifer_barrier": ["-2201981325070759617","1391399305011792652"],
  "minecraft:aquifer_fluid_level_floodedness": ["1971819648764795038","2506222294934710214"],
  "minecraft:aquifer_fluid_level_spread": ["644356645385251490","3919847117419490415"],
  "minecraft:aquifer_lava": ["1031642243090684786","2820617609049802170"],
  "minecraft:offset": ["577895406318539652","4557074653038767061"],
  "minecraft:ore_veininess": ["7748099570268139889","-2846361830251817436"],
  "minecraft:ore_gap": ["-7184148833544444741","-4802697093981160610"],
  "minecraft:ore_vein_a": ["5537411705652647497","-3614632279681731091"],
  "minecraft:ore_vein_b": ["7720896042651600585","-5906612891113836863"],
};
const HASHED_OCTAVE_SEEDS = {
  "-16":["-4173781914402293358","-7690085512374011798"],
  "-15":["9146326347560021237","-955544588430498797"],
  "-14":["-288186606250610412","-5235201928609399341"],
  "-13":["-3315623468378726710","-2582188670566161829"],
  "-12":["-5649521212934510990","8900461776529241512"],
  "-11":["1141530288128540355","8405022147954297016"],
  "-10":["3950544105335881394","6623051330073944938"],
  "-9":["589938935082149425","5662732952352513153"],
  "-8":["1078206144088113246","5239585857299060288"],
  "-7":["-1075682932162398897","2700503254851170474"],
  "-6":["-1937505727046359452","6887262389667105861"],
  "-5":["7888980432583755018","3328269827262531447"],
  "-4":["-4787091969620723870","-4579290196374760307"],
  "-3":["6040343492819601496","-4840870798921671874"],
  "-2":["-5430693012044290181","162122330481997252"],
  "-1":["-2307493697404144120","-5064731985740145495"],
  "0":["-3096497386513543812","7932617871068508937"],
};

// Exact NormalNoise.Parameters values from the 26.3 data pack.
// Omitted octave_count defaults to 1; omitted amplitude_modifiers defaults to [1].
const NOISE_PARAMETERS = {
  cave_layer: [0.955388882960065,-8,1,null],
  cave_cheese: [0.8361300524356068,-8,9,[0.5,1,2,1,2,1,0,2,0]],
  cave_entrance: [0.8500634887071167,-7,3,[0.4,0.5,1]],
  spaghetti_3d_1: [0.955388882960065,-7,1,null],
  spaghetti_3d_2: [0.955388882960065,-7,1,null],
  spaghetti_3d_rarity: [0.955388882960065,-11,1,null],
  spaghetti_3d_thickness: [0.955388882960065,-8,1,null],
  spaghetti_roughness: [0.955388882960065,-5,1,null],
  spaghetti_roughness_modulator: [0.955388882960065,-8,1,null],
  spaghetti_2d: [0.955388882960065,-7,1,null],
  spaghetti_2d_elevation: [0.955388882960065,-8,1,null],
  spaghetti_2d_modulator: [0.955388882960065,-11,1,null],
  spaghetti_2d_thickness: [0.955388882960065,-11,1,null],
  noodle: [0.955388882960065,-8,1,null],
  noodle_ridge_a: [0.955388882960065,-7,1,null],
  noodle_ridge_b: [0.955388882960065,-7,1,null],
  noodle_thickness: [0.955388882960065,-8,1,null],
  pillar: [0.9494731054427981,-7,2,null],
  pillar_rareness: [0.955388882960065,-8,1,null],
  pillar_thickness: [0.955388882960065,-8,1,null],
  // Exact 26.3 climate-noise parameter tuples from worldgen/noise/*.json.
  temperature: [1.2453007926713473,-10,6,[1.5,0,1,0,0,0]],
  vegetation: [0.9494731054427978,-8,6,[1,1,0,0,0,0]],
  continentalness: [0.8880832896205223,-9,9,[1,1,2,2,2,1,1,1,1]],
  erosion: [1.063180125160734,-9,5,[1,1,0,1,1]],
  ridge: [0.9147152149950137,-7,6,[1,2,1,0,0,0]],
  offset: [0.9381732587751005,-3,4,[1,1,1,0]],
  // Official 26.3 ore-vein density inputs.
  ore_veininess: [0.955388882960065,-8,1,null],
  ore_gap: [0.955388882960065,-5,1,null],
  ore_vein_a: [0.955388882960065,-7,1,null],
  ore_vein_b: [0.955388882960065,-7,1,null],
  // 26.3 NoiseSettings.overworld.aquifers -> NoiseRouterData.overworldAquifers.
  aquifer_barrier: [0.955388882960065,-3,1,null],
  aquifer_fluid_level_floodedness: [0.955388882960065,-7,1,null],
  aquifer_fluid_level_spread: [0.955388882960065,-5,1,null],
  aquifer_lava: [0.955388882960065,-1,1,null],
};

const asU64 = value => BigInt.asUintN(64, value);
const asI64 = value => BigInt.asIntN(64, value);
function rotateLeft(value, count) {
  const x = asU64(value);
  return asU64((x << BigInt(count)) | (x >> BigInt(64-count)));
}
function mixStafford13(value) {
  let z = asU64(value);
  z = asU64((z ^ (z >> 30n)) * asU64(M1));
  z = asU64((z ^ (z >> 27n)) * asU64(M2));
  return asI64(z ^ (z >> 31n));
}
function upgradedSeed(seed) {
  const lo = asI64(BigInt.asIntN(64, BigInt(Math.trunc(seed))) ^ SILVER);
  const hi = asI64(lo + GOLDEN);
  return [mixStafford13(lo),mixStafford13(hi)];
}
class Xoroshiro128PlusPlus {
  constructor(lo,hi) {
    this.lo=asI64(lo); this.hi=asI64(hi);
    if ((this.lo | this.hi) === 0n) {
      this.lo=GOLDEN; this.hi=SILVER;
    }
  }
  nextLong() {
    const s0=this.lo,s1=this.hi;
    const result=asI64(rotateLeft(asI64(s0+s1),17)+s0);
    const mixed=asI64(s1^s0);
    this.lo=asI64(rotateLeft(s0,49)^mixed^(mixed<<21n));
    this.hi=rotateLeft(mixed,28);
    return result;
  }
  nextBits(bits) {
    return asU64(this.nextLong()) >> BigInt(64-bits);
  }
  nextFloat() { return F(Number(this.nextBits(24))*5.960464477539063e-8); }
  nextDouble() { return Number(this.nextBits(53))*1.1102230246251565e-16; }
  nextInt(bound) {
    if (!Number.isInteger(bound)||bound<=0) throw new RangeError("Xoroshiro nextInt bound must be positive");
    const b=BigInt(bound);
    let bits,product,low;
    do {
      bits=BigInt.asUintN(32,this.nextLong());
      product=bits*b;
      low=product&0xffffffffn;
      if (low<b) {
        const threshold=(0x100000000n-b)%b;
        if(low<threshold) continue;
      }
      break;
    } while(true);
    return Number(product>>32n);
  }
  forkPositional() { return [this.nextLong(),this.nextLong()]; }
}

function createPerlin(lo,hi) {
  const random=new Xoroshiro128PlusPlus(lo,hi);
  const offsetX=random.nextDouble()*256;
  const offsetY=random.nextDouble()*256;
  const offsetZ=random.nextDouble()*256;
  const perms=new Uint8Array(256);
  for(let i=0;i<256;i++) perms[i]=i;
  for(let i=0;i<256;i++) {
    const j=random.nextInt(256-i);
    const old=perms[i];
    perms[i]=perms[i+j];
    perms[i+j]=old;
  }
  const permute=value=>perms[value&255];
  const wrap=value => Math.abs(value)<16777215.999999998
    ? value : value-Math.floor(value/33554432+0.5)*33554432;
  const gradDot=(index,x,y,z)=>{
    const g=PERLIN_GRADIENTS[index&15];
    return F(F(F(F(g[0]*x)+F(g[1]*y))+F(g[2]*z)));
  };
  const smoothstep=t=>{
    const t3=F(F(t*t)*t);
    return F(t3*F(F(t*F(t*6-15))+10));
  };
  const lerp=(delta,start,end)=>F(start+F(delta*F(end-start)));
  function get(x,y,z) {
    const px=wrap(x)+offsetX,py=wrap(y)+offsetY,pz=wrap(z)+offsetZ;
    const ix=Math.floor(px),iy=Math.floor(py),iz=Math.floor(pz);
    const fx=F(px-ix),fy=F(py-iy),fz=F(pz-iz);
    const pX=permute(ix),pX1=permute(ix+1);
    const pXY=permute(pX+iy),pXY1=permute(pX+iy+1);
    const pX1Y=permute(pX1+iy),pX1Y1=permute(pX1+iy+1);
    const g000=gradDot(permute(pXY+iz),fx,fy,fz);
    const g100=gradDot(permute(pX1Y+iz),F(fx-1),fy,fz);
    const g010=gradDot(permute(pXY1+iz),fx,F(fy-1),fz);
    const g110=gradDot(permute(pX1Y1+iz),F(fx-1),F(fy-1),fz);
    const g001=gradDot(permute(pXY+iz+1),fx,fy,F(fz-1));
    const g101=gradDot(permute(pX1Y+iz+1),F(fx-1),fy,F(fz-1));
    const g011=gradDot(permute(pXY1+iz+1),fx,F(fy-1),F(fz-1));
    const g111=gradDot(permute(pX1Y1+iz+1),F(fx-1),F(fy-1),F(fz-1));
    const sx=smoothstep(fx),sy=smoothstep(fy),sz=smoothstep(fz);
    const x00=lerp(sx,g000,g100),x10=lerp(sx,g010,g110);
    const x01=lerp(sx,g001,g101),x11=lerp(sx,g011,g111);
    return lerp(sz,lerp(sy,x00,x10),lerp(sy,x01,x11));
  }
  return {get};
}

function createNoise(seed, name, params) {
  const [baseAmplitude,baseOctave,octaveCount,modifiers]=params;
  const [factoryLo,factoryHi]=seed;
  const noiseHash=HASHED_NOISE_SEEDS["minecraft:"+name];
  if(!noiseHash) throw new Error("Missing 26.3 cave noise seed "+name);
  const source=new Xoroshiro128PlusPlus(BigInt(noiseHash[0])^factoryLo,BigInt(noiseHash[1])^factoryHi);
  const firstFactory=source.forkPositional(),secondFactory=source.forkPositional();
  let frequency=Math.pow(2,baseOctave);
  let amplitude=baseAmplitude;
  amplitude*=Math.pow(0.5,1-octaveCount)/(Math.pow(0.5,-octaveCount)-1);
  const octaves=[];
  for(let i=0;i<octaveCount;i++) {
    const modifier=modifiers?modifiers[i]:1;
    if(modifier!==0) octaves.push({frequency,amplitude:amplitude*modifier,index:baseOctave+i});
    frequency*=2; amplitude*=0.5;
  }
  const sum=octaves.reduce((total,o)=>total+o.amplitude,0);
  const deviation=Math.sqrt(octaves.reduce((total,o)=>{
    const value=0.2702247831245211*Math.abs(o.amplitude);
    return total+value*value;
  },0));
  const normalization=deviation===0?0:(sum/3)/(deviation*Math.sqrt(2));
  const layers=[];
  for(const octave of octaves) {
    const hash=HASHED_OCTAVE_SEEDS[String(octave.index)];
    if(!hash) throw new Error("Missing octave seed "+octave.index);
    const lo=BigInt(hash[0]),hi=BigInt(hash[1]);
    const p0=createPerlin(lo^firstFactory[0],hi^firstFactory[1]);
    const p1=createPerlin(lo^secondFactory[0],hi^secondFactory[1]);
    const layerAmplitude=F(normalization*octave.amplitude);
    layers.push({frequency:octave.frequency,amplitude:layerAmplitude,perlin:p0});
    layers.push({frequency:octave.frequency*1.0181268882175227,amplitude:layerAmplitude,perlin:p1});
  }
  return (x,y,z)=>{
    let result=F(0);
    for(const layer of layers) {
      const n=layer.perlin.get(x*layer.frequency,y*layer.frequency,z*layer.frequency);
      result=F(result+F(layer.amplitude*n));
    }
    return result;
  };
}

function minecraftBlockPositionSeed(x,y,z) {
  let value=asI64(BigInt(Math.imul(x,3129871)) ^ (BigInt(z)*116129781n) ^ BigInt(y));
  value=asI64(value*value*42317861n+value*11n);
  return asI64(value>>16n);
}

export function createMinecraft263CaveNoises(worldSeed) {
  const baseRandom=new Xoroshiro128PlusPlus(...upgradedSeed(worldSeed));
  const positionalSeed=baseRandom.forkPositional();

  // RandomState#getOrCreateRandomFactory(Identifier.withDefaultNamespace("ore")):
  // PositionalRandomFactory.fromHashOf("minecraft:ore").forkPositional().
  // RandomSupport.seedFromHashOf uses MD5 + big-endian Longs.fromBytes.
  const oreHashLo=BigInt.asIntN(64,0x9b88124de600116dn);
  const oreHashHi=BigInt.asIntN(64,0x2ae68055aa4a7761n);
  const oreFactorySource=new Xoroshiro128PlusPlus(
    oreHashLo^positionalSeed[0],
    oreHashHi^positionalSeed[1],
  );
  const orePositionalSeed=oreFactorySource.forkPositional();
  const positionalRandomAt=(x,y,z)=>{
    const positionSeed=minecraftBlockPositionSeed(x,y,z);
    return new Xoroshiro128PlusPlus(
      positionSeed^orePositionalSeed[0],
      orePositionalSeed[1],
    );
  };
  const noiseValues={};
  for(const [name,params] of Object.entries(NOISE_PARAMETERS)) {
    noiseValues[name]=createNoise(positionalSeed,name,params);
  }
  let activeNoiseCache = null;
  const n=(name,x,y,z,xzScale=1,yScale=1)=>{
    const key=name+"|"+xzScale+"|"+yScale;
    if(activeNoiseCache?.has(key)) return activeNoiseCache.get(key);
    const value=noiseValues[name](x*xzScale,y*yScale,z*xzScale);
    if(activeNoiseCache) activeNoiseCache.set(key,value);
    return value;
  };
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const cube=value=>F(F(value*value)*value);
  const gradient=(y,fromY,fromValue,toY,toValue)=>{
    const t=clamp((y-fromY)/(toY-fromY),0,1);
    return fromValue+(toValue-fromValue)*t;
  };
  const interval=(value,thresholds,functions)=>{
    let i=0; while(i<thresholds.length&&value>=thresholds[i]) i++;
    return functions[i]();
  };
  const spaghettiRoughness=(x,y,z)=>
    (n("spaghetti_roughness_modulator",x,y,z)*-0.05-0.05)*
    (Math.abs(n("spaghetti_roughness",x,y,z))-0.4);
  const spaghetti3d=(name,x,y,z)=>{
    const rarity=n("spaghetti_3d_rarity",x,y,z,2,1);
    return Math.abs(interval(rarity,[-0.5,0,0.5],[
      ()=>n(name,x,y,z,1.3333333333333333,1.3333333333333333)*0.75,
      ()=>n(name,x,y,z,1,1),
      ()=>n(name,x,y,z,0.6666666666666666,0.6666666666666666)*1.5,
      ()=>n(name,x,y,z,0.5,0.5)*2,
    ]));
  };
  const spaghetti3dThickness=(x,y,z)=>n("spaghetti_3d_thickness",x,y,z)*-0.011500001-0.0765;
  const entrances=(x,y,z)=>{
    const left=n("cave_entrance",x,y,z,0.75,0.5)+0.37+gradient(y,-10,0.3,30,0);
    const right=spaghettiRoughness(x,y,z)+clamp(
      Math.max(spaghetti3d("spaghetti_3d_1",x,y,z),spaghetti3d("spaghetti_3d_2",x,y,z))+
      spaghetti3dThickness(x,y,z),-1,1);
    return Math.min(left,right);
  };
  const spaghetti2d=(x,y,z)=>{
    const modulator=n("spaghetti_2d_modulator",x,y,z,2,1);
    const horizontal= Math.abs(interval(modulator,[-0.75,-0.5,0.5,0.75],[
      ()=>n("spaghetti_2d",x,y,z,2,2)*0.5,
      ()=>n("spaghetti_2d",x,y,z,1.3333333333333333,1.3333333333333333)*0.75,
      ()=>n("spaghetti_2d",x,y,z,1,1),
      ()=>n("spaghetti_2d",x,y,z,0.5,0.5)*2,
      ()=>n("spaghetti_2d",x,y,z,0.3333333333333333,0.3333333333333333)*3,
    ]))+n("spaghetti_2d_thickness",x,y,z,2,1)*-0.34999996*0.083-0.95*0.083;
    const vertical=Math.abs(n("spaghetti_2d_elevation",x,y,z,1,0)*8+gradient(y,-64,8,320,-40))+
      (n("spaghetti_2d_thickness",x,y,z,2,1)*-0.34999996-0.95);
    return clamp(Math.max(horizontal,cube(vertical)),-1,1);
  };
  const pillars=(x,y,z)=>{
    const shape=(n("pillar",x,y,z,25,0.3)*2)+(n("pillar_rareness",x,y,z)*-1-1);
    const thickness=cube(n("pillar_thickness",x,y,z)*0.55+0.55);
    return shape*thickness;
  };
  const noodleInputs=(x,y,z)=>{
    const inBand=y>=-60&&y<321;
    const noodle=inBand?n("noodle",x,y,z):-1;
    const thickness=inBand?n("noodle_thickness",x,y,z)*-0.025-0.075:0;
    const ridgeA=inBand?n("noodle_ridge_a",x,y,z,2.6666666666666665,2.6666666666666665):0;
    const ridgeB=inBand?n("noodle_ridge_b",x,y,z,2.6666666666666665,2.6666666666666665):0;
    return {noodle,thickness,ridgeA,ridgeB};
  };
  const mainDensity=(x,y,z,terrainDensity)=>{
    const cheese=clamp(n("cave_cheese",x,y,z,1,0.6666666666666666)+0.27,-1,1);
    const layer=4*Math.pow(n("cave_layer",x,y,z,1,8),2);
    const slope=clamp(terrainDensity*-0.64+1.5,0,0.5);
    let caves;
    if(terrainDensity>=-1000000&&terrainDensity<1.5625) {
      caves=Math.min(terrainDensity,entrances(x,y,z)*5);
    } else {
      const interior=Math.min(Math.min(layer+cheese+slope,entrances(x,y,z)),spaghetti2d(x,y,z)+spaghettiRoughness(x,y,z));
      const pillar=pillars(x,y,z);
      caves=Math.max(interior,pillar>=0.03?pillar:-1000000);
    }
    const bottom=gradient(y,-64,0,-40,1);
    const top=gradient(y,240,1,256,0);
    return 0.64*((1-bottom)*0.1171875+bottom*((1-top)*-0.078125+top*caves));
  };
  const sampleNode=(x,y,z,terrainDensity)=>{
    activeNoiseCache=new Map();
    try {
      return {
        mainDensity:mainDensity(x,y,z,terrainDensity),
        entranceDensity:entrances(x,y,z),
        noodle:noodleInputs(x,y,z),
      };
    } finally {
      activeNoiseCache=null;
    }
  };
  return Object.freeze({
    positionalRandomAt,
    sampleNode,
    sampleMainDensity:(x,y,z,terrainDensity)=>mainDensity(x,y,z,terrainDensity),
    sampleNoodleInputs:(x,y,z)=>noodleInputs(x,y,z),
    sampleNoodleDensity:(values)=>values.noodle<0?64:values.thickness+Math.max(Math.abs(values.ridgeA),Math.abs(values.ridgeB))*1.5,
    // Aquifer density-noise inputs from NoiseSettings.overworld.aquifers.
    // Coordinates are in the source 26.3 world system (-64..319), before Koruva's Y compression.
    sampleAquifer:(x,y,z)=>{
      activeNoiseCache=new Map();
      try {
        return {
          barrier:n("aquifer_barrier",x,y,z,1,0.5),
          floodedness:n("aquifer_fluid_level_floodedness",x,y,z,1,0.67),
          spread:n("aquifer_fluid_level_spread",x,y,z,1,0.7142857142857143),
          lava:n("aquifer_lava",x,y,z,1,1),
        };
      } finally { activeNoiseCache=null; }
    },
    // The exact 26.3 copper/iron ore-vein density subgraphs. The vein A/B
    // fields are sampled with the same 4x4x8 interpolation cells as vanilla.
    sampleOreVeinInputs:(x,y,z)=>{
      activeNoiseCache=new Map();
      try {
        const toggle=n("ore_veininess",x,y,z,1.5,1.5);
        const gap=-0.3-n("ore_gap",x,y,z,1,1);
        const interpolate=(name)=>{
          const x0=Math.floor(x/4)*4,y0=Math.floor(y/8)*8,z0=Math.floor(z/4)*4;
          const tx=(x-x0)/4,ty=(y-y0)/8,tz=(z-z0)/4;
          const v000=n(name,x0,y0,z0,4,4),v100=n(name,x0+4,y0,z0,4,4);
          const v010=n(name,x0,y0+8,z0,4,4),v110=n(name,x0+4,y0+8,z0,4,4);
          const v001=n(name,x0,y0,z0+4,4,4),v101=n(name,x0+4,y0,z0+4,4,4);
          const v011=n(name,x0,y0+8,z0+4,4,4),v111=n(name,x0+4,y0+8,z0+4,4,4);
          const l=(t,a,b)=>F(a+F(t*F(b-a)));
          const z0v=l(ty,l(tx,v000,v100),l(tx,v010,v110));
          const z1v=l(ty,l(tx,v001,v101),l(tx,v011,v111));
          return l(tz,z0v,z1v);
        };
        const veinA=interpolate("ore_vein_a"),veinB=interpolate("ore_vein_b");
        const mask=(toggle>=-0.4&&toggle<0.4)?-1:0.08-Math.max(Math.abs(veinA),Math.abs(veinB));
        const richness=Math.max(0.4,Math.min(0.6,Math.abs(toggle)))-0.3;
        const edgeCopper=Math.max(0,Math.min(20,Math.min(50-y,y)));
        const edgeIron=Math.max(0,Math.min(20,Math.min(-8-y,y+60)));
        const copperDensity=y>=0&&y<50&&mask>=0&&((toggle-0.4)+edgeCopper*0.01-0.2)>=0?0.7:-1;
        const ironDensity=y>=-60&&y<-8&&mask>=0&&((-toggle-0.4)+edgeIron*0.01-0.2)>=0?0.7:-1;
        return {toggle,gap,mask,richness,copperDensity,ironDensity,veinA,veinB};
      } finally {
        activeNoiseCache=null;
      }
    },
    // The exact 26.3 OverworldBiomeBuilder climate axes used for underground biome
    // parameter selection. Shifted-noise coordinate warping remains separate.
    sampleClimate:(x,z)=>{
      activeNoiseCache=new Map();
      try {
        // ShiftA/ShiftB in client 26.3: offset noise at quarter scale,
        // multiplied by four; ShiftB swaps the two horizontal coordinates.
        const shiftX=noiseValues.offset(x*0.25,0,z*0.25)*4;
        const shiftZ=noiseValues.offset(z*0.25,0,x*0.25)*4;
        const sx=x+shiftX, sz=z+shiftZ;
        const ridges = n("ridge",sx,0,sz,0.25,0);
        // Keep both axes: v8 historically used raw RIDGES, while Minecraft
        // 26.3's OverworldBiomeBuilder climate sampler uses RIDGES_FOLDED.
        // Exact vanilla transform: -3 * (abs(abs(ridges) - 2/3) - 1/3).
        const foldedWeirdness = F(-3 * F(F(Math.abs(F(Math.abs(ridges) - F(0.6666667)))) - F(0.33333334)));
        return {
          temperature:n("temperature",sx,0,sz,0.25,0),
          humidity:n("vegetation",sx,0,sz,0.25,0),
          continentalness:n("continentalness",sx,0,sz,0.25,0),
          erosion:n("erosion",sx,0,sz,0.25,0),
          weirdness: ridges,
          foldedWeirdness,
        };
      } finally { activeNoiseCache=null; }
    },
  });
}
