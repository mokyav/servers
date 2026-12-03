import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mobSource = readFileSync(path.join(root, "src/client/mobs.ts"), "utf8");

test("cow model has four separate legs with a visible gap between every pair", () => {
  const cowStart = mobSource.indexOf(" cow:[");
  const chickenStart = mobSource.indexOf(" chicken:[", cowStart);
  assert.ok(cowStart >= 0 && chickenStart > cowStart, "cow model block must exist");

  const cowBlock = mobSource.slice(cowStart, chickenStart);
  const legs = [...cowBlock.matchAll(/size:\[([^\]]+)\],pos:\[([^\]]+)\],uv:\[[^\]]+\],leg:true(?:,mirrorX:true)?/g)]
    .map((match) => ({
      size: match[1].split(",").map(Number),
      pos: match[2].split(",").map(Number),
    }));

  assert.equal(legs.length, 4, "cow must have exactly four legs");
  for (const leg of legs) assert.deepEqual(leg.size, [4, 12, 4]);

  assert.deepEqual([...new Set(legs.map((leg) => leg.pos[0]))].sort((a, b) => a - b), [-4, 4]);
  assert.deepEqual([...new Set(legs.map((leg) => leg.pos[2]))].sort((a, b) => a - b), [-4, 4]);

  // Each pair must have at least a 1px horizontal gap, not merely touch at a shared face.
  for (let i = 0; i < legs.length; i++) {
    for (let j = i + 1; j < legs.length; j++) {
      const dx = Math.abs(legs[i].pos[0] - legs[j].pos[0]);
      const dz = Math.abs(legs[i].pos[2] - legs[j].pos[2]);
      assert.ok(dx >= 5 || dz >= 5, `cow legs ${i} and ${j} overlap or touch: dx=${dx}, dz=${dz}`);
    }
  }
});
