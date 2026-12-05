import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("world geometry and entity geometry use separate floating-origin parents", () => {
  const main = read("../src/client/main.ts");
  assert.match(main, /worldRoot = new THREE\.Group\(\)/);
  assert.match(main, /private entityRoot = new THREE\.Group\(\)/);
  assert.match(main, /this\.scene\.add\(this\.worldRoot, this\.entityRoot\)/);
  assert.match(main, /this\.worldRoot\.add\(this\.view\.group\)/);
  assert.match(main, /this\.entityRoot\.add\(this\.remotes\.group, this\.drops\.group, this\.mobModels\.group, this\.projectileEntities\.group, this\.effectParticles\.group\)/);
  assert.match(main, /this\.worldRoot\.position\.set\(-nextX, 0, -nextZ\)/);
  assert.doesNotMatch(main, /this\.entityRoot\.position\.set\(/,
    "entity root stays in camera-local scene space; only child objects are rebased");
});

test("all dynamic entity renderers rebase local X/Z while retaining world coordinates for simulation", () => {
  const files = {
    main: read("../src/client/main.ts"),
    remote: read("../src/client/remote.ts"),
    mobs: read("../src/client/mobs.ts"),
    drops: read("../src/client/drops.ts"),
    projectiles: read("../src/client/projectiles.ts"),
  };
  for (const [name, source] of Object.entries(files)) {
    assert.match(source, /setRenderOrigin\(/, `${name} must expose a render-origin update`);
  }
  assert.match(files.remote, /info\.p\[0\] - this\.renderOriginX/);
  assert.match(files.remote, /r\.target\[2\] - this\.renderOriginZ - p\.z/);
  assert.match(files.mobs, /pose\.x-this\.renderOriginX/);
  assert.match(files.mobs, /pose\.z-this\.renderOriginZ/);
  assert.match(files.drops, /d\.x - this\.renderOriginX/);
  assert.match(files.drops, /d\.z - this\.renderOriginZ/);
  assert.match(files.projectiles, /p\.x - this\.renderOriginX/);
  assert.match(files.projectiles, /p\.z - this\.renderOriginZ/);
  assert.match(files.main, /body\.x - this\.renderOriginX/);
  assert.match(files.main, /body\.z - this\.renderOriginZ/);
});

test("origin changes update every renderer and block overlays stay in local render coordinates", () => {
  const main = read("../src/client/main.ts");
  const start = main.indexOf("  private updateRenderOrigin(x: number, z: number) {");
  const end = main.indexOf("\n  /** Vanilla Camera#tickFov", start);
  assert.ok(start >= 0 && end > start);
  const update = main.slice(start, end);
  for (const renderer of ["remotes", "drops", "mobModels", "projectileEntities", "effectParticles"]) {
    assert.match(update, new RegExp(`this\\.${renderer}\\.setRenderOrigin\\(nextX, nextZ\\)`));
  }
  assert.match(main, /this\.highlight\.position\.set\(this\.target\.x \+ 0\.5 - this\.renderOriginX/);
  assert.match(main, /this\.breakOverlay\.position\.set\(t\.x \+ 0\.5 - this\.renderOriginX/);
  assert.match(main, /m\.root\.position\.set\(p\.x - this\.renderOriginX, p\.y, p\.z - this\.renderOriginZ\)/);
});
