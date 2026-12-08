import type { GameMode } from "./protocol";

export const SERVER_VISIBILITY_VALUES = ["private", "friends", "account", "public"] as const;
export type ServerVisibility = typeof SERVER_VISIBILITY_VALUES[number];

export const PUBLIC_SERVERS_PER_OWNER = 1;
export const SERVER_NAME_MAX_LENGTH = 32;

export interface PublicServerSummary {
  code: string;
  name: string;
  mode: GameMode;
  players: number;
  maxPlayers: number;
  createdAt: number;
  running: boolean;
}

/** Server names may use Japanese and other Unicode text; control characters are rejected. */
export function validateServerName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.normalize("NFC").trim();
  if (!name || [...name].length > SERVER_NAME_MAX_LENGTH || /[\u0000-\u001f\u007f]/u.test(name)) return null;
  return name;
}

export function sanitizeServerName(value: unknown, fallback = "Koruva Server"): string {
  return validateServerName(value) ?? fallback;
}

export function parseServerVisibility(value: unknown): ServerVisibility | null {
  return typeof value === "string" && (SERVER_VISIBILITY_VALUES as readonly string[]).includes(value)
    ? value as ServerVisibility
    : null;
}

export function normalizeServerVisibility(value: unknown): ServerVisibility {
  return parseServerVisibility(value) ?? "private";
}

export function visibilityNeedsFutureIdentity(visibility: ServerVisibility): boolean {
  return visibility === "friends" || visibility === "account";
}

export function canJoinWithRoomCode(visibility: ServerVisibility): boolean {
  return visibility === "private" || visibility === "public";
}
