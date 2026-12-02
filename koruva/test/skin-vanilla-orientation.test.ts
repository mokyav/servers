import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { drawSkinFaceTexture, RIGHT_SIDE, skinFaces, type SkinFace } from "../src/client/skin-uv";

/**
 * Ground truth: Minecraft Java's ModelPart$Cube constructor (transcribed from the decompiled class).
 * Box-local corners, x0/x1 = 0/w, y0/y1 = 0/h, z0/z1 = 0/d (model space: +y is DOWN, front is -z, the
 * character's right-hand side is -x). Vertex ids are the JVM local slots 19..26.
 */
type V3 = [number, number, number];
function vanillaCorners(w: number, h: number, d: number): Record<number, V3> {
  return {
    19: [0, 0, 0], 20: [w, 0, 0], 21: [w, h, 0], 22: [0, h, 0],
    23: [0, 0, d], 24: [w, 0, d], 25: [w, h, d], 26: [0, h, d],
  };
}
type Dir = "down" | "up" | "west" | "north" | "east" | "south";
interface VanillaPolygon { dir: Dir; verts: [number, number, number, number]; uv: [number, number, number, number] }
function vanillaPolygons(u: number, v: number, w: number, h: number, d: number): VanillaPolygon[] {
  return [
    { dir: "down", verts: [24, 23, 19, 20], uv: [u + d, v, u + d + w, v + d] }, // model y0 = top of the character
    { dir: "up", verts: [21, 22, 26, 25], uv: [u + d + w, v + d, u + d + w + w, v] }, // model y1 = bottom (v reversed)
    { dir: "west", verts: [19, 23, 26, 22], uv: [u, v + d, u + d, v + d + h] }, // x0 = character's right
    { dir: "north", verts: [20, 19, 22, 21], uv: [u + d, v + d, u + d + w, v + d + h] }, // front
    { dir: "east", verts: [24, 20, 21, 25], uv: [u + d + w, v + d, u + d + w + d, v + d + h] }, // x1 = character's left
    { dir: "south", verts: [23, 24, 25, 26], uv: [u + d + w + d, v + d, u + d + w + d + w, v + d + h] }, // back
  ];
}
/** Polygon constructor: vertex0=(maxU,minV) vertex1=(minU,minV) vertex2=(minU,maxV). Returns, per atlas texel,
 * the texel centre's position in Koruva space (X = vanilla x, Y up = -y, Z front = -z) centred on the box. */
function vanillaTexels(u: number, v: number, w: number, h: number, d: number) {
  const out = new Map<number, { dir: Dir; pos: V3 }>();
  const c = vanillaCorners(w, h, d);
  for (const p of vanillaPolygons(u, v, w, h, d)) {
    const [minU, minV, maxU, maxV] = p.uv;
    const v0 = c[p.verts[0]], v1 = c[p.verts[1]], v2 = c[p.verts[2]];
    const du = Math.abs(maxU - minU), dv = Math.abs(maxV - minV);
    const u0 = Math.min(minU, maxU), v0min = Math.min(minV, maxV);
    for (let ty = 0; ty < dv; ty++) for (let tx = 0; tx < du; tx++) {
      const U = u0 + tx + 0.5, Vv = v0min + ty + 0.5;
      const s = (U - minU) / (maxU - minU), t = (Vv - minV) / (maxV - minV);
      const pos = [0, 1, 2].map((i) => v1[i] + s * (v0[i] - v1[i]) + t * (v2[i] - v1[i]));
      const key = Math.floor(Vv) * 64 + Math.floor(U);
      assert.ok(!out.has(key), "vanilla texel used twice");
      out.set(key, { dir: p.dir, pos: [pos[0] - w / 2, -(pos[1] - h / 2), -(pos[2] - d / 2)] });
    }
  }
  return out;
}

/** three.js BoxGeometry (r170) buildPlane table: [uAxis, vAxis, wAxis, udir, vdir, W, H, depthSign]. */
const BOX_FACES: { name: Dir; axes: [number, number, number]; udir: number; vdir: number; wSize: "d" | "w"; hSize: "h" | "d"; depth: 1 | -1; depthSize: "w" | "h" | "d" }[] = [
  { name: "east", axes: [2, 1, 0], udir: -1, vdir: -1, wSize: "d", hSize: "h", depth: 1, depthSize: "w" }, // +X (character's left)
  { name: "west", axes: [2, 1, 0], udir: 1, vdir: -1, wSize: "d", hSize: "h", depth: -1, depthSize: "w" }, // -X (character's right)
  { name: "down", axes: [0, 2, 1], udir: 1, vdir: 1, wSize: "w", hSize: "d", depth: 1, depthSize: "h" }, // +Y (top of head)
  { name: "up", axes: [0, 2, 1], udir: 1, vdir: -1, wSize: "w", hSize: "d", depth: -1, depthSize: "h" }, // -Y (underside)
  { name: "north", axes: [0, 1, 2], udir: 1, vdir: -1, wSize: "w", hSize: "h", depth: 1, depthSize: "d" }, // +Z (front)
  { name: "south", axes: [0, 1, 2], udir: -1, vdir: -1, wSize: "w", hSize: "h", depth: -1, depthSize: "d" }, // -Z (back)
];
// NB: vanilla names its y0 polygon "down" and y1 polygon "up" (model +y is down), so BoxGeometry's +Y (top)
// face corresponds to vanilla "down" and -Y (underside) to vanilla "up". Names above follow vanilla.

/** Fake canvas: records which atlas texel ends up in each pixel, honouring translate/scale like a real one. */
function fakeCanvas(w: number, h: number) {
  const px = new Array<number>(w * h).fill(-1);
  let e = 0, f = 0, a = 1, dd = 1;
  const stack: number[][] = [];
  const ctx = {
    save() { stack.push([e, f, a, dd]); },
    restore() { [e, f, a, dd] = stack.pop()!; },
    translate(x: number, y: number) { e += a * x; f += dd * y; },
    scale(x: number, y: number) { a *= x; dd *= y; },
    drawImage(image: { id(x: number, y: number): number }, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) {
      assert.equal(sw, dw); assert.equal(sh, dh); // 1:1, so no resampling can blur the skin
      for (let j = 0; j < dh; j++) for (let i = 0; i < dw; i++) {
        const X = Math.floor(e + a * (dx + i + 0.5)), Y = Math.floor(f + dd * (dy + j + 0.5));
        px[Y * w + X] = image.id(sx + i, sy + j);
      }
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, px };
}
const atlas = { id: (x: number, y: number) => y * 64 + x } as unknown as CanvasImageSource;

interface PartSpec { name: string; base: [number, number]; outer: [number, number]; dims: (aw: number) => [number, number, number] }
// texOffs / addBox sizes from the decompiled PlayerModel + HumanoidModel (slim arms are 3 wide).
const PARTS: PartSpec[] = [
  { name: "head", base: [0, 0], outer: [32, 0], dims: () => [8, 8, 8] },
  { name: "body", base: [16, 16], outer: [16, 32], dims: () => [8, 12, 4] },
  { name: "armR", base: [40, 16], outer: [40, 32], dims: (aw) => [aw, 12, 4] },
  { name: "armL", base: [32, 48], outer: [48, 48], dims: (aw) => [aw, 12, 4] },
  { name: "legR", base: [0, 16], outer: [0, 32], dims: () => [4, 12, 4] },
  { name: "legL", base: [16, 48], outer: [0, 48], dims: () => [4, 12, 4] },
];

let checkedTexels = 0;
for (const model of ["classic", "slim"] as const) {
  const aw = model === "slim" ? 3 : 4;
  const faces = skinFaces(model) as unknown as Record<string, { base: SkinFace[]; outer: SkinFace[] }>;
  for (const part of PARTS) {
    for (const layer of ["base", "outer"] as const) {
      const [u, v] = part[layer];
      const [w, h, d] = part.dims(aw);
      const size = { w, h, d };
      const truth = vanillaTexels(u, v, w, h, d);
      const seen = new Set<number>();
      faces[part.name][layer].forEach((rect, faceIndex) => {
        const spec = BOX_FACES[faceIndex];
        const { ctx, px } = fakeCanvas(rect.w, rect.h);
        drawSkinFaceTexture(ctx, atlas, rect);
        const W = size[spec.wSize], H = size[spec.hSize], D = size[spec.depthSize];
        assert.equal(rect.w, W, `${model} ${part.name} ${layer} ${spec.name} width`);
        assert.equal(rect.h, H, `${model} ${part.name} ${layer} ${spec.name} height`);
        for (let cy = 0; cy < rect.h; cy++) for (let cx = 0; cx < rect.w; cx++) {
          const key = px[cy * rect.w + cx];
          assert.ok(key >= 0, `${model} ${part.name} ${layer} ${spec.name}: canvas pixel ${cx},${cy} never painted`);
          const pos: V3 = [0, 0, 0];
          pos[spec.axes[0]] = ((cx + 0.5) / rect.w * W - W / 2) * spec.udir;
          pos[spec.axes[1]] = ((cy + 0.5) / rect.h * H - H / 2) * spec.vdir;
          pos[spec.axes[2]] = (D / 2) * spec.depth;
          const expected = truth.get(key);
          assert.ok(expected, `${model} ${part.name} ${layer} ${spec.name}: atlas texel ${key % 64},${Math.floor(key / 64)} is not part of this box in vanilla`);
          assert.equal(expected.dir, spec.name, `${model} ${part.name} ${layer}: texel lands on the wrong face`);
          for (let i = 0; i < 3; i++) {
            assert.ok(Math.abs(expected.pos[i] - pos[i]) < 1e-9,
              `${model} ${part.name} ${layer} ${spec.name} px ${cx},${cy}: vanilla puts atlas texel ${key % 64},${Math.floor(key / 64)} at ${expected.pos} but Koruva puts it at ${pos}`);
          }
          assert.ok(!seen.has(key)); seen.add(key); checkedTexels++;
        }
      });
      assert.equal(seen.size, truth.size, `${model} ${part.name} ${layer}: every vanilla texel must be used exactly once`);
    }
  }
}

// Bottom faces: vertical flip only (a 180-degree rotation mirrors them left/right).
for (const model of ["classic", "slim"] as const) {
  const f = skinFaces(model);
  for (const p of [f.head, f.body, f.armR, f.armL, f.legR, f.legL]) for (const layer of [p.base, p.outer]) {
    assert.equal(!!layer[3].flipX, false, "bottom must not be mirrored horizontally");
    assert.equal(layer[3].flipY, true, "bottom must be flipped vertically");
  }
}

// Left/right: vanilla's right arm pivots at model x = -5 (HumanoidModel/PlayerModel), i.e. the character's right is -x
// and Koruva (X = vanilla x) must put the right limbs on RIGHT_SIDE = -1.
assert.equal(RIGHT_SIDE, -1);

// Wiring: own player and remote players go through the same PlayerModel/skin path; right limbs use R textures.
const remote = readFileSync(new URL("../src/client/remote.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../src/client/main.ts", import.meta.url), "utf8");
assert.match(remote, /new PlayerModel\(info\.skin, info\.name\)/, "remote players use their own skin");
assert.match(main, /const sk = this\.profile\.skin,[\s\S]{0,600}new PlayerModel\(sk, null\)/, "own player uses the profile skin");
assert.match(main, /m\.setArmorSlots\(this\.armorSlots\)/, "own third-person model uses equipped armor");
assert.match(main, /m\.setFallFlying\(this\.fallFlying\)/, "own third-person model uses elytra flight state");
assert.match(remote, /MINECRAFT_SKIN_MATERIAL_CACHE = new Map/, "identical player skins share texture bundles");
assert.match(remote, /entry\.references\+\+/, "skin cache retains each active model reference");
assert.match(remote, /entry!\.references--[\s\S]{0,400}MINECRAFT_SKIN_MATERIAL_CACHE\.delete\(key\)/, "cached GPU resources are released after the final player leaves");
assert.match(remote, /cancelLoads: \(\) => allParts\.forEach/, "pending image loads are cancelled when cached skin is released");
assert.match(remote, /this\.armR = limb\(RIGHT_SIDE \* armX[^\n]*m\.armR\.base, m\.armR\.outer/);
assert.match(remote, /this\.armL = limb\(-RIGHT_SIDE \* armX[^\n]*m\.armL\.base, m\.armL\.outer/);
assert.match(remote, /this\.legR = limb\(RIGHT_SIDE \* 2 \* U[^\n]*m\.legR\.base, m\.legR\.outer/);
assert.match(remote, /this\.legL = limb\(-RIGHT_SIDE \* 2 \* U[^\n]*m\.legL\.base, m\.legL\.outer/);
assert.match(remote, /const armWidth = \(slim \? 3 : 4\) \* U/);
// Overlay layer: blended (keeps partial alpha) and never writes depth; base layer stays opaque.
assert.match(remote, /transparent: outer, depthWrite: !outer/);
assert.doesNotMatch(remote, /alphaTest:[^\n]*outer/);
// Overlays share their base's centre (symmetric inflation) so no face is coplanar with the base.
assert.match(remote, /coat\.position\.y = -h \/ 2;/);
// A failed skin load must not throw: onerror falls back to the default skin, and drawing is guarded.
assert.match(remote, /normalizeSkinImage\(image\)/, "all player skins are normalized before face crops");
assert.match(remote, /normalizeMinecraftSkinPixels\(pixels\.data, height === 32\)/, "legacy 64x32 source is upgraded before rendering");
assert.match(remote, /image\.crossOrigin = "anonymous"/, "HTTP skin textures are loaded with CORS before drawing");
assert.match(remote, /image\.onerror = \(\) =>/);
assert.match(remote, /load\(fallback, null\)/);

// The own model is rebuilt by comparing skin fields, not by stringifying a ~32KB data URL every frame.
const updateOwn = main.slice(main.indexOf("updateOwnModel(dt: number"), main.indexOf("updateOwnModel(dt: number") + 900);
assert.doesNotMatch(updateOwn, /JSON\.stringify/);
assert.match(updateOwn, /prev\.image !== sk\.image/);
assert.match(updateOwn, /prev\.model !== sk\.model/);

console.log(`skin-vanilla-orientation tests passed (${checkedTexels} texels checked against vanilla UVs)`);
