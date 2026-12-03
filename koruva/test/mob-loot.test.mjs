import test from "node:test";
import assert from "node:assert/strict";
import { applyMobFoodLoot, rollMobFoodLoot, rollMobMaterialLoot, MOB_FOOD_LOOT, MOB_MATERIAL_LOOT, MOB_MATERIAL_ITEM_IDS } from "../shared/mob-loot.js";

test("mob food loot maps supported animals and undead to existing food inventory ids", () => {
  assert.deepEqual(rollMobFoodLoot("chicken", () => 0), { raw_chicken: 1 });
  assert.deepEqual(rollMobFoodLoot("pig", () => 0), { raw_pork: 1 });
  assert.deepEqual(rollMobFoodLoot("pig", () => 0, 0, true), { cooked_pork: 1 });
  assert.deepEqual(rollMobFoodLoot("cod", () => 0), { raw_cod: 1 });
  assert.deepEqual(rollMobFoodLoot("salmon", () => 0), { raw_salmon: 1 });
  assert.deepEqual(rollMobFoodLoot("tropical_fish", () => 0), { raw_tropical_fish: 1 });
  assert.deepEqual(rollMobFoodLoot("cow", () => 0.999), { raw_beef: 3 });
  assert.deepEqual(rollMobFoodLoot("sheep", () => 0.999), { raw_mutton: 2 });
  assert.deepEqual(rollMobFoodLoot("zombie", () => 0.999), { rotten_flesh: 2 });
  assert.deepEqual(rollMobFoodLoot("unknown_mob", () => 0), {});
});

test("zero-minimum loot may yield no item and random samples are bounded", () => {
  assert.deepEqual(rollMobFoodLoot("rabbit", () => 0), {});
  assert.deepEqual(rollMobFoodLoot("rabbit", () => 0.75), { raw_rabbit: 1 });
  assert.deepEqual(rollMobFoodLoot("zombie", () => NaN), {});
  assert.deepEqual(rollMobFoodLoot("zombie", () => 1), { rotten_flesh: 2 });
});

test("loot merge is copy-on-write, capped, and ignores invalid keys/counts", () => {
  const source = { raw_beef: 998, rotten_flesh: 999 };
  const merged = applyMobFoodLoot(source, { raw_beef: 5, rotten_flesh: 1, not_food: 8, raw_mutton: -2 });
  assert.deepEqual(merged, { foodCounts: { raw_beef: 999, rotten_flesh: 999 }, changed: true });
  assert.deepEqual(source, { raw_beef: 998, rotten_flesh: 999 });
  assert.equal(applyMobFoodLoot(source, { raw_beef: 4 }).changed, true);
  assert.equal(applyMobFoodLoot(source, { rotten_flesh: 4 }).changed, false);
});

test("prototype material loot produces real material entries for common hostile mobs", async () => {
  assert.deepEqual(rollMobMaterialLoot("skeleton", () => 0.999), { bone: 2, arrow: 2 });
  assert.deepEqual(rollMobMaterialLoot("creeper", () => 0.999), { gunpowder: 2 });
  const spiderRolls = [0.999, 0, 0.999];
  assert.deepEqual(rollMobMaterialLoot("spider", () => spiderRolls.shift() ?? 0), { string: 2, spider_eye: 1 });
  assert.deepEqual(rollMobMaterialLoot("enderman", () => 0.999), { ender_pearl: 1 });
  assert.deepEqual(rollMobMaterialLoot("unknown_mob", () => 0), {});
});

test("prototype material loot is wired to valid runtime item identifiers", async () => {
  const { rollMobMaterialLoot } = await import("../shared/mob-loot.js");
  const { MINECRAFT_ITEM_TO_RUNTIME_ID } = await import("../shared/minecraft-item-runtime.js");
  const { readFileSync } = await import("node:fs");
  const foodSource = readFileSync(new URL("../shared/food.ts", import.meta.url), "utf8");
  for (const id of ["raw_cod", "raw_salmon", "raw_tropical_fish", "cooked_cod", "cooked_salmon", "cooked_pork", "cooked_chicken", "cooked_mutton", "cooked_rabbit"]) assert.match(foodSource, new RegExp(`id: "${id}"`));
  for (const [key, count] of Object.entries(rollMobMaterialLoot("guardian", () => 0.999))) {
    assert.ok(count > 0, key);
    assert.ok(Number.isInteger(MINECRAFT_ITEM_TO_RUNTIME_ID[`minecraft:${key}`]), key);
  }
});


test("loot registries cover every mob profile and only use registered runtime item IDs", async () => {
  const { MOB_PROFILES } = await import("../shared/mob-ai.js");
  const { MINECRAFT_ITEM_TO_RUNTIME_ID } = await import("../shared/minecraft-item-runtime.js");
  const mobTypes = Object.keys(MOB_PROFILES);
  assert.ok(mobTypes.length >= 80);
  for (const type of mobTypes) {
    assert.ok(Object.hasOwn(MOB_FOOD_LOOT, type), `missing food table: ${type}`);
    assert.ok(Object.hasOwn(MOB_MATERIAL_LOOT, type), `missing material table: ${type}`);
    for (const entry of MOB_MATERIAL_LOOT[type]) {
      assert.ok(MOB_MATERIAL_ITEM_IDS.includes(entry.itemId), `unregistered loot name: ${entry.itemId}`);
      assert.ok(Number.isInteger(MINECRAFT_ITEM_TO_RUNTIME_ID[`minecraft:${entry.itemId}`]), `missing runtime item: ${entry.itemId}`);
    }
  }
});

test("looting enchantment increases bounded material drops", () => {
  assert.deepEqual(rollMobMaterialLoot("skeleton", () => 0.999, 2), { bone: 4, arrow: 4 });
  assert.deepEqual(rollMobMaterialLoot("spider", () => 0.999), { string: 2 });
});
