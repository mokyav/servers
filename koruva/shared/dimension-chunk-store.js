import { DIMENSION_IDS, DIMENSIONS, normalizeDimensionId } from "./dimensions.js";
import { CHUNK_SIZE, MAX_COORD } from "./constants.ts";

/** Storage prefix for persistent chunk edits; legacy Overworld keys remain unchanged. */
export function dimensionChunkStoragePrefix(dimensionId) {
  const id = normalizeDimensionId(dimensionId);
  return id === DIMENSION_IDS.OVERWORLD ? "c:" : `c:${id}:`;
}

function isInWorldBorderChunkKey(chunkKey) {
  if (!/^-?\d+,-?\d+$/.test(chunkKey)) return false;
  const [cx, cz] = chunkKey.split(",").map(Number);
  const maxChunk = Math.floor(MAX_COORD / CHUNK_SIZE);
  return Number.isSafeInteger(cx) && Number.isSafeInteger(cz)
    && Math.abs(cx) <= maxChunk && Math.abs(cz) <= maxChunk;
}

/** Parse a stored key. Legacy c:cx,cz keys are treated as Overworld records. */
export function parseDimensionChunkStorageKey(storageKey) {
  if (typeof storageKey !== "string" || !storageKey.startsWith("c:")) return null;
  const rest = storageKey.slice(2);
  if (isInWorldBorderChunkKey(rest)) return { dimensionId: DIMENSION_IDS.OVERWORLD, chunkKey: rest };
  for (const id of Object.keys(DIMENSIONS)) {
    if (id === DIMENSION_IDS.OVERWORLD) continue;
    const prefix = `${id}:`;
    if (!rest.startsWith(prefix)) continue;
    const chunkKey = rest.slice(prefix.length);
    if (isInWorldBorderChunkKey(chunkKey)) return { dimensionId: id, chunkKey };
  }
  return null;
}
