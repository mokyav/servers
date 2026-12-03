import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MINECRAFT_ITEM_TO_RUNTIME_ID } from "../shared/minecraft-item-runtime.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const food = read("../shared/food.ts");
const catalog = read("../shared/minecraft-item-catalog.js");
const html = read("../src/client/index.html");
const css = read("../src/client/style.css");
const main = read("../src/client/main.ts");
const worker = read("../src/worker/room.ts");
const commands = read("../shared/commands.ts");

test("all food property identifiers map to real 26.3 inventory items", () => {
  const definitions = food.split("export const FOOD_DEFS:")[1].split("\n};")[0];
  const ids = [...definitions.matchAll(/^\s{2}([a-z_]+): \{ id:/gm)].map((match) => match[1]);
  const mapping = food.split("export const FOOD_ITEM_KEYS")[1].split("const FOOD_ID_BY_ITEM_KEY")[0];
  const pairs = [...mapping.matchAll(/^\s{2}([a-z_]+): "([a-z_]+)",?$/gm)].map((match) => [match[1], match[2]]);
  assert.deepEqual(new Set(pairs.map(([id]) => id)), new Set(ids));
  for (const [, itemKey] of pairs) {
    assert.ok(catalog.includes(`"minecraft:${itemKey}"`), `missing catalog item: ${itemKey}`);
    const runtimeId = MINECRAFT_ITEM_TO_RUNTIME_ID[`minecraft:${itemKey}`];
    assert.ok(Number.isSafeInteger(runtimeId) && runtimeId > 0, `missing runtime id: ${itemKey}`);
  }
});

test("survival inventory no longer renders the old food panel or its headings", () => {
  assert.ok(!html.includes('<strong>持ち物</strong>'));
  assert.ok(!html.includes('id="mc-inventory-title"'));
  assert.ok(!html.includes('id="food-items"'));
  assert.ok(!css.includes("#food-items"));
  assert.ok(!css.includes(".food-button"));
});

test("player preview is fitted and centered inside the vanilla player area", () => {
  assert.match(css, /#inventory-player-preview \{ position: absolute; left: 104px; top: 25px; width: 64px; height: 112px;/);
});

test("right-click food use is held, interruptible and does not invoke placement", () => {
  assert.match(main, /this\.net\.send\(\{ t: "eat", foodId, itemId, slotKey \}\)/);
  assert.match(main, /this\.net\.send\(\{ t: "eat-stop" \}\)/);
  assert.match(main, /remainingTicks -= Math\.max\(0, dt\) \* 20/);
  assert.match(main, /!this\.foodUseSlotKey && now - this\.lastPlace > 220/);
});

test("worker migrates legacy food counts, validates held slots and removes givefood", () => {
  assert.match(worker, /migrateLegacyFoodInventory\(ws, me\)/);
  assert.match(worker, /case "eat-stop"/);
  assert.match(worker, /consumeInventoryFoodItem\(ws, st, slotKey, itemId\)/);
  assert.match(worker, /applyFood\(st\.vitals, foodId, Math\.random, false\)/);
  assert.match(worker, /spawnMobFoodDrops\(target, me\.dimensionId, lootingLevel\)/);
  assert.ok(!worker.includes('cmd === "givefood"'));
  assert.ok(!commands.includes('"givefood"'));
  assert.ok(!commands.includes('case "givefood"'));
});
