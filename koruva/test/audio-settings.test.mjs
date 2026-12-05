import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SOUND_CATEGORY_VOLUMES,
  SOUND_CATEGORIES,
  inferSoundCategory,
  normalizeSoundCategoryVolumes,
} from "../shared/sound-settings.js";
import { canToggleFlight, isSpectatorFlightLocked, shouldResetFlightForMode } from "../shared/flight-mode.js";
import { selectSoundPreloadPaths } from "../shared/sound-preload.js";

test("sound channels expose independent defaults and clamp saved values", () => {
  assert.deepEqual(SOUND_CATEGORIES, ["music", "weather", "blocks", "hostile", "friendly", "players", "ambient", "ui"]);
  assert.equal(DEFAULT_SOUND_CATEGORY_VOLUMES.blocks, 1);

  const normalized = normalizeSoundCategoryVolumes({
    music: 0,
    blocks: 0.35,
    hostile: 1.4,
    friendly: -2,
    players: "quiet",
    unknown: 0.2,
  });
  assert.equal(normalized.music, 0);
  assert.equal(normalized.blocks, 0.35);
  assert.equal(normalized.hostile, 1);
  assert.equal(normalized.friendly, 0);
  assert.equal(normalized.players, 1);
  assert.equal(normalized.ambient, 1);
});

test("sound paths are assigned to the intended audio channel", () => {
  assert.equal(inferSoundCategory("music/game/creative1.ogg"), "music");
  assert.equal(inferSoundCategory("weather/rain1.ogg"), "weather");
  assert.equal(inferSoundCategory("block/stone/break1.ogg"), "blocks");
  assert.equal(inferSoundCategory("dig/stone1.ogg"), "blocks");
  assert.equal(inferSoundCategory("step/grass1.ogg"), "blocks");
  assert.equal(inferSoundCategory("entity/player/hurt.ogg"), "players");
  assert.equal(inferSoundCategory("item/armor/equip_iron.ogg"), "players");
  assert.equal(inferSoundCategory("random/classic_hurt.ogg"), "players");
  assert.equal(inferSoundCategory("random/click.ogg"), "ui");
  assert.equal(inferSoundCategory("ambient/cave/cave.ogg"), "ambient");
});

test("creative and spectator flight is cleared in survival/adventure modes", () => {
  assert.equal(canToggleFlight("creative"), true);
  assert.equal(isSpectatorFlightLocked("spectator"), true);
  assert.equal(shouldResetFlightForMode("survival", true), true);
  assert.equal(shouldResetFlightForMode("adventure", true), true);
  assert.equal(shouldResetFlightForMode("creative", true), false);
  assert.equal(shouldResetFlightForMode("spectator", true), false);
  assert.equal(shouldResetFlightForMode("survival", false), false);
});


test("startup sound preload is bounded, effect-first, and excludes long-form music", () => {
  const manifest = [
    "random/click.ogg", "random/pop.ogg", "random/eat1.ogg",
    "step/stone1.ogg", "step/stone2.ogg", "dig/stone1.ogg",
    "block/amethyst/break1.ogg", "block/amethyst/place1.ogg",
    "music/game/sweden.ogg", "../random/not-safe.ogg", "/random/not-safe.ogg",
  ];
  const selected = selectSoundPreloadPaths(manifest, 80);
  assert.ok(selected.includes("random/click.ogg"));
  assert.ok(selected.includes("step/stone1.ogg"));
  assert.ok(selected.includes("dig/stone1.ogg"));
  assert.ok(selected.includes("block/amethyst/break1.ogg"));
  assert.ok(!selected.some((path) => path.startsWith("music/")));
  assert.ok(!selected.some((path) => path.includes("..")));
  assert.ok(!selected.some((path) => path.startsWith("/")));
  assert.ok(selected.length <= 80);
});
