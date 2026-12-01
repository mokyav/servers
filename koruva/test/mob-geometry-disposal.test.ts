import assert from "node:assert/strict";
import * as THREE from "three";
import { test } from "node:test";
import { MobModels } from "../src/client/mobs";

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
