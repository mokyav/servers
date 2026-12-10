// Complete Java Edition 26.3 Nether structure-template NBT registry.
// Decode lazily inside the first world-generation request. Cloudflare Workers
// prohibit async I/O during module initialization, so use fflate's synchronous
// inflater instead of top-level DecompressionStream/await.
import { gunzipSync } from "fflate";
import { MINECRAFT_263_NETHER_STRUCTURE_TEMPLATES_GZIP } from "./nether-structure-templates.bundle.js";

const TEMPLATE_COUNTS = {
  "minecraft:bastion/": 167,
  "minecraft:nether_fossils/": 14,
  "minecraft:ruined_portal/": 13,
};

let cachedTemplates = null;

export function getMinecraft263NetherStructureTemplates() {
  if (cachedTemplates) return cachedTemplates;

  const compressed = Uint8Array.from(
    atob(MINECRAFT_263_NETHER_STRUCTURE_TEMPLATES_GZIP),
    character => character.charCodeAt(0),
  );
  const decoded = gunzipSync(compressed);
  const templates = JSON.parse(new TextDecoder().decode(decoded));
  const actualKeys = Object.keys(templates);

  if (actualKeys.length !== 194) {
    throw new Error("Minecraft 26.3 Nether structure-template bundle is incomplete: " + actualKeys.length + "/194");
  }
  for (const [prefix, expected] of Object.entries(TEMPLATE_COUNTS)) {
    const actual = actualKeys.filter(key => key.startsWith(prefix)).length;
    if (actual !== expected) {
      throw new Error("Minecraft 26.3 Nether templates under " + prefix + ": " + actual + "/" + expected);
    }
  }

  cachedTemplates = templates;
  return cachedTemplates;
}

export function minecraft263NetherTemplate(id) {
  const key = id.includes(":") ? id : "minecraft:" + id;
  const template = getMinecraft263NetherStructureTemplates()[key];
  if (template === undefined) {
    throw new Error("Missing Minecraft 26.3 Nether structure template: " + key);
  }
  return template;
}
