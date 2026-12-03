import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mobs = readFileSync(new URL("../src/client/mobs.ts", import.meta.url), "utf8");
const ui = readFileSync(new URL("../src/client/ui.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/client/style.css", import.meta.url), "utf8");

test("mob leg animation follows actual horizontal movement and eases to idle", () => {
  assert.match(mobs, /movedDistance=Math\.hypot\(movedX,movedZ\)/);
  assert.match(mobs, /targetWalkAmount=Math\.max\(0,Math\.min\(1,movementSpeed\/1\.8\)\)/);
  assert.match(mobs, /walkPhase\+=movedDistance\*8\.5/);
  assert.match(mobs, /Math\.sin\(e\.walkPhase\+diagonal\)\*\.72\*e\.walkAmount/);
  assert.match(mobs, /e\.warden\.legs\.forEach\(\(g,i\)=>\{g\.rotation\.x=Math\.sin\(e\.walkPhase\+\(i%2\)\*Math\.PI\)\*\.72\*e\.walkAmount/);
  assert.match(mobs, /legBaseRotations/);
});

test("zero hunger applies the same shake animation used by the heart HUD", () => {
  assert.match(ui, /safe===0\?" shake":""/);
  assert.match(css, /#hearts \.shake,#hunger \.shake\{animation:heart-shake/);
});
