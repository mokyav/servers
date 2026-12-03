import test from "node:test";
import assert from "node:assert/strict";
import {
  getMinecraftBlockHardness, minecraftBlockRequiresCorrectTool,
  minecraftBlockIsMineableBy, MINECRAFT_26_3_MINING_DATA_COUNTS,
} from "../shared/minecraft-26.3-block-mining-data.js";
import { canHarvestBlock, miningTimeSeconds } from "../shared/gameplay.js";
import { miningSpeedMultiplier } from "../shared/item-mechanics.js";

const B = { STONE: 1, OAK_LOG: 2, IRON_ORE: 3, GOLD_ORE: 4, DIAMOND_ORE: 5, OBSIDIAN: 6, BEDROCK: 99 };
const blocks = [
  undefined,
  { key: "minecraft:stone" },
  { key: "minecraft:oak_log" },
  { key: "minecraft:iron_ore" },
  { key: "minecraft:gold_ore" },
  { key: "minecraft:diamond_ore" },
  { key: "minecraft:obsidian" },
  { key: "minecraft:wooden_pickaxe" },
  { key: "minecraft:stone_pickaxe" },
  { key: "minecraft:copper_pickaxe" },
  { key: "minecraft:iron_pickaxe" },
  { key: "minecraft:golden_pickaxe" },
  { key: "minecraft:diamond_pickaxe" },
  { key: "minecraft:netherite_pickaxe" },
  { key: "minecraft:wooden_axe" },
  { key: "minecraft:wooden_shovel" },
  { key: "minecraft:wooden_hoe" },
];

test("26.3 source data contains the extracted block, harvest and tool tag sets", () => {
  assert.equal(MINECRAFT_26_3_MINING_DATA_COUNTS.blocks, 878);
  assert.equal(MINECRAFT_26_3_MINING_DATA_COUNTS.requiresCorrectTool, 294);
  assert.deepEqual(MINECRAFT_26_3_MINING_DATA_COUNTS.mineable, { pickaxe: 542, axe: 304, shovel: 36, hoe: 33 });
  assert.deepEqual(MINECRAFT_26_3_MINING_DATA_COUNTS.needs, { stone: 91, iron: 12, diamond: 5 });
  assert.equal(getMinecraftBlockHardness("minecraft:stone"), 1.5);
  assert.equal(getMinecraftBlockHardness("minecraft:oak_log"), 2);
  assert.equal(getMinecraftBlockHardness("minecraft:oak_leaves"), 0.2);
  assert.equal(getMinecraftBlockHardness("minecraft:glass"), 0.3);
  assert.equal(getMinecraftBlockHardness("minecraft:obsidian"), 50);
  assert.equal(getMinecraftBlockHardness("minecraft:bedrock"), -1);
  assert.equal(minecraftBlockRequiresCorrectTool("minecraft:iron_ore"), true);
  assert.equal(minecraftBlockIsMineableBy("minecraft:oak_log", "axe"), true);
  assert.equal(minecraftBlockIsMineableBy("minecraft:oak_log", "pickaxe"), false);
});

test("26.3 harvest checks use each tool's exact incorrect-for-material tags", () => {
  assert.equal(canHarvestBlock(B.STONE, 0, B, blocks), false);
  assert.equal(canHarvestBlock(B.STONE, 7, B, blocks), true);
  assert.equal(canHarvestBlock(B.STONE, 8, B, blocks), true);
  assert.equal(canHarvestBlock(B.IRON_ORE, 7, B, blocks), false);
  assert.equal(canHarvestBlock(B.IRON_ORE, 8, B, blocks), true);
  assert.equal(canHarvestBlock(B.IRON_ORE, 9, B, blocks), true);
  assert.equal(canHarvestBlock(B.GOLD_ORE, 8, B, blocks), false);
  assert.equal(canHarvestBlock(B.GOLD_ORE, 10, B, blocks), true);
  assert.equal(canHarvestBlock(B.DIAMOND_ORE, 10, B, blocks), true);
  assert.equal(canHarvestBlock(B.OBSIDIAN, 10, B, blocks), false);
  assert.equal(canHarvestBlock(B.OBSIDIAN, 12, B, blocks), true);
  assert.equal(canHarvestBlock(B.OAK_LOG, 0, B, blocks), true);
});

test("26.3 mining speed is tag-based and includes copper and netherite tiers", () => {
  assert.equal(miningSpeedMultiplier(B.STONE, 7, blocks), 2);
  assert.equal(miningSpeedMultiplier(B.STONE, 8, blocks), 4);
  assert.equal(miningSpeedMultiplier(B.STONE, 9, blocks), 5);
  assert.equal(miningSpeedMultiplier(B.STONE, 10, blocks), 6);
  assert.equal(miningSpeedMultiplier(B.STONE, 11, blocks), 12);
  assert.equal(miningSpeedMultiplier(B.STONE, 12, blocks), 8);
  assert.equal(miningSpeedMultiplier(B.STONE, 13, blocks), 9);
  assert.equal(miningSpeedMultiplier(B.STONE, 14, blocks), 1);
  assert.equal(miningSpeedMultiplier(B.OAK_LOG, 14, blocks), 2);
  assert.equal(miningSpeedMultiplier(B.OAK_LOG, 7, blocks), 1);
});

test("mining time uses hardness, correct-tool factor, haste, fatigue, water and airborne penalties", () => {
  const hand = miningTimeSeconds(B.STONE, B, [], 0, blocks);
  const wood = miningTimeSeconds(B.STONE, B, [], 7, blocks);
  const stone = miningTimeSeconds(B.STONE, B, [], 8, blocks);
  assert.equal(hand, 7.5);
  assert.equal(wood, 1.125);
  assert.equal(stone, 0.5625);
  assert.equal(miningTimeSeconds(B.BEDROCK, B, [], 8, blocks), Infinity);
  assert.equal(miningTimeSeconds(B.IRON_ORE, B, [], 7, blocks), 7.5);
  assert.equal(miningTimeSeconds(B.IRON_ORE, B, [], 8, blocks), 1.125);
  assert.equal(miningTimeSeconds(B.STONE, B, [], 8, blocks, {}, [], true), stone * 5);
  assert.equal(miningTimeSeconds(B.STONE, B, [], 8, blocks, {}, [], false, true), stone * 5);
  const haste = miningTimeSeconds(B.STONE, B, [{ effectId: "haste", amplifier: 0, durationTicks: 100 }], 8, blocks);
  const fatigue = miningTimeSeconds(B.STONE, B, [{ effectId: "mining_fatigue", amplifier: 0, durationTicks: 100 }], 8, blocks);
  assert.ok(haste < stone);
  assert.ok(fatigue > stone);
});
