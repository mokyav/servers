/** Minecraft-style selected-stack drop quantities. */
export function getDropCount(stackAmount, wholeStack = false) {
  if (!Number.isSafeInteger(stackAmount) || stackAmount <= 0) return 0;
  const available = Math.min(64, stackAmount);
  return wholeStack ? available : 1;
}
export function clampDropCount(requested, available) {
  if (!Number.isSafeInteger(requested) || !Number.isSafeInteger(available) || requested <= 0 || available <= 0) return 0;
  return Math.min(64, requested, available);
}

/** Number of visible item models for a dropped stack in Minecraft Java 26.3. */
export function getRenderedDropAmount(stackAmount) {
  if (!Number.isSafeInteger(stackAmount) || stackAmount <= 0) return 0;
  const amount = Math.min(64, stackAmount);
  if (amount <= 1) return 1;
  if (amount <= 16) return 2;
  if (amount <= 32) return 3;
  if (amount <= 48) return 4;
  return 5;
}
