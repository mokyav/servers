/** Small isolate-local async TTL cache with single-flight refreshes. */
export function createAsyncTtlCache(ttlMs, now = () => Date.now()) {
  if (!Number.isFinite(ttlMs) || ttlMs < 1 || typeof now !== "function") {
    throw new TypeError("A positive TTL and clock function are required");
  }

  let cached = false;
  let value;
  let expiresAt = 0;
  let inFlight = null;
  let generation = 0;

  return {
    get(load) {
      if (typeof load !== "function") throw new TypeError("Cache loader must be a function");
      if (cached && now() < expiresAt) return Promise.resolve(value);
      if (inFlight) return inFlight;

      const loadGeneration = generation;
      const task = Promise.resolve().then(load).then((nextValue) => {
        // An invalidation during a pending load must not repopulate stale data.
        if (generation === loadGeneration) {
          value = nextValue;
          expiresAt = now() + ttlMs;
          cached = true;
        }
        return nextValue;
      });

      inFlight = task;
      return task.finally(() => {
        if (inFlight === task) inFlight = null;
      });
    },

    invalidate() {
      generation++;
      cached = false;
      value = undefined;
      expiresAt = 0;
      inFlight = null;
    },
  };
}
