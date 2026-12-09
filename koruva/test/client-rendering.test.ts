import test from "node:test";
import assert from "node:assert/strict";
import { inventoryPanelVisibility, shouldCloseInventoryFromKey } from "../src/client/inventory-ui";
import { hotbarSlotCount } from "../src/client/ui";
import { World } from "../src/client/world";
import { B, BLOCKS, MINECRAFT_BLOCK_TO_ID, blockHasPartialModelShape } from "../shared/blocks";
import { MINECRAFT_BLOCK_ALPHA_TEST_TEXTURES } from "../shared/minecraft-block-alpha-test-textures.js";
import { resolveBlockTextureResource } from "../shared/legacy-texture-aliases.js";
import { canToggleFlight, isSpectatorFlightLocked } from "../shared/flight-mode.js";
import { itemDropTexturePath } from "../shared/drop-item-texture.js";
import { blockMaterial, blockSoundFallback } from "../src/client/sound";
import { applyMobHurtTint, shouldUpdateMobTint, MOB_HURT_FLASH_DURATION_MS, MOB_INTERPOLATION_DELAY_MS, interpolateMobPose, disposeMobResources } from "../src/client/mobs";
import * as THREE from "three";
import { CHUNK_SIZE, CHUNK_VOLUME, WORLD_HEIGHT } from "../shared/constants";
import { buildChunkMesh, isFullOpaqueCubeBlock } from "../src/client/mesher";
import { rotateBlockVector } from "../src/client/mesher";
import { MINECRAFT_BLOCK_MODEL_REGISTRY } from "../shared/minecraft-block-model-registry.js";
import { minecraftBlockVariantId } from "../shared/minecraft-block-runtime.js";
import type { Chunk } from "../src/client/world";

test("mob hurt feedback applies a red tint and restores the original material color", () => {
  assert.equal(MOB_HURT_FLASH_DURATION_MS, 500);
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const baseColor = material.color.clone();

  applyMobHurtTint(material, baseColor, true);
  assert.ok(material.color.r > material.color.g, "hurt material must be visibly red-tinted");
  assert.ok(material.color.r > material.color.b, "hurt material must be visibly red-tinted");

  applyMobHurtTint(material, baseColor, false);
  assert.ok(material.color.equals(baseColor), "material tint must reset after the flash");
  material.dispose();
});



test("mob textures follow world daylight while emissive layers remain bright", () => {
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const baseColor = material.color.clone();
  applyMobHurtTint(material, baseColor, false, 0.3);
  assert.ok(Math.abs(material.color.r - 0.3) < 1e-6
    && Math.abs(material.color.g - 0.3) < 1e-6
    && Math.abs(material.color.b - 0.3) < 1e-6,
    "night brightness darkens ordinary mob textures");
  material.userData.koruvaIgnoreDaylight = true;
  applyMobHurtTint(material, baseColor, false, 0.3);
  assert.ok(material.color.equals(baseColor), "emissive mob layers ignore daylight dimming");
  material.dispose();
});

test("mob daylight tint only updates when quantized light or hurt state changes", () => {
  assert.equal(shouldUpdateMobTint(undefined, undefined, 0.3, false), true,
    "new mob materials need an initial tint");
  assert.equal(shouldUpdateMobTint(0.3, false, 0.3, false), false,
    "unchanged tint state must not rewrite materials");
  assert.equal(shouldUpdateMobTint(0.3, false, 0.3 + 1 / 510, false), false,
    "sub-8-bit daylight changes do not need a material update");
  assert.equal(shouldUpdateMobTint(0.3, false, 0.3 + 2 / 255, false), true,
    "visible daylight changes update mob materials");
  assert.equal(shouldUpdateMobTint(0.3, false, 0.3, true), true,
    "hurt flashes update immediately even when daylight is unchanged");
});

test("vanilla blockstate rotations point amethyst clusters toward their facing", () => {
  const expected: Record<string, [number, number, number]> = {
    down: [0, -1, 0],
    east: [1, 0, 0],
    north: [0, 0, -1],
    south: [0, 0, 1],
    up: [0, 1, 0],
    west: [-1, 0, 0],
  };
  for (const [facing, direction] of Object.entries(expected)) {
    const id = minecraftBlockVariantId("minecraft:amethyst_cluster", { facing });
    assert.ok(id, `amethyst_cluster[${facing}] has a runtime state`);
    const instance = MINECRAFT_BLOCK_MODEL_REGISTRY.byId[id]?.[0];
    assert.ok(instance, `amethyst_cluster[${facing}] has a model instance`);
    const transformed = rotateBlockVector([0, 1, 0], instance);
    for (let axis = 0; axis < 3; axis++) {
      assert.ok(Math.abs(transformed[axis] - direction[axis]) < 1e-6,
        `amethyst_cluster[${facing}] grows along ${direction.join(",")}, got ${transformed.join(",")}`);
    }
  }
});

test("mob snapshots interpolate between 20 TPS updates with shortest-path yaw", () => {
  assert.equal(MOB_INTERPOLATION_DELAY_MS, 50);
  const from = { x: 0, y: 10, z: 0, yaw: Math.PI - 0.1, at: 100 };
  const to = { x: 2, y: 12, z: 4, yaw: -Math.PI + 0.1, at: 200 };
  const middle = interpolateMobPose(from, to, 150);
  assert.deepEqual([middle.x, middle.y, middle.z], [1, 11, 2]);
  assert.ok(Math.abs(Math.abs(middle.yaw) - Math.PI) < 1e-9);
  assert.deepEqual(interpolateMobPose(from, to, 50), { x: 0, y: 10, z: 0, yaw: from.yaw });
  assert.deepEqual(interpolateMobPose(from, to, 250), { x: 2, y: 12, z: 4, yaw: to.yaw });
});

test("creative catalogue and player inventory never overlap", () => {
  assert.deepEqual(inventoryPanelVisibility("creative"), {
    creativeInventory: true,
    survivalInventory: false,
  });
  assert.deepEqual(inventoryPanelVisibility("creative", true), {
    creativeInventory: false,
    survivalInventory: true,
  });
  for (const mode of ["survival", "adventure"]) {
    assert.deepEqual(inventoryPanelVisibility(mode), {
      creativeInventory: false,
      survivalInventory: true,
    });
  }
  assert.deepEqual(inventoryPanelVisibility("spectator"), {
    creativeInventory: true,
    survivalInventory: false,
  });
});

function makeChunk(blocks: Array<[number, number, number, number?]>, cx = 0, cz = 0) {
  const data = new Uint16Array(CHUNK_VOLUME);
  let maxY = 0;
  for (const [x, y, z, id = B.STONE] of blocks) {
    data[(y * CHUNK_SIZE + z) * CHUNK_SIZE + x] = id;
    maxY = Math.max(maxY, y);
  }
  const chunk: Chunk = { cx, cz, data, dirty: true, maxY };
  const world = {
    seed: 12345,
    dimensionId: "minecraft:overworld",
    get(x: number, y: number, z: number) {
      if (y < 0) return B.BEDROCK;
      if (y >= WORLD_HEIGHT) return B.AIR;
      const lx = x - cx * CHUNK_SIZE, lz = z - cz * CHUNK_SIZE;
      if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE) return -1;
      return data[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] ?? B.AIR;
    },
  } as unknown as World;
  return { chunk, world };
}

const fullTile = () => [0, 0, 1, 1] as [number, number, number, number];

test("block edits invalidate their own chunk and only face-adjacent chunks", () => {
  const world = new World(123);
  const current = world.ensureChunk(0, 0);
  const west = world.ensureChunk(-1, 0);
  const north = world.ensureChunk(0, -1);
  const diagonal = world.ensureChunk(-1, -1);
  for (const chunk of [current, west, north, diagonal]) {
    chunk.dirty = false;
  }
  const notified: Chunk[] = [];
  world.onChunkDirty = (chunk) => notified.push(chunk);

  assert.equal(world.setBlock(0, 8, 0, B.STONE), true);
  assert.equal(current.dirty, true, "the edited chunk must be rebuilt");
  assert.equal(west.dirty, true, "the west face neighbour must be rebuilt");
  assert.equal(north.dirty, true, "the north face neighbour must be rebuilt");
  assert.equal(diagonal.dirty, false, "a diagonal chunk shares no face with the edit");
  assert.deepEqual(notified, [current, west, north]);
});

test("removing a chunk's highest block recalculates its vertical mesh bound", () => {
  const world = new World(124);
  const chunk = world.ensureChunk(0, 0);
  chunk.data.fill(B.AIR);
  chunk.data[(4 * CHUNK_SIZE + 4) * CHUNK_SIZE + 4] = B.STONE;
  chunk.data[(12 * CHUNK_SIZE + 4) * CHUNK_SIZE + 4] = B.STONE;
  chunk.maxY = 12;

  assert.equal(world.setBlock(4, 12, 4, B.AIR), true);
  assert.equal(chunk.maxY, 4);
  assert.equal(world.get(4, 4, 4), B.STONE);
});

test("a chunk border beside an unloaded chunk still emits its visible terrain face", () => {
  const { chunk, world } = makeChunk([[0, 2, 8]]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.ok(mesh.solid);
  assert.equal(mesh.solid.vertexCount, 24, "one isolated cube must emit all six faces");
  assert.equal(mesh.solid.indices.length, 36);
  assert.equal(mesh.solid.faceNormals.length, mesh.solid.vertexCount * 3,
    "every emitted vertex must carry an outward face normal for spectator visibility");
});

test("adjacent solid blocks keep their shared face culled", () => {
  const { chunk, world } = makeChunk([[0, 2, 8], [1, 2, 8]]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.ok(mesh.solid);
  assert.equal(mesh.solid.vertexCount, 40, "two adjacent cubes must emit ten outer faces");
  assert.equal(mesh.solid.indices.length, 60);
});


test("HUD count uses the exact hotbar stack rather than the aggregate item total", () => {
  assert.equal(hotbarSlotCount(12, 7, true), 7);
  assert.equal(hotbarSlotCount(12, 0, true), 0);
  assert.equal(hotbarSlotCount(12, 64, false), null);
  assert.equal(hotbarSlotCount(0, 7, true), null);
});

test("unloading a chunk invalidates retained neighbours so their border faces return", () => {
  const world = new World(9876);
  const retained = world.ensureChunk(0, 0);
  world.ensureChunk(1, 0);
  retained.dirty = false;

  const notified: unknown[] = [];
  world.onChunkDirty = (chunk) => notified.push(chunk);
  world.unloadChunk(1, 0);

  assert.equal(world.getChunk(1, 0), undefined);
  assert.equal(retained.dirty, true);
  assert.deepEqual(notified, [retained]);
});


test("non-origin chunk meshes use chunk-local coordinates for every emitted cube vertex", () => {
  const { chunk, world } = makeChunk([[0, 2, 8]], 3, -4);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.ok(mesh.solid);
  const xs = Array.from({ length: mesh.solid.positions.length / 3 }, (_, i) => mesh.solid!.positions[i * 3]);
  const zs = Array.from({ length: mesh.solid.positions.length / 3 }, (_, i) => mesh.solid!.positions[i * 3 + 2]);
  assert.equal(Math.min(...xs), 0);
  assert.equal(Math.max(...xs), 1);
  assert.equal(Math.min(...zs), 8);
  assert.equal(Math.max(...zs), 9);
});


test("legacy and vanilla glass are routed to the translucent render layer", () => {
  assert.equal(BLOCKS[B.GLASS].render, "translucent");
  const vanillaGlass = MINECRAFT_BLOCK_TO_ID["minecraft:glass"];
  assert.ok(vanillaGlass > 0);
  assert.equal(BLOCKS[vanillaGlass].render, "translucent");

  const { chunk, world } = makeChunk([[4, 3, 6, B.GLASS]]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.equal(mesh.solid, null, "glass must not be emitted into the opaque mesh");
  assert.equal(mesh.translucent?.vertexCount, 24, "isolated glass must emit six translucent faces");
  assert.equal(mesh.liquid, null);
});



test("spectator X-ray is limited to full opaque cubes, matching vanilla solid-render checks", () => {
  assert.equal(isFullOpaqueCubeBlock(B.STONE), true);
  assert.equal(isFullOpaqueCubeBlock(B.BEDROCK), true);
  assert.equal(isFullOpaqueCubeBlock(B.AIR), false);
  assert.equal(isFullOpaqueCubeBlock(B.GLASS), false, "translucent glass must not trigger X-ray");
  const leaves = MINECRAFT_BLOCK_TO_ID["minecraft:oak_leaves"];
  assert.ok(leaves > 0);
  assert.equal(isFullOpaqueCubeBlock(leaves), false, "alpha-cutout leaves must not trigger X-ray");
  const slab = MINECRAFT_BLOCK_TO_ID["minecraft:oak_slab"];
  assert.ok(slab > 0);
  assert.equal(isFullOpaqueCubeBlock(slab), false, "partial shapes must not trigger X-ray");
});

test("vanilla cutout plants are emitted to their own model layer", () => {
  const birchSapling = MINECRAFT_BLOCK_TO_ID["minecraft:birch_sapling"];
  assert.ok(birchSapling > 0);
  assert.equal(BLOCKS[birchSapling].render, "cutout");
  const { chunk, world } = makeChunk([[4, 3, 6, birchSapling]]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.equal(mesh.solid, null, "saplings must not be emitted into the opaque layer");
  assert.ok(mesh.cutout && mesh.cutout.vertexCount > 0, "saplings must use the alpha-tested cutout layer");
});


test("official cross-model flowers and plants use alpha-tested rendering", () => {
  for (const token of [
    "dandelion", "poppy", "allium", "azure_bluet", "blue_orchid", "cornflower",
    "lily_of_the_valley", "wither_rose", "red_mushroom", "brown_mushroom",
    "sunflower", "lilac", "peony", "rose_bush", "tall_dry_grass",
  ]) {
    const id = MINECRAFT_BLOCK_TO_ID[`minecraft:${token}`];
    assert.ok(id > 0, `missing runtime block ${token}`);
    assert.equal(BLOCKS[id].render, "cutout", `${token} must preserve transparent texture pixels`);
  }
});

test("spectator flight cannot be toggled off", () => {
  assert.equal(isSpectatorFlightLocked("spectator"), true);
  assert.equal(canToggleFlight("spectator"), false);
  assert.equal(canToggleFlight("creative"), true);
  assert.equal(isSpectatorFlightLocked("creative"), false);
  assert.equal(canToggleFlight("survival"), false);
  assert.equal(canToggleFlight("adventure"), false);
});

test("items with an official item sprite use it even when the item is also a placeable block", () => {
  const cake = MINECRAFT_BLOCK_TO_ID["minecraft:cake"];
  assert.ok(cake > 0);
  assert.equal(itemDropTexturePath(BLOCKS[cake]), "item/cake");
  const birchSapling = MINECRAFT_BLOCK_TO_ID["minecraft:birch_sapling"];
  assert.equal(itemDropTexturePath(BLOCKS[birchSapling]), null, "block-only sapling texture should remain a block icon");
});

test("an invalid runtime block ID cannot abort or hide the rest of a chunk mesh", () => {
  const invalidId = BLOCKS.length + 20;
  assert.ok(invalidId < 65535, "test ID must fit the world's Uint16Array");
  const { chunk, world } = makeChunk([[2, 4, 3, invalidId]]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.ok(mesh.solid);
  assert.equal(mesh.solid.vertexCount, 24, "unknown blocks use a visible placeholder cube");
  assert.equal(mesh.solid.indices.length, 36);
});


test("creative inventory search can type the letter E without closing the inventory", () => {
  assert.equal(shouldCloseInventoryFromKey("KeyE", true), false);
  assert.equal(shouldCloseInventoryFromKey("KeyE", false), true);
  assert.equal(shouldCloseInventoryFromKey("Escape", true), true);
});


function meshHasFaceNormal(mesh: NonNullable<ReturnType<typeof buildChunkMesh>["solid"]>, expected: [number, number, number], planeAxis?: number, planeValue?: number) {
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const ids = [mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]];
    const p = ids.map(index => [
      mesh.positions[index * 3],
      mesh.positions[index * 3 + 1],
      mesh.positions[index * 3 + 2],
    ]);
    const a = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
    const b = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const normal = [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    const length = Math.hypot(...normal) || 1;
    const dot = normal[0] / length * expected[0] + normal[1] / length * expected[1] + normal[2] / length * expected[2];
    const onPlane = planeAxis === undefined || planeValue === undefined
      || ids.every(index => Math.abs(mesh.positions[index * 3 + planeAxis] - planeValue) < 1e-5);
    if (dot > 0.99 && onPlane) return true;
  }
  return false;
}

test("bottom bedrock keeps its underside because render culling ignores the physics void bedrock sentinel", () => {
  const { chunk, world } = makeChunk([[0, 0, 8, B.BEDROCK]]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.ok(mesh.solid);
  assert.ok(meshHasFaceNormal(mesh.solid, [0, -1, 0]), "the -Y bottom face must be emitted");
});

test("negative-X chunk boundary emits the west-facing outer face with correct winding", () => {
  const { chunk, world } = makeChunk([[0, 2, 8]], -1, 0);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.ok(mesh.solid);
  assert.ok(meshHasFaceNormal(mesh.solid, [-1, 0, 0]), "the -X face must be emitted with an outward normal");
});


function quadBaseForNormal(mesh: NonNullable<ReturnType<typeof buildChunkMesh>["solid"]>, expected: [number, number, number]) {
  for (let base = 0; base < mesh.vertexCount; base += 4) {
    const p = [0, 1, 2].map(i => [
      mesh.positions[(base + i) * 3],
      mesh.positions[(base + i) * 3 + 1],
      mesh.positions[(base + i) * 3 + 2],
    ]);
    const a = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
    const b = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const n = [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    const length = Math.hypot(...n) || 1;
    const dot = n[0] / length * expected[0] + n[1] / length * expected[1] + n[2] / length * expected[2];
    if (dot > 0.99) return base;
  }
  return -1;
}

function assertVanillaCubeFaceUv(mesh: NonNullable<ReturnType<typeof buildChunkMesh>["solid"]>, label: string, pad: number) {
  const faces: Array<{
    name: string;
    normal: [number, number, number];
    uv: (x: number, y: number, z: number) => [number, number];
  }> = [
    { name: "east", normal: [1, 0, 0], uv: (x, y, z) => [1 - z, y] },
    { name: "west", normal: [-1, 0, 0], uv: (x, y, z) => [z, y] },
    { name: "up", normal: [0, 1, 0], uv: (x, y, z) => [x, 1 - z] },
    { name: "down", normal: [0, -1, 0], uv: (x, y, z) => [x, z] },
    { name: "south", normal: [0, 0, 1], uv: (x, y, z) => [x, y] },
    { name: "north", normal: [0, 0, -1], uv: (x, y, z) => [1 - x, y] },
  ];
  for (const face of faces) {
    const base = quadBaseForNormal(mesh, face.normal);
    assert.ok(base >= 0, `${label}: missing ${face.name} face`);
    for (let vertex = 0; vertex < 4; vertex++) {
      const index = base + vertex;
      const x = mesh.positions[index * 3] - 4;
      const y = mesh.positions[index * 3 + 1] - 4;
      const z = mesh.positions[index * 3 + 2] - 4;
      const [u, v] = face.uv(x, y, z);
      const expectedU = pad + (1 - 2 * pad) * u;
      const expectedV = pad + (1 - 2 * pad) * v;
      assert.ok(Math.abs(mesh.uvs[index * 2] - expectedU) < 1e-5,
        `${label} ${face.name} vertex ${vertex}: expected U ${expectedU}, got ${mesh.uvs[index * 2]}`);
      assert.ok(Math.abs(mesh.uvs[index * 2 + 1] - expectedV) < 1e-5,
        `${label} ${face.name} vertex ${vertex}: expected V ${expectedV}, got ${mesh.uvs[index * 2 + 1]}`);
    }
  }
}

test("legacy and vanilla model cubes map all six face UVs to Java 26.3 directions", () => {
  const legacy = makeChunk([[4, 4, 4, B.STONE]]);
  const legacyMesh = buildChunkMesh(legacy.world, legacy.chunk, fullTile).solid;
  assert.ok(legacyMesh, "legacy stone mesh must exist");
  assertVanillaCubeFaceUv(legacyMesh, "legacy stone", 0.0005);

  const vanillaStone = MINECRAFT_BLOCK_TO_ID["minecraft:stone"];
  assert.ok(vanillaStone > 0);
  const vanilla = makeChunk([[4, 4, 4, vanillaStone]]);
  const vanillaMesh = buildChunkMesh(vanilla.world, vanilla.chunk, fullTile).solid;
  assert.ok(vanillaMesh, "vanilla stone mesh must exist");
  assertVanillaCubeFaceUv(vanillaMesh, "vanilla stone", 0);
});

test("all six isolated solid cube faces have outward normals", () => {
  const { chunk, world } = makeChunk([[4, 4, 4, B.STONE]]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.ok(mesh.solid);
  for (const normal of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]] as [number,number,number][]) {
    assert.ok(meshHasFaceNormal(mesh.solid, normal), `missing outward face ${normal.join(",")}`);
  }
});


test("vanilla model-backed cube emits faces on all six axes", () => {
  const vanillaStone = MINECRAFT_BLOCK_TO_ID["minecraft:stone"];
  assert.ok(vanillaStone > 0);
  const { chunk, world } = makeChunk([[4, 4, 4, vanillaStone]]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.ok(mesh.solid);
  for (const normal of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]] as [number,number,number][]) {
    assert.ok(meshHasFaceNormal(mesh.solid, normal), `missing vanilla face ${normal.join(",")}`);
  }
});

test("all binary-alpha cactus model faces use the alpha-tested cutout layer", () => {
  const cactus = MINECRAFT_BLOCK_TO_ID["minecraft:cactus"];
  assert.ok(cactus > 0);
  // The block retains its opaque gameplay profile, but Java 26.3's cactus
  // side/top/bottom PNGs all contain only alpha 0/255 pixels. Route those
  // individual model faces to cutout instead of expecting an opaque mesh.
  assert.equal(BLOCKS[cactus].render, "opaque");
  assert.equal(MINECRAFT_BLOCK_ALPHA_TEST_TEXTURES.size, 526, "registry must cover every binary-alpha Java 26.3 block texture");
  for (const texture of ["cactus_bottom", "cactus_side", "cactus_top"]) {
    assert.ok(MINECRAFT_BLOCK_ALPHA_TEST_TEXTURES.has(`minecraft:block/${texture}`));
  }
  assert.ok(MINECRAFT_BLOCK_ALPHA_TEST_TEXTURES.has("minecraft:block/cake_bottom"));
  assert.ok(MINECRAFT_BLOCK_ALPHA_TEST_TEXTURES.has("minecraft:block/cauldron_bottom"));
  const { chunk, world } = makeChunk([[4, 4, 4, cactus]]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.equal(mesh.solid, null, "all cactus model faces use binary-alpha textures in the 26.3 atlas");
  assert.ok(mesh.cutout, "binary-alpha model faces must use the cutout mesh");
  assert.ok(meshHasFaceNormal(mesh.cutout, [0, -1, 0], 1, 4), "the underside must be emitted into the alpha-tested layer");
  assert.ok(meshHasFaceNormal(mesh.cutout, [0, 1, 0], 1, 5), "the top face must retain its transparent pixels");
  for (const normal of [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]] as [number,number,number][]) {
    assert.ok(meshHasFaceNormal(mesh.cutout, normal), `cactus side face ${normal.join(",")} must remain visible`);
  }
});

test("binary-alpha full-cube models keep cutout faces and neighbour faces on all sides", () => {
  const spawner = MINECRAFT_BLOCK_TO_ID["minecraft:spawner"];
  assert.ok(spawner > 0);
  assert.equal(BLOCKS[spawner].render, "opaque");
  assert.ok(MINECRAFT_BLOCK_ALPHA_TEST_TEXTURES.has("minecraft:block/spawner"));
  // Spawner uses a full-cube model with cullface on all six faces, but its PNG
  // contains transparent holes. Adjacent opaque faces must survive behind them.
  const { chunk, world } = makeChunk([
    [4, 4, 4, spawner],
    [3, 4, 4, B.STONE],
    [4, 3, 4, B.STONE],
  ]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.ok(mesh.cutout, "alpha-textured spawner faces must use the cutout layer");
  assert.ok(mesh.solid, "neighbouring stone faces must remain in the opaque layer");
  assert.ok(meshHasFaceNormal(mesh.cutout, [-1,0,0], 0, 4), "spawner's -X cutout face must survive adjacent stone");
  assert.ok(meshHasFaceNormal(mesh.cutout, [0,-1,0], 1, 4), "spawner's -Y cutout face must survive stone below");
  assert.ok(meshHasFaceNormal(mesh.solid, [1,0,0], 0, 4), "stone's +X face must show through spawner holes");
  assert.ok(meshHasFaceNormal(mesh.solid, [0,1,0], 1, 4), "stone's +Y face must show through spawner holes");
});

test("grass block base sides and transparent overlay share one ordered cutout mesh", () => {
  const grass = MINECRAFT_BLOCK_TO_ID["minecraft:grass_block"];
  assert.ok(grass > 0);
  const { chunk, world } = makeChunk([[4, 4, 4, grass]]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.ok(mesh.solid, "top and bottom remain opaque");
  assert.ok(mesh.cutout, "side bases and overlays share cutout rendering");
  assert.equal(mesh.cutout.vertexCount, 32);
  for (const normal of [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]] as [number,number,number][]) {
    assert.ok(meshHasFaceNormal(mesh.cutout, normal), `missing grass side ${normal.join(",")}`);
  }
});

test("partial vanilla models with cube fallback shape do not cull adjacent solid faces", () => {
  // Cauldron's official collision mask is partial even though the fallback BlockDef shape is "cube".
  const cauldronId = MINECRAFT_BLOCK_TO_ID["minecraft:cauldron"];
  assert.ok(cauldronId > 0);
  assert.equal(BLOCKS[cauldronId].shape, "cube");
  assert.equal(BLOCKS[cauldronId].render, "opaque");
  assert.ok(blockHasPartialModelShape(cauldronId), "official cauldron model occupancy must be partial");
  const { chunk, world } = makeChunk([[0, 2, 8, cauldronId], [1, 2, 8, B.STONE]]);
  const mesh = buildChunkMesh(world, chunk, fullTile);
  assert.ok(mesh.solid);
  assert.ok(meshHasFaceNormal(mesh.solid, [-1,0,0], 0, 1), "stone's -X face must remain beside the partial cauldron model");
});

test("non-air texture keys without explicit aliases resolve to a vanilla texture path", () => {
  assert.equal(resolveBlockTextureResource("none"), null);
  assert.equal(resolveBlockTextureResource("end_stone"), "minecraft:block/end_stone");
});


test("block placement fallback selects the matching material sound instead of a shared pop", () => {
  const cases: Array<[string, string]> = [
    ["minecraft:oak_planks", "wood"],
    ["minecraft:oak_log", "wood"],
    ["minecraft:oak_slab", "wood"],
    ["minecraft:spruce_stairs", "wood"],
    ["minecraft:birch_button", "wood"],
    ["minecraft:acacia_pressure_plate", "wood"],
    ["minecraft:dark_oak_fence_gate", "wood"],
    ["minecraft:mangrove_door", "wood"],
    ["minecraft:cherry_trapdoor", "wood"],
    ["minecraft:pale_oak_shelf", "wood"],
    ["minecraft:bamboo_mosaic_slab", "wood"],
    ["minecraft:crimson_stairs", "wood"],
    ["minecraft:warped_button", "wood"],
    ["minecraft:stone", "stone"],
    ["minecraft:grass_block", "grass"],
    ["minecraft:dirt", "gravel"],
    ["minecraft:sand", "sand"],
  ];

  for (const [blockKey, material] of cases) {
    assert.equal(blockMaterial(blockKey), material, blockKey);
    const fallback = blockSoundFallback("place", blockKey);
    assert.equal(fallback.directory, "dig", blockKey);
    assert.equal(fallback.material, material, blockKey);
    assert.equal(fallback.expression.test(material + "1.ogg"), true, blockKey);
    assert.equal(fallback.expression.test("pop.ogg"), false, blockKey);
  }
});

test("step and hit fallback keep using the step sound directory", () => {
  const woodStep = blockSoundFallback("step", "minecraft:oak_slab");
  assert.equal(woodStep.directory, "step");
  assert.equal(woodStep.material, "wood");
  assert.equal(woodStep.expression.test("wood1.ogg"), true);

  const ladderStep = blockSoundFallback("step", "minecraft:ladder");
  assert.equal(ladderStep.directory, "step");
  assert.equal(ladderStep.material, "ladder");
  assert.equal(ladderStep.expression.test("ladder1.ogg"), true);
});


test("removing a mob releases instance geometry and local materials but preserves shared materials", () => {
  const root = new THREE.Group();
  const sharedMaterial = new THREE.MeshBasicMaterial();
  const ownedMaterial = new THREE.MeshBasicMaterial();
  const ownedGeometry = new THREE.BoxGeometry();
  const sharedGeometry = new THREE.BoxGeometry();
  let ownedGeometryDisposals = 0;
  let sharedGeometryDisposals = 0;
  let ownedMaterialDisposals = 0;
  let sharedMaterialDisposals = 0;
  ownedGeometry.addEventListener("dispose", () => ownedGeometryDisposals++);
  sharedGeometry.addEventListener("dispose", () => sharedGeometryDisposals++);
  ownedMaterial.addEventListener("dispose", () => ownedMaterialDisposals++);
  sharedMaterial.addEventListener("dispose", () => sharedMaterialDisposals++);

  // Overlay meshes can share a geometry within one mob; it must only be disposed once.
  root.add(new THREE.Mesh(ownedGeometry, ownedMaterial));
  root.add(new THREE.Mesh(ownedGeometry, ownedMaterial));
  root.add(new THREE.Mesh(sharedGeometry, sharedMaterial));

  disposeMobResources(root, new Set([sharedMaterial]));

  assert.equal(ownedGeometryDisposals, 1);
  assert.equal(sharedGeometryDisposals, 1, "geometry is owned by the mob even when its material is shared");
  assert.equal(ownedMaterialDisposals, 1);
  assert.equal(sharedMaterialDisposals, 0, "cached materials are shared by other mob instances");
});
