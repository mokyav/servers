// Complete Java Edition 26.3 Nether structure-template NBT registry.
// The source bundle is extracted from the supplied client.zip and contains all 194 Nether templates.
import { MINECRAFT_263_NETHER_STRUCTURE_TEMPLATES_GZIP } from "./nether-structure-templates.bundle.js";

const compressed = Uint8Array.from(atob(MINECRAFT_263_NETHER_STRUCTURE_TEMPLATES_GZIP), c => c.charCodeAt(0));
const stream = new ReadableStream({ start(controller) { controller.enqueue(compressed); controller.close(); } })
  .pipeThrough(new DecompressionStream("gzip"));
export const MINECRAFT_263_NETHER_STRUCTURE_TEMPLATES = JSON.parse(await new Response(stream).text());

const TEMPLATE_COUNTS = {
  "minecraft:bastion/": 167,
  "minecraft:nether_fossils/": 14,
  "minecraft:ruined_portal/": 13,
};
const actualKeys = Object.keys(MINECRAFT_263_NETHER_STRUCTURE_TEMPLATES);
if (actualKeys.length !== 194) {
  throw new Error("Minecraft 26.3 Nether structure-template bundle is incomplete: " + actualKeys.length + "/194");
}
for (const [prefix, expected] of Object.entries(TEMPLATE_COUNTS)) {
  const actual = actualKeys.filter(key => key.startsWith(prefix)).length;
  if (actual !== expected) throw new Error("Minecraft 26.3 Nether templates under " + prefix + ": " + actual + "/" + expected);
}

export function minecraft263NetherTemplate(id) {
  const key = id.includes(":") ? id : "minecraft:" + id;
  const template = MINECRAFT_263_NETHER_STRUCTURE_TEMPLATES[key];
  if (template === undefined) throw new Error("Missing Minecraft 26.3 Nether structure template: " + key);
  return template;
}
