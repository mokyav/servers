import assert from "node:assert/strict";
import { BLOCKS } from "../shared/blocks";
import { parseBlockCoordinate, parseBlockStateSpec } from "../shared/blockstate.js";

const defaultStairs = parseBlockStateSpec("oak_stairs");
assert.equal(defaultStairs.ok, true);
if (defaultStairs.ok) {
  assert.equal(BLOCKS[defaultStairs.value.id].state?.facing, "north");
  assert.equal(BLOCKS[defaultStairs.value.id].state?.half, "bottom");
  assert.equal(BLOCKS[defaultStairs.value.id].state?.shape, "straight");
}

const eastStairs = parseBlockStateSpec("oak_stairs[facing=east]");
assert.equal(eastStairs.ok, true);
if (eastStairs.ok) {
  assert.equal(BLOCKS[eastStairs.value.id].state?.facing, "east");
  assert.equal(BLOCKS[eastStairs.value.id].state?.half, "bottom");
  assert.equal(BLOCKS[eastStairs.value.id].state?.shape, "straight");
}

const topStairs = parseBlockStateSpec("minecraft:oak_stairs[facing=west,half=top,shape=outer_right,waterlogged=true]");
assert.equal(topStairs.ok, true);
if (topStairs.ok) {
  assert.equal(BLOCKS[topStairs.value.id].state?.facing, "west");
  assert.equal(BLOCKS[topStairs.value.id].state?.half, "top");
  assert.equal(BLOCKS[topStairs.value.id].state?.shape, "outer_right");
  assert.equal(BLOCKS[topStairs.value.id].state?.waterlogged, true);
}

const oakFence = parseBlockStateSpec("oak_fence[north=true,east=false,waterlogged=true]");
assert.equal(oakFence.ok, true);
if (oakFence.ok) {
  assert.equal(BLOCKS[oakFence.value.id].state?.connections, 1);
  assert.equal(BLOCKS[oakFence.value.id].state?.waterlogged, true);
}

const trapdoor = parseBlockStateSpec("oak_trapdoor[facing=south,powered=true,waterlogged=true]");
assert.equal(trapdoor.ok, true);
if (trapdoor.ok) {
  assert.equal(BLOCKS[trapdoor.value.id].state?.powered, true);
  assert.equal(BLOCKS[trapdoor.value.id].state?.waterlogged, true);
}

assert.equal(parseBlockStateSpec("oak_stairs[facing=up]").ok, false);
assert.equal(parseBlockStateSpec("oak_stairs[unknown=true]").ok, false);
assert.equal(parseBlockStateSpec("oak_stairs[facing=east,facing=west]").ok, false);
assert.equal(parseBlockStateSpec("oak_fence[connections=3]").ok, false);
assert.equal(parseBlockStateSpec("not_a_real_block").ok, false);
assert.equal(parseBlockStateSpec("oak_stairs[]").ok, false);
assert.equal(parseBlockStateSpec("moss_block").ok, true);
assert.equal(parseBlockStateSpec("pale_moss_carpet[bottom=false]").ok, false);
assert.equal(parseBlockStateSpec("pale_moss_carpet[bottom=false,east=none,north=none,south=none,west=none]").ok, true);

assert.equal(parseBlockCoordinate("~", 12.9), 12);
assert.equal(parseBlockCoordinate("~1.2", 12.9), 14);
assert.equal(parseBlockCoordinate("-1.2", 0), -2);
assert.equal(parseBlockCoordinate("NaN", 0), null);
assert.equal(parseBlockCoordinate("~nope", 0), null);
console.log("blockstate parser tests passed");
