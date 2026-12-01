import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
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

  assert.deepEqual(hiddenRoot.position, { x: 0, y: 0, z: 0 });
  assert.equal(hiddenRoot.rotation.y, 0);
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

test("removing a Mob releases its owned geometries without disposing shared materials", () => {
  const root = new THREE.Group();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshBasicMaterial();
  root.add(new THREE.Mesh(geometry, material));
  const scene = new THREE.Group();
  scene.add(root);

  let geometryDisposals = 0;
  let materialDisposals = 0;
  geometry.addEventListener("dispose", () => geometryDisposals++);
  material.addEventListener("dispose", () => materialDisposals++);

  const models = Object.create(MobModels.prototype) as any;
  models.group = scene;
  models.entries = new Map([["mob-1", { root, info: {}, legs: [] }]]);

  models.remove("mob-1");

  assert.equal(scene.children.length, 0);
  assert.equal(models.entries.size, 0);
  assert.equal(geometryDisposals, 1, "the removed Mob's geometry should be released");
  assert.equal(materialDisposals, 0, "cached/shared materials must remain available to other Mobs");
});
