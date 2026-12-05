import { BLOCKS, BLOCK_COUNT } from "./blocks";
import {
  MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID,
  MINECRAFT_BLOCK_TO_RUNTIME_ID,
  minecraftBlockVariantId,
} from "./minecraft-block-runtime.js";

export type BlockStateScalar = string | number | boolean;
export interface ParsedBlockState {
  id: number;
  key: string;
  token: string;
  state: Readonly<Record<string, BlockStateScalar>>;
}
export type BlockStateParseResult =
  | { ok: true; value: ParsedBlockState }
  | { ok: false; error: string };

type RuntimeStateMeta = {
  token: string;
  kind: string;
  state: Record<string, BlockStateScalar>;
};

const propertiesByToken = new Map<string, Map<string, Set<string>>>();
for (const raw of Object.values(MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID) as RuntimeStateMeta[]) {
  if (!raw || typeof raw.token !== "string" || !raw.state || typeof raw.state !== "object") continue;
  let byProperty = propertiesByToken.get(raw.token);
  if (!byProperty) propertiesByToken.set(raw.token, (byProperty = new Map()));
  for (const [property, value] of Object.entries(raw.state)) {
    let values = byProperty.get(property);
    if (!values) byProperty.set(property, (values = new Set()));
    values.add(String(value));
  }
}

const FENCE_DIRECTIONS = ["north", "east", "south", "west"] as const;
const DIRECTION_BITS: Readonly<Record<(typeof FENCE_DIRECTIONS)[number], number>> = {
  north: 1, east: 2, south: 4, west: 8,
};
const IDENTIFIER_RE = /^(?:[a-z0-9_.-]+:)?[a-z0-9_./-]+$/i;
const NUMBER_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

function isDirectionalFence(token: string): boolean {
  return token.endsWith("_fence") || token.endsWith("_pane") || token === "iron_bars";
}
function asStateValue(value: string, allowed: Set<string>): BlockStateScalar {
  return allowed.has("true") && allowed.has("false") && (value === "true" || value === "false")
    ? value === "true" : value;
}

/** Vanilla syntax: oak_stairs[facing=east,half=top]. Invalid input never falls back silently. */
export function parseBlockStateSpec(input: string): BlockStateParseResult {
  if (typeof input !== "string" || input.length > 512) return { ok: false, error: "ブロック指定が空か長すぎます" };
  const match = /^\s*([^\[\]\s]+)(?:\[([^\]]*)\])?\s*$/.exec(input);
  if (!match || !IDENTIFIER_RE.test(match[1])) {
    return { ok: false, error: "ブロック指定の形式が正しくありません（例: oak_stairs[facing=east]）" };
  }
  const rawKey = match[1].toLowerCase();
  const key = rawKey.includes(":") ? rawKey : `minecraft:${rawKey}`;
  const baseId = MINECRAFT_BLOCK_TO_RUNTIME_ID[key];
  if (!Number.isInteger(baseId) || baseId < 0 || baseId > BLOCK_COUNT || !BLOCKS[baseId]) {
    return { ok: false, error: `ブロックが見つかりません: ${rawKey}` };
  }
  const token = key.slice("minecraft:".length);
  const requested: Record<string, BlockStateScalar> = Object.create(null);
  if (match[2] !== undefined) {
    if (!match[2].trim()) return { ok: false, error: "角括弧内にブロック状態を指定してください" };
    for (const part of match[2].split(",")) {
      const pair = /^\s*([a-z0-9_]+)\s*=\s*([a-z0-9_./-]+)\s*$/i.exec(part);
      if (!pair) return { ok: false, error: `ブロック状態の書式が正しくありません: ${part}` };
      const property = pair[1].toLowerCase(), value = pair[2].toLowerCase();
      if (property === "connections") return { ok: false, error: "connections は内部表現です。north/east/south/west を指定してください" };
      if (Object.prototype.hasOwnProperty.call(requested, property)) return { ok: false, error: `ブロック状態が重複しています: ${property}` };
      if (isDirectionalFence(token) && (FENCE_DIRECTIONS as readonly string[]).includes(property)) {
        if (value !== "true" && value !== "false") return { ok: false, error: `${property} は true または false を指定してください` };
        requested[property] = value === "true";
        continue;
      }
      const allowed = propertiesByToken.get(token)?.get(property);
      if (!allowed) return { ok: false, error: `${rawKey} に状態プロパティ ${property} はありません` };
      if (!allowed.has(value)) return { ok: false, error: `${property} の値 ${value} は無効です（有効値: ${[...allowed].sort().join(", ")}）` };
      requested[property] = asStateValue(value, allowed);
    }
  }

  // Generic multipart states have no exported vanilla default-state table in the client assets.
  // Require every property for these blocks rather than guessing omitted values.
  const baseMeta = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[baseId] as RuntimeStateMeta | undefined;
  const genericProperties = baseMeta?.kind === "cube" ? propertiesByToken.get(token) : undefined;
  if (match[2] !== undefined && genericProperties?.size) {
    const missing = [...genericProperties.keys()].filter((property) => !Object.prototype.hasOwnProperty.call(requested, property));
    if (missing.length) {
      return { ok: false, error: `このブロックは状態をすべて指定してください（不足: ${missing.join(", ")}）` };
    }
  }

  const patch: Record<string, BlockStateScalar> = { ...requested };
  if (isDirectionalFence(token) && FENCE_DIRECTIONS.some((direction) => Object.prototype.hasOwnProperty.call(requested, direction))) {
    let mask = 0;
    for (const direction of FENCE_DIRECTIONS) if (requested[direction] === true) mask |= DIRECTION_BITS[direction];
    for (const direction of FENCE_DIRECTIONS) delete patch[direction];
    patch.connections = mask;
  }

  let id = baseId;
  if (Object.keys(patch).length) {
    const resolved = minecraftBlockVariantId(token, patch);
    if (!Number.isInteger(resolved) || resolved! < 0 || resolved! > BLOCK_COUNT || !BLOCKS[resolved!]) {
      return { ok: false, error: "指定したブロック状態を内部IDに変換できません" };
    }
    id = resolved!;
    const actual = MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[id] as RuntimeStateMeta | undefined;
    const actualState = actual?.state ?? {};
    for (const [property, value] of Object.entries(patch)) {
      if (String(actualState[property]) !== String(value)) {
        return { ok: false, error: `指定した状態の組み合わせは未対応です: ${property}=${String(value)}` };
      }
    }
  }
  return {
    ok: true,
    value: {
      id, key, token,
      state: (MINECRAFT_BLOCK_STATE_BY_RUNTIME_ID[id] as RuntimeStateMeta | undefined)?.state ?? {},
    },
  };
}

/** Absolute or relative (~ / ~offset) Minecraft block coordinate, rounded down. */
export function parseBlockCoordinate(input: string, origin: number): number | null {
  if (typeof input !== "string" || !Number.isFinite(origin)) return null;
  const value = input.trim();
  if (value.startsWith("~")) {
    const offset = value.slice(1);
    if (!offset) return Math.floor(origin);
    if (!NUMBER_RE.test(offset)) return null;
    const result = Math.floor(origin + Number(offset));
    return Number.isSafeInteger(result) ? result : null;
  }
  if (!NUMBER_RE.test(value)) return null;
  const result = Math.floor(Number(value));
  return Number.isSafeInteger(result) ? result : null;
}
