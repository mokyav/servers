import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const room=readFileSync(new URL("../src/worker/room.ts",import.meta.url),"utf8");
const main=readFileSync(new URL("../src/client/main.ts",import.meta.url),"utf8");
const protocol=readFileSync(new URL("../shared/protocol.ts",import.meta.url),"utf8");
test("room wires server-selected initial inventory, shaped craft and mining handshake",()=>{
 assert.match(room,/resolveInitialInventory\(storedCounts, msg\.counts, me\.host\)/);
 assert.match(room,/craftFromGrid\(me\.counts, msg\.recipeId, grid/);
 assert.match(room,/case \"dig-start\"/); assert.match(room,/case \"dig-cancel\"/);
 assert.match(room,/const eyeInWater = eyeBlockId > 0 && \(eyeBlockKey === "minecraft:water" \|\| eyeBlockKey === "minecraft:bubble_column"\)/);
 assert.match(room,/const airborne = !isPlayerGroundedAt\(me\.p,/);
 assert.match(room,/miningTimeSeconds\(brokenBlockId, B, me\.vitals\.activeEffects, brokenToolItemId, BLOCKS, armorEnchantments, me\.armorSlots, eyeInWater, airborne\)/);
 assert.match(room,/blockItemId\(b\) <= 0/);
 assert.doesNotMatch(room,/private async persistVitals\(st: PlayerState\) \{\s*private async persistInventory/);
 assert.match(main,/t: \"dig-start\"/); assert.match(main,/craftGridForRecipe\(recipe, \{ counts: this\.counts, .*gridWidth: 2 \}\)/);
 assert.match(protocol,/t: \"dig-ready\"/);
});

test("multiplayer respawn resets server motion and teleports to the saved respawn point", () => {
 assert.match(room, /respawnPosition\?: Vec3/);
 assert.match(room, /st\.p = \[\.\.\.\(st\.respawnPosition \?\? st\.p\)\]/);
 for (const field of ["verticalVelocity", "fallDistance", "drowningTicks", "suffocationTicks", "lavaDamageTicks", "fireDamageTicks", "lastAirStatsAt"]) {
  assert.match(room, new RegExp(`st\\.${field} =`));
 }
 assert.match(room, /st\.fallFlying = false/);
 assert.match(room, /st\.sprint = false/);
 assert.match(room, /this\.send\(ws, \{ t: "teleport", p: \[\.\.\.st\.p\]/);
 assert.match(main, /this\.keys\.clear\(\); this\.physicalKeys\.clear\(\); this\.mobileKeys\.clear\(\)/);
});

test("server Mob AI advances at 20 TPS with bounded catch-up and batched client updates",()=>{
 assert.match(room,/stepMobAI\(mob,\s*actors,\s*dt,\s*now,\s*solidAt\)/);
 assert.match(room,/await this\.tickMobs\(MOB_TICK_SECONDS,/);
 assert.match(room,/const mobTicks = Math.min\(ticks, 4\)/);
 assert.match(room,/mobbatch/);
 assert.match(main,/case "mobbatch"/);
});

test("room edit synchronization streams bounded batches instead of flattening all edits",()=>{
 assert.ok(room.includes("private countEdits("));
 assert.ok(room.includes("private sendEditBatches("));
 assert.ok(room.includes("sendEditBatches(ws, me.dimensionId, EDIT_BATCH * 4)"));
 assert.ok(room.includes("sendEditBatches(ws, target, EDIT_BATCH)"));
 assert.ok(!room.includes("private allEdits("));
});


test("item drops persist across restart, expiry, eviction, and pickup", () => {
 assert.match(room,/normalizeSavedDrops\(await ctx\.storage\.get<Drop\[\]>\("drops"\)/);
 assert.match(room,/private async persistDrops\(\)/);
 assert.match(room,/await this\.ctx\.storage\.transaction\(async/);
 assert.match(room,/await this\.spawnDrop\(/);
 assert.match(room,/await this\.clearDrops\(/);
 assert.match(room,/await this\.liveDrops\(/);
});

test("host give, summon, and kill commands dispatch while givefood is removed", () => {
 const start = room.indexOf("  private async command(");
 const end = room.indexOf("  private commandTargets(", start);
 assert.ok(start >= 0 && end > start, "command handler boundaries are present");
 const body = room.slice(start, end);
 for (const command of ["give", "summon", "kill"]) {
  assert.ok(body.includes(`if (cmd === "${command}")`) || body.includes(`if(cmd === "${command}")`), `${command} is a top-level command branch`);
 }
 assert.ok(body.includes("resolvedItemKey = food ? FOOD_ITEM_KEYS[food.id] : itemKey"), "give places foods into ordinary inventory");
 assert.ok(!body.includes('cmd === "givefood"'), "givefood is no longer a command");
});

test("redstone lever interactions validate reach and persist on the room server",()=>{
 assert.match(protocol,/t: "use"; x: number; y: number; z: number/);
 assert.match(room,/case "use"/);
 assert.match(room,/dx \* dx \+ dy \* dy \+ dz \* dz > SERVER_REACH \* SERVER_REACH/);
  assert.match(room,/await this\.applyEdit\(x, y, z, next, me\.dimensionId\)/);
 assert.match(room,/leverOn: B\.REDSTONE_LEVER_ON/);
 assert.match(main,/this\.net\.send\(\{ t: "use", x: t\.x, y: t\.y, z: t\.z \}\)/);
});


test("directional repeater IDs are wired into solo and authoritative room redstone evaluation",()=>{
 assert.match(main,/repeaters: Array\.from\(\{ length: 16 \}, \(_, i\) => B\.REDSTONE_REPEATER \+ i\)/);
 assert.match(room,/repeaters: Array\.from\(\{ length: 16 \}, \(_, i\) => B\.REDSTONE_REPEATER \+ i\)/);
 const blockDefs=readFileSync(new URL("../shared/blocks.ts",import.meta.url),"utf8");
 assert.match(blockDefs,/REDSTONE_REPEATER: 76, REDSTONE_REPEATER_EAST: 77, REDSTONE_REPEATER_SOUTH: 78, REDSTONE_REPEATER_WEST: 79/);
});

test("repeater delay is user-configurable, persisted as a block variant, and used by the Worker",()=>{
 assert.match(main,/nextRepeaterDelayBlockId/);
 assert.match(main,/リピーター遅延/);
 assert.match(room,/nextRepeaterDelayBlockId/);
  assert.match(room,/delay\.cancel/);
 assert.match(room,/input\.delayTicks/);
 const blockDefs=readFileSync(new URL("../shared/blocks.ts",import.meta.url),"utf8");
 assert.match(blockDefs,/REDSTONE_REPEATER_DELAY_2_NORTH: 80/);
 assert.match(blockDefs,/REDSTONE_REPEATER_DELAY_4_WEST: 91/);
});


test("online mobs are loaded, simulated, and delivered within their dimension", () => {
  assert.match(room, /normalizeSavedMobs<MobInfo>/);
  assert.match(room, /mobs: mobsForDimension\(this\.mobs\.values\(\), me\.dimensionId\)/);
  assert.match(room, /mobs: mobsForDimension\(this\.mobs\.values\(\), target\)/);
  assert.match(room, /mobDimensionId\(target\) !== me\.dimensionId/);
  assert.ok(room.includes("playerContexts = new Map<string, {"));
  assert.ok(room.includes("context.actors = prepareMobActors(context.actors)"));
  assert.ok(room.includes("const actors = context.actors"));
  assert.ok(room.includes("generatedChunks = new Map<string, Uint16Array>"));
  assert.ok(!room.includes("dimensionOnline = online.filter("), "Mob ticks must not rebuild a dimension player list for every Mob");
  assert.match(room, /private generatedChunkAt\(cx: number, cz: number, dimensionId: string\): Uint16Array/);
  assert.match(room, /const generated = id === DIMENSION_IDS\.OVERWORLD\s*\? generateChunk\(seed, cx, cz, version\)\s*:\s*generateDimensionChunk\(seed, cx, cz, id, version\)/);
  assert.match(room, /return this\.generatedChunkAt\(cx, cz, dimensionId\)\[index\] \?\? B\.AIR;/);
  assert.match(room, /broadcastDimension\(\{t:\"mob\",mob\}, me\.dimensionId\)/);
  assert.match(room, /mobDimensionId\(mob\) === me\.dimensionId/);
});


test("death drops and XP orbs are server-authoritative and persisted", () => {
 assert.match(room, /private async handleDeathDrops\(/);
 assert.match(room, /buildDeathDropStacks\(st\.counts, \[\], BLOCKS\.length, MAX_STACK\)/);
 assert.match(room, /experienceDropOnDeath\(priorExperience/);
 assert.match(room, /takeExperienceFromDrop\(me\.vitals\.experience/);
 assert.match(room, /this\.broadcastDimension\(\{ t: "drop"[^}]*xp: drop\.xp/);
});


test("door and bed rejection atomically rolls back all optimistic cells without refunding online inventory", () => {
 const doorStart = room.indexOf('case "place-door"');
 const bedStart = room.indexOf('case "place-bed"', doorStart);
 const digStart = room.indexOf('case "dig-start"', bedStart);
 assert.ok(doorStart >= 0 && bedStart > doorStart && digStart > bedStart);
 const door = room.slice(doorStart, bedStart);
 const bed = room.slice(bedStart, digStart);
 assert.match(door, /cells: \[\{ x, y, z \}, \{ x, y: y \+ 1, z \}\]/);
 assert.match(bed, /cells: \[\{ x, y, z \}, \{ x: hx, y, z: hz \}\]/);
 assert.match(door, /rejectDoor\(\)/);
 assert.match(bed, /rejectBed\(\)/);
 assert.match(protocol, /t: "reject"; x: number; y: number; z: number; cells\?: \{ x: number; y: number; z: number \}\[\]/);
 const rollbackStart = main.indexOf('case "reject"');
 const rollbackEnd = main.indexOf('default: break;', rollbackStart);
 assert.ok(rollbackStart >= 0 && rollbackEnd > rollbackStart);
 const rollback = main.slice(rollbackStart, rollbackEnd);
 assert.match(rollback, /for \(const cell of cells\)/);
 assert.match(rollback, /this\.pending\.delete\(k\)/);
 assert.doesNotMatch(rollback, /giveItem\(/, "a server-rejected online placement has not consumed an item locally");
});


test("optimistic block edits receive rejection when the server edit rate limit is exhausted", () => {
 const doorStart = room.indexOf('case "place-door"');
 const bedStart = room.indexOf('case "place-bed"', doorStart);
 const digStart = room.indexOf('case "dig-start"', bedStart);
 const setStart = room.indexOf('case "set":');
 const setEnd = room.indexOf('case "jump":', setStart);
 assert.ok(doorStart >= 0 && bedStart > doorStart && digStart > bedStart && setStart > digStart && setEnd > setStart);
 const door = room.slice(doorStart, bedStart);
 const bed = room.slice(bedStart, digStart);
 const set = room.slice(setStart, setEnd);
 assert.match(door, /if \(!this\.take\(me\.setB, 30, 20\)\) \{ rejectDoor\(\); return; \}/);
 assert.match(bed, /if \(!this\.take\(me\.setB, 30, 20\)\) \{ rejectBed\(\); return; \}/);
 assert.match(set, /if \(!this\.take\(me\.setB, 30, 20\)\) \{ this\.send\(ws, \{ t: "reject", x, y, z \}\); return; \}/);
});

test("paired door and bed cells play only one placement and break sound", () => {
 const start = main.indexOf("private blockChangeSound(");
 const end = main.indexOf("setLocal(", start);
 assert.ok(start >= 0 && end > start);
 const body = main.slice(start, end);
 assert.match(body, /def\?\.shape === "door" && def\.state\?\.half === "upper"/);
 assert.match(body, /def\?\.key\.endsWith\("_bed"\) && def\.state\?\.part === "head"/);
 assert.match(body, /!isSecondaryPart\(previous\)/);
 assert.match(body, /!isSecondaryPart\(next\)/);
});

test("smithing table routes to a data-backed, server-authoritative transformation",()=>{
 assert.match(protocol,/t: "smithing"; x: number; y: number; z: number; templateSlot: string; baseSlot: string; additionSlot: string/);
 assert.match(main,/this\.openSmithingTable\(t\.x, t\.y, t\.z\)/);
 assert.match(main,/t:"smithing", x, y, z, templateSlot:a\.key, baseSlot:b\.key, additionSlot:c\.key/);
 assert.match(room,/case "smithing"/);
 assert.match(room,/smithingRecipeFor\(template\.itemId, base\.itemId, addition\.itemId\)/);
 assert.match(room,/new Set\(slotKeys\)\.size !== 3/);
 assert.match(room,/transformedBase = \{/);
});
