import test from "node:test"; import assert from "node:assert/strict"; import {createHash} from "node:crypto"; import {readFileSync} from "node:fs"; import {createWorldgen, createDimensionWorldgen, strongholdPortalRoomPlacements, normalizeWorldgenVersion, WORLDGEN_VERSION, MINECRAFT_263_CARVER_SETTINGS, MINECRAFT_263_WORLD_BOUNDS} from "../src/client/worldgen-core.js";
import {minecraftBlockVariantId, MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID, MINECRAFT_BLOCK_TO_RUNTIME_ID} from "../shared/minecraft-block-runtime.js";
import {createMinecraft263Aquifer} from "../shared/minecraft-26.3-aquifer.js";
import {createMinecraft263CaveNoises} from "../shared/minecraft-26.3-cave-density.js";
import {createMinecraft263NetherDensity,MINECRAFT_263_NETHER_NOISE_SETTINGS} from "../shared/minecraft-26.3-nether-density.js";
import {MINECRAFT_263_EMERALD_ORE_BIOMES,MINECRAFT_263_ORE_FEATURE_COUNTS,MINECRAFT_263_ORE_FEATURE_INDEXES} from "../shared/minecraft-26.3-ore-generation.js";
import {DIMENSION_IDS, END_CENTER_SURFACE_Y, END_CONTINENT_RADIUS, mapDimensionCoordinates} from "../shared/dimensions.js"; import {MINECRAFT_BIOME_IDS,MINECRAFT_STRUCTURE_IDS,MINECRAFT_WORLDGEN_REGISTRY_COUNTS} from "../shared/minecraft-worldgen-catalog.js";

const B={AIR:0,GRASS:1,DIRT:2,STONE:3,SAND:4,LOG:5,LEAVES:6,PLANKS:7,GLASS:8,COBBLE:9,BRICK:10,SNOW:11,WATER:12,LAMP:13,BEDROCK:14,GRAVEL:15,ORE:16,RED:17,BLUE:18,YELLOW:19,WHITE:20,OAK_PLANKS:21,SPRUCE_PLANKS:22,BIRCH_PLANKS:23,OAK_SLAB:24,STONE_SLAB:25,COBBLE_SLAB:26,BRICK_SLAB:27,SANDSTONE:28,COAL_ORE:29,IRON_ORE:30,GOLD_ORE:31,OAK_STAIRS:32,STONE_STAIRS:36,COBBLE_STAIRS:40,BRICK_STAIRS:44,SANDSTONE_STAIRS:48,SPRUCE_STAIRS:52,BIRCH_STAIRS:56,END_STONE:64};
const S=16,H=64,H128=128,gen=createWorldgen({blocks:B,chunkSize:S,chunkVolume:S*S*H,seaLevel:22,worldHeight:H}),genV4=createWorldgen({blocks:B,blockIds:MINECRAFT_BLOCK_TO_RUNTIME_ID,chunkSize:S,chunkVolume:S*S*H,seaLevel:22,worldHeight:H}),genV5=createWorldgen({blocks:B,blockIds:MINECRAFT_BLOCK_TO_RUNTIME_ID,chunkSize:S,chunkVolume:S*S*H,seaLevel:22,worldHeight:H}),genV7=createWorldgen({blocks:B,blockIds:MINECRAFT_BLOCK_TO_RUNTIME_ID,chunkSize:S,chunkVolume:S*S*H,seaLevel:22,worldHeight:H}),genV6_128=createWorldgen({blocks:B,blockIds:MINECRAFT_BLOCK_TO_RUNTIME_ID,chunkSize:S,chunkVolume:S*S*H128,seaLevel:22,worldHeight:H128}),genV7_128=createWorldgen({blocks:B,blockIds:MINECRAFT_BLOCK_TO_RUNTIME_ID,chunkSize:S,chunkVolume:S*S*H128,seaLevel:22,worldHeight:H128}),genV8_128=createWorldgen({blocks:B,blockIds:MINECRAFT_BLOCK_TO_RUNTIME_ID,chunkSize:S,chunkVolume:S*S*H128,seaLevel:22,worldHeight:H128}),genV9_128=createWorldgen({blocks:B,blockIds:MINECRAFT_BLOCK_TO_RUNTIME_ID,chunkSize:S,chunkVolume:S*S*H128,seaLevel:22,worldHeight:H128}),genV11_128=createWorldgen({blocks:B,blockIds:MINECRAFT_BLOCK_TO_RUNTIME_ID,chunkSize:S,chunkVolume:S*S*H128,seaLevel:22,worldHeight:H128}),idx=(x,y,z)=>(y*S+z)*S+x,idx128=(x,y,z)=>(y*S+z)*S+x,sha=a=>createHash('sha256').update(Uint8Array.from(a)).digest('hex');
test('legacy v1 chunk is byte-for-byte compatible with the previous generator',()=>assert.equal(sha(gen.generateChunk(123456789,-2,3,1)),'ef13bceb8ac520e1d8d54842ee075d7c4785b70f8845b47097807668c14905ed'));
test('v2 is seeded, deterministic, bounded, and keeps bedrock',()=>{const a=gen.generateChunk(918273,-2,3,2),b=gen.generateChunk(918273,-2,3,2),c=gen.generateChunk(918274,-2,3,2);assert.equal(sha(a),sha(b));assert.notEqual(sha(a),sha(c));assert.ok(a instanceof Uint16Array);assert.equal(a.length,S*S*H);for(let z=0;z<S;z++)for(let x=0;x<S;x++)assert.equal(a[idx(x,0,z)],B.BEDROCK);for(const q of a)assert.ok(Number.isInteger(q)&&q>=0&&q<=56);});
test('climate makes all five deterministic biomes',()=>{const seen=new Set();for(let z=-2048;z<=2048;z+=128)for(let x=-2048;x<=2048;x+=128)seen.add(gen.biomeAt(404,x,z,2));assert.deepEqual([...seen].sort(),['desert','forest','plains','snowy','taiga']);assert.equal(gen.biomeAt(404,123,-456,1),'legacy');});
test('v2 generates caves and coal, iron, and gold veins',()=>{const c={caves:0,coal:0,iron:0,gold:0};for(let cz=-2;cz<=2;cz++)for(let cx=-2;cx<=2;cx++){const d=gen.generateChunk(23017,cx,cz,2);for(let z=0;z<S;z++)for(let x=0;x<S;x++){const h=gen.heightAt(23017,cx*S+x,cz*S+z);for(let y=4;y<h-4;y++){const b=d[idx(x,y,z)];if(b===0)c.caves++;if(b===29)c.coal++;if(b===30)c.iron++;if(b===31)c.gold++;}}}assert.ok(c.caves>100,JSON.stringify(c));assert.ok(c.coal>10,JSON.stringify(c));assert.ok(c.iron>10,JSON.stringify(c));assert.ok(c.gold>5,JSON.stringify(c));});

test("v4 cave density is deterministic and creates connected tunnel and cavern networks",()=>{
  const seed=20261123;
  const a=genV4.generateChunk(seed,-2,1,4);
  const b=genV4.generateChunk(seed,-2,1,4);
  assert.equal(sha(a),sha(b));
  let air=0,adjacent=0;
  for(let y=3;y<H-3;y++) for(let z=0;z<S;z++) for(let x=0;x<S;x++){
    if(a[idx(x,y,z)]!==0) continue;
    air++;
    if((x+1<S&&a[idx(x+1,y,z)]===0)||(y+1<H&&a[idx(x,y+1,z)]===0)||(z+1<S&&a[idx(x,y,z+1)]===0)) adjacent++;
  }
  assert.ok(air>140,"expected meaningful cave volume, got "+air);
  assert.ok(adjacent>air*0.40,"caves should form connected spaces, got "+adjacent+"/"+air);
  assert.ok(["cave","lush_caves","dripstone_caves","deep_dark","sulfur_caves"].includes(genV4.caveBiomeAt(seed,16,12,24)));
});

test("v4 generates common overworld ores and deep deepslate variants",()=>{
  const names=["coal_ore","deepslate_coal_ore","iron_ore","deepslate_iron_ore","copper_ore","deepslate_copper_ore","gold_ore","deepslate_gold_ore","redstone_ore","deepslate_redstone_ore","diamond_ore","deepslate_diamond_ore","lapis_ore","deepslate_lapis_ore"];
  const counts=new Map(names.map(name=>[name,0]));
  for(let cz=-3;cz<=3;cz++) for(let cx=-3;cx<=3;cx++){
    const data=genV4.generateChunk(20261123,cx,cz,4);
    for(const name of names){
      const id=MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:"+name];
      if(!id) continue;
      for(const value of data) if(value===id) counts.set(name,counts.get(name)+1);
    }
  }
  for(const family of ["coal_ore","iron_ore","copper_ore","gold_ore","redstone_ore","diamond_ore","lapis_ore"]){
    assert.ok(counts.get(family)+counts.get("deepslate_"+family)>0,"missing "+family);
  }
  assert.ok(counts.get("deepslate_coal_ore")+counts.get("deepslate_iron_ore")+counts.get("deepslate_copper_ore")>0,"deep strata should contain deepslate ores");
});

test("v4 ore veins are deterministic across neighbouring chunk generation order",()=>{
  const seed=884422;
  const left=genV4.generateChunk(seed,-1,0,4);
  const right=genV4.generateChunk(seed,0,0,4);
  assert.equal(sha(left),sha(genV4.generateChunk(seed,-1,0,4)));
  assert.equal(sha(right),sha(genV4.generateChunk(seed,0,0,4)));
});

test('tree canopy crosses a chunk boundary without a seam',()=>{let found=false;outer:for(let seed=1;seed<=32;seed++)for(let edge=-128;edge<=128;edge+=16)for(let z=-128;z<=128;z++){const h=gen.heightAt(seed,edge-1,z),th=gen.treeAt(seed,edge-1,z,h,2);if(!th||h+th+1>=H)continue;const right=gen.generateChunk(seed,edge/16,Math.floor(z/16),2),lz=((z%16)+16)%16;if(right[idx(0,h+th+1,lz)]===B.LEAVES){found=true;break outer;}}assert.equal(found,true);});
test('negative chunks are independent of generation order',()=>{const a=gen.generateChunk(7721,-4,-7,2),b=gen.generateChunk(7721,-3,-7,2);assert.equal(sha(a),sha(gen.generateChunk(7721,-4,-7,2)));assert.equal(sha(b),sha(gen.generateChunk(7721,-3,-7,2)));});

test('v3 exposes the complete 26.3 biome and structure registries and creates deterministic extended terrain',()=>{
  assert.equal(MINECRAFT_BIOME_IDS.length,67);
  assert.equal(MINECRAFT_STRUCTURE_IDS.length,52);
  assert.equal(MINECRAFT_WORLDGEN_REGISTRY_COUNTS["worldgen/placed_feature"],273);
  const seen=new Set(); for(let z=-2048;z<=2048;z+=96) for(let x=-2048;x<=2048;x+=96) seen.add(gen.biomeAt(20261121,x,z,3));
  assert.ok(seen.size>=12,`only ${seen.size} biomes found`);
  const allowed=new Set(MINECRAFT_BIOME_IDS.map(id=>id.replace(/^minecraft:/,"")));
  for(const name of seen) assert.ok(allowed.has(name),`unknown generated biome ${name}`);
  const a=gen.generateChunk(20261121,-3,4,3),b=gen.generateChunk(20261121,-3,4,3);
  assert.equal(sha(a),sha(b)); assert.equal(a.length,S*S*H);
});


test("Stronghold portal room is carved hollow and has twelve inward-facing empty-eye frame states", () => {
  const frameIds = Object.fromEntries(["north", "east", "south", "west"].map(facing => [
    facing,
    minecraftBlockVariantId("minecraft:end_portal_frame", { eye: "false", facing }),
  ]));
  for (const facing of Object.keys(frameIds)) assert.ok(frameIds[facing] > 0, `missing end portal frame state: ${facing}`);

  const edits = strongholdPortalRoomPlacements(32, -48, END_CENTER_SURFACE_Y, B.BRICK, facing => frameIds[facing]);
  const finalBlocks = new Map(edits.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
  const frames = edits.filter(([, , , id]) => MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[id]?.token === "end_portal_frame");

  assert.equal(frames.length, 12);
  assert.equal(new Set(frames.map(([x, y, z]) => `${x},${y},${z}`)).size, 12);

  for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) {
    assert.equal(finalBlocks.get(`${32 + x},${END_CENTER_SURFACE_Y + 1},${-48 + z}`), B.AIR, "the 3×3 portal opening must stay empty");
  }

  for (const [x, y, z, id] of frames) {
    const state = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[id];
    assert.equal(state.state.eye, "false");
    const expectedFacing = z === -50 ? "south" : z === -46 ? "north" : x === 30 ? "east" : "west";
    assert.equal(state.state.facing, expectedFacing);
    assert.equal(y, END_CENTER_SURFACE_Y + 1);
  }
  assert.equal(finalBlocks.get(`32,${END_CENTER_SURFACE_Y + 1},-48`), B.AIR);
  assert.equal(finalBlocks.get(`32,${END_CENTER_SURFACE_Y},-48`), B.BRICK, "portal room floor is at the surface reference Y");
  assert.equal(finalBlocks.get(`32,${END_CENTER_SURFACE_Y},-72`), B.BRICK, "open-air approach path reaches the surface");
});


test("End main continent has a constant surface Y and the End arrival coordinate uses it", () => {
  const endGen = createDimensionWorldgen({ blocks: B, chunkSize: S, chunkVolume: S*S*H, worldHeight: H });
  const seed = 20261123;
  const samples = [[0,0],[15,15],[32,0],[-48,32],[60,0],[-64,0],[0,64]];
  for (const [x,z] of samples) {
    assert.ok(Math.hypot(x,z) < END_CONTINENT_RADIUS - 12);
    const cx = Math.floor(x/S), cz = Math.floor(z/S);
    const lx = ((x % S) + S) % S, lz = ((z % S) + S) % S;
    const data = endGen.generateChunk(seed,cx,cz,DIMENSION_IDS.END);
    assert.equal(data[idx(lx,END_CENTER_SURFACE_Y,lz)],B.END_STONE, `flat surface missing at ${x},${z}`);
    assert.equal(data[idx(lx,END_CENTER_SURFACE_Y+1,lz)],B.AIR, `unexpected block above flat surface at ${x},${z}`);
  }
  const mapped = mapDimensionCoordinates(DIMENSION_IDS.OVERWORLD,DIMENSION_IDS.END,{x:100,y:70,z:-20});
  assert.equal(mapped.x,0);
  assert.equal(mapped.z,0);
  assert.equal(mapped.y,END_CENTER_SURFACE_Y+1);
});


test("v5 adds Java 26.3 cave formations, geodes, and attached cave blocks deterministically", () => {
  assert.equal(WORLDGEN_VERSION, 12);
  assert.equal(normalizeWorldgenVersion(4), 4, "saved v4 worlds must retain their generator");
  assert.equal(normalizeWorldgenVersion(5), 5, "saved v5 worlds must retain their generator");
  assert.equal(normalizeWorldgenVersion(6), 6, "saved v6 worlds must retain their generator");
  assert.equal(normalizeWorldgenVersion(7), 7, "saved v7 worlds must retain their generator");
  assert.equal(normalizeWorldgenVersion(8), 8, "saved v8 worlds must retain their generator");
  assert.equal(normalizeWorldgenVersion(9), 9);
  assert.equal(normalizeWorldgenVersion(10), 10, "saved v10 worlds must retain their generator");
  assert.equal(normalizeWorldgenVersion(11), 11);
  assert.equal(normalizeWorldgenVersion(undefined), 12, "unknown versions fall back to the current generator");
  const seed = 20261123;
  const names = ["smooth_basalt", "calcite", "amethyst_block", "budding_amethyst", "amethyst_cluster", "glow_lichen", "pointed_dripstone", "sculk_vein", "hanging_roots", "rooted_dirt", "sulfur_spike"];
  const ids = Object.fromEntries(names.map(name => [name, MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:" + name] ?? 0]));
  const counts = Object.fromEntries(names.map(name => [name, 0]));
  const facingVector = {
    north: [0, 0, -1], south: [0, 0, 1],
    east: [1, 0, 0], west: [-1, 0, 0],
    up: [0, 1, 0], down: [0, -1, 0],
  };
  let attachedClusters = 0;
  for (let cz = -3; cz <= 3; cz++) for (let cx = -3; cx <= 3; cx++) {
    const chunk = genV5.generateChunk(seed, cx, cz, 5);
    for (let y = 0; y < H; y++) for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const value = chunk[idx(x, y, z)];
      const state = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[value];
      const token = state?.token;
      if (token && Object.prototype.hasOwnProperty.call(counts, token)) counts[token]++;
      if (token !== "amethyst_cluster") continue;
      const direction = facingVector[state.state.facing];
      assert.ok(direction, `cluster at ${cx * S + x},${y},${cz * S + z} has a valid facing state`);
      const support = chunk[idx(x - direction[0], y - direction[1], z - direction[2])];
      const supportToken = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[support]?.token;
      assert.equal(supportToken, "budding_amethyst",
        `cluster facing ${state.state.facing} must point away from a real budding-amethyst support, got ${supportToken}`);
      attachedClusters++;
    }
  }
  assert.ok(counts.smooth_basalt > 0, "geode outer shell must use smooth basalt");
  assert.ok(counts.calcite > 0, "geode middle shell must use calcite");
  assert.ok(counts.amethyst_block + counts.budding_amethyst > 0, "geode inner shell must use amethyst");
  assert.ok(counts.amethyst_cluster > 0 && attachedClusters > 0, "geodes must place correctly attached, direction-aware amethyst clusters");
  assert.ok(counts.glow_lichen + counts.pointed_dripstone + counts.sculk_vein + counts.hanging_roots > 0, "cave wall and biome features should be generated");
  const a = genV5.generateChunk(seed, -2, 1, 5);
  const b = genV5.generateChunk(seed, -2, 1, 5);
  assert.equal(sha(a), sha(b), "v5 generation must be deterministic");
});

test("v5 keeps v4 saved-room generation selectable after the default version changes", () => {
  const room = readFileSync(new URL("../src/worker/room.ts", import.meta.url), "utf8");
  assert.ok(room.includes("normalizeWorldgenVersion(this.meta?.worldgenVersion ?? LEGACY_WORLDGEN_VERSION)"));
  assert.ok(!room.includes("this.meta?.worldgenVersion===WORLDGEN_VERSION?WORLDGEN_VERSION:LEGACY_WORLDGEN_VERSION"));
});

// --- v6: cave terrain shape and ore distribution -------------------------

test("v6 keeps a solid rock roof over every cave so the surface is never pierced", () => {
  const seed = 20261123;
  let caveColumns = 0, thinRoof = 0, breached = 0, minRoof = 999;
  for (let cz = -2; cz <= 2; cz++) for (let cx = -2; cx <= 2; cx++) {
    const data = genV5.generateChunk(seed, cx, cz, 6);
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const h = genV5.heightAt(seed, cx * S + x, cz * S + z);
      // The top-most cave air in a column is what decides whether the surface
      // could be breached, so measure the rock band above that cell only.
      let topCaveY = -1;
      for (let y = 3; y < h; y++) if (data[idx(x, y, z)] === B.AIR) topCaveY = y;
      if (topCaveY < 0) continue;
      caveColumns++;
      let roof = 0;
      for (let yy = topCaveY + 1; yy <= h; yy++) {
        const above = data[idx(x, yy, z)];
        if (above === B.AIR || above === B.WATER) break;
        roof++;
      }
      if (roof < minRoof) minRoof = roof;
      if (roof === 0) breached++;
      else if (roof < 4) thinRoof++;
    }
  }
  assert.ok(caveColumns > 500, `expected cave columns, got ${caveColumns}`);
  assert.equal(breached, 0, "v6 must never open a cave through the surface");
  assert.equal(thinRoof, 0, "v6 must not leave paper-thin cave ceilings");
  assert.ok(minRoof >= 6, `cave roof must be at least 6 blocks, got ${minRoof}`);
});

test("v6 carves connected cave networks instead of isolated pockets", () => {
  const seed = 20261123;
  const data = genV5.generateChunk(seed, -2, 1, 6);
  let air = 0, adjacent = 0;
  for (let y = 3; y < H - 3; y++) for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    if (data[idx(x, y, z)] !== B.AIR) continue;
    air++;
    if ((x + 1 < S && data[idx(x + 1, y, z)] === B.AIR)
      || (y + 1 < H && data[idx(x, y + 1, z)] === B.AIR)
      || (z + 1 < S && data[idx(x, y, z + 1)] === B.AIR)) adjacent++;
  }
  assert.ok(air > 80, `expected cave volume, got ${air}`);
  assert.ok(adjacent > air * 0.45, `v6 caves should stay connected, got ${adjacent}/${air}`);
});

test("v6 ore is a sparse fraction of stone and keeps vanilla rarity order", () => {
  const seed = 20261123;
  const families = ["coal_ore", "iron_ore", "copper_ore", "gold_ore", "redstone_ore", "diamond_ore", "lapis_ore"];
  const counts = new Map(families.map(name => [name, 0]));
  let ore = 0, solids = 0;
  for (let cz = -2; cz <= 2; cz++) for (let cx = -2; cx <= 2; cx++) {
    const data = genV5.generateChunk(seed, cx, cz, 6);
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const h = genV5.heightAt(seed, cx * S + x, cz * S + z);
      for (let y = 1; y < h; y++) {
        const id = data[idx(x, y, z)];
        if (id === B.AIR || id === B.WATER) continue;
        const token = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[id]?.token;
        if (token && /_ore$/.test(token)) {
          ore++;
          const family = token.replace(/^deepslate_/, "");
          if (counts.has(family)) counts.set(family, counts.get(family) + 1);
        } else solids++;
      }
    }
  }
  const share = ore / (ore + solids);
  assert.ok(share < 0.08, `v6 ore must stay sparse, got ${(share * 100).toFixed(2)}% of solids`);
  assert.ok(share > 0.005, `v6 must still generate ore, got ${(share * 100).toFixed(2)}% of solids`);
  for (const name of families) assert.ok(counts.get(name) > 0, `missing ${name}`);
  // Vanilla rarity order in Koruva's shrunken world.
  assert.ok(counts.get("coal_ore") > counts.get("diamond_ore"), "coal must be more common than diamond");
  assert.ok(counts.get("iron_ore") > counts.get("gold_ore"), "iron must be more common than gold");
  assert.ok(counts.get("diamond_ore") < counts.get("redstone_ore"), "diamond must be rarer than redstone");
});

test("v6 keeps stone as the normal underground rock and deepslate in the deep dark", () => {
  const seed = 20261123;
  const deepBound = Math.round(H * 0.115);
  let deepslateAbove = 0, stone = 0, deepslate = 0, maxDeepslateY = 0, upperStone = 0;
  for (let cz = -2; cz <= 2; cz++) for (let cx = -2; cx <= 2; cx++) {
    const data = genV5.generateChunk(seed, cx, cz, 6);
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const h = genV5.heightAt(seed, cx * S + x, cz * S + z);
      for (let y = 1; y < h; y++) {
        const token = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[data[idx(x, y, z)]]?.token;
        if (token === "stone") {
          stone++;
          if (y > deepBound && y < h - 4) upperStone++;
        } else if (token === "deepslate") {
          deepslate++;
          if (y > maxDeepslateY) maxDeepslateY = y;
          if (y > deepBound) deepslateAbove++;
        }
      }
    }
  }
  assert.ok(stone > 0 && deepslate > 0, "both stone and deepslate must generate");
  assert.ok(upperStone > 0, "stone must be the normal rock above the deepslate boundary");
  assert.equal(deepslateAbove, 0, "deepslate must stay below the deep boundary");
  assert.ok(maxDeepslateY <= deepBound, `deepslate reached y=${maxDeepslateY} above bound ${deepBound}`);
});

test("v6 is deterministic and v4/v5 saved worlds stay byte-identical", () => {
  const seed = 20261123;
  assert.equal(sha(genV5.generateChunk(seed, -2, 1, 6)), "ab2d8d5c0657ef744ce54d1344748fa17e243066c4a0a18ad78f52ed027a066e");
  assert.equal(sha(genV5.generateChunk(seed, -2, 1, 6)), sha(genV5.generateChunk(seed, -2, 1, 6)));
  // Saved v4/v5 rooms must keep generating exactly what they did before v6 landed.
  assert.equal(sha(genV5.generateChunk(seed, -2, 1, 4)), "f8bde7b17fc466efb762d4cf1b38e23e7a331a0311ec963dedc2aee414c631fa");
  assert.equal(sha(genV5.generateChunk(seed, -2, 1, 5)), "227c2c36ab54bd344e6b71f8d123b6cc9d3667b3fd37daccde9768629ce3506f");
});


// --- v7: Minecraft Java 26.3 world carvers -------------------------------

test("v7 imports the exact Minecraft 26.3 cave and canyon carver data settings", () => {
  assert.deepEqual(MINECRAFT_263_CARVER_SETTINGS.sourceCarverOrder, [
    "minecraft:cave", "minecraft:cave_extra_underground", "minecraft:canyon",
  ]);
  assert.equal(MINECRAFT_263_CARVER_SETTINGS.sourceChunkRadius, 8);
  assert.equal(MINECRAFT_263_CARVER_SETTINGS.cave.probability, 0.15);
  assert.equal(MINECRAFT_263_CARVER_SETTINGS.cave.count.min, 0);
  assert.equal(MINECRAFT_263_CARVER_SETTINGS.cave.count.max, 14);
  assert.equal(MINECRAFT_263_CARVER_SETTINGS.caveExtraUnderground.probability, 0.07);
  assert.equal(MINECRAFT_263_CARVER_SETTINGS.canyon.probability, 0.01);
  assert.equal(MINECRAFT_263_CARVER_SETTINGS.canyon.yScale, 3.0);
});

test("v7 creates broader connected caves in Koruva's production 128-block world and decorates them with cave blocks", () => {
  const seed = 20261205;
  let v6Air = 0, v7Air = 0, v7Adjacent = 0;
  const decorationCounts = new Map([
    ["moss_block", 0], ["moss_carpet", 0], ["glow_lichen", 0],
    ["pointed_dripstone", 0], ["hanging_roots", 0], ["spore_blossom", 0],
    ["sculk", 0], ["sulfur_spike", 0], ["calcite", 0],
    ["amethyst_block", 0], ["budding_amethyst", 0],
  ]);
  for (let cz = -1; cz <= 1; cz++) for (let cx = -1; cx <= 1; cx++) {
    const oldChunk = genV6_128.generateChunk(seed, cx, cz, 6);
    const chunk = genV7_128.generateChunk(seed, cx, cz, 7);
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
      const h = genV7_128.heightAt(seed, cx * S + x, cz * S + z);
      for (let y = 2; y < h - 2; y++) {
        if (oldChunk[idx128(x,y,z)] === B.AIR) v6Air++;
        if (chunk[idx128(x,y,z)] === B.AIR) {
          v7Air++;
          if ((x+1<S && chunk[idx128(x+1,y,z)]===B.AIR)
            || (y+1<h && chunk[idx128(x,y+1,z)]===B.AIR)
            || (z+1<S && chunk[idx128(x,y,z+1)]===B.AIR)) v7Adjacent++;
        }
      }
    }
    for (const value of chunk) {
      const token = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[value]?.token;
      if (token && decorationCounts.has(token)) decorationCounts.set(token, decorationCounts.get(token)+1);
    }
    assert.equal(sha(chunk), sha(genV7_128.generateChunk(seed,cx,cz,7)), "v7 must be deterministic per chunk");
  }
  assert.ok(v7Air > 100, `v7 should carve real cave space in 128-block terrain, got ${v7Air}`);
  assert.ok(v7Air > v6Air, `v7 should open more volume than v6, v6=${v6Air}, v7=${v7Air}`);
  assert.ok(v7Adjacent > v7Air * 0.5, `v7 caves should be connected, got ${v7Adjacent}/${v7Air}`);
  const decorated = [...decorationCounts.values()].reduce((sum,count)=>sum+count,0);
  assert.ok(decorated > 0, "the cave carvers must feed the existing custom cave-block decoration pass");
});
test("v7 leaves v1-v6 saved chunks byte-identical", () => {
  const seed = 20261123;
  assert.equal(sha(genV7.generateChunk(seed,-2,1,4)), "f8bde7b17fc466efb762d4cf1b38e23e7a331a0311ec963dedc2aee414c631fa");
  assert.equal(sha(genV7.generateChunk(seed,-2,1,5)), "227c2c36ab54bd344e6b71f8d123b6cc9d3667b3fd37daccde9768629ce3506f");
  assert.equal(sha(genV7.generateChunk(seed,-2,1,6)), "ab2d8d5c0657ef744ce54d1344748fa17e243066c4a0a18ad78f52ed027a066e");
});


// --- v8: complete cave-density noise graph from Minecraft Java 26.3 ------

test("v8 imports deterministic 26.3 Xoroshiro/NormalNoise cave fields", () => {
  const a = createMinecraft263CaveNoises(20261205);
  const b = createMinecraft263CaveNoises(20261205);
  const c = createMinecraft263CaveNoises(20261206);
  const samples = [[0,-40,0,1.2],[32,-8,-24,2.0],[-128,56,96,2.5],[4096,120,-8192,4.0]];
  let differentSeed = false;
  for (const [x,y,z,terrain] of samples) {
    const av = a.sampleNode(x,y,z,terrain);
    const bv = b.sampleNode(x,y,z,terrain);
    const cv = c.sampleNode(x,y,z,terrain);
    assert.deepEqual(av,bv,"same 26.3 seed must produce identical cave density values");
    for (const value of [av.mainDensity,av.noodle.noodle,av.noodle.thickness,av.noodle.ridgeA,av.noodle.ridgeB]) {
      assert.ok(Number.isFinite(value),"cave density noise must stay finite");
    }
    if (Math.abs(av.mainDensity-cv.mainDensity)>1e-9 || Math.abs(av.noodle.noodle-cv.noodle.noodle)>1e-9) differentSeed=true;
  }
  assert.equal(differentSeed,true,"different world seeds must produce different cave formations");
  assert.ok(a.sampleNoodleDensity({noodle:-0.25,thickness:0,ridgeA:0,ridgeB:0})===64);
});

test("26.3 OreVeinRule positional random uses the minecraft:ore factory hash", () => {
  const random = createMinecraft263CaveNoises(20261210).positionalRandomAt(123,45,-678);
  assert.ok(Math.abs(random.nextFloat()-0.17492729425430298)<1e-8);
  assert.ok(Math.abs(random.nextFloat()-0.6713999509811401)<1e-8);
  assert.ok(Math.abs(random.nextFloat()-0.6115915775299072)<1e-8);
});

test("v8 selects the 26.3 underground biomes from their climate parameter ranges", () => {
  const seed = 20261205;
  const found = new Set();
  const allowed = new Set(["cave","lush_caves","dripstone_caves","sulfur_caves","deep_dark"]);
  for (const sampleSeed of [seed, seed + 17, seed + 101]) {
    for (let z = -512; z <= 512; z += 64) for (let x = -512; x <= 512; x += 64) {
      for (const y of [8, 16, 24, 32, 40]) {
        const biome = genV8_128.caveBiomeAt(sampleSeed, x, y, z, 8);
        assert.ok(allowed.has(biome), "cave selector must return a registered 26.3 underground biome");
        assert.equal(biome, genV8_128.caveBiomeAt(sampleSeed, x, y, z, 8), "same climate sample is stable");
        found.add(biome);
      }
    }
  }
  assert.ok(found.has("deep_dark"), "bottom depth point should select the deep dark");
  assert.ok(found.has("lush_caves") || found.has("dripstone_caves"), "humidity ranges should select lush or dripstone caves");
});

test("v9 through v11 remain selectable for old saves while v12 is the default", () => {
  assert.equal(normalizeWorldgenVersion(9), 9);
  assert.equal(normalizeWorldgenVersion(10), 10);
  assert.equal(normalizeWorldgenVersion(11), 11);
  assert.equal(normalizeWorldgenVersion(12), 12);
  assert.equal(WORLDGEN_VERSION, 12);
});

test("26.3 emerald and infested ore use the exact placed-feature biome list", () => {
  assert.deepEqual(MINECRAFT_263_EMERALD_ORE_BIOMES, [
    "cherry_grove","windswept_gravelly_hills","snowy_slopes","meadow","grove",
    "jagged_peaks","stony_peaks","windswept_forest","windswept_hills","frozen_peaks",
  ]);
});

test("26.3 ore feature catalog includes all configured and placed ore features", () => {
  assert.deepEqual(MINECRAFT_263_ORE_FEATURE_COUNTS, {
    configured: 32,
    overworld: 30,
    nether: 10,
    placedFeatures: 40,
  });
  assert.equal(MINECRAFT_263_ORE_FEATURE_INDEXES.overworld.length, 30);
  assert.equal(MINECRAFT_263_ORE_FEATURE_INDEXES.nether.length, 10);
  assert.ok(MINECRAFT_263_ORE_FEATURE_INDEXES.overworld.every(x => Number.isInteger(x.index)));
  assert.equal(MINECRAFT_263_ORE_FEATURE_INDEXES.overworld.filter(x => x.step === 6).length, 29);
  assert.equal(MINECRAFT_263_ORE_FEATURE_INDEXES.overworld.filter(x => x.step === 7).length, 1);
  assert.ok(MINECRAFT_263_ORE_FEATURE_INDEXES.nether.every(x => Number.isInteger(x.index) && x.step === 7));
  const indexes = Object.fromEntries([
    ...MINECRAFT_263_ORE_FEATURE_INDEXES.overworld,
    ...MINECRAFT_263_ORE_FEATURE_INDEXES.nether,
  ].map(feature => [feature.placed, feature.index]));
  assert.deepEqual(indexes, {
    ore_dirt:6, ore_gravel:7, ore_granite_upper:8, ore_granite_lower:9,
    ore_diorite_upper:10, ore_diorite_lower:11, ore_andesite_upper:12,
    ore_andesite_lower:13, ore_tuff:14, ore_coal_upper:15, ore_coal_lower:16,
    ore_iron_upper:17, ore_iron_middle:18, ore_iron_small:19, ore_gold:20,
    ore_gold_lower:21, ore_redstone:22, ore_redstone_lower:23, ore_diamond:24,
    ore_diamond_medium:25, ore_diamond_large:26, ore_diamond_buried:27,
    ore_lapis:28, ore_lapis_buried:29, ore_copper:30, ore_copper_large:155,
    ore_clay:158, ore_gold_extra:124, ore_emerald:110, ore_infested:111,
    ore_magma:179, ore_gold_deltas:204, ore_quartz_deltas:205,
    ore_soul_sand:196, ore_gravel_nether:181, ore_blackstone:182,
    ore_gold_nether:183, ore_quartz_nether:184,
    ore_ancient_debris_large:185, ore_debris_small:186,
  }, "feature seed indices are derived from the Minecraft 26.3 biome registry and feature sorter");
});

test("v12 generates deterministic 26.3-style overworld ores with mapped height bands", () => {
  const seed = 20261210;
  const a = genV11_128.generateChunk(seed, -1, 2, 12);
  const b = genV11_128.generateChunk(seed, -1, 2, 12);
  assert.equal(sha(a), sha(b), "v12 ore and cave placement must be chunk-order deterministic");
  const counts = { coal: 0, iron: 0, copper: 0, gold: 0, redstone: 0, lapis: 0, diamond: 0 };
  for (const id of a) {
    const token = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[id]?.token;
    if (token === "coal_ore" || token === "deepslate_coal_ore") counts.coal++;
    else if (token === "iron_ore" || token === "deepslate_iron_ore") counts.iron++;
    else if (token === "copper_ore" || token === "deepslate_copper_ore") counts.copper++;
    else if (token === "gold_ore" || token === "deepslate_gold_ore") counts.gold++;
    else if (token === "redstone_ore" || token === "deepslate_redstone_ore") counts.redstone++;
    else if (token === "lapis_ore" || token === "deepslate_lapis_ore") counts.lapis++;
    else if (token === "diamond_ore" || token === "deepslate_diamond_ore") counts.diamond++;
  }
  assert.ok(counts.coal > 0 && counts.iron > 0 && counts.copper > 0,
    "main common ores should occur in a normal generated chunk: " + JSON.stringify(counts));
});

test("v12 samples selective 26.3 cave entrance candidates without over-carving the surface", () => {
  const seed = 20261211;
  const caveNoises = createMinecraft263CaveNoises(seed);
  const openIds = new Set([
    B.AIR,
    MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:water"],
    MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:lava"],
  ].filter(Number.isInteger));
  let negativeEntranceSamples = 0;
  let columns = 0;
  let opened = 0;
  for (let cz=-1;cz<=1;cz++) for (let cx=-1;cx<=1;cx++) {
    const chunk = genV11_128.generateChunk(seed,cx,cz,12);
    for (let z=0;z<S;z++) for (let x=0;x<S;x++) {
      const h=genV11_128.heightAt(seed,cx*S+x,cz*S+z);
      const sourceY=h<=22 ? -64+(h/22)*127 : 63+((h-22)/105)*256;
      if(caveNoises.sampleNode(cx*S+x,sourceY,cz*S+z,0).entranceDensity<0) negativeEntranceSamples++;
      columns++;
      if(openIds.has(chunk[idx128(x,h,z)])) opened++;
    }
  }
  assert.ok(negativeEntranceSamples>0,
    "26.3 cave entrance density should retain negative candidate samples, got "+negativeEntranceSamples);
  assert.ok(opened<columns*0.2,
    "surface openings must remain selective in Koruva's adapted low-height terrain, got "+opened+"/"+columns);
});

test("v10 uses the 26.3 world bounds and limits special caves to their parameter ranges", () => {
  assert.deepEqual(MINECRAFT_263_WORLD_BOUNDS, {
    minY: -64, maxY: 319, height: 384,
    localMinY: 0, localMaxY: 127, localHeight: 128, verticalScale: 3,
  });
  assert.equal(MINECRAFT_263_CARVER_SETTINGS.sourceBottomY, -64);
  assert.equal(MINECRAFT_263_CARVER_SETTINGS.sourceTopY, 319);
  assert.equal(MINECRAFT_263_CARVER_SETTINGS.sourceHeight, 384);
  assert.deepEqual(MINECRAFT_263_CARVER_SETTINGS.cave.y, {
    min: { anchor: "above_bottom", value: 8 }, max: { anchor: "absolute", value: 180 },
  });
  assert.deepEqual(MINECRAFT_263_CARVER_SETTINGS.caveExtraUnderground.y, {
    min: { anchor: "above_bottom", value: 8 }, max: { anchor: "absolute", value: 47 },
  });
  assert.deepEqual(MINECRAFT_263_CARVER_SETTINGS.canyon.y, {
    min: { anchor: "absolute", value: 10 }, max: { anchor: "absolute", value: 67 },
  });

  const counts = { cave: 0, lush_caves: 0, dripstone_caves: 0, deep_dark: 0, sulfur_caves: 0 };
  const climateStats = { minHumidity: Infinity, maxHumidity: -Infinity, minContinentalness: Infinity, maxContinentalness: -Infinity, humidityAtLeast07: 0, humidityAtLeast08: 0, continentalnessAtLeast08: 0, minWeirdness: Infinity, maxWeirdness: -Infinity, weirdnessBelowM085: 0 };
  for (const sampleSeed of [20261205, 20261222, 20261306, 20270101]) {
    const climateNoises = createMinecraft263CaveNoises(sampleSeed);
    // Sample a wide area: special underground climate points can be several
    // thousand blocks apart because the source climate noises are low-frequency.
    for (let z = -8192; z <= 8192; z += 256) for (let x = -8192; x <= 8192; x += 256) {
      const climate = climateNoises.sampleClimate(x, z);
      climateStats.minHumidity = Math.min(climateStats.minHumidity, climate.humidity);
      climateStats.maxHumidity = Math.max(climateStats.maxHumidity, climate.humidity);
      climateStats.minContinentalness = Math.min(climateStats.minContinentalness, climate.continentalness);
      climateStats.maxContinentalness = Math.max(climateStats.maxContinentalness, climate.continentalness);
      if (climate.continentalness >= 0.8) climateStats.continentalnessAtLeast08++;
      climateStats.minWeirdness = Math.min(climateStats.minWeirdness, climate.foldedWeirdness);
      climateStats.maxWeirdness = Math.max(climateStats.maxWeirdness, climate.foldedWeirdness);
      if (climate.humidity >= 0.7) climateStats.humidityAtLeast07++;
      if (climate.humidity >= 0.8) climateStats.humidityAtLeast08++;
      if (climate.foldedWeirdness <= -0.85) climateStats.weirdnessBelowM085++;
      for (const y of [8, 16, 17, 18, 24, 32, 40, 48, 56, 64]) {
        const biome = genV9_128.caveBiomeAt(sampleSeed, x, y, z, 10);
        assert.ok(Object.hasOwn(counts, biome), "v9 must only select registered underground biomes");
        assert.equal(biome, genV9_128.caveBiomeAt(sampleSeed, x, y, z, 10), "v10 climate selection must be deterministic");
        counts[biome]++;
      }
    }
  }
  assert.ok(counts.cave > counts.sulfur_caves,
    "ordinary cave must remain more common than sulfur caves instead of sulfur dominating: " + JSON.stringify(counts));
  assert.ok(counts.cave > counts.deep_dark * 4,
    "deep dark must remain a narrow depth layer and must not dominate the cave network: " + JSON.stringify(counts));
  assert.ok(counts.sulfur_caves > 0, "sulfur caves must still exist where their full climate range matches");
  assert.ok(counts.lush_caves > 0 && counts.dripstone_caves > 0 && counts.deep_dark > 0,
    "each special underground biome must remain selectable: " + JSON.stringify({ counts, climateStats }));
  for (const y of [8, 16, 18, 24, 32, 40, 48, 56, 64]) {
    assert.notEqual(genV9_128.caveBiomeAt(20261205, 0, y, 0, 10), "deep_dark",
      `deep dark must not bleed outside depth=1.1 (y=${y})`);
  }
});


test("v11 selects all four 26.3 underground biomes using the correct climate axes", () => {
  const seeds = [20261205, 20261222, 20261306, 20270101, 20261209, 20261213];
  const findAndAssert = (predicate, y, expected) => {
    for (const seed of seeds) {
      const noises = createMinecraft263CaveNoises(seed);
      for (let z = -8192; z <= 8192; z += 256) {
        for (let x = -8192; x <= 8192; x += 256) {
          const climate = noises.sampleClimate(x,z);
          if (!predicate(climate)) continue;
          assert.equal(
            genV11_128.caveBiomeAt(seed,x,y,z,11),
            expected,
            `${expected} should be selected at x=${x}, y=${y}, z=${z}, climate=${JSON.stringify(climate)}`,
          );
          return true;
        }
      }
    }
    return false;
  };

  assert.ok(findAndAssert(c => c.humidity >= 0.8, 32, "dripstone_caves"),
    "dripstone caves must use the vanilla humidity axis, not continentalness");
  assert.ok(findAndAssert(c => c.humidity >= 0.7 && c.humidity < 0.8, 32, "lush_caves"),
    "lush caves must remain selectable independently of dripstone caves");
  assert.ok(findAndAssert(c => c.humidity < 0.7
    && c.continentalness >= -0.19 && c.continentalness <= 0.55
    && c.erosion >= 0.45 && c.erosion <= 1
    && c.foldedWeirdness >= -1.1 && c.foldedWeirdness <= -0.85,
  32, "sulfur_caves"), "sulfur caves must remain selectable in their climate range");
  assert.ok(findAndAssert(c => c.humidity < 0.7 && c.erosion >= -1 && c.erosion <= -0.375, 17, "deep_dark"),
    "deep dark must remain selectable only at its quantized depth point");
});

test("v11 cave wall attachments use valid block-state faces and never wrap at chunk edges", () => {
  const seed = 20261209;
  const supportNames = {
    glow_lichen: ["stone","andesite","diorite","granite","dripstone_block","calcite","tuff","deepslate","sulfur","cinnabar"],
    sculk_vein: ["stone","andesite","diorite","granite","dripstone_block","calcite","tuff","deepslate"],
  };
  const supports = Object.fromEntries(Object.entries(supportNames).map(([token,names]) => [
    token,
    new Set(names.map(name => name).filter(Boolean)),
  ]));
  const vectors = {
    north: [0,0,-1], south: [0,0,1], east: [1,0,0],
    west: [-1,0,0], up: [0,1,0], down: [0,-1,0],
  };
  let lichenCount = 0, veinCount = 0;
  const inspectChunk = chunk => {
    for (let y=2; y<H128-2; y++) for (let z=0; z<S; z++) for (let x=0; x<S; x++) {
      const state = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[chunk[idx128(x,y,z)]];
      if (!state || !Object.hasOwn(supports,state.token)) continue;
      if (state.token === "glow_lichen") lichenCount++;
      else veinCount++;
      const activeFaces = Object.entries(state.state).filter(([face,value]) =>
        Object.hasOwn(vectors,face) && String(value) === "true");
      assert.ok(activeFaces.length > 0, `${state.token} must have at least one attached face`);
      if (state.token === "glow_lichen") {
        assert.ok(!activeFaces.some(([face]) => face === "down"),
          "glow lichen must not generate on floor faces (26.3 permits walls and ceilings)");
      }
      for (const [face] of activeFaces) {
        const [dx,dy,dz] = vectors[face];
        const nx=x+dx, ny=y+dy, nz=z+dz;
        assert.ok(nx>=0 && nx<S && nz>=0 && nz<S && ny>=0 && ny<H128,
          `${state.token} must not claim a face outside its generated chunk at ${x},${y},${z}`);
        const neighbour = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[chunk[idx128(nx,ny,nz)]];
        assert.ok(neighbour && supports[state.token].has(neighbour.token),
          `${state.token} face ${face} must point to an allowed support block, got ${neighbour?.token}`);
      }
    }
  };
  for (let cz=-1; cz<=1; cz++) for (let cx=-1; cx<=1; cx++) {
    inspectChunk(genV11_128.generateChunk(seed,cx,cz,11));
  }

  // The deep-dark climate point is geographically sparse. Probe actual chunks
  // around several source-climate locations instead of assuming it exists near
  // world origin; the climate selector test above separately checks all points.
  if (veinCount === 0) {
    const candidateSeeds = [20261205,20261222,20261306,20270101,20261209,20261213];
    const candidates = [];
    outer: for (const sampleSeed of candidateSeeds) {
      for (let z=-8192; z<=8192; z+=512) for (let x=-8192; x<=8192; x+=512) {
        if (genV11_128.caveBiomeAt(sampleSeed,x,17,z,11) !== "deep_dark") continue;
        if (candidates.every(p => p.seed !== sampleSeed || Math.hypot(p.x-x,p.z-z) > 1024)) {
          candidates.push({seed:sampleSeed,x,z});
          if (candidates.length >= 3) break outer;
        }
      }
    }
    for (const point of candidates) {
      const centerCx = Math.floor(point.x/S), centerCz = Math.floor(point.z/S);
      for (let cz=centerCz-1; cz<=centerCz+1; cz++) for (let cx=centerCx-1; cx<=centerCx+1; cx++) {
        inspectChunk(genV11_128.generateChunk(point.seed,cx,cz,11));
      }
      if (veinCount > 0) break;
    }
  }
  assert.ok(lichenCount > 0, "v11 should generate supported glow lichen");
  assert.ok(veinCount > 0, "v11 should generate supported sculk veins in deep-dark caves");
});

test("26.3 aquifer samples mapped to Koruva Y produce underground fluid statuses", () => {
  const seed = 20261213;
  const aquifer = createMinecraft263Aquifer({ seed, seaLevel: 22, heightAt: (s,x,z) => genV8_128.heightAt(s,x,z) });
  const noises = createMinecraft263CaveNoises(seed);
  const counts = { water: 0, lava: 0, air: 0, solid: 0, floodedAbove04: 0, floodedAbove08: 0, maxFloodedness: -Infinity };
  for (let z = -32; z <= 32; z += 8) for (let x = -32; x <= 32; x += 8) {
    const h = genV8_128.heightAt(seed,x,z);
    for (let y = 3; y <= Math.min(h - 4, 28); y += 2) {
      const sourceY = y * 3 - 64;
      const flooded = noises.sampleAquifer(x,sourceY,z).floodedness;
      counts.maxFloodedness = Math.max(counts.maxFloodedness, flooded);
      if (flooded > 0.4) counts.floodedAbove04++;
      if (flooded > 0.8) counts.floodedAbove08++;
      const substance = aquifer.computeSubstance(x,y,z,-0.01);
      if (substance === "water") counts.water++;
      else if (substance === "lava") counts.lava++;
      else if (substance === "air") counts.air++;
      else counts.solid++;
    }
  }
  assert.ok(counts.water > 0, "26.3 aquifer should select underground water statuses: " + JSON.stringify(counts));
});

test("v8 uses the 26.3 cave density field plus carvers in the 128-block Koruva world", () => {
  const seed = 20261205;
  const waterId = MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:water"] ?? B.WATER;
  const lavaId = MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:lava"] ?? 0;
  let v7Air = 0, v8Air = 0, v8Adjacent = 0;
  let largestLocalPocket = 0;
  const features = new Map([
    ["moss_block",0],["moss_carpet",0],["glow_lichen",0],["pointed_dripstone",0],
    ["hanging_roots",0],["spore_blossom",0],["sculk",0],["sulfur_spike",0],
    ["calcite",0],["amethyst_block",0],["budding_amethyst",0],
  ]);
  for(let cz=-1;cz<=1;cz++) for(let cx=-1;cx<=1;cx++) {
    const older = genV7_128.generateChunk(seed,cx,cz,7);
    const chunk = genV8_128.generateChunk(seed,cx,cz,8);
    for(let z=0;z<S;z++) for(let x=0;x<S;x++) {
      const h=genV8_128.heightAt(seed,cx*S+x,cz*S+z);
      for(let y=2;y<h-2;y++) {
        const v7=older[idx128(x,y,z)],v8=chunk[idx128(x,y,z)];
        if(v7===B.AIR)v7Air++;
        if(v8===B.AIR) {
          v8Air++;
          if((x+1<S&&chunk[idx128(x+1,y,z)]===B.AIR)||(y+1<h&&chunk[idx128(x,y+1,z)]===B.AIR)||(z+1<S&&chunk[idx128(x,y,z+1)]===B.AIR))v8Adjacent++;
        }
      }
    }
    for(const value of chunk) {
      const token=MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[value]?.token;
      if(token&&features.has(token))features.set(token,features.get(token)+1);
    }
    assert.equal(sha(chunk),sha(genV8_128.generateChunk(seed,cx,cz,8)),"v8 generation must be deterministic");
  }
  assert.ok(v8Air>1000,`26.3 density graph + carvers must carve substantial space, got ${v8Air}`);
  assert.ok(v8Air>v7Air*0.35,`v8 caves should not collapse to narrow tunnels, v7=${v7Air}, v8=${v8Air}`);
  assert.ok(v8Adjacent>v8Air*0.45,`v8 cave spaces should connect, got ${v8Adjacent}/${v8Air}`);
  assert.ok([...features.values()].reduce((a,b)=>a+b,0)>0,"new cave cells must feed Koruva's custom cave-block decoration");

  // Measure the largest 3D open-space component across chunk boundaries, so a
  // true connected cavern is distinguished from many disconnected narrow holes.
  const regionSize = S * 3;
  const region = new Uint16Array(regionSize * H128 * regionSize);
  const regionIndex = (x,y,z) => (y * regionSize + z) * regionSize + x;
  for(let cz=-1;cz<=1;cz++) for(let cx=-1;cx<=1;cx++) {
    const chunk = genV8_128.generateChunk(seed,cx,cz,8);
    for(let y=0;y<H128;y++) for(let z=0;z<S;z++) for(let x=0;x<S;x++) {
      region[regionIndex((cx+1)*S+x,y,(cz+1)*S+z)] = chunk[idx128(x,y,z)];
    }
  }
  const isOpen = id => id === B.AIR || id === waterId || id === lavaId;
  const visited = new Uint8Array(region.length);
  const queue = new Int32Array(region.length);
  let largestCavern = 0;
  for(let start=0;start<region.length;start++) {
    if(visited[start] || !isOpen(region[start])) continue;
    let head=0,tail=0;
    queue[tail++]=start;
    visited[start]=1;
    while(head<tail) {
      const at=queue[head++];
      const x=at%regionSize;
      const z=Math.floor(at/regionSize)%regionSize;
      const y=Math.floor(at/(regionSize*regionSize));
      const candidates=[
        x>0?at-1:-1, x+1<regionSize?at+1:-1,
        z>0?at-regionSize:-1, z+1<regionSize?at+regionSize:-1,
        y>0?at-regionSize*regionSize:-1, y+1<H128?at+regionSize*regionSize:-1,
      ];
      for(const next of candidates) {
        if(next<0 || visited[next] || !isOpen(region[next])) continue;
        visited[next]=1;
        queue[tail++]=next;
      }
    }
    if(tail>largestCavern) largestCavern=tail;
  }
  assert.ok(largestCavern>=256, `26.3 density + carvers should produce a connected cavern, largest=${largestCavern}`);
});

test("v8 aquifer fills underground cave cells with water in lowland terrain", () => {
  const seed = 20261213;
  const waterId = MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:water"] ?? B.WATER;
  let undergroundWater = 0, waterTouchingCaveAir = 0;
  for (let cz=-1;cz<=1;cz++) for(let cx=-1;cx<=1;cx++) {
    const chunk = genV8_128.generateChunk(seed,cx,cz,8);
    for(let z=0;z<S;z++) for(let x=0;x<S;x++) {
      const h=genV8_128.heightAt(seed,cx*S+x,cz*S+z);
      for(let y=2;y<h-1;y++) {
        if(chunk[idx128(x,y,z)]!==waterId) continue;
        undergroundWater++;
        if((x>0&&chunk[idx128(x-1,y,z)]===B.AIR)
          ||(x+1<S&&chunk[idx128(x+1,y,z)]===B.AIR)
          ||(y>1&&chunk[idx128(x,y-1,z)]===B.AIR)
          ||(y+1<h&&chunk[idx128(x,y+1,z)]===B.AIR)
          ||(z>0&&chunk[idx128(x,y,z-1)]===B.AIR)
          ||(z+1<S&&chunk[idx128(x,y,z+1)]===B.AIR)) waterTouchingCaveAir++;
      }
    }
  }
  assert.ok(undergroundWater>0,`26.3 aquifer should fill underground cave cells, got ${undergroundWater}`);
  assert.ok(waterTouchingCaveAir>0,`underground aquifer water should meet a carved cave space, got ${waterTouchingCaveAir}`);
});

test("v8 does not alter saved worldgen versions 1-7 at the same world height", () => {
  const seed=20261123;
  // Production-height compatibility is compared against the previous generator
  // configured with the same 128-block world, not against its 64-block test fixture.
  for (const version of [1,2,3,4,5,6,7]) {
    assert.equal(
      sha(genV8_128.generateChunk(seed,-2,1,version)),
      sha(genV7_128.generateChunk(seed,-2,1,version)),
      `worldgen version ${version} must remain byte-identical at height 128`,
    );
  }
});


test("Minecraft 26.3 Nether old blended density is seeded, finite, and uses the official cell settings", () => {
  assert.deepEqual(MINECRAFT_263_NETHER_NOISE_SETTINGS, {
    minY: 0, height: 128, seaLevel: 32, cellWidth: 4, cellHeight: 8,
    xzScale: 0.25, yScale: 0.375, xzFactor: 80, yFactor: 60,
    smearScaleMultiplier: 8, legacyRandomSource: true,
  });
  const first = createMinecraft263NetherDensity(20261210);
  const repeat = createMinecraft263NetherDensity(20261210);
  const otherSeed = createMinecraft263NetherDensity(20261211);
  const points = [[0, 0, 0], [32, 24, -48], [-80, 64, 48], [120, 112, -96]];
  const values = points.map(([x, y, z]) => first.sampleFinalDensity(x, y, z));
  for (let i = 0; i < points.length; i++) {
    const [x, y, z] = points[i];
    assert.equal(values[i], repeat.sampleFinalDensity(x, y, z));
    assert.ok(Number.isFinite(first.sampleBlendedNoise(x, y, z)));
    assert.ok(Number.isFinite(first.sampleDensityInput(x, y, z)));
    assert.ok(values[i] >= -0.5 && values[i] <= 0.5);
  }
  assert.ok(new Set(values).size > 1, "Nether terrain density must vary in all three dimensions");
  assert.ok(points.some(([x, y, z]) =>
    first.sampleBlendedNoise(x, y, z) !== otherSeed.sampleBlendedNoise(x, y, z)),
  "world seed must change the official Nether noise field");
});

test("Minecraft 26.3 Nether cave carver and ore features are deterministic and bounded", () => {
  const nether = createDimensionWorldgen({
    blocks: B, blockIds: MINECRAFT_BLOCK_TO_RUNTIME_ID,
    chunkSize: S, chunkVolume: S * S * H128, worldHeight: H128,
  });
  const seed = 20261210;
  const first = nether.generateChunk(seed, -1, 1, "minecraft:the_nether");
  const second = nether.generateChunk(seed, -1, 1, "minecraft:the_nether");
  assert.equal(first.length, S * S * H128);
  assert.equal(sha(first), sha(second), "Nether carver and ore features must be deterministic");
  const air = first.filter(id => id === B.AIR).length;
  const netherrack = MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:netherrack"];
  const lava = MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:lava"];
  assert.ok(air > 0, "Nether generation must retain open cave space");
  assert.ok(first.some(id => id === netherrack), "Nether cave carving must preserve solid host terrain");

  // Regression: the old floor/roof approximation left nearly all of Y=30..113
  // empty. The 26.3 base-density generator must produce distributed terrain
  // through the middle and upper Nether, not a single giant horizontal void.
  let middleSolid = 0;
  let upperSolid = 0;
  let populatedMiddleColumns = 0;
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    let columnMiddle = 0;
    for (let y = 30; y <= 113; y++) {
      const id = first[idx128(x, y, z)];
      if (id !== B.AIR && id !== lava) {
        middleSolid++;
        columnMiddle++;
      }
    }
    for (let y = 114; y <= 125; y++) {
      const id = first[idx128(x, y, z)];
      if (id !== B.AIR && id !== lava) upperSolid++;
    }
    if (columnMiddle > 0) populatedMiddleColumns++;
  }
  assert.ok(middleSolid > S * S * 12,
    "Nether terrain must occupy the middle height band instead of leaving a giant void; solid=" + middleSolid);
  assert.ok(populatedMiddleColumns > S * S * 0.7,
    "most Nether columns must intersect terrain somewhere in Y=30..113; populated=" + populatedMiddleColumns);
  assert.ok(upperSolid > S * S * 2,
    "upper Nether terrain/roof must exist above the main cave band; solid=" + upperSolid);
  assert.ok(first.every(id => Number.isInteger(id) && id >= 0 && id <= 65535),
    "Nether cave and ore output must remain within the chunk block-state storage range");
});
