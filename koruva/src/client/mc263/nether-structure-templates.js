// Parsed Minecraft Java 26.3 Nether structure templates extracted from client.zip.
// The 194 NBT files are: 167 bastion pieces, 14 Nether fossils and 13 ruined portals.
// Nether fortresses are code-built by the vanilla NetherFortressPieces implementation.
import part00 from "./nether-structure-templates.part00.js";
import part01 from "./nether-structure-templates.part01.js";
import part02 from "./nether-structure-templates.part02.js";
import part03 from "./nether-structure-templates.part03.js";

const packed = part00 + part01 + part02 + part03;
if (packed.length !== 28000) throw new Error("Minecraft 26.3 Nether structure template payload has an invalid length: " + packed.length);
const compressed = Uint8Array.from(atob(packed), c => c.charCodeAt(0));
const stream = new ReadableStream({ start(controller) { controller.enqueue(compressed); controller.close(); } })
  .pipeThrough(new DecompressionStream("gzip"));
export const MINECRAFT_263_NETHER_STRUCTURE_TEMPLATES = JSON.parse(await new Response(stream).text());

function templatePath(value) {
  return String(value).replace(/\\/g, "/")
    .replace(/^client\/data\/minecraft\/structure\//, "")
    .replace(/^data\/minecraft\/structure\//, "")
    .replace(/^minecraft\/data\/minecraft\/structure\//, "")
    .replace(/^minecraft\/structure\//, "")
    .replace(/^minecraft:/, "")
    .replace(/^\/+/, "")
    .replace(/\.nbt$/, "");
}
const byPath = new Map();
for (const [key, value] of Object.entries(MINECRAFT_263_NETHER_STRUCTURE_TEMPLATES)) {
  byPath.set(templatePath(key), value);
}
if (byPath.size !== 194) throw new Error("Minecraft 26.3 Nether structure templates are incomplete: expected 194, got " + byPath.size);
for (const [prefix, count] of [["bastion/", 167], ["nether_fossils/", 14], ["ruined_portal/", 13]]) {
  const actual = [...byPath.keys()].filter(key => key.startsWith(prefix)).length;
  if (actual !== count) throw new Error("Minecraft 26.3 template group " + prefix + " is incomplete: expected " + count + ", got " + actual);
}
export function minecraft263NetherStructureTemplate(id) {
  const key = templatePath(id);
  const value = byPath.get(key);
  if (value === undefined) throw new Error("Missing Minecraft 26.3 Nether structure template: " + key);
  return value;
}
