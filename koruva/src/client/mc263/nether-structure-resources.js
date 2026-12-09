// Compressed Minecraft Java 26.3 Nether structure worldgen JSON extracted from client.zip.
import part1 from "./nether-structure-resources.part1.js";
import part2a from "./nether-structure-resources.part2a.js";
import part2b from "./nether-structure-resources.part2b.js";
import part2c from "./nether-structure-resources.part2c.js";
import part3a from "./nether-structure-resources.part3a.js";
import part3b from "./nether-structure-resources.part3b.js";
import part3c from "./nether-structure-resources.part3c.js";

const packed = part1 + part2a + part2b + part2c + part3a + part3b + part3c;
if (packed.length !== 24924) throw new Error("Minecraft Nether structure resource payload has an invalid length: " + packed.length);
const compressed = Uint8Array.from(atob(packed), c => c.charCodeAt(0));
const stream = new ReadableStream({ start(controller) { controller.enqueue(compressed); controller.close(); } }).pipeThrough(new DecompressionStream("gzip"));
export const MINECRAFT_263_STRUCTURE_RESOURCES = JSON.parse(await new Response(stream).text());
if (Object.keys(MINECRAFT_263_STRUCTURE_RESOURCES).length !== 482) throw new Error("Minecraft Nether structure resource registry is incomplete.");
export function minecraft263StructureJson(path) {
  let key = path;
  if (key.startsWith("minecraft:")) key = "minecraft/" + key.slice(10);
  else if (!key.startsWith("minecraft/")) key = "minecraft/" + key;
  const value = MINECRAFT_263_STRUCTURE_RESOURCES[key];
  if (value === undefined) throw new Error("Missing bundled Minecraft 26.3 structure resource: " + key);
  return value;
}
