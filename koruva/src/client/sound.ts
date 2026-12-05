import { DEFAULT_SOUND_CATEGORY_VOLUMES, inferSoundCategory, normalizeSoundCategoryVolumes, SOUND_CATEGORIES } from "../../shared/sound-settings.js";
import type { SoundCategory, SoundCategoryVolumes } from "../../shared/sound-settings.js";
import { selectSoundPreloadPaths } from "../../shared/sound-preload.js";
const BASE = "/assets/sounds/";
const VOLUME_KEY = "koruva.volume";
const MAX_VOICES = 24;
const MAX_BUFFER_CACHE = 96;
const MAX_PRELOAD_BUFFERS = 80;
const PRELOAD_BATCH_SIZE = 4;
const MAX_PLAY_KEYS = 512;
const SOUND_SETTINGS_KEY = "koruva.sound-categories";

export type Vec = [number, number, number];
export interface PlayOpts {
  volume?: number;
  category?: SoundCategory;
  pitch?: number;
  at?: Vec;
  range?: number;
  key?: string;
  minGap?: number;
}
export type BlockSoundKind = "break" | "place" | "hit" | "step";
type Material = "stone" | "wood" | "grass" | "gravel" | "sand" | "snow" | "cloth" | "coral" | "wet_grass" | "glass" | "metal" | "ladder";

export function blockMaterial(blockKey: string): Material {
  const key = String(blockKey ?? "").replace(/^minecraft:/, "").toLowerCase();
  const has = (...words: string[]) => words.some(word => key.includes(word));
  if (key.endsWith("_ore") || has("sandstone", "nether_brick", "stone_brick", "mud_brick", "terracotta")) return "stone";
  if (has("glass", "ice") && !has("glazed")) return "glass";
  if (key === "ladder" || has("scaffolding")) return "ladder";
  if (has("coral")) return "coral";
  if (has("wool", "carpet", "_bed", "banner", "cactus")) return "cloth";
  if (has("snow")) return "snow";
  if (has("sand", "concrete_powder")) return "sand";
  if (has("mud", "mangrove_roots")) return "wet_grass";
  if (has("gravel", "dirt", "clay", "farmland", "soul_soil")) return "gravel";
  if (has("grass", "leaves", "fern", "vine", "moss", "sapling", "flower", "tulip", "dandelion", "poppy",
    "orchid", "allium", "bluet", "cornflower", "lily", "bush", "azalea", "sprouts", "crop", "wheat",
    "carrots", "potatoes", "beetroots", "melon", "pumpkin", "sugar_cane", "kelp", "seagrass",
    "hay_block", "mycelium", "podzol", "peony", "lilac")) return "grass";
  if (has("iron", "gold_block", "copper", "netherite", "chain", "anvil", "bell", "lantern", "rail", "hopper", "cauldron")) return "metal";
  const woodenVariant = /^(?:oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|pale_oak|bamboo|crimson|warped)_(?:slab|stairs|button|pressure_plate|door|trapdoor|fence|fence_gate|sign|hanging_sign|wall_sign|wall_hanging_sign|shelf|mosaic_slab|mosaic_stairs)(?:_|$)/;
  if (has("planks", "log", "wood", "stem", "hyphae", "chest", "barrel", "crafting_table", "bookshelf",
    "fence", "sign", "door", "note_block", "jukebox", "bamboo", "composter", "lectern", "loom", "torch") || woodenVariant.test(key)) return "wood";
  return "stone";
}

export function blockSoundFallback(kind: BlockSoundKind, blockKey: string) {
  const material = blockMaterial(blockKey);
  const soundMaterial = material === "glass" || material === "metal" ? "stone"
    : material === "ladder" ? (kind === "step" ? "ladder" : "wood") : material;
  const directory = kind === "step" || kind === "hit" ? "step" : "dig";
  return {
    material: soundMaterial,
    directory,
    expression: new RegExp("^" + soundMaterial + "\\d*\\.ogg$"),
  };
}

const HOSTILE_MOBS = new Set([
  "blaze", "bogged", "breeze", "cave_spider", "creeper", "drowned", "elder_guardian",
  "ender_dragon", "endermite", "evoker", "ghast", "guardian", "hoglin", "husk",
  "magma_cube", "phantom", "piglin_brute", "pillager", "ravager", "shulker",
  "silverfish", "skeleton", "slime", "stray", "vex", "vindicator", "warden",
  "witch", "wither", "wither_skeleton", "zoglin", "zombie", "zombie_villager",
  "zombified_piglin",
]);

const MOB_DIR: Record<string, string> = {
  cave_spider: "mob/spider",
  cod: "entity/fish", salmon: "entity/fish", tropical_fish: "entity/fish", pufferfish: "entity/fish",
  copper_golem: "mob/coppergolem",
  donkey: "mob/horse/donkey", mule: "mob/horse/donkey", skeleton_horse: "mob/horse", zombie_horse: "mob/horse",
  elder_guardian: "mob/guardian", ender_dragon: "mob/enderdragon", enderman: "mob/endermen",
  endermite: "mob/silverfish", evoker: "mob/evocation_illager", vindicator: "mob/vindication_illager",
  iron_golem: "mob/irongolem", magma_cube: "mob/magmacube", ocelot: "mob/cat", polar_bear: "mob/polarbear",
  snow_golem: "entity/snowman", shulker: "entity/shulker", witch: "entity/witch", trader_llama: "mob/llama",
  zombified_piglin: "mob/pigzombie", wither_skeleton: "mob/skeleton",
};
const MOB_RE = {
  say: /^(say|idle|ambient|breathe|moan|growl|moody|meow|bark|cackle|elder_idle|warning|aggressive_ambient|worried_ambient)/i,
  hurt: /^(elder_)?(hurt|hit|damage)/i,
  death: /^(elder_)?death/i,
  step: /^step\d*\.ogg$/i,
  attack: /^(attack|bite|spit|charge|roar|scream|prepare_attack|angry|aggro|aggressive)/i,
} as const;
export type MobSoundKind = keyof typeof MOB_RE;

export type MusicScene = "menu" | "overworld" | "creative" | "nether" | "end" | "water";
const MUSIC_DIR: Record<MusicScene, string[]> = {
  menu: ["music/menu"], overworld: ["music/game"], creative: ["music/game/creative", "music/game"],
  nether: ["music/game/nether", "music/game"], end: ["music/game/end", "music/game"],
  water: ["music/game/water", "music/game"],
};
const MUSIC_GAIN = 0.4;
const BLOCK_DIR_ALIAS: Record<string, string[][]> = {
  honeyblock: [["honey","block"]], blastfurnace: [["blast","furnace"]], enderchest: [["ender","chest"]],
  deadbush: [["dead","bush"]], waterlily: [["lily","pad"]], scaffold: [["scaffolding"]],
  straw_bed: [["hay","block"]], nether_ore: [["nether","gold","ore"],["nether","quartz","ore"]],
  nether_wood: [["crimson"],["warped"]], bamboo_wood: [["bamboo"]], cherry_wood: [["cherry"]],
  nether_wood_button: [["crimson","button"],["warped","button"]],
  nether_wood_door: [["crimson","door"],["warped","door"]],
  nether_wood_fence: [["crimson","fence"],["warped","fence"]],
  nether_wood_trapdoor: [["crimson","trapdoor"],["warped","trapdoor"]],
  nether_wood_hanging_sign: [["crimson","hanging","sign"],["warped","hanging","sign"]],
  bamboo_wood_button: [["bamboo","button"]], bamboo_wood_door: [["bamboo","door"]],
  bamboo_wood_fence: [["bamboo","fence"]], bamboo_wood_trapdoor: [["bamboo","trapdoor"]],
  bamboo_wood_hanging_sign: [["bamboo","hanging","sign"]],
  cherrywood_button: [["cherry","button"]], cherrywood_door: [["cherry","door"]],
  cherrywood_fence_gate: [["cherry","fence","gate"]], cherrywood_trapdoor: [["cherry","trapdoor"]],
  cherry_wood_hanging_sign: [["cherry","hanging","sign"]],
  wooden_door: [], wooden_trapdoor: [], iron_door: [], iron_trapdoor: [], fence_gate: [],
  sand: [["sand"],["red","sand"]],
};

const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);
const escapeRegExp = (value: string) => value.replace(/[.*+?^$|()[\]\\]/g, "\\$&");

class SoundEngine {
  volume = 0.6;
  categoryVolumes: SoundCategoryVolumes = normalizeSoundCategoryVolumes(DEFAULT_SOUND_CATEGORY_VOLUMES);
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private files = new Set<string>();
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private pools = new Map<string, string[]>();
  private lastPick = new Map<string, string>();
  private lastPlay = new Map<string, number>();
  private voices = 0;
  private pendingVoices = 0;
  private listener = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  private bgm: HTMLAudioElement | null = null;
  private bgmWait = 2;
  private bgmLast = "";
  private bgmScene: MusicScene = "menu";
  private blockDirs: { dir: string; seq: string[] }[] | null = null;
  private blockDirCache = new Map<string, string>();
  private preloadTask: Promise<void> | null = null;

  async init() {
    try {
      const saved = localStorage.getItem(VOLUME_KEY);
      if (saved !== null) {
        const value = Number(saved);
        if (Number.isFinite(value)) this.volume = Math.max(0, Math.min(1, value));
      }
      const savedCategories = localStorage.getItem(SOUND_SETTINGS_KEY);
      if (savedCategories !== null) {
        this.categoryVolumes = normalizeSoundCategoryVolumes(JSON.parse(savedCategories));
      }
      if (this.master) this.master.gain.value = this.volume;
    } catch { /* localStorage can be unavailable or settings may be malformed */ }
    try {
      const response = await fetch(BASE + "manifest.json", { cache: "force-cache" });
      if (!response.ok) return;
      const data: unknown = await response.json();
      if (!Array.isArray(data)) return;
      const files = new Set<string>();
      for (const entry of data) {
        if (typeof entry !== "string" || !entry.endsWith(".ogg")) continue;
        if (entry.startsWith("/") || entry.split("/").some(part => part === "..")) continue;
        files.add(entry);
      }
      this.files = files;
      this.pools.clear();
      this.blockDirs = null;
      this.blockDirCache.clear();
      this.preloadCoreBuffers();
    } catch { /* absent sound assets leave the game playable and silent */ }
  }

  unlock() {
    try {
      if (!this.context) {
        const win = window as Window & { webkitAudioContext?: typeof AudioContext };
        const Constructor = window.AudioContext ?? win.webkitAudioContext;
        if (!Constructor) return;
        this.context = new Constructor();
        this.master = this.context.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.context.destination);
        this.syncSpatialListener();
      }
      if (this.context.state === "suspended") void this.context.resume().catch(() => undefined);
      this.preloadCoreBuffers();
    } catch { /* unsupported or restricted audio environment */ }
  }

  setVolume(value: number) {
    if (!Number.isFinite(value)) return;
    this.volume = Math.max(0, Math.min(1, value));
    if (this.master) this.master.gain.value = this.volume;
    this.applyMusicVolume();
    this.persistSettings();
  }

  getCategoryVolume(category: SoundCategory): number {
    return this.categoryVolumes[category];
  }

  setCategoryVolume(category: SoundCategory, value: number) {
    if (!SOUND_CATEGORIES.includes(category) || !Number.isFinite(value)) return;
    this.categoryVolumes = {
      ...this.categoryVolumes,
      [category]: Math.max(0, Math.min(1, value)),
    };
    this.applyMusicVolume();
    this.persistSettings();
  }

  private applyMusicVolume() {
    if (this.bgm) this.bgm.volume = this.volume * this.categoryVolumes.music * MUSIC_GAIN;
  }

  private persistSettings() {
    try {
      localStorage.setItem(VOLUME_KEY, String(this.volume));
      localStorage.setItem(SOUND_SETTINGS_KEY, JSON.stringify(this.categoryVolumes));
    } catch { /* localStorage can be unavailable */ }
  }

  setListener(x: number, y: number, z: number, yaw: number, pitch = 0) {
    if (![x, y, z, yaw, pitch].every(Number.isFinite)) return;
    this.listener = { x, y, z, yaw, pitch };
    this.syncSpatialListener();
  }

  /** Keep the Web Audio listener aligned with the first-person camera. */
  private syncSpatialListener() {
    const listener = this.context?.listener;
    if (!listener) return;
    const { x, y, z, yaw, pitch } = this.listener;
    const cosPitch = Math.cos(pitch);
    const forwardX = -Math.sin(yaw) * cosPitch;
    const forwardY = -Math.sin(pitch);
    const forwardZ = -Math.cos(yaw) * cosPitch;
    const upX = -Math.sin(yaw) * Math.sin(pitch);
    const upY = cosPitch;
    const upZ = -Math.cos(yaw) * Math.sin(pitch);
    listener.positionX.value = x;
    listener.positionY.value = y;
    listener.positionZ.value = z;
    listener.forwardX.value = forwardX;
    listener.forwardY.value = forwardY;
    listener.forwardZ.value = forwardZ;
    listener.upX.value = upX;
    listener.upY.value = upY;
    listener.upZ.value = upZ;
  }

  pool(directory: string, expression: RegExp): string[] {
    const normalized = directory.replace(/^\/+|\/+$/g, "");
    const cacheKey = normalized + "|" + expression.source + "|" + expression.flags;
    const cached = this.pools.get(cacheKey);
    if (cached) return cached;
    const prefix = normalized + "/";
    const regex = new RegExp(expression.source, expression.flags.replace(/[gy]/g, ""));
    const matches: string[] = [];
    for (const file of this.files) {
      if (!file.startsWith(prefix)) continue;
      const relative = file.slice(prefix.length);
      const basename = relative.slice(relative.lastIndexOf("/") + 1);
      if (regex.test(basename)) matches.push(file);
    }
    const direct = matches.filter(file => !file.slice(prefix.length).includes("/"));
    const result = direct.length ? direct : matches;
    this.pools.set(cacheKey, result);
    return result;
  }

  private trimBuffers() {
    while (this.buffers.size > MAX_BUFFER_CACHE) {
      const oldest = this.buffers.keys().next();
      if (oldest.done) break;
      this.buffers.delete(oldest.value);
    }
  }

  /** Decode frequent short effects after audio has been unlocked by a user gesture. */
  private preloadCoreBuffers() {
    const context = this.context;
    if (!context || !this.files.size || this.preloadTask) return;
    const paths = selectSoundPreloadPaths(this.files, Math.min(MAX_PRELOAD_BUFFERS, MAX_BUFFER_CACHE));
    if (!paths.length) return;
    this.preloadTask = (async () => {
      for (let offset = 0; offset < paths.length; offset += PRELOAD_BATCH_SIZE) {
        if (this.context !== context) return;
        await Promise.all(paths.slice(offset, offset + PRELOAD_BATCH_SIZE).map((path) => this.load(path)));
      }
    })().catch(() => undefined);
  }

  private load(path: string): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(path);
    if (cached) return cached;
    const context = this.context;
    const promise = (async () => {
      if (!context) return null;
      try {
        const response = await fetch(BASE + path, { cache: "force-cache" });
        if (!response.ok) return null;
        return await context.decodeAudioData(await response.arrayBuffer());
      } catch { return null; }
    })();
    this.buffers.set(path, promise);
    this.trimBuffers();
    return promise;
  }

  play(path: string | undefined, options: PlayOpts = {}) {
    if (!path || !this.context || !this.master || this.volume <= 0) return;
    const normalized = path.replace(/^\/+/, "");
    const file = normalized.endsWith(".ogg") ? normalized : normalized + ".ogg";
    if (!this.files.has(file)) return;
    const category = options.category ?? inferSoundCategory(file);
    const categoryVolume = this.categoryVolumes[category];
    if (categoryVolume <= 0) return;
    const now = performance.now() / 1000;
    const key = options.key ?? file;
    if (now - (this.lastPlay.get(key) ?? -Infinity) < Math.max(0, options.minGap ?? 0.03)) return;
    if (this.voices + this.pendingVoices >= MAX_VOICES) return;

    let gain = Math.max(0, Math.min(2, options.volume ?? 1)) * categoryVolume;
    let fallbackPan = 0;
    let spatialRange = 16;
    const position = options.at;
    const canUse3dPanner = !!position && typeof this.context.createPanner === "function";
    if (position) {
      const dx = position[0] - this.listener.x;
      const dy = position[1] - this.listener.y;
      const dz = position[2] - this.listener.z;
      const distance = Math.hypot(dx, dy, dz);
      spatialRange = Math.max(1, options.range ?? 16);
      if (!Number.isFinite(distance) || distance >= spatialRange) return;
      if (!canUse3dPanner) {
        gain *= Math.max(0, 1 - distance / spatialRange);
        if (distance > 0.5) fallbackPan = Math.max(-1, Math.min(1,
          (dx * Math.cos(this.listener.yaw) - dz * Math.sin(this.listener.yaw)) / distance));
      }
    }
    if (gain < 0.01) return;
    this.lastPlay.set(key, now);
    if (this.lastPlay.size > MAX_PLAY_KEYS) {
      const oldest = this.lastPlay.keys().next();
      if (!oldest.done) this.lastPlay.delete(oldest.value);
    }

    this.pendingVoices++;
    const context = this.context;
    const master = this.master;
    void this.load(file).then(buffer => {
      if (!buffer) return;
      const source = context.createBufferSource();
      const gainNode = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = Math.max(0.25, Math.min(4, options.pitch ?? 1));
      gainNode.gain.value = gain;
      source.connect(gainNode);
      let spatialPanner: PannerNode | null = null;
      let fallbackPanner: StereoPannerNode | null = null;
      if (position && canUse3dPanner) {
        spatialPanner = context.createPanner();
        spatialPanner.panningModel = "HRTF";
        spatialPanner.distanceModel = "linear";
        spatialPanner.refDistance = 1;
        spatialPanner.maxDistance = spatialRange;
        spatialPanner.rolloffFactor = 1;
        spatialPanner.coneInnerAngle = 360;
        spatialPanner.coneOuterAngle = 360;
        spatialPanner.coneOuterGain = 1;
        spatialPanner.positionX.value = position[0];
        spatialPanner.positionY.value = position[1];
        spatialPanner.positionZ.value = position[2];
        gainNode.connect(spatialPanner);
        spatialPanner.connect(master);
      } else if (fallbackPan !== 0 && typeof context.createStereoPanner === "function") {
        fallbackPanner = context.createStereoPanner();
        fallbackPanner.pan.value = fallbackPan;
        gainNode.connect(fallbackPanner);
        fallbackPanner.connect(master);
      } else gainNode.connect(master);
      this.voices++;
      source.onended = () => {
        this.voices = Math.max(0, this.voices - 1);
        source.disconnect();
        gainNode.disconnect();
        spatialPanner?.disconnect();
        fallbackPanner?.disconnect();
      };
      try { source.start(0); }
      catch {
        this.voices = Math.max(0, this.voices - 1);
        source.disconnect();
        gainNode.disconnect();
        spatialPanner?.disconnect();
        fallbackPanner?.disconnect();
      }
    }).catch(() => undefined).finally(() => {
      this.pendingVoices = Math.max(0, this.pendingVoices - 1);
    });
  }

  playPool(directory: string, expression: RegExp, options: PlayOpts = {}) {
    const list = this.pool(directory, expression);
    if (!list.length) return;
    const key = directory + "|" + expression.source;
    let selected = list[Math.floor(Math.random() * list.length)];
    const previous = this.lastPick.get(key);
    if (list.length > 1 && selected === previous) selected = list[(list.indexOf(selected) + 1) % list.length];
    this.lastPick.set(key, selected);
    this.play(selected, { ...options, key: options.key ?? key });
  }

  fx(path: string, options: PlayOpts = {}) {
    const index = path.lastIndexOf("/");
    if (index < 1 || index === path.length - 1) return;
    const directory = path.slice(0, index);
    const name = path.slice(index + 1).replace(/\.ogg$/i, "");
    this.playPool(directory, new RegExp("^" + escapeRegExp(name) + "\\d*\\.ogg$"), options);
  }

  updateMusic(dt: number, scene: MusicScene) {
    if (!this.context) return;
    if (scene !== this.bgmScene) {
      this.bgmScene = scene; this.bgm?.pause(); this.bgm = null; this.bgmWait = scene === "menu" ? 1 : 4;
    }
    if (this.bgm) {
      if (this.bgm.paused && !this.bgm.ended) void this.bgm.play().catch(() => undefined);
      return;
    }
    this.bgmWait -= Math.max(0, dt);
    if (this.bgmWait > 0) return;
    let list: string[] = [];
    for (const directory of MUSIC_DIR[scene]) { list = this.pool(directory, /\.ogg$/i); if (list.length) break; }
    if (!list.length) { this.bgmWait = 30; return; }
    let selected = list[Math.floor(Math.random() * list.length)];
    if (list.length > 1 && selected === this.bgmLast) selected = list[(list.indexOf(selected) + 1) % list.length];
    this.bgmLast = selected;
    const player = new Audio(BASE + selected);
    player.preload = "none"; player.volume = this.volume * this.categoryVolumes.music * MUSIC_GAIN;
    player.onended = () => { if (this.bgm === player) this.bgm = null; this.bgmWait = 60 + Math.random() * 120; };
    player.onerror = () => { if (this.bgm === player) this.bgm = null; this.bgmWait = 45; };
    this.bgm = player;
    void player.play().catch(() => { if (this.bgm === player) this.bgm = null; this.bgmWait = 12; });
  }

  armorEquip(itemKey: string) {
    const key = itemKey.replace(/^minecraft:/, "");
    const material = ["chainmail", "copper", "diamond", "golden", "iron", "leather", "netherite"].find(candidate => key.startsWith(candidate));
    const name = material === "chainmail" ? "chain" : material === "golden" ? "gold" : material ?? "generic";
    this.fx("item/armor/equip_" + name, { key: "armor-equip", volume: 0.8, minGap: 0.08, category: "players" });
  }

  click(blockKey: string, at?: Vec) {
    const wood = /oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|pale_oak|bamboo|crimson|warped|wooden|lectern/.test(blockKey);
    this.fx(wood ? "random/wood_click" : "random/click", { at, key: "block-click", volume: 0.8, pitch: randomBetween(0.9, 1.1), category: "ui" });
  }

  ui() {
    const options = { volume: 0.55, key: "ui-click", minGap: 0.05, category: "ui" as const };
    if (this.pool("random", /^click\d*\.ogg$/).length) this.fx("random/click", options);
    else this.playPool("ui/button", /^click\d*\.ogg$/, options);
  }

  private blockDirectory(blockKey: string): string {
    const key = String(blockKey ?? "").replace(/^minecraft:/, "").toLowerCase();
    const cached = this.blockDirCache.get(key);
    if (cached !== undefined) return cached;
    if (!this.blockDirs) {
      const names = new Set<string>();
      for (const file of this.files) { const match = /^block\/([^/]+)\//.exec(file); if (match) names.add(match[1]); }
      this.blockDirs = [];
      for (const name of names) {
        const sequences = BLOCK_DIR_ALIAS[name] ?? [name.split("_")];
        for (const seq of sequences) if (seq.length) this.blockDirs.push({ dir: "block/" + name, seq });
      }
    }
    const tokens = key.split("_");
    let best = "", bestLength = 0, bestStart = Number.POSITIVE_INFINITY;
    for (const entry of this.blockDirs) for (let i = 0; i + entry.seq.length <= tokens.length; i++) {
      if (!entry.seq.every((token, j) => tokens[i + j] === token)) continue;
      if (entry.seq.length > bestLength || (entry.seq.length === bestLength && i < bestStart)) {
        best = entry.dir; bestLength = entry.seq.length; bestStart = i;
      }
    }
    this.blockDirCache.set(key, best);
    return best;
  }

  private playBlockDirectory(kind: BlockSoundKind, blockKey: string, options: PlayOpts): boolean {
    const key = blockKey.replace(/^minecraft:/, "");
    if (key.endsWith("_ore") && !key.includes("nether")) return false;
    const directory = this.blockDirectory(blockKey);
    if (!directory) return false;
    const expressions: RegExp[] = kind === "break" ? [/^break\d*\.ogg$/i]
      : kind === "place" ? [/^place\d*\.ogg$/i]
      : kind === "hit" ? [/^hit\d*\.ogg$/i, /^step\d*\.ogg$/i]
      : [/^step\d*\.ogg$/i];
    for (const expression of expressions) {
      if (!this.pool(directory, expression).length) continue;
      this.playPool(directory, expression, options);
      return true;
    }
    return false;
  }

  block(kind: BlockSoundKind, blockKey: string, at?: Vec, extra: PlayOpts = {}) {
    if (!blockKey || /water|lava|^minecraft:air$/.test(blockKey)) return;
    const material = blockMaterial(blockKey);
    const fallback = blockSoundFallback(kind, blockKey);
    const volume = kind === "step" ? 0.15 : kind === "hit" ? 0.25 : 1;
    const pitch = (kind === "step" ? 1 : kind === "hit" ? 0.5 : 0.8) *
      randomBetween(0.94, 1.06) * (material === "metal" ? 1.25 : 1);
    const options: PlayOpts = { volume, pitch, at, key: "block-" + kind + "-" + fallback.material, minGap: kind === "step" ? 0.08 : 0.04, category: "blocks", ...extra };
    if (this.playBlockDirectory(kind, blockKey, options)) return;
    if (material === "glass" && kind === "break") { this.fx("random/glass", { ...options, pitch: randomBetween(0.9, 1.1) }); return; }
    if (kind === "place") {
      // Most vanilla blocks have no block/<name>/place*.ogg files. Use the
      // existing material samples instead of the same random/pop sound for everything.
      this.playPool(fallback.directory, fallback.expression, {
        ...options,
        volume: Math.min(0.55, options.volume ?? 1),
        pitch: 0.9 + Math.random() * 0.2,
      });
      return;
    }
    this.playPool(fallback.directory, fallback.expression, options);
  }

  door(blockKey: string, open: boolean, at?: Vec) {
    const key = blockKey.replace(/^minecraft:/, "");
    const directory = key.includes("iron_trapdoor") ? "block/iron_trapdoor"
      : key.includes("iron_door") ? "block/iron_door"
      : key.includes("copper_trapdoor") ? "block/copper_trapdoor"
      : key.includes("copper_door") ? "block/copper_door"
      : key.includes("fence_gate") ? "block/fence_gate"
      : key.includes("trapdoor") ? "block/wooden_trapdoor"
      : "block/wooden_door";
    const expression = directory.includes("copper") ? /^toggle/ : open ? /^open/ : /^close/;
    this.playPool(directory, expression, { at, volume: 0.85, pitch: randomBetween(0.95, 1.05), key: "door-" + directory, minGap: 0.25, category: "blocks" });
  }

  mob(type: string, kind: MobSoundKind, at?: Vec) {
    const normalized = String(type ?? "").replace(/^minecraft:/, "");
    const compact = normalized.replace(/_/g, "");
    const candidates = [
      MOB_DIR[normalized], "mob/" + normalized, "mob/" + compact,
      "entity/" + normalized, "entity/" + compact,
    ].filter((value): value is string => !!value);
    const directory = candidates.find(candidate => this.pool(candidate, MOB_RE[kind]).length);
    if (!directory) return;
    this.playPool(directory, MOB_RE[kind], {
      at, volume: kind === "say" ? 0.65 : 0.9,
      category: HOSTILE_MOBS.has(normalized) ? "hostile" : "friendly",
      range: kind === "say" ? 16 : 24,
      pitch: randomBetween(0.95, 1.05),
      key: "mob-" + kind + "-" + normalized, minGap: 0.12,
    });
  }
}

export const sound = new SoundEngine();
