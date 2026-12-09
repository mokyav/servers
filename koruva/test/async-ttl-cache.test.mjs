import test from "node:test";
import assert from "node:assert/strict";
import { createAsyncTtlCache } from "../shared/async-ttl-cache.js";

test("async TTL cache reuses successful values until expiry", async () => {
  let now = 100;
  let loads = 0;
  const cache = createAsyncTtlCache(5000, () => now);
  const load = async () => ({ value: ++loads });

  assert.deepEqual(await cache.get(load), { value: 1 });
  assert.deepEqual(await cache.get(load), { value: 1 });
  assert.equal(loads, 1);

  now = 5100;
  assert.deepEqual(await cache.get(load), { value: 2 });
  assert.equal(loads, 2);
});

test("concurrent callers share one in-flight refresh", async () => {
  const cache = createAsyncTtlCache(5000);
  let loads = 0;
  let release;
  const load = () => {
    loads++;
    return new Promise((resolve) => { release = resolve; });
  };

  const first = cache.get(load);
  const second = cache.get(load);
  await Promise.resolve();
  assert.equal(loads, 1);
  release({ ok: true });
  assert.deepEqual(await Promise.all([first, second]), [{ ok: true }, { ok: true }]);
});

test("failed refreshes are not cached and can be retried", async () => {
  const cache = createAsyncTtlCache(5000);
  let loads = 0;
  await assert.rejects(cache.get(async () => {
    loads++;
    throw new Error("temporary");
  }), /temporary/);
  assert.equal(await cache.get(async () => {
    loads++;
    return "recovered";
  }), "recovered");
  assert.equal(loads, 2);
});

test("invalidation prevents an older in-flight load from repopulating the cache", async () => {
  const cache = createAsyncTtlCache(5000);
  let releaseOld;
  const old = cache.get(() => new Promise((resolve) => { releaseOld = resolve; }));
  await Promise.resolve();

  cache.invalidate();
  const fresh = cache.get(async () => "fresh");
  releaseOld("stale");
  assert.equal(await old, "stale");
  assert.equal(await fresh, "fresh");
  assert.equal(await cache.get(async () => "unexpected"), "fresh");
});
