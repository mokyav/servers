const MOB_TYPES = [
  "allay", "armadillo", "axolotl", "bat", "bee", "blaze",
  "bogged", "breeze", "camel", "camel_husk", "cat", "cave_spider",
  "chicken", "cod", "copper_golem", "cow", "creaking", "creeper",
  "dolphin", "donkey", "drowned", "elder_guardian", "ender_dragon", "enderman",
  "endermite", "evoker", "fox", "frog", "ghast", "glow_squid",
  "goat", "guardian", "happy_ghast", "hoglin", "horse", "husk",
  "iron_golem", "llama", "magma_cube", "mooshroom", "mule", "nautilus",
  "ocelot", "panda", "parched", "parrot", "phantom", "pig",
  "piglin", "piglin_brute", "pillager", "polar_bear", "pufferfish", "rabbit",
  "ravager", "salmon", "sheep", "shulker", "silverfish", "skeleton",
  "skeleton_horse", "slime", "sniffer", "snow_golem", "spider", "squid",
  "stray", "strider", "sulfur_cube", "tadpole", "trader_llama", "tropical_fish",
  "turtle", "vex", "villager", "vindicator", "wandering_trader", "warden",
  "witch", "wither", "wither_skeleton", "wolf", "zoglin", "zombie",
  "zombie_horse", "zombie_nautilus", "zombie_villager", "zombified_piglin",
];

/** Food rewards are kept in the server-authoritative food inventory. */
const FOOD_TABLE = {
  chicken: [{ foodId: "raw_chicken", cookedFoodId: "cooked_chicken", min: 1, max: 2 }],
  cod: [{ foodId: "raw_cod", cookedFoodId: "cooked_cod", min: 1, max: 1 }],
  guardian: [{ foodId: "raw_cod", cookedFoodId: "cooked_cod", min: 0, max: 1 }],
  elder_guardian: [{ foodId: "raw_cod", cookedFoodId: "cooked_cod", min: 0, max: 1 }],
  salmon: [{ foodId: "raw_salmon", cookedFoodId: "cooked_salmon", min: 1, max: 1 }],
  tropical_fish: [{ foodId: "raw_tropical_fish", min: 1, max: 1 }],
  pufferfish: [{ foodId: "pufferfish", min: 1, max: 1 }],
  dolphin: [{ foodId: "raw_cod", cookedFoodId: "cooked_cod", min: 0, max: 1 }],
  polar_bear: [{ foodId: "raw_cod", cookedFoodId: "cooked_cod", min: 0, max: 1 }, { foodId: "raw_salmon", cookedFoodId: "cooked_salmon", min: 0, max: 1 }],
  cow: [{ foodId: "raw_beef", cookedFoodId: "cooked_beef", min: 1, max: 3 }],
  mooshroom: [{ foodId: "raw_beef", cookedFoodId: "cooked_beef", min: 1, max: 3 }],
  pig: [{ foodId: "raw_pork", cookedFoodId: "cooked_pork", min: 1, max: 3 }],
  hoglin: [{ foodId: "raw_pork", cookedFoodId: "cooked_pork", min: 2, max: 4 }],
  zoglin: [{ foodId: "rotten_flesh", min: 0, max: 2 }],
  sheep: [{ foodId: "raw_mutton", cookedFoodId: "cooked_mutton", min: 1, max: 2 }],
  rabbit: [{ foodId: "raw_rabbit", cookedFoodId: "cooked_rabbit", min: 0, max: 1 }],
  zombie: [{ foodId: "rotten_flesh", min: 0, max: 2 }],
  zombie_villager: [{ foodId: "rotten_flesh", min: 0, max: 2 }],
  zombie_horse: [{ foodId: "rotten_flesh", min: 0, max: 2 }],
  zombie_nautilus: [{ foodId: "rotten_flesh", min: 0, max: 2 }],
  camel_husk: [{ foodId: "rotten_flesh", min: 0, max: 2 }],
  husk: [{ foodId: "rotten_flesh", min: 0, max: 2 }],
  drowned: [{ foodId: "rotten_flesh", min: 0, max: 2 }],
  zombified_piglin: [{ foodId: "rotten_flesh", min: 0, max: 2 }],
};
export const MOB_FOOD_LOOT = Object.freeze(Object.fromEntries(
  MOB_TYPES.map(type => [type, Object.freeze(FOOD_TABLE[type] ?? [])]),
));

const MATERIAL_NAMES = {
  bone: "骨", arrow: "矢", gunpowder: "火薬", string: "糸", spider_eye: "クモの目",
  ender_pearl: "エンダーパール", blaze_rod: "ブレイズロッド", ghast_tear: "ガストの涙",
  slime_ball: "スライムボール", magma_cream: "マグマクリーム",
  prismarine_shard: "プリズマリンの欠片", prismarine_crystals: "プリズマリンクリスタル",
  copper_ingot: "銅インゴット", leather: "革", feather: "羽根", ink_sac: "イカスミ",
  glow_ink_sac: "発光するイカスミ", rabbit_hide: "ウサギの皮", rabbit_foot: "ウサギの足",
  shulker_shell: "シュルカーの殻", nether_star: "ネザースター", emerald: "エメラルド",
  gold_nugget: "金塊", gold_ingot: "金インゴット", iron_ingot: "鉄インゴット",
  totem_of_undying: "不死のトーテム", breeze_rod: "ブリーズロッド",
  phantom_membrane: "ファントムの皮膜", snowball: "雪玉", poppy: "ポピー",
  wet_sponge: "濡れたスポンジ", coal: "石炭", crossbow: "クロスボウ",
  glass_bottle: "ガラス瓶", glowstone_dust: "グロウストーンダスト", redstone: "レッドストーン", sugar: "砂糖", stick: "棒",
  armadillo_scute: "アルマジロのウロコ", bone_meal: "骨粉", bamboo: "竹", saddle: "鞍",
  wither_skeleton_skull: "ウィザースケルトンの頭蓋骨", carrot: "ニンジン", potato: "ジャガイモ",
  red_mushroom: "赤色のキノコ", nautilus_shell: "オウムガイの殻", seagrass: "海草", bowl: "ボウル",
  ominous_bottle: "不吉な瓶", tipped_arrow: "効果付きの矢", sculk_catalyst: "スカルクカタリスト",
  tide_armor_trim_smithing_template: "潮流の装飾用鍛冶型", music_disc_tears: "レコード - Tears",
  music_disc_lava_chicken: "レコード - Lava Chicken", pearlescent_froglight: "真珠色のフロッグライト",
  verdant_froglight: "新緑色のフロッグライト", ochre_froglight: "黄土色のフロッグライト",
};
export const MOB_MATERIAL_NAMES = Object.freeze(MATERIAL_NAMES);
export const MOB_MATERIAL_ITEM_IDS = Object.freeze(Object.keys(MATERIAL_NAMES));
const MATERIAL_ID_SET = new Set(MOB_MATERIAL_ITEM_IDS);

/** Vanilla-inspired common death drops. Context-only drops (player kills, charged creepers,
 * shearing, brushing, equipment durability and loot-table conditions) are intentionally excluded. */
const MATERIAL_TABLE = {
  chicken: [{ itemId: "feather", min: 0, max: 2 }],
  cow: [{ itemId: "leather", min: 0, max: 2 }],
  mooshroom: [{ itemId: "leather", min: 0, max: 2 }],
  rabbit: [
    { itemId: "rabbit_hide", min: 0, max: 1 },
    { itemId: "rabbit_foot", min: 1, max: 1, chance: 0.1 },
  ],
  skeleton: [{ itemId: "bone", min: 0, max: 2 }, { itemId: "arrow", min: 0, max: 2 }],
  stray: [{ itemId: "bone", min: 0, max: 2 }, { itemId: "arrow", min: 0, max: 2 }],
  bogged: [{ itemId: "bone", min: 0, max: 2 }, { itemId: "arrow", min: 0, max: 2 }],
  parched: [{ itemId: "bone", min: 0, max: 2 }, { itemId: "arrow", min: 0, max: 2 }],
  wither_skeleton: [{ itemId: "bone", min: 0, max: 2 }, { itemId: "coal", min: 0, max: 1 }, { itemId: "wither_skeleton_skull", min: 1, max: 1, chance: 0.025 }],
  creeper: [{ itemId: "gunpowder", min: 0, max: 2 }],
  spider: [{ itemId: "string", min: 0, max: 2 }, { itemId: "spider_eye", min: 1, max: 1, chance: 1 / 3 }],
  cave_spider: [{ itemId: "string", min: 0, max: 2 }, { itemId: "spider_eye", min: 1, max: 1, chance: 1 / 3 }],
  enderman: [{ itemId: "ender_pearl", min: 0, max: 1 }],
  blaze: [{ itemId: "blaze_rod", min: 0, max: 1 }],
  ghast: [{ itemId: "ghast_tear", min: 0, max: 1 }, { itemId: "gunpowder", min: 0, max: 2 }],
  slime: [{ itemId: "slime_ball", min: 1, max: 4 }],
  magma_cube: [{ itemId: "magma_cream", min: 0, max: 1 }],
  guardian: [{ itemId: "prismarine_shard", min: 0, max: 2 }, { itemId: "prismarine_crystals", min: 0, max: 1 }],
  elder_guardian: [
    { itemId: "prismarine_shard", min: 0, max: 2 },
    { itemId: "prismarine_crystals", min: 0, max: 1 },
    { itemId: "wet_sponge", min: 1, max: 1, chance: 0.025 },
    { itemId: "tide_armor_trim_smithing_template", min: 1, max: 1, chance: 0.025 },
  ],
  drowned: [{ itemId: "copper_ingot", min: 0, max: 1 }],
  squid: [{ itemId: "ink_sac", min: 1, max: 3 }],
  glow_squid: [{ itemId: "glow_ink_sac", min: 1, max: 3 }],
  iron_golem: [{ itemId: "iron_ingot", min: 3, max: 5 }, { itemId: "poppy", min: 0, max: 2 }],
  copper_golem: [{ itemId: "copper_ingot", min: 1, max: 3 }],
  shulker: [{ itemId: "shulker_shell", min: 0, max: 1 }],
  witch: [
    { itemId: "glass_bottle", min: 0, max: 1 },
    { itemId: "glowstone_dust", min: 0, max: 1 },
    { itemId: "gunpowder", min: 0, max: 1 },
    { itemId: "redstone", min: 0, max: 1 },
    { itemId: "spider_eye", min: 0, max: 1 },
    { itemId: "sugar", min: 0, max: 1 },
    { itemId: "stick", min: 0, max: 1 },
  ],
  evoker: [{ itemId: "totem_of_undying", min: 1, max: 1 }, { itemId: "emerald", min: 0, max: 1 }],
  cat: [{ itemId: "string", min: 0, max: 2 }],
  vindicator: [{ itemId: "emerald", min: 0, max: 1 }],
  // Pillager ominous bottles require the captain-only predicate and are handled separately when captain data exists.
  zombified_piglin: [{ itemId: "gold_nugget", min: 0, max: 1 }, { itemId: "gold_ingot", min: 1, max: 1, chance: 0.025 }],
  hoglin: [{ itemId: "leather", min: 0, max: 1 }],
  horse: [{ itemId: "leather", min: 0, max: 2 }],
  donkey: [{ itemId: "leather", min: 0, max: 2 }],
  mule: [{ itemId: "leather", min: 0, max: 2 }],
  llama: [{ itemId: "leather", min: 0, max: 2 }],
  trader_llama: [{ itemId: "leather", min: 0, max: 2 }],
  camel: [{ itemId: "leather", min: 0, max: 2 }],
  camel_husk: [{ itemId: "leather", min: 0, max: 2 }],
  skeleton_horse: [{ itemId: "bone", min: 0, max: 2 }],
  zombie_horse: [],
  phantom: [{ itemId: "phantom_membrane", min: 0, max: 1 }],
  ravager: [{ itemId: "saddle", min: 1, max: 1 }],
  nautilus: [{ itemId: "nautilus_shell", min: 1, max: 1 }],
  strider: [{ itemId: "string", min: 2, max: 5 }],
  cod: [{ itemId: "bone_meal", min: 1, max: 1, chance: 0.05 }],
  salmon: [{ itemId: "bone_meal", min: 1, max: 1, chance: 0.05 }],
  tropical_fish: [{ itemId: "bone_meal", min: 1, max: 1, chance: 0.05 }],
  pufferfish: [{ itemId: "bone_meal", min: 1, max: 1, chance: 0.05 }],
  parrot: [{ itemId: "feather", min: 1, max: 2 }],
  turtle: [{ itemId: "seagrass", min: 0, max: 2 }, { itemId: "bowl", min: 0, max: 1 }],
  panda: [{ itemId: "bamboo", min: 1, max: 1 }],
  zombie: [{ itemId: "red_mushroom", min: 1, max: 1, chance: 0.025 }, { itemId: "iron_ingot", min: 1, max: 1, chance: 0.025 }, { itemId: "carrot", min: 1, max: 1, chance: 0.025 }, { itemId: "potato", min: 1, max: 1, chance: 0.025 }],
  zombie_villager: [{ itemId: "iron_ingot", min: 1, max: 1, chance: 0.025 }, { itemId: "carrot", min: 1, max: 1, chance: 0.025 }, { itemId: "potato", min: 1, max: 1, chance: 0.025 }],
  husk: [{ itemId: "rabbit_foot", min: 1, max: 1, chance: 0.025 }, { itemId: "iron_ingot", min: 1, max: 1, chance: 0.025 }, { itemId: "carrot", min: 1, max: 1, chance: 0.025 }, { itemId: "potato", min: 1, max: 1, chance: 0.025 }],
  zombie_horse: [],
  zombie_nautilus: [],
  snow_golem: [{ itemId: "snowball", min: 0, max: 15 }],
  warden: [{ itemId: "sculk_catalyst", min: 1, max: 1 }],
  breeze: [{ itemId: "breeze_rod", min: 1, max: 2 }],
  wither: [{ itemId: "nether_star", min: 1, max: 1 }],

};
export const MOB_MATERIAL_LOOT = Object.freeze(Object.fromEntries(
  MOB_TYPES.map(type => [type, Object.freeze(MATERIAL_TABLE[type] ?? [])]),
));
const LOOT_MATERIAL_IDS = new Set(Object.values(MOB_MATERIAL_LOOT).flat().map(entry => entry.itemId));

function sample01(random) {
  let sample = 0;
  try { sample = Number(random()); } catch { sample = 0; }
  if (!Number.isFinite(sample)) sample = 0;
  return Math.max(0, Math.min(1 - Number.EPSILON, sample));
}

/** Roll a compact food reward. Unknown mobs and malformed random sources are safe. */
export function rollMobFoodLoot(type, random = Math.random, lootingLevel = 0, burning = false) {
  const entries = MOB_FOOD_LOOT[type] ?? [];
  const result = {};
  const looting = Number.isInteger(lootingLevel) ? Math.max(0, Math.min(3, lootingLevel)) : 0;
  for (const entry of entries) {
    const base = entry.min + Math.floor(sample01(random) * (entry.max - entry.min + 1));
    const bonus = looting ? Math.floor(sample01(random) * (looting + 1)) : 0;
    const count = base + bonus;
    if (count > 0) { const foodId = burning && entry.cookedFoodId ? entry.cookedFoodId : entry.foodId; result[foodId] = (result[foodId] ?? 0) + count; }
  }
  return result;
}

/** Merge food rewards into the existing food inventory without accepting arbitrary keys. */
const LOOT_FOOD_IDS = new Set(Object.values(MOB_FOOD_LOOT).flat().flatMap(entry => [entry.foodId, entry.cookedFoodId].filter(Boolean)));
export function applyMobFoodLoot(foodCounts, loot, maxCount = 999) {
  const source = foodCounts && typeof foodCounts === "object" && !Array.isArray(foodCounts) ? foodCounts : {};
  const next = { ...source };
  const cap = Number.isSafeInteger(maxCount) ? Math.max(0, maxCount) : 999;
  let changed = false;
  if (!loot || typeof loot !== "object" || Array.isArray(loot)) return { foodCounts: next, changed };
  for (const [foodId, rawCount] of Object.entries(loot)) {
    if (!LOOT_FOOD_IDS.has(foodId) || !Number.isSafeInteger(rawCount) || rawCount <= 0) continue;
    const before = Number.isSafeInteger(next[foodId]) && next[foodId] >= 0 ? next[foodId] : 0;
    const after = Math.min(cap, before + rawCount);
    if (after !== before) { next[foodId] = after; changed = true; }
  }
  return { foodCounts: next, changed };
}

/** Roll real item-entity rewards. Chance is applied before the count roll. */
export function rollMobMaterialLoot(type, random = Math.random, lootingLevel = 0) {
  const entries = MOB_MATERIAL_LOOT[type] ?? [];
  const result = {};
  const looting = Number.isInteger(lootingLevel) ? Math.max(0, Math.min(3, lootingLevel)) : 0;
  for (const entry of entries) {
    if (typeof entry.chance === "number" && sample01(random) >= Math.max(0, Math.min(1, entry.chance))) continue;
    const base = entry.min + Math.floor(sample01(random) * (entry.max - entry.min + 1));
    const bonus = looting ? Math.floor(sample01(random) * (looting + 1)) : 0;
    const count = base + bonus;
    if (count > 0) result[entry.itemId] = (result[entry.itemId] ?? 0) + count;
  }
  return result;
}
export function normalizeMobMaterialCounts(raw, maxCount = 999) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const cap = Number.isSafeInteger(maxCount) ? Math.max(0, maxCount) : 999;
  const result = {};
  for (const itemId of MOB_MATERIAL_ITEM_IDS) {
    const count = source[itemId];
    if (!Number.isSafeInteger(count) || count <= 0) continue;
    const bounded = Math.min(cap, count);
    if (bounded > 0) result[itemId] = bounded;
  }
  return result;
}
export function applyMobMaterialLoot(materialCounts, loot, maxCount = 999) {
  const cap = Number.isSafeInteger(maxCount) ? Math.max(0, maxCount) : 999;
  const next = normalizeMobMaterialCounts(materialCounts, cap);
  let changed = false;
  if (!loot || typeof loot !== "object" || Array.isArray(loot)) return { materialCounts: next, changed };
  for (const [itemId, rawCount] of Object.entries(loot)) {
    if (!LOOT_MATERIAL_IDS.has(itemId) || !Number.isSafeInteger(rawCount) || rawCount <= 0) continue;
    const before = next[itemId] ?? 0;
    const after = Math.min(cap, before + rawCount);
    if (after !== before) { next[itemId] = after; changed = true; }
  }
  return { materialCounts: next, changed };
}
