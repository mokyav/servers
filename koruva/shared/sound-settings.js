export const SOUND_CATEGORIES = Object.freeze([
  "music",
  "weather",
  "blocks",
  "hostile",
  "friendly",
  "players",
  "ambient",
  "ui",
]);

export const DEFAULT_SOUND_CATEGORY_VOLUMES = Object.freeze({
  music: 1,
  weather: 1,
  blocks: 1,
  hostile: 1,
  friendly: 1,
  players: 1,
  ambient: 1,
  ui: 1,
});

/** Clamp and validate all saved sound-channel percentages (stored as 0..1). */
export function normalizeSoundCategoryVolumes(value) {
  const normalized = { ...DEFAULT_SOUND_CATEGORY_VOLUMES };
  if (!value || typeof value !== "object" || Array.isArray(value)) return normalized;
  for (const category of SOUND_CATEGORIES) {
    const candidate = value[category];
    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      normalized[category] = Math.max(0, Math.min(1, candidate));
    }
  }
  return normalized;
}

/** Choose the channel for a regular one-shot sound path. Creature sounds override this in SoundEngine.mob(). */
export function inferSoundCategory(path) {
  const normalized = String(path ?? "").replace(/^\\/+/, "").replace(/\\.ogg$/i, "").toLowerCase();
  if (normalized.startsWith("music/")) return "music";
  if (normalized.startsWith("weather/")) return "weather";
  if (normalized.startsWith("block/") || normalized.startsWith("dig/") || normalized.startsWith("step/")) return "blocks";
  if (normalized.startsWith("ui/") || /^random\\/(?:click|pop)(?:\\d|$)/.test(normalized)) return "ui";
  if (normalized.startsWith("entity/player/") || normalized.startsWith("damage/") ||
      normalized.startsWith("item/") || /^random\\/(?:eat|burp|levelup|orb)(?:\\d|$)/.test(normalized)) return "players";
  if (normalized.startsWith("ambient/")) return "ambient";
  return "ambient";
}
