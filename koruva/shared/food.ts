export interface FoodDef {
  id: string;
  name: string;
  foodLevel: number;
  saturation: number;
  eatTicks: number;
  canEatWhenFull: boolean;
  effects?: { effectId: string; chance: number; durationTicks: number; amplifier: number }[];
}

export const FOOD_DEFS: Record<string, FoodDef> = {
  apple: { id: "apple", name: "りんご", foodLevel: 4, saturation: 2.4, eatTicks: 32, canEatWhenFull: false },
  raw_cod: { id: "raw_cod", name: "生のタラ", foodLevel: 2, saturation: 0.4, eatTicks: 32, canEatWhenFull: false },
  raw_salmon: { id: "raw_salmon", name: "生鮭", foodLevel: 2, saturation: 0.2, eatTicks: 32, canEatWhenFull: false },
  raw_tropical_fish: { id: "raw_tropical_fish", name: "生の熱帯魚", foodLevel: 1, saturation: 0.2, eatTicks: 32, canEatWhenFull: false },
  bread: { id: "bread", name: "パン", foodLevel: 5, saturation: 6, eatTicks: 32, canEatWhenFull: false },
  cooked_beef: { id: "cooked_beef", name: "焼き牛肉", foodLevel: 8, saturation: 12.8, eatTicks: 32, canEatWhenFull: false },
  cooked_pork: { id: "cooked_pork", name: "焼き豚肉", foodLevel: 8, saturation: 12.8, eatTicks: 32, canEatWhenFull: false },
  cooked_chicken: { id: "cooked_chicken", name: "焼き鳥", foodLevel: 6, saturation: 7.2, eatTicks: 32, canEatWhenFull: false },
  cooked_mutton: { id: "cooked_mutton", name: "焼き羊肉", foodLevel: 6, saturation: 9.6, eatTicks: 32, canEatWhenFull: false },
  cooked_rabbit: { id: "cooked_rabbit", name: "焼き兎肉", foodLevel: 5, saturation: 6, eatTicks: 32, canEatWhenFull: false },
  cooked_cod: { id: "cooked_cod", name: "焼きタラ", foodLevel: 5, saturation: 6, eatTicks: 32, canEatWhenFull: false },
  cooked_salmon: { id: "cooked_salmon", name: "焼き鮭", foodLevel: 6, saturation: 9.6, eatTicks: 32, canEatWhenFull: false },
  pufferfish: { id: "pufferfish", name: "フグ", foodLevel: 1, saturation: 0.2, eatTicks: 32, canEatWhenFull: true,
    effects: [{ effectId: "hunger", chance: 0.3, durationTicks: 300, amplifier: 2 }] },
  raw_chicken: { id: "raw_chicken", name: "生の鶏肉", foodLevel: 2, saturation: 1.2, eatTicks: 32, canEatWhenFull: false,
    effects: [{ effectId: "hunger", chance: 0.3, durationTicks: 600, amplifier: 0 }] },
  rotten_flesh: { id: "rotten_flesh", name: "腐った肉", foodLevel: 4, saturation: 0.8, eatTicks: 32, canEatWhenFull: false,
    effects: [{ effectId: "hunger", chance: 0.8, durationTicks: 600, amplifier: 0 }] },
  raw_beef: { id: "raw_beef", name: "生の牛肉", foodLevel: 3, saturation: 1.8, eatTicks: 32, canEatWhenFull: false },
  raw_pork: { id: "raw_pork", name: "生の豚肉", foodLevel: 3, saturation: 1.8, eatTicks: 32, canEatWhenFull: false },
  raw_mutton: { id: "raw_mutton", name: "生の羊肉", foodLevel: 2, saturation: 1.2, eatTicks: 32, canEatWhenFull: false },
  raw_rabbit: { id: "raw_rabbit", name: "生の兎肉", foodLevel: 3, saturation: 1.8, eatTicks: 32, canEatWhenFull: false },
};


/** Minecraft Java item-key mapping for foods stored in the ordinary inventory. */
export const FOOD_ITEM_KEYS: Readonly<Record<string, string>> = Object.freeze({
  apple: "apple",
  raw_cod: "cod",
  raw_salmon: "salmon",
  raw_tropical_fish: "tropical_fish",
  bread: "bread",
  cooked_beef: "cooked_beef",
  cooked_pork: "cooked_porkchop",
  cooked_chicken: "cooked_chicken",
  cooked_mutton: "cooked_mutton",
  cooked_rabbit: "cooked_rabbit",
  cooked_cod: "cooked_cod",
  cooked_salmon: "cooked_salmon",
  pufferfish: "pufferfish",
  raw_chicken: "chicken",
  rotten_flesh: "rotten_flesh",
  raw_beef: "beef",
  raw_pork: "porkchop",
  raw_mutton: "mutton",
  raw_rabbit: "rabbit",
});

const FOOD_ID_BY_ITEM_KEY = Object.freeze(
  Object.fromEntries(Object.entries(FOOD_ITEM_KEYS).map(([foodId, itemKey]) => [itemKey, foodId]))
);

/** Resolve a Minecraft inventory item key to the food property identifier. */
export function foodIdForItemKey(itemKey: string): string | undefined {
  return FOOD_ID_BY_ITEM_KEY[String(itemKey ?? "").replace(/^minecraft:/, "")];
}
