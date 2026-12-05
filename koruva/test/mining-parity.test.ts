import test from "node:test";
import assert from "node:assert/strict";
import { B, BLOCKS, MINECRAFT_ITEM_TO_RUNTIME_ID } from "../shared/blocks";
import { miningTimeSeconds } from "../shared/gameplay.js";

const pickaxe = MINECRAFT_ITEM_TO_RUNTIME_ID["minecraft:diamond_pickaxe"];
const helmet = MINECRAFT_ITEM_TO_RUNTIME_ID["minecraft:diamond_helmet"];
const boots = MINECRAFT_ITEM_TO_RUNTIME_ID["minecraft:diamond_boots"];

function closeTo(actual: number, expected: number, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);
}

test("mining uses Aqua Affinity only from the helmet slot", () => {
  const dry = miningTimeSeconds(B.STONE, B, [], pickaxe, BLOCKS, {}, [0, 0, 0, 0], false, false);
  const underwaterWithoutHelmet = miningTimeSeconds(B.STONE, B, [], pickaxe, BLOCKS, {}, [0, 0, 0, 0], true, false);
  const helmetEnchants = { [String(helmet)]: { aqua_affinity: 1 } };
  const bootsEnchants = { [String(boots)]: { aqua_affinity: 1 } };
  const underwaterWithHelmet = miningTimeSeconds(B.STONE, B, [], pickaxe, BLOCKS, helmetEnchants, [helmet, 0, 0, 0], true, false);
  const underwaterWithBoots = miningTimeSeconds(B.STONE, B, [], pickaxe, BLOCKS, bootsEnchants, [0, 0, 0, boots], true, false);

  closeTo(underwaterWithoutHelmet, dry * 5);
  closeTo(underwaterWithHelmet, dry);
  closeTo(underwaterWithBoots, underwaterWithoutHelmet);
});

test("mining receives the airborne slowdown independently from water", () => {
  const grounded = miningTimeSeconds(B.STONE, B, [], pickaxe, BLOCKS, {}, [0, 0, 0, 0], false, false);
  const airborne = miningTimeSeconds(B.STONE, B, [], pickaxe, BLOCKS, {}, [0, 0, 0, 0], false, true);
  closeTo(airborne, grounded * 5);
});
