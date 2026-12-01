import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(new URL("../src/client/main.ts", import.meta.url), "utf8");

function methodBody(startMarker: string, endMarker: string) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `Could not find method range: ${startMarker}`);
  return source.slice(start, end);
}

test("normal block placement plays its placement sound through setLocal", () => {
  const setLocal = methodBody("  setLocal(x: number", "  private addSoloBlockDrop(");
  assert.match(setLocal, /this\.blockChangeSound\(previous, b, x, y, z, true\)/);
});

test("door placement plays exactly one sound for its two block cells in solo and room modes", () => {
  const placeDoor = methodBody("  private placeDoor(", "  private placeBed(");
  assert.match(placeDoor, /this\.blockChangeSound\(lowerCurrent, lower, x, y, z, true\)/);
  assert.equal((placeDoor.match(/this\.blockChangeSound\(/g) ?? []).length, 1);
  assert.match(placeDoor, /this\.net\.send\(\{ t: "place-door"/);
});

test("bed placement plays exactly one sound for its two block cells in solo and room modes", () => {
  const placeBed = methodBody("  private placeBed(", "  doPlace() {");
  assert.match(placeBed, /this\.blockChangeSound\(footCurrent, footId, x, y, z, true\)/);
  assert.equal((placeBed.match(/this\.blockChangeSound\(/g) ?? []).length, 1);
  assert.match(placeBed, /this\.net\.send\(\{ t: "place-bed"/);
});
