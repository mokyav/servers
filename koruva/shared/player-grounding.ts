import { blockOccupiesSubcell } from "./blocks";

const FOOT_SAMPLE_EPSILON = 2e-4;

/**
 * Server-side grounding check that samples just below the same epsilon-raised
 * player feet position used by the client collision solver.
 */
export function isPlayerGroundedAt(
  position: readonly [number, number, number],
  getBlock: (x: number, y: number, z: number) => number,
): boolean {
  if (!position.every(Number.isFinite)) return false;

  const sampleY = position[1] - FOOT_SAMPLE_EPSILON;
  const supportY = Math.floor(sampleY);
  const localY = sampleY - supportY;
  if (localY < 0 || localY >= 1) return false;
  const qy = Math.max(0, Math.min(3, Math.floor(localY * 4)));

  for (const ox of [-0.24, 0, 0.24]) {
    for (const oz of [-0.24, 0, 0.24]) {
      const sampleX = position[0] + ox;
      const sampleZ = position[2] + oz;
      const bx = Math.floor(sampleX);
      const bz = Math.floor(sampleZ);
      const qx = Math.max(0, Math.min(3, Math.floor((sampleX - bx) * 4)));
      const qz = Math.max(0, Math.min(3, Math.floor((sampleZ - bz) * 4)));
      if (blockOccupiesSubcell(getBlock(bx, supportY, bz), qx, qy, qz)) return true;
    }
  }
  return false;
}
