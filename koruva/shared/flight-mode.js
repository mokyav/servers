/** Flight controls for Minecraft game modes. */
export function canToggleFlight(mode) {
  return mode === "creative";
}

export function isSpectatorFlightLocked(mode) {
  return mode === "spectator";
}

/** True when a stale creative/spectator-style flight flag must be cleared. */
export function shouldResetFlightForMode(mode, isFlying) {
  return mode !== "creative" && mode !== "spectator" && isFlying === true;
}
