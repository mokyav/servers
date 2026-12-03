import test from "node:test";
import assert from "node:assert/strict";
import { minecraft26BlockMiningMetadata, minecraft26ToolTier } from "../shared/minecraft-26.3-block-mining.js";
import { toolKindForItemId, miningSpeedMultiplier } from "../shared/item-mechanics.js";

test("Minecraft 26.3 block hardness and tool tags cover common survival blocks", () => {
  const stone = minecraft26BlockMiningMetadata("minecraft:stone");
  assert.equal(stone.hardness, 1.5);
  assert.equal(stone.requiresCorrectToolForDrops, true);
  assert.ok(stone.mineableBy.includes("pickaxe"));
  const oak = minecraft26BlockMiningMetadata("minecraft:oak_planks");
  assert.equal(oak.hardness, 2);
  assert.ok(oak.mineableBy.includes("axe"));
  const grass = minecraft26BlockMiningMetadata("minecraft:grass_block");
  assert.equal(grass.hardness, 0.6);
  assert.ok(grass.mineableBy.includes("shovel"));
  const diamond = minecraft26BlockMiningMetadata("minecraft:diamond_ore");
  assert.equal(diamond.minimumToolTier, 2);
});

test("block-state variants use the same mining data as their base block", () => {
  for (const state of ["minecraft:oak_stairs_north_bottom_straight", "minecraft:oak_stairs_east_top_outer_left"]) {
    const metadata = minecraft26BlockMiningMetadata(state);
    assert.equal(metadata.hardness, 2);
    assert.ok(metadata.mineableBy.includes("axe"));
  }
});

test("tool material tiers and copper tool speeds match Minecraft 26.3", () => {
  assert.equal(minecraft26ToolTier("minecraft:wooden_pickaxe"), 0);
  assert.equal(minecraft26ToolTier("minecraft:golden_pickaxe"), 0);
  assert.equal(minecraft26ToolTier("minecraft:stone_pickaxe"), 1);
  assert.equal(minecraft26ToolTier("minecraft:copper_pickaxe"), 1);
  assert.equal(minecraft26ToolTier("minecraft:iron_pickaxe"), 2);
  assert.equal(minecraft26ToolTier("minecraft:diamond_pickaxe"), 3);
  assert.equal(minecraft26ToolTier("minecraft:netherite_pickaxe"), 4);
  const blocks = [];
  blocks[1] = { key: "minecraft:stone", mineableBy: ["pickaxe"] };
  for (const [id, key] of [[2,"wooden_pickaxe"],[3,"stone_pickaxe"],[4,"copper_pickaxe"],[5,"iron_pickaxe"],[6,"golden_pickaxe"]]) {
    blocks[id] = { key: `minecraft:${key}` };
  }
  assert.equal(toolKindForItemId(4, blocks), "pickaxe");
  assert.equal(miningSpeedMultiplier(1, 2, blocks), 2);
  assert.equal(miningSpeedMultiplier(1, 3, blocks), 4);
  assert.equal(miningSpeedMultiplier(1, 4, blocks), 5);
  assert.equal(miningSpeedMultiplier(1, 5, blocks), 6);
  assert.equal(miningSpeedMultiplier(1, 6, blocks), 12);
});
