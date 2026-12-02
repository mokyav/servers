import assert from "node:assert/strict";
import { readMinecraftSkin } from "../src/client/skin-upload";
import { applyNotchTransparencyHack, drawSkinFaceTexture, LEGACY_MIRROR_COPIES, normalizeMinecraftSkinPixels, RIGHT_SIDE, skinFaces, type PartFaces, type SkinFace } from "../src/client/skin-uv";

// Atlas regions from the 64x64 guide: [x, y, w, h]
const REGION: Record<string, [number, number, number, number]> = {
  headBase: [0, 0, 32, 16], headOuter: [32, 0, 32, 16],
  bodyBase: [16, 16, 24, 16], bodyOuter: [16, 32, 24, 16],
  armRBase: [40, 16, 16, 16], armROuter: [40, 32, 16, 16],
  legRBase: [0, 16, 16, 16], legROuter: [0, 32, 16, 16],
  armLBase: [32, 48, 16, 16], armLOuter: [48, 48, 16, 16],
  legLBase: [16, 48, 16, 16], legLOuter: [0, 48, 16, 16],
};
const inside = (f: SkinFace, r: [number, number, number, number]) => f.x >= r[0] && f.y >= r[1] && f.x + f.w <= r[0] + r[2] && f.y + f.h <= r[1] + r[3];
const check = (name: string, faces: SkinFace[]) => {
  assert.equal(faces.length, 6, name);
  for (const f of faces) assert.ok(inside(f, REGION[name]), `${name} face ${JSON.stringify(f)} leaves its atlas region`);
};

for (const model of ["classic", "slim"] as const) {
  const s = skinFaces(model);
  const parts: [string, PartFaces][] = [["head", s.head], ["body", s.body], ["armR", s.armR], ["armL", s.armL], ["legR", s.legR], ["legL", s.legL]];
  for (const [n, p] of parts) { check(n + "Base", p.base); check(n + "Outer", p.outer); }
}

// +X = skin "left" face, -X = skin "right" face; front is +Z.
const c = skinFaces("classic");
assert.equal(RIGHT_SIDE, -1);
assert.deepEqual(c.armR.base[0], { x: 48, y: 20, w: 4, h: 12 }); // inner side of right arm at +X
assert.deepEqual(c.armR.base[1], { x: 40, y: 20, w: 4, h: 12 }); // outer side at -X
assert.deepEqual(c.armL.base[0], { x: 40, y: 52, w: 4, h: 12 }); // outer side of left arm at +X
assert.deepEqual(c.armL.outer[4], { x: 52, y: 52, w: 4, h: 12 }); // left-arm overlay front (was out of range before)
assert.deepEqual(c.head.base[4], { x: 8, y: 8, w: 8, h: 8 });
assert.deepEqual(c.body.outer[4], { x: 20, y: 36, w: 8, h: 12 });

// Back faces must map to the dedicated back strips, not front-side texels.
for (const [actual, expected] of [
  [c.head.base[5], { x: 24, y: 8, w: 8, h: 8 }],
  [c.body.base[5], { x: 32, y: 20, w: 8, h: 12 }],
  [c.armR.base[5], { x: 52, y: 20, w: 4, h: 12 }],
  [c.armL.base[5], { x: 44, y: 52, w: 4, h: 12 }],
  [c.legR.base[5], { x: 12, y: 20, w: 4, h: 12 }],
  [c.legL.base[5], { x: 28, y: 52, w: 4, h: 12 }],
] as const) assert.deepEqual(actual, expected);

// All six base/outer parts flip the bottom face vertically (only); no other face is flipped.
for (const model of ["classic", "slim"] as const) {
  const faces = skinFaces(model);
  for (const part of [faces.head, faces.body, faces.armR, faces.armL, faces.legR, faces.legL]) {
    for (const layer of [part.base, part.outer]) {
      assert.equal(!!layer[3].flipX, false, "bottom face must not mirror horizontally (Java maps u toward the character's left)");
      assert.equal(layer[3].flipY, true, "bottom face must flip vertically");
      for (const faceIndex of [0, 1, 2, 4, 5]) {
        assert.equal(!!layer[faceIndex].flipX || !!layer[faceIndex].flipY, false,
          `non-bottom face ${faceIndex} must not be flipped`);
      }
    }
  }
}

// Exercise the real face-draw helper: bottom faces flip vertically, back faces do not.
const drawCalls: unknown[][] = [];
const drawContext = {
  save() { drawCalls.push(["save"]); },
  translate(x: number, y: number) { drawCalls.push(["translate", x, y]); },
  scale(x: number, y: number) { drawCalls.push(["scale", x, y]); },
  drawImage(...args: unknown[]) { drawCalls.push(["drawImage", ...args.slice(1)]); },
  restore() { drawCalls.push(["restore"]); },
} as unknown as CanvasRenderingContext2D;
const sourceImage = {} as CanvasImageSource;
drawSkinFaceTexture(drawContext, sourceImage, c.head.base[3]);
assert.deepEqual(drawCalls, [
  ["save"], ["translate", 0, 8], ["scale", 1, -1],
  ["drawImage", 16, 0, 8, 8, 0, 0, 8, 8], ["restore"],
]);
drawCalls.length = 0;
drawSkinFaceTexture(drawContext, sourceImage, c.head.base[5]);
assert.deepEqual(drawCalls, [
  ["save"], ["drawImage", 24, 8, 8, 8, 0, 0, 8, 8], ["restore"],
]);

const slim = skinFaces("slim");
assert.deepEqual(slim.armL.outer[3], { x: 55, y: 48, w: 3, h: 4, flipY: true }); // slim bottom is 3px wide and flipped vertically

// Legacy 64x32 → 64x64: mirrored copies must land inside the left limb base regions.
for (const [sx, sy, dx, dy, w, h] of LEGACY_MIRROR_COPIES) {
  const srcOk = inside({ x: sx, y: sy, w, h }, REGION.legRBase) || inside({ x: sx, y: sy, w, h }, REGION.armRBase);
  const dstOk = inside({ x: dx, y: dy, w, h }, REGION.legLBase) || inside({ x: dx, y: dy, w, h }, REGION.armLBase);
  assert.ok(srcOk && dstOk, `bad legacy copy ${[sx, sy, dx, dy]}`);
}
// right outer face (src) must become left outer face (dst) of the left limb
assert.ok(LEGACY_MIRROR_COPIES.some(([sx, sy, dx, dy]) => sx === 40 && sy === 20 && dx === c.armL.base[0].x && dy === 52));
assert.ok(LEGACY_MIRROR_COPIES.some(([sx, sy, dx, dy]) => sx === 0 && sy === 20 && dx === c.legL.base[0].x && dy === 52));
// The Java base layer is fully opaque; the outer layer preserves partial alpha unchanged.
const originalDocument = (globalThis as any).document;
const originalCreateImageBitmap = (globalThis as any).createImageBitmap;
const rgba = new Uint8ClampedArray(64 * 64 * 4);
const putPixel = (x: number, y: number, color: [number, number, number, number]) => {
  rgba.set(color, (y * 64 + x) * 4);
};
putPixel(3, 3, [255, 255, 255, 70]); // partially transparent pixel in the base head region
putPixel(40, 40, [255, 255, 255, 70]); // partially transparent pixel in the outer body layer
let written: ImageData | null = null;
const mockContext = {
  imageSmoothingEnabled: true,
  clearRect() {},
  drawImage() {},
  getImageData() { return { data: rgba, width: 64, height: 64 } as ImageData; },
  putImageData(image: ImageData) { written = image; },
};
const mockCanvas = {
  width: 0,
  height: 0,
  getContext() { return mockContext; },
  toDataURL() { return "data:image/png;base64,AA=="; },
};
(globalThis as any).document = { createElement: () => mockCanvas };
(globalThis as any).createImageBitmap = async () => ({ width: 64, height: 64, close() {} });
try {
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const pngLikeFile = new Blob([signature]) as File;
  const normalized = await readMinecraftSkin(pngLikeFile);
  assert.equal(normalized, "data:image/png;base64,AA==");
  assert.ok(written, "processed pixel data must be written to the canvas");
  const data = (written as ImageData).data;
  assert.equal(data[(3 * 64 + 3) * 4], 255, "base-layer RGB must be retained");
  assert.equal(data[(3 * 64 + 3) * 4 + 3], 255, "base-layer partial alpha must become fully opaque");
  assert.equal(data[(40 * 64 + 40) * 4 + 3], 70, "outer-layer partial alpha must be preserved for blending");
  assert.deepEqual(Array.from(data.slice(0, 4)), [0, 0, 0, 255], "transparent base pixels remain opaque black");
} finally {
  if (originalDocument === undefined) delete (globalThis as any).document;
  else (globalThis as any).document = originalDocument;
  if (originalCreateImageBitmap === undefined) delete (globalThis as any).createImageBitmap;
  else (globalThis as any).createImageBitmap = originalCreateImageBitmap;
}

// Legacy 64x32 skins: Java clears a fully opaque hat area ("notch transparency hack") before forcing the base opaque.
{
  const opaque = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++) opaque.set([10, 20, 30, 255], i * 4);
  applyNotchTransparencyHack(opaque);
  assert.equal(opaque[(8 * 64 + 40) * 4 + 3], 0, "opaque hat area becomes transparent");
  assert.deepEqual(Array.from(opaque.slice((8 * 64 + 40) * 4, (8 * 64 + 40) * 4 + 3)), [10, 20, 30], "RGB is kept");
  assert.equal(opaque[(8 * 64 + 8) * 4 + 3], 255, "head base is untouched");
  const withHole = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++) withHole.set([10, 20, 30, 255], i * 4);
  withHole[(31 * 64 + 63) * 4 + 3] = 127; // one translucent pixel anywhere in the area: skin has a real hat layer
  applyNotchTransparencyHack(withHole);
  assert.equal(withHole[(8 * 64 + 40) * 4 + 3], 255, "a skin with a real transparent area is left alone");
}
{
  const original = { document: (globalThis as any).document, createImageBitmap: (globalThis as any).createImageBitmap };
  const px = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < 64 * 32; i++) px.set([200, 100, 50, 255], i * 4); // fully opaque legacy 64x32 skin
  let written2: ImageData | null = null;
  let bitmapArgs: unknown[] = [];
  const ctx2 = {
    imageSmoothingEnabled: true, clearRect() {}, drawImage() {},
    getImageData() { return { data: px, width: 64, height: 64 } as ImageData; },
    putImageData(image: ImageData) { written2 = image; },
  };
  (globalThis as any).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2, toDataURL: () => "data:image/png;base64,AA==" }) };
  (globalThis as any).createImageBitmap = async (...args: unknown[]) => { bitmapArgs = args; return { width: 64, height: 32, close() {} }; };
  try {
    await readMinecraftSkin(new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])]) as File);
    assert.deepEqual(bitmapArgs[1], { colorSpaceConversion: "none" }, "PNG pixels must be decoded without colour conversion");
    const out = (written2 as ImageData).data;
    assert.equal(out[(8 * 64 + 40) * 4 + 3], 0, "legacy opaque hat area is cleared");
    assert.equal(out[(3 * 64 + 3) * 4 + 3], 255, "legacy head base stays opaque");
    assert.equal(out[(52 * 64 + 20) * 4 + 3], 255, "mirrored left-leg base stays opaque");
  } finally {
    if (original.document === undefined) delete (globalThis as any).document; else (globalThis as any).document = original.document;
    if (original.createImageBitmap === undefined) delete (globalThis as any).createImageBitmap; else (globalThis as any).createImageBitmap = original.createImageBitmap;
  }
}
console.log("skin-uv and alpha-upload tests passed");


// Every load path (not only fresh uploads) must make the base opaque and preserve outer alpha.
{
  const pixels = new Uint8ClampedArray(64 * 64 * 4);
  const set = (x: number, y: number, color: [number, number, number, number]) => pixels.set(color, (y * 64 + x) * 4);
  set(1, 1, [200, 100, 50, 0]);       // transparent pixel in the base head
  set(2, 2, [10, 20, 30, 64]);        // partially transparent pixel in the base head
  set(40, 40, [90, 80, 70, 64]);      // partially transparent outer-layer pixel
  normalizeMinecraftSkinPixels(pixels, false);
  assert.deepEqual(Array.from(pixels.slice((1 * 64 + 1) * 4, (1 * 64 + 1) * 4 + 4)), [0, 0, 0, 255]);
  assert.deepEqual(Array.from(pixels.slice((2 * 64 + 2) * 4, (2 * 64 + 2) * 4 + 4)), [10, 20, 30, 255]);
  assert.deepEqual(Array.from(pixels.slice((40 * 64 + 40) * 4, (40 * 64 + 40) * 4 + 4)), [90, 80, 70, 64]);
}

// Old 64x32 skins are padded, notch-normalized, and have their right limbs copied into left UVs
// before any renderer crops faces (including the rear strips in rows 48..63).
{
  const legacy = new Uint8ClampedArray(64 * 64 * 4);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) {
    legacy.set([30, 40, 50, 255], (y * 64 + x) * 4);
  }
  legacy.set([11, 22, 33, 255], (16 * 64 + 7) * 4);
  normalizeMinecraftSkinPixels(legacy, true);
  assert.deepEqual(Array.from(legacy.slice((48 * 64 + 20) * 4, (48 * 64 + 20) * 4 + 4)), [11, 22, 33, 255],
    "legacy right-limb texels must be copied into the left-limb atlas");
  assert.equal(legacy[(8 * 64 + 40) * 4 + 3], 0,
    "legacy hat area must remain transparent after base normalization");
  assert.equal(legacy[(60 * 64 + 60) * 4 + 3], 0,
    "unmapped outer-layer area absent from a 64x32 skin must remain transparent");
}
