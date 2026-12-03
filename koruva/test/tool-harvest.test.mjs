import test from "node:test";
import assert from "node:assert/strict";
import { MINECRAFT_ITEM_TO_RUNTIME_ID } from "../shared/minecraft-item-runtime.js";
import { canHarvestBlock, getBlockDrop, miningTimeSeconds } from "../shared/gameplay.js";

const B = { AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, COBBLE: 4, LEAVES: 5, WATER: 6, BEDROCK: 7,
  GRAVEL: 8, COAL_ORE: 9, IRON_ORE: 10, GOLD_ORE: 11, ORE: 12, LAVA: 13, OBSIDIAN: 14 };
const ids = { wooden: 1000, golden: 1001, stone: 1002, copper: 1003, iron: 1004, diamond: 1005, netherite: 1006 };
const blocks = [];
const defineBlock = (id, key, hardness, mineableBy = [], required = false, minimumToolTier = 0) => {
  blocks[id] = { key: `minecraft:${key}`, itemId: id, hardness, mineableBy, requiresCorrectToolForDrops: required, minimumToolTier };
};
defineBlock(B.GRASS, "grass_block", 0.6, ["shovel"]);
defineBlock(B.DIRT, "dirt", 0.5, ["shovel"]);
defineBlock(B.STONE, "stone", 1.5, ["pickaxe"], true);
defineBlock(B.COBBLE, "cobblestone", 2, ["pickaxe"], true);
defineBlock(B.LEAVES, "oak_leaves", 0.2, ["hoe"]);
defineBlock(B.WATER, "water", 100);
defineBlock(B.BEDROCK, "bedrock", -1);
defineBlock(B.GRAVEL, "gravel", 0.6, ["shovel"]);
defineBlock(B.COAL_ORE, "coal_ore", 3, ["pickaxe"], true);
defineBlock(B.IRON_ORE, "iron_ore", 3, ["pickaxe"], true, 1);
defineBlock(B.GOLD_ORE, "gold_ore", 3, ["pickaxe"], true, 2);
defineBlock(B.ORE, "diamond_ore", 3, ["pickaxe"], true, 2);
defineBlock(B.OBSIDIAN, "obsidian", 50, ["pickaxe"], true, 3);
for (const [material, id] of Object.entries(ids)) {
  const name = material === "golden" ? "golden" : material;
  blocks[id] = { key: `minecraft:${name}_pickaxe` };
}
blocks[1010] = { key: "minecraft:wooden_axe" };
const item = key => MINECRAFT_ITEM_TO_RUNTIME_ID[`minecraft:${key}`] || 0;
const blockItemId = id => id + 500;

test("Java 26.3 harvest tiers include wood/gold, stone/copper, iron, diamond and netherite", () => {
  assert.equal(canHarvestBlock(B.STONE, 0, B, blocks), false);
  assert.equal(canHarvestBlock(B.STONE, ids.wooden, B, blocks), true);
  assert.equal(canHarvestBlock(B.COAL_ORE, ids.golden, B, blocks), true);
  assert.equal(canHarvestBlock(B.IRON_ORE, ids.wooden, B, blocks), false);
  assert.equal(canHarvestBlock(B.IRON_ORE, ids.stone, B, blocks), true);
  assert.equal(canHarvestBlock(B.IRON_ORE, ids.copper, B, blocks), true);
  assert.equal(canHarvestBlock(B.GOLD_ORE, ids.copper, B, blocks), false);
  assert.equal(canHarvestBlock(B.GOLD_ORE, ids.iron, B, blocks), true);
  assert.equal(canHarvestBlock(B.OBSIDIAN, ids.iron, B, blocks), false);
  assert.equal(canHarvestBlock(B.OBSIDIAN, ids.diamond, B, blocks), true);
  assert.equal(canHarvestBlock(B.OBSIDIAN, ids.netherite, B, blocks), true);
});

test("tool suitability is independent from harvest tier and uses material mining speed", () => {
  assert.equal(canHarvestBlock(B.GRAVEL, 0, B, blocks), true);
  assert.equal(canHarvestBlock(B.STONE, 1010, B, blocks), false);
  // Wood pickaxe speed is 2; copper pickaxe speed is 5, matching ToolMaterial.
  const woodTime = miningTimeSeconds(B.STONE, B, [], ids.wooden, blocks);
  const copperTime = miningTimeSeconds(B.IRON_ORE, B, [], ids.copper, blocks);
  assert.ok(Math.abs(woodTime - 1.125) < 1e-9);
  assert.ok(Math.abs(copperTime - 0.9) < 1e-9);
});

test("block destroy progress follows vanilla divisors and environmental modifiers", () => {
  const handTime = miningTimeSeconds(B.STONE, B, [], 0, blocks);
  const pickaxeTime = miningTimeSeconds(B.STONE, B, [], ids.wooden, blocks);
  assert.equal(handTime, 7.5);
  assert.equal(pickaxeTime, 1.125);
  assert.equal(miningTimeSeconds(B.STONE, B, [], ids.wooden, blocks, {}, [], true), 5.625);
  assert.equal(miningTimeSeconds(B.STONE, B, [], ids.wooden, blocks, {}, [], false, false), 5.625);
  assert.equal(miningTimeSeconds(B.BEDROCK, B, [], ids.diamond, blocks), Infinity);
  assert.equal(miningTimeSeconds(B.GRASS, B, [], 0, blocks), 0.9);
});

test("survival drops return resources only when the held tool can harvest", () => {
  assert.equal(getBlockDrop(B.COAL_ORE, B, blockItemId, ids.wooden, blocks), item("coal"));
  assert.equal(getBlockDrop(B.IRON_ORE, B, blockItemId, ids.wooden, blocks), 0);
  assert.equal(getBlockDrop(B.IRON_ORE, B, blockItemId, ids.copper, blocks), item("raw_iron"));
  assert.equal(getBlockDrop(B.GOLD_ORE, B, blockItemId, ids.iron, blocks), item("raw_gold"));
  assert.equal(getBlockDrop(B.STONE, B, blockItemId, 0, blocks), 0);
  assert.equal(getBlockDrop(B.STONE, B, blockItemId, ids.wooden, blocks), blockItemId(B.COBBLE));
});

test("special block drops and gravel chance are deterministic in tests", () => {
  assert.equal(getBlockDrop(B.GRAVEL, B, blockItemId, 0, blocks, () => 0.05), item("flint"));
  assert.equal(getBlockDrop(B.GRAVEL, B, blockItemId, 0, blocks, () => 0.5), blockItemId(B.GRAVEL));
  assert.equal(getBlockDrop(B.LEAVES, B, blockItemId, ids.wooden, blocks), 0);
  assert.equal(getBlockDrop(B.WATER, B, blockItemId, 0, blocks), 0);
});

test("legacy three-argument drop calls remain backward compatible", () => {
  assert.equal(getBlockDrop(B.STONE, B, blockItemId), blockItemId(B.COBBLE));
  assert.equal(getBlockDrop(B.GRASS, B, blockItemId), blockItemId(B.DIRT));
});
