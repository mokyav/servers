import assert from "node:assert/strict";
import { COMMANDS, commandItemSuggestionName, suggestCommand } from "../shared/commands";

const ctx = { players: ["Alex"], items: ["stone", "oak_planks"], foods: ["apple"], effects: ["speed", "night_vision"], mobs: ["zombie", "skeleton"] };
assert.deepEqual([...COMMANDS], ["clear", "claer", "difficulty", "dimension", "effect", "gamemode", "give", "kill", "summon", "tp"]);
assert.equal(commandItemSuggestionName("minecraft:stone"), "stone");
assert.equal(commandItemSuggestionName("koruva:custom_block"), "koruva:custom_block");
assert.ok(!COMMANDS.includes("givefood" as any));
const commandNames = suggestCommand("/", 1, ctx);
assert.ok(commandNames?.options.includes("dimension"));
assert.ok(!commandNames?.options.includes("givefood"));
assert.deepEqual(suggestCommand("/clear ", 7, ctx)?.options, ["@a", "@r", "@s", "@p", "Alex", ":Alex"]);
assert.ok(suggestCommand("/clear :A", 9, ctx)?.options.includes(":Alex"));
assert.ok(suggestCommand("/claer ", 7, ctx)?.options.includes("@p"));
assert.equal(suggestCommand("/clear @s ", 10, ctx), null); // /clear accepts only a target, not an item filter.
assert.ok(suggestCommand("/tp ", 4, ctx)?.options.includes("@p"));
assert.ok(suggestCommand("/tp ", 4, ctx)?.options.includes("~"));
const dimension = "/dimension n";
assert.ok(suggestCommand(dimension, dimension.length, ctx)?.options.includes("nether"));
const mode = "/gamemode c";
assert.ok(suggestCommand(mode, mode.length, ctx)?.options.includes("creative"));
const item = "/give @s st";
assert.ok(suggestCommand(item, item.length, ctx)?.options.includes("stone"));
assert.ok(!suggestCommand(item, item.length, { ...ctx, items: ["minecraft:stone"] })?.options.includes("minecraft:stone"),
  "Minecraft namespace is removed from user-facing /give item suggestions");
const foodItem = "/give @s ap";
assert.ok(suggestCommand(foodItem, foodItem.length, ctx)?.options.includes("apple"));
const removed = suggestCommand("/givefood ", 10, ctx);
assert.equal(removed, null);
console.log("stage command-completion tests passed");
