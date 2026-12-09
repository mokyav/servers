export interface AsyncTtlCache<T> {
  get(load: () => T | Promise<T>): Promise<T>;
  invalidate(): void;
}

export function createAsyncTtlCache<T>(
  ttlMs: number,
  now?: () => number,
): AsyncTtlCache<T>;
