import { World } from "../src/client/world";
import { FixedStepClock, PLAYER_TICK_RATE, PLAYER_TICK_SECONDS, applyVanillaHorizontalMovement, applyWaterVerticalInput, applyFlyingVerticalInput, sprintJumpImpulse, vanillaPlayerFovModifier, vanillaWaterMovementParameters, collides, moveBody, raycast, type Body } from "../src/client/physics";
import { getModelCollisionMask, modelCollisionCellIsSolid } from "../src/client/model-collision";
import { B, BLOCK_COUNT, BLOCKS, MINECRAFT_BLOCK_TO_ID, MINECRAFT_ITEM_TO_RUNTIME_ID, blockHasPartialModelShape, blockPlacementId } from "../shared/blocks";
import { canPlaceBlockAt } from "../shared/block-behavior.js";
import { isPlayerGroundedAt } from "../shared/player-grounding.js";
let fail = 0;
const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log("FAIL", m); } else console.log("ok  ", m); };
const w = new World(1);
for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) { const c = w.ensureChunk(cx, cz); c.data.fill(0); for (let i = 0; i < 256; i++) c.data[i] = B.STONE; } // y=0 の床のみ
const body: Body = { x: 0.5, y: 10, z: 0.5, vx: 0, vy: 0, vz: 0, onGround: false };
for (let i = 0; i < 200; i++) { body.vy -= 28 * 0.016; moveBody(w, body, 0.016); }
ok(Math.abs(body.y - 1) < 0.01 && body.onGround, `着地 y=${body.y.toFixed(3)}`);
ok(isPlayerGroundedAt([0.5, body.y, 0.5], (x, y, z) => w.get(x, y, z)),
  "サーバー接地判定はクライアントのEPS分の浮きを地上として扱う");
ok(!isPlayerGroundedAt([0.5, 1.0004, 0.5], (x, y, z) => w.get(x, y, z)),
  "床から離れたプレイヤーは空中として扱う");
w.setBlock(3, 1, 0, B.STONE); w.setBlock(3, 2, 0, B.STONE);
body.x = 0.5; body.z = 0.5; body.vx = 6;
for (let i = 0; i < 100; i++) moveBody(w, body, 0.016);
ok(body.x < 3 - 0.3 + 0.001, `壁で停止 x=${body.x.toFixed(3)}`);
const h = raycast(w, 0.5, 2.6, 0.5, 1, 0, 0, 6);
ok(!!h && h.x === 3 && h.nx === -1 && h.y === 2, `レイキャスト ${JSON.stringify(h)}`);
const h2 = raycast(w, 0.5, 5, 0.5, 0, -1, 0, 6);
ok(!!h2 && h2.y === 0 && h2.ny === 1, "下向きレイ");
// 高速落下でもすり抜けない
body.y = 50; body.vy = -300; body.x = 8; body.z = 8; body.vx = 0;
moveBody(w, body, 0.1);
ok(body.y >= 1 - 0.001, `高速落下でもすり抜けない y=${body.y.toFixed(2)}`);
// 4×4×4 collision-shape regressions: slabs and directional stairs are not full cubes.
const shaped = new World(2);
const shapeChunk = shaped.ensureChunk(0, 0); shapeChunk.data.fill(0);
shaped.setBlock(4, 1, 0, B.OAK_SLAB);
ok(!collides(shaped, 4.5, 1.51, 0.5), "ハーフブロック上面より上は通過できる");
ok(collides(shaped, 4.5, 1.4, 0.5), "ハーフブロック内部は衝突する");
const slabFall: Body = { x: 4.5, y: 3, z: 0.5, vx: 0, vy: 0, vz: 0, onGround: false };
for (let i = 0; i < 80; i++) { slabFall.vy -= 28 * 0.016; moveBody(shaped, slabFall, 0.016); }
ok(Math.abs(slabFall.y - 1.5) < 0.01 && slabFall.onGround, `ハーフブロック上面の高さで着地 y=${slabFall.y.toFixed(3)}`);
shaped.setBlock(2, 1, 2, B.OAK_STAIRS); // north-facing: upper half is on the south side
ok(!collides(shaped, 2.5, 1.5, 2.15), "階段の欠けている上段側は通過できる");
ok(collides(shaped, 2.5, 1.5, 2.85), "階段の上段側は衝突する");
// All four stair facings must leave the correct upper-half gap and block the back half.
const facingCases = [
  { id: B.OAK_STAIRS, gap: [0.5, 0.15, 0.5] as const, solid: [0.5, 0.85, 0.5] as const },
  { id: B.OAK_STAIRS + 1, gap: [0.85, 0.5, 0.5] as const, solid: [0.15, 0.5, 0.5] as const },
  { id: B.OAK_STAIRS + 2, gap: [0.5, 0.85, 0.5] as const, solid: [0.5, 0.15, 0.5] as const },
  { id: B.OAK_STAIRS + 3, gap: [0.15, 0.5, 0.5] as const, solid: [0.85, 0.5, 0.5] as const },
];
for (const facing of facingCases) {
  const fw = new World(20 + facing.id); const fc = fw.ensureChunk(0, 0); fc.data.fill(0);
  fw.setBlock(4, 1, 4, facing.id);
  ok(!collides(fw, 4 + facing.gap[0], 1.5, 4 + facing.gap[1]), `階段の向き${facing.id - B.OAK_STAIRS}の欠けた側`);
  ok(collides(fw, 4 + facing.solid[0], 1.5, 4 + facing.solid[1]), `階段の向き${facing.id - B.OAK_STAIRS}の上段側`);
}
// Common non-cube Java block shapes now have collision volumes instead of full-cube/pass-through behavior.
const oakDoor = MINECRAFT_BLOCK_TO_ID["minecraft:oak_door"];
const oakTrapdoor = MINECRAFT_BLOCK_TO_ID["minecraft:oak_trapdoor"];
const oakFence = MINECRAFT_BLOCK_TO_ID["minecraft:oak_fence"];
const glassPane = MINECRAFT_BLOCK_TO_ID["minecraft:glass_pane"];
const whiteCarpet = MINECRAFT_BLOCK_TO_ID["minecraft:white_carpet"];
const doorWorld = new World(31); doorWorld.ensureChunk(0, 0).data.fill(0); doorWorld.setBlock(4, 1, 4, oakDoor);
ok(!!BLOCKS[oakDoor] && BLOCKS[oakDoor].shape === "door" && collides(doorWorld, 4.1, 1, 4.1), "ドアは薄い縦面で衝突する");
const trapWorld = new World(32); trapWorld.ensureChunk(0, 0).data.fill(0); trapWorld.setBlock(4, 1, 4, oakTrapdoor);
ok(!!BLOCKS[oakTrapdoor] && BLOCKS[oakTrapdoor].shape === "trapdoor" && collides(trapWorld, 4.5, 1.1, 4.5) && !collides(trapWorld, 4.5, 1.3, 4.5), "トラップドアは薄い水平面として衝突する");
const fenceWorld = new World(33); fenceWorld.ensureChunk(0, 0).data.fill(0); fenceWorld.setBlock(4, 1, 4, oakFence);
ok(!!BLOCKS[oakFence] && BLOCKS[oakFence].shape === "fence" && collides(fenceWorld, 4.5, 1, 4.5), "フェンスの支柱は衝突する");
const paneWorld = new World(34); paneWorld.ensureChunk(0, 0).data.fill(0); paneWorld.setBlock(4, 1, 4, glassPane);
ok(!!BLOCKS[glassPane] && BLOCKS[glassPane].shape === "pane" && collides(paneWorld, 4.5, 1, 4.5), "ガラス板は中央の薄い十字形で衝突する");
const carpetWorld = new World(35); carpetWorld.ensureChunk(0, 0).data.fill(0); carpetWorld.setBlock(4, 1, 4, whiteCarpet);
ok(!!BLOCKS[whiteCarpet] && BLOCKS[whiteCarpet].shape === "carpet" && collides(carpetWorld, 4.5, 1.02, 4.5) && !collides(carpetWorld, 4.5, 1.1, 4.5), "カーペットは薄い高さの衝突判定を持つ");
// Modern model-based blocks can be visually partial even when their broad shape is "cube".
const lanternId = MINECRAFT_BLOCK_TO_ID["minecraft:lantern"];
const lanternWorld = new World(36); lanternWorld.ensureChunk(0, 0).data.fill(0);
lanternWorld.setBlock(4, 1, 4, lanternId);
ok(BLOCKS[lanternId]?.shape === "cube" && blockHasPartialModelShape(lanternId), "ランタンは部分モデル衝突マスクを使う");
ok(!collides(lanternWorld, 4.5, 1.75, 4.5), "ランタンのモデル上部の空間ではプレイヤーが衝突しない");
ok(collides(lanternWorld, 4.5, 1.05, 4.5), "ランタンの下部モデルにはプレイヤーが衝突する");
const lanternMask = getModelCollisionMask(lanternId);
ok(!!lanternMask && !modelCollisionCellIsSolid(lanternMask, 4, 2, 8) && modelCollisionCellIsSolid(lanternMask, 5, 2, 8), "モデルの座標を1/16ブロック単位で衝突マスクに反映する");
ok(!collides(lanternWorld, 4.0, 1.05, 4.5), "ランタンの見た目より外側に当たり判定がはみ出さない");
ok(collides(lanternWorld, 4.1, 1.05, 4.5), "ランタンの見た目に重なる位置では衝突する");
ok(!raycast(lanternWorld, 4.28, 1.2, 4.5, -1, 0, 0, 0.2), "ランタンの見た目より外側からは選択できない");
const movingBesideLantern: Body = { x: 3.5, y: 1.05, z: 4.5, vx: 5, vy: 0, vz: 0, onGround: false };
moveBody(lanternWorld, movingBesideLantern, 0.2);
ok(movingBesideLantern.x > 4.0 && movingBesideLantern.x < 4.02, `ランタンの見た目の輪郭で移動が止まる x=${movingBesideLantern.x.toFixed(3)}`);

// Non-solid plant models remain selectable even though they do not collide with players.
const birchSapling = MINECRAFT_BLOCK_TO_ID["minecraft:birch_sapling"];
const plantWorld = new World(38); plantWorld.ensureChunk(0, 0).data.fill(0);
const grassBlock = MINECRAFT_BLOCK_TO_ID["minecraft:grass_block"];
plantWorld.setBlock(8, 1, 8, grassBlock);
ok(canPlaceBlockAt((x, y, z) => plantWorld.get(x, y, z), birchSapling, 8, 2, 8, BLOCKS),
  "苗木は草ブロック上に設置できる");
plantWorld.setBlock(8, 2, 8, birchSapling);
ok(!BLOCKS[birchSapling].solid, "苗木はプレイヤーと衝突しない非固体ブロック");
const saplingHit = raycast(plantWorld, 8.5, 2.45, 6.5, 0, 0, 1, 3);
ok(!!saplingHit && saplingHit.x === 8 && saplingHit.y === 2 && saplingHit.z === 8,
  `シラカバの苗木を視認・採掘対象として選択できる ${JSON.stringify(saplingHit)}`);

// Cake placement uses the fresh bites=0 state and requires a supporting block.
const cakeItem = MINECRAFT_BLOCK_TO_ID["minecraft:cake"];
const freshCake = blockPlacementId(cakeItem, 0);
ok(String(BLOCKS[freshCake]?.state?.bites ?? "") === "0", "ケーキは未消費 bites=0 の状態で設置する");
const cakeWorld = new World(39); cakeWorld.ensureChunk(0, 0).data.fill(0);
cakeWorld.setBlock(5, 1, 5, B.STONE);
ok(canPlaceBlockAt((x, y, z) => cakeWorld.get(x, y, z), freshCake, 5, 2, 5, BLOCKS),
  "ケーキは固体ブロック上に設置できる");
ok(!canPlaceBlockAt((x, y, z) => cakeWorld.get(x, y, z), freshCake, 5, 3, 5, BLOCKS),
  "ケーキは支えのない場所に設置できない");

// Loading a neighbour must invalidate the already-meshed chunk at their shared edge.
const edgeWorld = new World(37);
const existingEdge = edgeWorld.ensureChunk(0, 0);
existingEdge.dirty = false;
let edgeInvalidated = false;
edgeWorld.onChunkDirty = (chunk) => { if (chunk === existingEdge) edgeInvalidated = true; };
edgeWorld.ensureChunk(1, 0);
ok(existingEdge.dirty && edgeInvalidated, "隣接チャンク生成時に既存チャンクの境界メッシュを再生成対象にする");

const sword = MINECRAFT_ITEM_TO_RUNTIME_ID["minecraft:diamond_sword"];
ok(sword > BLOCK_COUNT && BLOCKS[sword].itemOnly === true && blockPlacementId(sword, 0) === 0, "非ブロックアイテムはワールドに設置できない");
// Sneak edge clamp: a player on a one-block platform must not walk off its edge.
shaped.setBlock(0, 1, 0, B.STONE);
const sneaking: Body = { x: 0.5, y: 2, z: 0.5, vx: 8, vy: -0.01, vz: 0, onGround: true };
for (let i = 0; i < 12; i++) moveBody(shaped, sneaking, 0.025, true);
ok(sneaking.x < 1.36, `スニーク中は足場の端で止まる x=${sneaking.x.toFixed(3)}`);

{
  // Sprint-jump impulse must always point along Koruva's actual camera-forward vector.
  // In particular, yaw=0 looks toward -Z; a +Z impulse cancels forward running.
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4]) {
    const impulse = sprintJumpImpulse(yaw);
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const forwardProjection = impulse.vx * forwardX + impulse.vz * forwardZ;
    ok(Math.abs(forwardProjection - 4) < 1e-9,
      `sprint-jump impulse points forward at yaw=${yaw.toFixed(3)} projection=${forwardProjection.toFixed(3)}`);

    // Apply the normal ground travel update on the launch tick and ensure
    // acceleration does not reverse the player away from the look direction.
    const jumping: Body = { x: 0, y: 1, z: 0, vx: impulse.vx, vy: 8.4, vz: impulse.vz, onGround: true };
    const displacementVelocity = applyVanillaHorizontalMovement(
      jumping, forwardX, forwardZ, 0.13, 0.6, true, 0.05,
    );
    const launchProjection = displacementVelocity.vx * forwardX + displacementVelocity.vz * forwardZ;
    ok(launchProjection > 4,
      `sprint-jump launch keeps forward momentum at yaw=${yaw.toFixed(3)} speed=${launchProjection.toFixed(3)}`);
  }

  const invalidImpulse = sprintJumpImpulse(Number.NaN);
  ok(invalidImpulse.vx === 0 && invalidImpulse.vz === 0, "invalid yaw cannot inject sprint-jump velocity");
}

{
  const grounded: Body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true };
  const firstStep = applyVanillaHorizontalMovement(grounded, 1, 0, 0.1, 0.6, false, 0.05);
  ok(Math.abs(firstStep.vx - 1.96) < 1e-9, `Java 26.3 moves with pre-drag velocity vx=${firstStep.vx}`);
  ok(Math.abs(grounded.vx - 1.07016) < 1e-9, `Java 26.3 stores post-drag velocity vx=${grounded.vx}`);
  for (let tick = 0; tick < 99; tick++) applyVanillaHorizontalMovement(grounded, 1, 0, 0.1, 0.6, false, 0.05);
  const terminalPostDrag = 0.1 * 0.98 * 20 * 0.546 / (1 - 0.546);
  const terminalWalk = 0.1 * 0.98 * 20 / (1 - 0.546);
  const terminalStep = applyVanillaHorizontalMovement(grounded, 1, 0, 0.1, 0.6, false, 0.05);
  ok(Math.abs(grounded.vx - terminalPostDrag) < 1e-9, `Java 26.3 ground post-drag velocity vx=${grounded.vx}`);
  ok(Math.abs(terminalStep.vx - terminalWalk) < 1e-9, `Java 26.3 ground displacement speed vx=${terminalStep.vx}`);
  const airborne: Body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: false };
  const airStep = applyVanillaHorizontalMovement(airborne, 1, 0, 0.1, 0.6, false, 0.05);
  ok(Math.abs(airborne.vx - 0.35672) < 1e-9 && Math.abs(airStep.vx - 0.392) < 1e-9,
    `Java 26.3 air acceleration and movement velocity vx=${airStep.vx}`);
  const airborneSprint: Body = { ...airborne, vx: 0, vz: 0 };
  const sprintAirStep = applyVanillaHorizontalMovement(airborneSprint, 1, 0, 0.1, 0.6, true, 0.05);
  ok(Math.abs(airborneSprint.vx - 0.463736) < 1e-9 && Math.abs(sprintAirStep.vx - 0.5096) < 1e-9,
    `Java 26.3 sprint air acceleration vx=${sprintAirStep.vx}`);

  const eatingAir: Body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: false };
  const eatingAirStep = applyVanillaHorizontalMovement(eatingAir, 1, 0, 0.1, 0.6, true, 0.05, undefined, 0.2);
  ok(Math.abs(eatingAir.vx - airborneSprint.vx * 0.2) < 1e-9
    && Math.abs(eatingAirStep.vx - sprintAirStep.vx * 0.2) < 1e-9,
    "food use scales air input to 20%, not carried momentum");

  const carriedMomentum: Body = { x: 0, y: 0, z: 0, vx: 4, vy: 0, vz: 0, onGround: false };
  applyVanillaHorizontalMovement(carriedMomentum, 0, 0, 0.1, 0.6, false, 0.05, undefined, 0.2);
  ok(Math.abs(carriedMomentum.vx - 4 * 0.91) < 1e-9,
    "food use preserves Java air drag on existing sprint-jump momentum");

  // Render-rate changes must not change the terminal velocity or practical travel distance.
  const travelDistances: number[] = [];
  for (const hz of [20, 30, 60, 144]) {
    const body: Body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true };
    let distance = 0;
    const dt = 1 / hz;
    for (let frame = 0; frame < 3 * hz; frame++) {
      const step = applyVanillaHorizontalMovement(body, 1, 0, 0.1, 0.6, false, dt);
      distance += step.vx * dt;
    }
    travelDistances.push(distance);
    ok(Math.abs(body.vx - terminalPostDrag) < 1e-8, `frame-rate-independent terminal velocity at ${hz}Hz vx=${body.vx}`);
  }
  ok(Math.max(...travelDistances) - Math.min(...travelDistances) < 0.1,
    `frame-rate travel distance remains stable: ${travelDistances.map(v => v.toFixed(3)).join(", ")}`);

  // A full 20 TPS step moves before drag, not at the reduced stored velocity.
  const floorWorld = new World(61); floorWorld.ensureChunk(0, 0).data.fill(0);
  for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) floorWorld.setBlock(x, 0, z, B.STONE);
  const mover: Body = { x: 8.5, y: 1, z: 8.5, vx: 0, vy: 0, vz: 0, onGround: true };
  const moveStep = applyVanillaHorizontalMovement(mover, 1, 0, 0.1, 0.6, false, 0.05);
  moveBody(floorWorld, mover, 0.05, false, moveStep);
  ok(Math.abs(mover.x - (8.5 + 1.96 * 0.05)) < 1e-6,
    `moveBody uses the pre-drag displacement velocity x=${mover.x}`);
  ok(Math.abs(mover.vx - 1.07016) < 1e-9, `body retains post-drag velocity after moving vx=${mover.vx}`);
}


{
  // Render-frame rate is independent from the 20 TPS player simulation clock.
  for (const hz of [20, 30, 60, 90, 120, 144]) {
    const clock = new FixedStepClock();
    let ticks = 0;
    for (let frame = 0; frame < hz; frame++) ticks += clock.consume(1 / hz);
    ok(ticks === PLAYER_TICK_RATE, `fixed player tick rate remains 20 TPS at ${hz} FPS (ticks=${ticks})`);
    ok(clock.interpolationAlpha >= 0 && clock.interpolationAlpha < 1, `interpolation remainder is bounded at ${hz} FPS`);
  }

  const clock = new FixedStepClock();
  ok(clock.consume(PLAYER_TICK_SECONDS * 0.5) === 0, "half a player tick does not update the player");
  ok(clock.consume(PLAYER_TICK_SECONDS * 0.5) === 1, "two half ticks produce one player update");
  ok(clock.consume(1) === 5, "long render stalls are capped to five catch-up ticks");
  clock.reset();
  ok(clock.interpolationAlpha === 0 && clock.consume(PLAYER_TICK_SECONDS) === 1,
    "reset clears accumulated fractional player time");
}

{
  const normal = vanillaPlayerFovModifier(false, false);
  const sprint = vanillaPlayerFovModifier(true, false);
  const flying = vanillaPlayerFovModifier(false, true);
  const speed = vanillaPlayerFovModifier(false, false, 0);
  const slowness = vanillaPlayerFovModifier(false, false, -1, 0);
  ok(normal === 1, `normal FOV modifier is 1 (${normal})`);
  ok(Math.abs(sprint - 1.15) < 1e-9, `sprinting FOV follows vanilla movement-speed ratio (${sprint})`);
  ok(Math.abs(flying - 1.1) < 1e-9, `flying FOV modifier matches vanilla (${flying})`);
  ok(Math.abs(speed - 1.1) < 1e-9, `Speed I affects FOV modifier (${speed})`);
  ok(Math.abs(slowness - 0.925) < 1e-9, `Slowness I affects FOV modifier (${slowness})`);
}


{
  const swimUp = { vy: 0 };
  applyWaterVerticalInput(swimUp, 0, true, false, true);
  ok(swimUp.vy > 0, "水中で視点が水平でもジャンプすると上昇する");
  const swimDown = { vy: 0 };
  applyWaterVerticalInput(swimDown, 0, false, true, true);
  ok(swimDown.vy < 0, "水中でスニークすると下降する");
  const shallowSurface = { vy: 0 };
  applyWaterVerticalInput(shallowSurface, 1, false, false, false);
  ok(shallowSurface.vy === 0, "水面上に水がないとき視点だけで上昇しない");
  const surfaceJump = { vy: 0 };
  applyWaterVerticalInput(surfaceJump, 0, true, false, false);
  ok(surfaceJump.vy > 0, "水面で頭が水上に出ていてもジャンプを続けて水から上がれる");
  const surfaceLook = { vy: 0 };
  applyWaterVerticalInput(surfaceLook, 1, false, false, false);
  ok(surfaceLook.vy === 0, "水面上ではジャンプなしの視点入力だけで上昇しない");

  const sustainedSwimUp = { vy: 0 };
  for (let tick = 0; tick < 10; tick++) {
    applyWaterVerticalInput(sustainedSwimUp, 0, true, false, true);
    sustainedSwimUp.vy *= 0.8;
  }
  ok(sustainedSwimUp.vy > 5, `上向きの水泳入力で十分な上昇速度が得られる vy=${sustainedSwimUp.vy.toFixed(2)}`);

  const flightUp = { vy: 0 };
  applyFlyingVerticalInput(flightUp, true, false, 0.05);
  ok(Math.abs(flightUp.vy - 0.98) < 1e-9, "飛行中のジャンプ入力で上昇する");
  const flightDown = { vy: 0 };
  applyFlyingVerticalInput(flightDown, false, true, 0.05);
  ok(Math.abs(flightDown.vy + 0.98) < 1e-9, "飛行中のスニーク入力で降下する");
  const flightNeutral = { vy: 2 };
  applyFlyingVerticalInput(flightNeutral, false, false, 0.05);
  ok(flightNeutral.vy === 2, "飛行中に上下キーを押していなければ縦速度を変えない");

  const ordinaryWater = vanillaWaterMovementParameters(0.1, false, 0, false);
  ok(Math.abs(ordinaryWater.movementSpeedPerTick - 0.02) < 1e-9, "vanilla water input starts at 0.02 blocks/tick");
  ok(Math.abs(ordinaryWater.horizontalDrag - 0.8) < 1e-9 && ordinaryWater.verticalDrag === 0.8,
    "vanilla water drag is 0.8 on all axes");
  ok(Math.abs(ordinaryWater.gravityPerSecond - 0.1) < 1e-9, "water gravity adjustment converts 0.08/16 per tick to blocks/second");

  const sprintWater = vanillaWaterMovementParameters(0.13, true, 0, false);
  ok(Math.abs(sprintWater.horizontalDrag - 0.9) < 1e-9, "sprinting water slowdown is 0.9");
  const depthStriderIII = vanillaWaterMovementParameters(0.1, false, 1, false);
  ok(Math.abs(depthStriderIII.movementSpeedPerTick - 0.1) < 1e-9
    && Math.abs(depthStriderIII.horizontalDrag - 0.54600006) < 1e-9,
    "Depth Strider III applies full water movement efficiency");
  const dolphinsGrace = vanillaWaterMovementParameters(0.1, false, 1, true);
  ok(Math.abs(dolphinsGrace.horizontalDrag - 0.96) < 1e-9,
    "Dolphin's Grace overrides water drag to 0.96");

  const flying: Body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: false };
  const flyingMove = applyVanillaHorizontalMovement(flying, 1, 0, 0.1, 0.6, false, 0.05, 0.05);
  ok(Math.abs(flyingMove.vx - 0.98) < 1e-9 && Math.abs(flying.vx - 0.8918) < 1e-9,
    "creative flight uses the vanilla 0.05 blocks/tick air acceleration");
  const sprintFlying: Body = { ...flying, vx: 0, vz: 0 };
  const sprintFlyingMove = applyVanillaHorizontalMovement(sprintFlying, 1, 0, 0.1, 0.6, true, 0.05, 0.1);
  ok(Math.abs(sprintFlyingMove.vx - 1.96) < 1e-9 && Math.abs(sprintFlying.vx - 1.7836) < 1e-9,
    "sprinting creative flight doubles the vanilla flying speed");
}

console.log(fail ? "FAILED" : "ALL PASSED"); process.exit(fail ? 1 : 0);
