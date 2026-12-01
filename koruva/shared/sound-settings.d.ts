export type SoundCategory =
  | "music"
  | "weather"
  | "blocks"
  | "hostile"
  | "friendly"
  | "players"
  | "ambient"
  | "ui";

export type SoundCategoryVolumes = Record<SoundCategory, number>;

export const SOUND_CATEGORIES: readonly SoundCategory[];
export const DEFAULT_SOUND_CATEGORY_VOLUMES: Readonly<SoundCategoryVolumes>;
export function normalizeSoundCategoryVolumes(value: unknown): SoundCategoryVolumes;
export function inferSoundCategory(path: string): SoundCategory;
