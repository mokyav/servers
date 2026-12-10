// Compressed Minecraft Java 26.3 Nether structure worldgen JSON extracted from client.zip.
import part1 from "./nether-structure-resources.part1.js";
import part2a from "./nether-structure-resources.part2a.js";
import part2b from "./nether-structure-resources.part2b.js";
import part2c from "./nether-structure-resources.part2c.js";
import part3a from "./nether-structure-resources.part3a.js";
import part3b from "./nether-structure-resources.part3b.js";
import part3c from "./nether-structure-resources.part3c.js";
import { createLazyJsonRecord, decodeGzipJsonBase64 } from "./gzip-json.js";

const packed = part1 + part2a + part2b + part2c + part3a + part3b + part3c;
let cachedStructureResources = null;

export function getMinecraft263StructureResources() {
  if (cachedStructureResources) return cachedStructureResources;
  if (packed.length !== 24924) {
    throw new Error("Minecraft Nether structure resource payload has an invalid length: " + packed.length);
  }
  const resources = decodeGzipJsonBase64(packed);
  if (Object.keys(resources).length !== 482) {
    throw new Error("Minecraft Nether structure resource registry is incomplete.");
  }
  cachedStructureResources = resources;
  return cachedStructureResources;
}

export const MINECRAFT_263_STRUCTURE_RESOURCES = createLazyJsonRecord(getMinecraft263StructureResources);

export function minecraft263StructureJson(path) {
  let key = path;
  if (key.startsWith("minecraft:")) key = "minecraft/" + key.slice(10);
  else if (!key.startsWith("minecraft/")) key = "minecraft/" + key;
  const value = getMinecraft263StructureResources()[key];
  if (value === undefined) {
    throw new Error("Missing bundled Minecraft 26.3 structure resource: " + key);
  }
  return value;
}
