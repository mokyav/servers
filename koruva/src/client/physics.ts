import { BLOCKS, blockHasPartialModelShape, blockOccupiesSubcell } from "../../shared/blocks";
import { getModelCollisionMask, MODEL_COLLISION_RESOLUTION, modelCollisionCellIsSolid } from "./model-collision";
import type { World } from "./world";

export const PLAYER_W = 0.6;
export const PLAYER_H = 1.8;
export const EYE_H = 1.62;
const HW = PLAYER_W / 2;
const EPS = 1e-4;

export const PLAYER_TICK_RATE = 20;
export const PLAYER_TICK_SECONDS = 1 / PLAYER_TICK_RATE;

/**
 * Fixed 20 TPS simulation clock. Rendering may run at any rate; callers consume
 * zero or more complete player ticks and interpolate the remainder.
 */
export class FixedStepClock {
  private accumulator = 0;

  consume(elapsedSeconds: number, maxSteps = 5): number {
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0 || !Number.isFinite(maxSteps) || maxSteps < 1) return 0;
    const maxBacklog = PLAYER_TICK_SECONDS * Math.max(1, Math.floor(maxSteps));
    this.accumulator = Math.min(maxBacklog, this.accumulator + Math.min(elapsedSeconds, maxBacklog));
    let steps = 0;
    while (this.accumulator + 1e-10 >= PLAYER_TICK_SECONDS && steps < maxSteps) {
      this.accumulator -= PLAYER_TICK_SECONDS;
      steps++;
    }
    if (Math.abs(this.accumulator) < 1e-10) this.accumulator = 0;
    return steps;
  }

  get interpolationAlpha(): number {
    return Math.max(0, Math.min(1, this.accumulator / PLAYER_TICK_SECONDS));
  }

  reset(): void {
    this.accumulator = 0;
  }
}

/** Java 26.3 AbstractClientPlayer#getFieldOfViewModifier movement multiplier. */
export function vanillaPlayerFovModifier(
  sprinting: boolean,
  flying: boolean,
  speedAmplifier = -1,
  slownessAmplifier = -1,
): number {
  let modifier = 1;
  if (sprinting) modifier *= 1.3;
  if (speedAmplifier >= 0) modifier *= 1 + 0.2 * (speedAmplifier + 1);
  if (slownessAmplifier >= 0) modifier *= Math.max(0.05, 1 - 0.15 * (slownessAmplifier + 1));
  const fov = (flying ? 1.1 : 1) * (modifier + 1) / 2;
  return Math.max(0.1, Math.min(1.5, fov));
}

export interface Body {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  onGround: boolean;
}

export interface HorizontalMoveVelocity {
  /** Velocity used for this frame's displacement, before the vanilla drag step. */
  vx: number;
  vz: number;
}

/**
 * Apply the vertical input used while the player's head is submerged.
 * Jump and sneak explicitly override the view direction so the player can
 * swim up/down without having to pitch the camera.
 */
export function applyWaterVerticalInput(
  body: Pick<Body, "vy">,
  lookY: number,
  jump: boolean,
  sneak: boolean,
  fluidAbove: boolean,
): void {
  const look = Number.isFinite(lookY) ? Math.max(-1, Math.min(1, lookY)) : 0;
  const verticalInput = jump ? 1 : sneak ? -1 : look;
  // Upward swimming input must not lift the player through the water surface.
  // Jump controls vertical swimming only while water still covers the player.
  if (verticalInput > 0 && !fluidAbove) return;
  const acceleration = verticalInput < -0.2 ? 0.085 : 0.06;
  body.vy += (verticalInput * 20 - body.vy) * acceleration;
}

export interface VanillaWaterMovementParameters {
  /** Relative-input speed in vanilla blocks/tick. */
  movementSpeedPerTick: number;
  /** Post-move horizontal fluid drag. */
  horizontalDrag: number;
  /** Post-move vertical fluid drag. */
  verticalDrag: number;
  /** Default-fluid gravity adjustment, converted to blocks/second. */
  gravityPerSecond: number;
}

/** Reproduce LivingEntity#travelInWater's Depth Strider and Dolphin's Grace coefficients. */
export function vanillaWaterMovementParameters(
  movementSpeedAttribute: number,
  sprinting: boolean,
  waterEfficiency: number,
  dolphinsGrace: boolean,
): VanillaWaterMovementParameters {
  const speed = Number.isFinite(movementSpeedAttribute) ? Math.max(0, movementSpeedAttribute) : 0.1;
  const efficiency = Number.isFinite(waterEfficiency) ? Math.max(0, Math.min(1, waterEfficiency)) : 0;
  const initialDrag = sprinting ? 0.9 : 0.8;
  return {
    movementSpeedPerTick: 0.02 + (speed - 0.02) * efficiency,
    horizontalDrag: dolphinsGrace ? 0.96 : initialDrag + (0.54600006 - initialDrag) * efficiency,
    verticalDrag: 0.8,
    gravityPerSecond: (0.08 / 16) * 20,
  };
}

/**
 * Convert Java's 0.2 blocks/tick sprint-jump impulse to Koruva's camera axes.
 * Koruva's camera looks along (-sin(yaw), -cos(yaw)); the vanilla client uses
 * the opposite Z convention, so the Z component must be negated here.
 */
export function sprintJumpImpulse(yaw: number): HorizontalMoveVelocity {
  if (!Number.isFinite(yaw)) return { vx: 0, vz: 0 };
  const impulse = 0.2 * 20; // blocks/tick -> blocks/second
  return {
    vx: -Math.sin(yaw) * impulse,
    vz: -Math.cos(yaw) * impulse,
  };
}

/** Apply the vanilla ground-jump transition before Player#travel chooses air friction. */
export function applyVanillaJump(body: Body, jumpVelocity: number, yaw: number, sprinting: boolean): void {
  if (!Number.isFinite(jumpVelocity) || jumpVelocity < 0) return;
  body.vy = Math.max(body.vy, jumpVelocity);
  // JumpFromGround clears onGround before horizontal travel. Leaving it true
  // incorrectly applies ground friction (block friction * 0.91) on the launch tick.
  body.onGround = false;
  if (sprinting) {
    const impulse = sprintJumpImpulse(yaw);
    body.vx += impulse.vx;
    body.vz += impulse.vz;
  }
}

/**
 * Reproduce Java 26.3's horizontal travel order.
 *
 * The Body keeps the post-friction velocity for the next update, but the
 * current displacement uses the pre-friction velocity. Mixing those two
 * values was the source of the slowdown introduced with friction.
 *
 * Body velocities and returned movement velocities are blocks/second; the
 * vanilla acceleration and drag coefficients are converted from blocks/tick.
 */
export function applyVanillaHorizontalMovement(
  body: Body,
  inputX: number,
  inputZ: number,
  movementSpeed: number,
  blockFriction: number,
  _sprinting: boolean,
  dt: number,
  airSpeedPerTick?: number,
): HorizontalMoveVelocity {
  if (![inputX, inputZ, movementSpeed, blockFriction, dt].every(Number.isFinite) || dt <= 0) {
    return { vx: body.vx, vz: body.vz };
  }
  const inputLength = Math.hypot(inputX, inputZ);
  if (inputLength < 1e-8) { inputX = 0; inputZ = 0; }
  else if (inputLength > 1) { inputX /= inputLength; inputZ /= inputLength; }

  const ticks = dt * 20;
  const groundFriction = body.onGround ? Math.max(0, Math.min(1, blockFriction)) : 1;
  const accelerationPerTick = body.onGround
    ? Math.max(0, movementSpeed) * (groundFriction > 0.6 ? 0.216 / (groundFriction ** 3) : 1)
    : Math.max(0, Number.isFinite(airSpeedPerTick) ? airSpeedPerTick! : movementSpeed * 0.2);

  // LocalPlayer#modifyInput scales the normalized input by 0.98.
  const inputScale = 0.98;
  const dragPerTick = groundFriction * 0.91;
  const drag = Math.pow(dragPerTick, ticks);
  const terminalPostDragSpeed = dragPerTick > 0 && dragPerTick < 1
    ? accelerationPerTick * inputScale * 20 * dragPerTick / (1 - dragPerTick)
    : 0;

  const previousVx = body.vx;
  const previousVz = body.vz;
  body.vx = previousVx * drag + inputX * terminalPostDragSpeed * (1 - drag);
  body.vz = previousVz * drag + inputZ * terminalPostDragSpeed * (1 - drag);

  // Return the average displacement velocity for this frame. This integrates
  // the continuous interpolation of the exact 20 TPS recurrence, so splitting
  // one tick into 30/60/144 Hz frames produces the same total displacement.
  if (ticks <= 0 || dragPerTick <= 1e-8) {
    return { vx: previousVx + inputX * accelerationPerTick * 20 * inputScale,
      vz: previousVz + inputZ * accelerationPerTick * 20 * inputScale };
  }
  const decayRate = -Math.log(dragPerTick);
  const scale = decayRate / (1 - dragPerTick);
  const averageVelocity = (previous: number, input: number) => {
    const terminalPostDrag = input * terminalPostDragSpeed;
    const terminalMoveSpeed = terminalPostDrag + input * accelerationPerTick * 20 * inputScale;
    const terminalCorrection = (previous - terminalPostDrag) * scale *
      (-Math.expm1(-decayRate * ticks)) / (decayRate * ticks);
    return terminalMoveSpeed + terminalCorrection;
  };
  return { vx: averageVelocity(previousVx, inputX), vz: averageVelocity(previousVz, inputZ) };
}

export function collides(world: World, x: number, y: number, z: number): boolean {
  const x0 = Math.floor(x - HW), x1 = Math.floor(x + HW);
  const y0 = Math.floor(y), y1 = Math.floor(y + PLAYER_H);
  const z0 = Math.floor(z - HW), z1 = Math.floor(z + HW);
  for (let by = y0; by <= y1; by++) for (let bz = z0; bz <= z1; bz++) for (let bx = x0; bx <= x1; bx++) {
    const id = world.get(bx, by, bz);
    if (id === -1) return true;
    if (id <= 0 || !BLOCKS[id]?.solid) continue;

    const modelMask = getModelCollisionMask(id);
    if (modelMask) {
      if (modelMask.empty) continue;
      if (BLOCKS[id].shape === "cube" && modelMask.full) {
        if (x + HW > bx && x - HW < bx + 1 && y + PLAYER_H > by && y < by + 1 && z + HW > bz && z - HW < bz + 1) return true;
        continue;
      }

      // Model-based blocks use the renderer's exact element transforms at 1/16-block resolution.
      const resolution = MODEL_COLLISION_RESOLUTION;
      const qx0 = Math.max(0, Math.floor((x - HW - bx) * resolution));
      const qx1 = Math.min(resolution - 1, Math.floor((x + HW - bx - EPS) * resolution));
      const qy0 = Math.max(0, Math.floor((y - by) * resolution));
      const qy1 = Math.min(resolution - 1, Math.floor((y + PLAYER_H - by - EPS) * resolution));
      const qz0 = Math.max(0, Math.floor((z - HW - bz) * resolution));
      const qz1 = Math.min(resolution - 1, Math.floor((z + HW - bz - EPS) * resolution));
      for (let qy = qy0; qy <= qy1; qy++) for (let qz = qz0; qz <= qz1; qz++) for (let qx = qx0; qx <= qx1; qx++) {
        if (!modelCollisionCellIsSolid(modelMask, qx, qy, qz)) continue;
        const cell = 1 / resolution;
        const sx = bx + qx * cell, sy = by + qy * cell, sz = bz + qz * cell;
        if (x + HW > sx && x - HW < sx + cell && y + PLAYER_H > sy && y < sy + cell && z + HW > sz && z - HW < sz + cell) return true;
      }
      continue;
    }

    if (BLOCKS[id].shape === "cube" && !blockHasPartialModelShape(id)) {
      if (x + HW > bx && x - HW < bx + 1 && y + PLAYER_H > by && y < by + 1 && z + HW > bz && z - HW < bz + 1) return true;
      continue;
    }
    for (let qy = 0; qy < 4; qy++) for (let qz = 0; qz < 4; qz++) for (let qx = 0; qx < 4; qx++) {
      if (!blockOccupiesSubcell(id, qx, qy, qz)) continue;
      const cell = 0.25;
      const sx = bx + qx * cell, sy = by + qy * cell, sz = bz + qz * cell;
      if (x + HW > sx && x - HW < sx + cell && y + PLAYER_H > sy && y < sy + cell && z + HW > sz && z - HW < sz + cell) return true;
    }
  }
  return false;
}

/** 軸ごとに分割して移動。ブロックにめり込んだら押し戻す。 */
export function moveBody(
  world: World,
  b: Body,
  dt: number,
  sneak = false,
  horizontalVelocity?: HorizontalMoveVelocity,
) {
  let moveVx = horizontalVelocity?.vx ?? b.vx;
  let moveVz = horizontalVelocity?.vz ?? b.vz;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(moveVx), Math.abs(b.vy), Math.abs(moveVz)) * dt / 0.3));
  const sdt = dt / steps;
  for (let s = 0; s < steps; s++) {
    // スニーク中は足元に床がない方向への水平移動を抑制する。
    const wasOnGround = b.onGround;
    const dx = moveVx * sdt;
    const dz = moveVz * sdt;
    moveAxis(world, b, 0, sneak && b.onGround && b.vy <= 0 ? edgeClamp(world, b, 0, dx) : dx);
    if (b.vx === 0) moveVx = 0; // 衝突した軸はこのフレームの残り移動も止める。
    moveAxis(world, b, 2, sneak && b.onGround && b.vy <= 0 ? edgeClamp(world, b, 2, dz) : dz);
    if (b.vz === 0) moveVz = 0;
    b.onGround = false;
    moveAxis(world, b, 1, b.vy * sdt);
    // 垂直速度が0のときは moveAxis が早期 return するため、支持面上の接地状態を維持する。
    if (!b.onGround && wasOnGround && b.vy === 0 && hasSupport(world, b.x, b.y, b.z)) b.onGround = true;
  }
}

/** プレイヤーの足元に、実際に接している支持面があるか調べる。 */
function hasSupport(world: World, x: number, y: number, z: number): boolean {
  return collides(world, x, y - EPS * 2, z);
}

/** 支持面が残る範囲にスニーク中の水平移動量を制限する。 */
function edgeClamp(world: World, b: Body, axis: 0 | 2, d: number): number {
  let nd = d;
  // 移動ステップは最大0.3ブロックなので反復回数は小さく、端での振動も起こりにくい。
  while (nd !== 0 && !hasSupport(world, axis === 0 ? b.x + nd : b.x, b.y, axis === 2 ? b.z + nd : b.z)) {
    nd = Math.abs(nd) <= 0.05 ? 0 : nd - Math.sign(nd) * 0.05;
  }
  return nd;
}

function moveAxis(world: World, b: Body, axis: 0 | 1 | 2, d: number) {
  if (d === 0) return;
  const start = axis === 0 ? b.x : axis === 1 ? b.y : b.z;
  const target = start + d;
  const setAxisPosition = (value: number) => {
    if (axis === 0) b.x = value;
    else if (axis === 1) b.y = value;
    else b.z = value;
  };

  setAxisPosition(target);
  if (!collides(world, b.x, b.y, b.z)) return;

  // 接地中は半ブロックだけ乗り越え、階段・ハーフブロックを歩いて上れるようにする。
  if (axis !== 1 && b.onGround) {
    const originalY = b.y;
    b.y += 0.5;
    if (!collides(world, b.x, b.y, b.z)) return;
    b.y = originalY;
  }

  // 部分ブロックでもブロック全体の面へ押し戻さず、実際の形状境界を二分探索する。
  setAxisPosition(start);
  let safeStart = start;
  if (collides(world, b.x, b.y, b.z)) {
    // 通常は直前位置が安全。ワールド読込直後などで埋まっていた場合だけ、移動と逆方向へ抜ける。
    const direction = Math.sign(d);
    let foundSafeStart = false;
    for (let i = 1; i <= 20; i++) {
      const candidate = start - direction * i * 0.05;
      setAxisPosition(candidate);
      if (!collides(world, b.x, b.y, b.z)) {
        safeStart = candidate;
        foundSafeStart = true;
        break;
      }
    }
    if (!foundSafeStart) {
      setAxisPosition(start);
      if (axis === 0) b.vx = 0;
      else if (axis === 1) { b.vy = 0; if (d < 0) b.onGround = true; }
      else b.vz = 0;
      return;
    }
  }

  let safe = 0;
  let blocked = target - safeStart;
  for (let i = 0; i < 12; i++) {
    const middle = (safe + blocked) / 2;
    setAxisPosition(safeStart + middle);
    if (collides(world, b.x, b.y, b.z)) blocked = middle;
    else safe = middle;
  }
  setAxisPosition(safeStart + safe - Math.sign(d) * EPS);

  if (axis === 0) b.vx = 0;
  else if (axis === 1) {
    b.vy = 0;
    if (d < 0) b.onGround = true;
  } else b.vz = 0;
}

export function inLiquid(world: World, x: number, y: number, z: number): boolean {
  const id = world.get(Math.floor(x), Math.floor(y), Math.floor(z));
  return id > 0 && BLOCKS[id].render === "liquid";
}

export interface RayHit {
  x: number; y: number; z: number;
  nx: number; ny: number; nz: number;
}

/**
 * Shape-aware raycast. Model-backed blocks use the same 1/16-block model-element
 * mask as collision; legacy shapes use the shared 4x4x4 mask. Liquids are untargetable.
 */
export function raycast(
  world: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number,
): RayHit | null {
  const len = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(len) || len < 1e-8 || !Number.isFinite(maxDist) || maxDist <= 0) return null;
  dx /= len; dy /= len; dz /= len;
  const step = 1 / 32;
  let previousX = Math.floor(ox), previousY = Math.floor(oy), previousZ = Math.floor(oz);
  let lastEmptyX = previousX, lastEmptyY = previousY, lastEmptyZ = previousZ;
  const steps = Math.ceil(maxDist / step);
  for (let i = 0; i <= steps; i++) {
    const distance = Math.min(maxDist, i * step);
    const px = ox + dx * distance, py = oy + dy * distance, pz = oz + dz * distance;
    const x = Math.floor(px), y = Math.floor(py), z = Math.floor(pz);
    if (x !== previousX || y !== previousY || z !== previousZ) {
      lastEmptyX = previousX; lastEmptyY = previousY; lastEmptyZ = previousZ;
      previousX = x; previousY = y; previousZ = z;
    }
    const id = world.get(x, y, z);
    if (id === -1) return null;
    const def = BLOCKS[id];
    if (id <= 0 || !def || def.render === "liquid" || (!def.solid && (!def.placeable || def.itemOnly))) continue;
    const modelMask = getModelCollisionMask(id);
    // Some vanilla cutout models (saplings/flowers) are zero-thickness crossed
    // planes. Their volume mask is intentionally empty, so use the plant fallback
    // below for targeting rather than treating the model as unselectable.
    if (modelMask && !modelMask.empty) {
      const resolution = MODEL_COLLISION_RESOLUTION;
      const qx = Math.max(0, Math.min(resolution - 1, Math.floor((px - x) * resolution)));
      const qy = Math.max(0, Math.min(resolution - 1, Math.floor((py - y) * resolution)));
      const qz = Math.max(0, Math.min(resolution - 1, Math.floor((pz - z) * resolution)));
      if (!modelCollisionCellIsSolid(modelMask, qx, qy, qz)) continue;
    } else {
      const qx = Math.max(0, Math.min(3, Math.floor((px - x) * 4)));
      const qy = Math.max(0, Math.min(3, Math.floor((py - y) * 4)));
      const qz = Math.max(0, Math.min(3, Math.floor((pz - z) * 4)));
      if (def.solid) {
        if (!blockOccupiesSubcell(id, qx, qy, qz)) continue;
      } else if ((qx !== 1 && qx !== 2) || (qz !== 1 && qz !== 2)) {
        // Fallback for placeable cutout blocks whose model data is unavailable:
        // keep a narrow central selection column instead of making the whole voxel solid.
        continue;
      }
    }
    let nx = 0, ny = 0, nz = 0;
    if (lastEmptyX !== x) nx = -Math.sign(dx);
    else if (lastEmptyY !== y) ny = -Math.sign(dy);
    else if (lastEmptyZ !== z) nz = -Math.sign(dz);
    else {
      // Partial shape entered inside its parent voxel; use the dominant ray axis.
      const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
      if (ax >= ay && ax >= az) nx = -Math.sign(dx);
      else if (ay >= az) ny = -Math.sign(dy);
      else nz = -Math.sign(dz);
    }
    return { x, y, z, nx, ny, nz };
  }
  return null;
}
