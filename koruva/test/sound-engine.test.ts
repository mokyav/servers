import assert from "node:assert/strict";
import { test } from "node:test";
import { SoundEngine } from "../src/client/sound";

class FakeAudioContext {
  state = "running";
  destination = {};
  createGain() {
    return {
      gain: { value: 1 },
      connect(_destination: unknown) {},
    };
  }
  resume() { return Promise.resolve(); }
}

class FakeAudioElement {
  static instances: FakeAudioElement[] = [];
  paused = true;
  ended = false;
  playCalls = 0;
  rejectPlay = false;
  preload = "";
  volume = 1;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly src: string) {
    FakeAudioElement.instances.push(this);
  }

  play() {
    this.playCalls++;
    if (this.rejectPlay) {
      this.paused = true;
      return Promise.reject(new Error("autoplay denied"));
    }
    this.paused = false;
    return Promise.resolve();
  }

  pause() { this.paused = true; }
}

async function createEngine(t: { after(callback: () => void): void }) {
  const target = globalThis as any;
  const keys = ["window", "localStorage", "fetch", "Audio"];
  const descriptors = new Map(keys.map((key) => [key, Object.getOwnPropertyDescriptor(target, key)]));
  FakeAudioElement.instances = [];
  target.window = { AudioContext: FakeAudioContext };
  target.localStorage = { getItem: () => null, setItem: () => {} };
  target.fetch = async () => ({
    ok: true,
    json: async () => ["music/menu/menu1.ogg", "music/game/overworld1.ogg"],
  });
  target.Audio = FakeAudioElement;
  t.after(() => {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(target, key, descriptor);
      else delete target[key];
    }
  });

  const engine = new SoundEngine();
  await engine.init();
  engine.unlock();
  return engine;
}

test("paused BGM retries are rate-limited and a user gesture can recover playback", async (t) => {
  const engine = await createEngine(t);
  engine.updateMusic(2, "menu");
  await Promise.resolve();

  const player = FakeAudioElement.instances[0];
  assert.ok(player);
  assert.equal(player.playCalls, 1);

  // Simulate the browser pausing a previously playing track and rejecting play().
  player.paused = true;
  player.rejectPlay = true;
  engine.updateMusic(0, "menu");
  for (let i = 0; i < 180; i++) engine.updateMusic(1 / 60, "menu");
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(player.playCalls, 2, "a paused track should not be retried on every animation frame");
  assert.equal(FakeAudioElement.instances.length, 1, "the retry backoff should prevent immediate replacement tracks");

  engine.unlock();
  engine.updateMusic(0, "menu");
  assert.equal(FakeAudioElement.instances.length, 2, "a user gesture should clear the retry delay");
});

test("events from a previous music scene cannot delay the new scene's track", async (t) => {
  const engine = await createEngine(t);
  engine.updateMusic(2, "menu");
  await Promise.resolve();

  const previous = FakeAudioElement.instances[0];
  assert.ok(previous);
  const staleErrorHandler = previous.onerror;
  const staleEndedHandler = previous.onended;

  engine.updateMusic(0, "overworld");
  staleErrorHandler?.();
  staleEndedHandler?.();
  engine.updateMusic(4, "overworld");

  assert.equal(FakeAudioElement.instances.length, 2, "the new scene should start music after its normal delay");
  assert.ok(FakeAudioElement.instances[1].src.includes("/assets/sounds/music/game/"));
});

test("setListener reuses its existing position object", async (t) => {
  const engine = await createEngine(t);
  const listener = (engine as any).listener;

  engine.setListener(1, 2, 3, 0.5);
  engine.setListener(4, 5, 6, 1);

  assert.strictEqual((engine as any).listener, listener, "listener identity should remain stable across frames");
  assert.deepEqual(listener, { x: 4, y: 5, z: 6, yaw: 1 });
});
