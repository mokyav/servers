import test from "node:test";
import assert from "node:assert/strict";
import {
  getMinecraft263NetherStructureTemplates,
  minecraft263NetherTemplate,
} from "../src/client/mc263/nether-structure-templates.js";

test("all 194 vanilla Nether structure-template NBT records are decoded from the client bundle", () => {
  const templates = getMinecraft263NetherStructureTemplates();
  const keys = Object.keys(templates);
  assert.equal(keys.length, 194);
  assert.equal(keys.filter(key => key.startsWith("minecraft:bastion/")).length, 167);
  assert.equal(keys.filter(key => key.startsWith("minecraft:nether_fossils/")).length, 14);
  assert.equal(keys.filter(key => key.startsWith("minecraft:ruined_portal/")).length, 13);
  for (const key of keys) {
    const template = minecraft263NetherTemplate(key);
    assert.ok(Array.isArray(template.size) && template.size.length === 3, key + " has a 3D size");
    assert.ok(Array.isArray(template.palette) && template.palette.length > 0, key + " has a palette");
    assert.ok(Array.isArray(template.blocks), key + " has a block list");
    for (const block of template.blocks) {
      assert.ok(Array.isArray(block.pos) && block.pos.length === 3, key + " has a 3D block position");
      assert.ok(Number.isInteger(block.state) && block.state >= 0 && block.state < template.palette.length,
        key + " block has a valid palette index");
    }
  }
  assert.throws(
    () => minecraft263NetherTemplate("minecraft:fortress/not-a-template"),
    /Missing Minecraft 26.3 Nether structure template/,
  );
});
