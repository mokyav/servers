export const MAX_AIR_SUPPLY = 300;

/** Advance breathing air using Minecraft-style ticks (one tick per 1/20 second). */
export function stepAirSupply(current, submerged, waterBreathing = false, ticks = 1) {
  const air = Number.isFinite(current) ? Math.max(0, Math.min(MAX_AIR_SUPPLY, Math.floor(current))) : MAX_AIR_SUPPLY;
  const elapsed = Number.isFinite(ticks) ? Math.max(0, Math.min(200, Math.floor(ticks))) : 0;
  if (elapsed === 0 || (submerged && waterBreathing)) return air;
  return submerged
    ? Math.max(0, air - elapsed)
    : Math.min(MAX_AIR_SUPPLY, air + elapsed * 4);
}

/** Damage is measured in health points (one point = half a heart). */
export function fallDamageFromDistance(distance, surfaceKey = "", sneaking = false, slowFalling = false) {
  if (slowFalling || !Number.isFinite(distance) || distance <= 3) return 0;
  const key = String(surfaceKey).replace(/^minecraft:/, "");
  const raw = Math.ceil(distance - 3);
  if (key === "slime_block" && !sneaking) return 0;
  if (key === "hay_block") return Math.ceil(raw * 0.2);
  if (key.endsWith("_bed")) return Math.ceil(raw * 0.5);
  return raw;
}
