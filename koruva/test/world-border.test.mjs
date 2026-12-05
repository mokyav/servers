import test from "node:test";
import assert from "node:assert/strict";
import { MAX_COORD, WORLD_HEIGHT } from "../shared/constants.ts";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("horizontal world border matches Minecraft Java 26.3", () => {
  assert.equal(MAX_COORD, 29_999_984);
  assert.equal(WORLD_HEIGHT, 128);
});

test("client world keeps chunk identities collision-free beyond the old 16-bit chunk range", () => {
  const world = read("../src/client/world.ts");
  assert.match(world, /export const chunkKey = \(cx: number, cz: number\) => `\$\{cx\},\$\{cz\}`/);
  assert.doesNotMatch(world, /65536|32768/);
  assert.match(world, /Map<string, Chunk>/);
  assert.match(world, /Map<string, Map<number, number>>/);
  assert.match(world, /const separator = key\.indexOf\(","\)/);
});

test("solo movement and saved edits share the expanded world border", () => {
  const main = read("../src/client/main.ts");
  const world = read("../src/client/world.ts");
  const saveValidation = read("../shared/dimension-state.js");
  assert.match(main, /const boundedX = Math\.max\(-MAX_COORD, Math\.min\(MAX_COORD, b\.x\)\)/);
  assert.match(main, /const boundedZ = Math\.max\(-MAX_COORD, Math\.min\(MAX_COORD, b\.z\)\)/);
  assert.match(world, /Math\.abs\(x\) > MAX_COORD \|\| Math\.abs\(z\) > MAX_COORD/);
  assert.match(saveValidation, /import \{ MAX_COORD \} from "\.\/constants\.ts"/);
  assert.match(saveValidation, /const MIN_BLOCK_COORD = -MAX_COORD/);
  assert.match(saveValidation, /const MAX_BLOCK_COORD = MAX_COORD/);
});
