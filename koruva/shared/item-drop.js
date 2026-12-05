/** Number of item models Java 26.3 draws for one dropped stack. */
export function getItemRenderCopies(stackAmount) {
  if (!Number.isSafeInteger(stackAmount) || stackAmount <= 1) return 1;
  if (stackAmount > 48) return 5;
  if (stackAmount > 32) return 4;
  if (stackAmount > 16) return 3;
  return 2;
}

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
