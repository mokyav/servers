import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  MOB_RENDER_TEXTURES,
  MOB_RENDER_TEXTURE_SIZES,
  MOB_RENDER_OVERLAYS,
  MOB_RENDER_HEIGHTS,
  scaleAtlasFaceRects,
  atlasBoxFaceRects,
} from "../shared/mob-render-assets.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const entityTextureRoot = path.join(root, "src/client/public/assets/minecraft/textures/entity");
const mobSource = readFileSync(path.join(root, "src/client/mobs.ts"), "utf8");
const entitiesSource = readFileSync(path.join(root, "shared/entities.ts"), "utf8");
const declaration = entitiesSource.match(/export const MOB_TYPES = \[([\s\S]*?)\] as const/);
assert.ok(declaration, "MOB_TYPES registry declaration must exist");
const registeredMobTypes = [...declaration[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);

function pngSize(file) {
  const data = readFileSync(file);
  assert.equal(data.toString("hex", 0, 8), "89504e470d0a1a0a", `${file} is not a PNG`);
  return [data.readUInt32BE(16), data.readUInt32BE(20)];
}

test("every registered mob resolves to its own existing Java 26.3 texture atlas", () => {
  assert.equal(registeredMobTypes.length, 88);
  const mappedMobIds = Object.keys(MOB_RENDER_TEXTURES).filter((id) => id !== "illusioner").sort();
  assert.deepEqual(mappedMobIds, [...registeredMobTypes].sort(), "texture registry must cover every mob ID exactly once");
  assert.deepEqual(Object.keys(MOB_RENDER_TEXTURE_SIZES).sort(), Object.keys(MOB_RENDER_TEXTURES).sort());

  for (const [mob, resource] of Object.entries(MOB_RENDER_TEXTURES)) {
    assert.equal(typeof resource, "string", `${mob} texture path must be a string`);
    const expectedSize = MOB_RENDER_TEXTURE_SIZES[mob];
    assert.ok(Array.isArray(expectedSize) && expectedSize.length === 2, `${mob} atlas dimensions missing`);
    const file = path.join(entityTextureRoot, `${resource}.png`);
    assert.ok(existsSync(file), `${mob} texture file missing: ${resource}.png`);
    assert.deepEqual(pngSize(file), expectedSize, `${mob} texture manifest dimensions differ from the bundled PNG`);
  }
});

test("all configured overlay atlases exist and match their base entity atlas dimensions", () => {
  for (const [mob, overlays] of Object.entries(MOB_RENDER_OVERLAYS)) {
    for (const resource of overlays) {
      const file = path.join(entityTextureRoot, `${resource}.png`);
      assert.ok(existsSync(file), `${mob} overlay missing: ${resource}.png`);
      assert.deepEqual(pngSize(file), MOB_RENDER_TEXTURE_SIZES[mob], `${mob} overlay dimensions`);
    }
  }
});

test("mobs fail explicitly when a texture mapping is missing instead of loading a nonexistent generic image", () => {
  assert.match(mobSource, /if\(!resource\)throw new Error\(\`Missing Java 26\.3 mob texture mapping/);
  assert.doesNotMatch(mobSource, /\/assets\/mobs\/\$\{key\}\.png/);
  assert.match(mobSource, /this\.materialFor\(info\.type\)/);
});

test("UV rectangle scaling preserves the model net while fitting the real atlas dimensions", () => {
  const source = [64, 32], target = [128, 64];
  const sourceRects = atlasBoxFaceRects([16, 16, 16], [0, 0], source);
  const scaledRects = scaleAtlasFaceRects([16, 16, 16], [0, 0], source, target);
  assert.equal(scaledRects.length, 6);
  for (let i = 0; i < 6; i++) {
    assert.deepEqual(scaledRects[i], sourceRects[i].map((value, axis) => value * 2));
    const [x, y, width, height] = scaledRects[i];
    assert.ok(x >= 0 && y >= 0 && x + width <= target[0] && y + height <= target[1]);
  }
  assert.throws(() => scaleAtlasFaceRects([16, 16, 16], [0, 0], [0, 32], target), /positive numbers/);
});

test("Ghast, magma cube, silverfish and endermite have dedicated UV-safe model parts", () => {
  const ghast = [
    [[16, 16, 16], [0, 0]],
    ...[8, 13, 9, 11, 11, 10, 12, 9, 12].map((length) => [[2, length, 2], [0, 0]]),
  ];
  for (const [size, uv] of ghast) atlasBoxFaceRects(size, uv, [64, 32]);

  for (let i = 0; i < 8; i++) {
    atlasBoxFaceRects([8, 1, 8], [i < 4 ? 0 : 32, (i % 4) * 9], [64, 64]);
  }
  atlasBoxFaceRects([4, 4, 4], [24, 40], [64, 64]);

  const silverfishSizes = [[3, 2, 2], [4, 3, 2], [6, 4, 3], [3, 3, 3], [2, 2, 3], [2, 1, 2], [1, 1, 2]];
  const silverfishUVs = [[0, 0], [0, 4], [0, 9], [0, 16], [0, 22], [11, 0], [13, 4]];
  for (let i = 0; i < silverfishSizes.length; i++) atlasBoxFaceRects(silverfishSizes[i], silverfishUVs[i], [64, 32]);

  const endermiteSizes = [[4, 3, 2], [6, 4, 5], [3, 3, 1], [1, 2, 1]];
  const endermiteUVs = [[0, 0], [0, 5], [0, 14], [0, 18]];
  for (let i = 0; i < endermiteSizes.length; i++) atlasBoxFaceRects(endermiteSizes[i], endermiteUVs[i], [64, 32]);

  for (const rig of ["ghast", "magma_cube", "silverfish", "endermite"]) {
    assert.match(mobSource, new RegExp(`\\b${rig}:`), `${rig} model data missing`);
    assert.ok(MOB_RENDER_HEIGHTS[rig] > 0, `${rig} visual height missing`);
  }
  assert.match(mobSource, /SPECIAL_MODELS\[key\]/);
  assert.match(mobSource, /scaleAtlasFaceRects\(p\.size,p\.uv,sourceSize,textureSize\)/);
});

test("Ghast tentacles are pivoted and use their vanilla idle animation", () => {
  assert.match(mobSource, /pivot:\[x,pivotY,z\],local:\[0,-length\/2,0\],leg:true/);
  assert.match(mobSource, /if\(e\.info\.type===\"ghast\"\)/);
  assert.match(mobSource, /\.2\*Math\.sin\(ageInTicks\*\.3\+i\)\+\.4/);
});
