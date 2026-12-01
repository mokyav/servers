import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("DropEntities updates its map directly instead of allocating a per-frame snapshot", () => {
  const source = readFileSync(new URL("../src/client/drops.ts", import.meta.url), "utf8");
  const start = source.indexOf("update(dt: number, world:");
  const end = source.indexOf("\n    return out;\n  }", start);
  assert.ok(start >= 0 && end > start, "DropEntities.update must exist");
  const update = source.slice(start, end);
  assert.match(update, /for \(const d of this\.map\.values\(\)\)/);
  assert.doesNotMatch(update, /Array\.from\(this\.map\.values\(\)\)/);
});
