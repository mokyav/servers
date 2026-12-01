import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MobModels } from "../src/client/mobs";

test("MobModels skips per-frame animation for entities outside render distance", () => {
  const hiddenRoot = {
    visible: false,
    position: { x: 0, y: 0, z: 0 },
    rotation: { y: 0 },
    userData: {},
  };
  const visibleRoot = {
    visible: true,
    position: { x: 0, y: 0, z: 0 },
    rotation: { y: 0 },
    userData: {},
  };
  const makeEntry = (root: typeof hiddenRoot) => ({
    root,
    info: { x: 10, y: 5, z: -4, yaw: 1 },
    legs: [],
  });
  const models = Object.create(MobModels.prototype) as any;
  models.entries = new Map([
    ["hidden", makeEntry(hiddenRoot)],
    ["visible", makeEntry(visibleRoot)],
  ]);

  models.update(2);

  assert.deepEqual(hiddenRoot.position, { x: 10, y: 5, z: -4 }, "hidden entities should keep their transforms current");
  assert.equal(hiddenRoot.rotation.y, 1);
  assert.ok(visibleRoot.position.x > 0, "visible entities should continue interpolating");
  assert.equal(visibleRoot.rotation.y, 1);
});

test("the frame loop applies Mob visibility culling before animation updates", () => {
  const source = readFileSync(new URL("../src/client/main.ts", import.meta.url), "utf8");
  const cull = source.indexOf("this.mobModels.setRenderDistance?.(");
  const update = source.indexOf("this.mobModels.update(");
  assert.ok(cull >= 0, "render-distance culling must be wired into the frame loop");
  assert.ok(update > cull, "visibility must be updated before the Mob animation loop");
});

test("End crystal beam vectors are reused instead of allocated on every animation frame", () => {
  const source = readFileSync(new URL("../src/client/mobs.ts", import.meta.url), "utf8");
  const start = source.indexOf(" update(t:number){");
  const end = source.indexOf("\n target(camera", start);
  assert.ok(start >= 0 && end > start, "MobModels.update must exist");
  const update = source.slice(start, end);
  assert.match(source, /beamDirection:beam\?new THREE\.Vector3\(\):undefined/);
  assert.match(update, /e\.beamDirection/);
  assert.doesNotMatch(update, /new THREE\.Vector3\(/, "the frame update must reuse preallocated vectors");
});
