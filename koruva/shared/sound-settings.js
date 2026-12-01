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

/** Choose a channel for regular one-shot sounds. Creature sounds override this in SoundEngine.mob(). */
export function inferSoundCategory(path) {
  let normalized = String(path ?? "").toLowerCase();
  while (normalized.startsWith("/")) normalized = normalized.slice(1);
  if (normalized.endsWith(".ogg")) normalized = normalized.slice(0, -4);

  if (normalized.startsWith("music/")) return "music";
  if (normalized.startsWith("weather/")) return "weather";
  if (normalized.startsWith("block/") || normalized.startsWith("dig/") || normalized.startsWith("step/")) return "blocks";
  if (normalized.startsWith("ui/")) return "ui";

  const slash = normalized.lastIndexOf("/");
  const directory = slash >= 0 ? normalized.slice(0, slash) : "";
  const filename = slash >= 0 ? normalized.slice(slash + 1) : normalized;
  if (directory === "random" && (
    filename === "click" || filename.startsWith("click") ||
    filename === "pop" || filename.startsWith("pop")
  )) return "ui";

  if (normalized.startsWith("entity/player/") || normalized.startsWith("damage/") ||
      normalized.startsWith("item/") || normalized.startsWith("random/classic_hurt") ||
      (directory === "random" && (
        filename.startsWith("eat") || filename.startsWith("burp") ||
        filename.startsWith("levelup") || filename.startsWith("orb")
      ))) return "players";

  if (normalized.startsWith("random/wood_click")) return "blocks";
  return "ambient";
}
