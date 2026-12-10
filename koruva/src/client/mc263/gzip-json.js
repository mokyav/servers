import { gunzipSync } from "fflate";

export function decodeGzipJsonBase64(packed) {
  const compressed = Uint8Array.from(atob(packed), character => character.charCodeAt(0));
  const decoded = gunzipSync(compressed);
  return JSON.parse(new TextDecoder().decode(decoded));
}

// Preserve the existing object-like registry API while deferring decompression
// until the first property lookup. No decompression, I/O, or await runs at
// Cloudflare Worker module initialization.
export function createLazyJsonRecord(load) {
  const target = Object.create(null);
  return new Proxy(target, {
    get(_target, property) {
      return Reflect.get(load(), property);
    },
    has(_target, property) {
      return Reflect.has(load(), property);
    },
    ownKeys() {
      return Reflect.ownKeys(load());
    },
    getOwnPropertyDescriptor(_target, property) {
      const descriptor = Object.getOwnPropertyDescriptor(load(), property);
      return descriptor ? { ...descriptor, configurable: true } : undefined;
    },
    getPrototypeOf() {
      return Object.getPrototypeOf(load());
    },
    set(_target, property, value) {
      return Reflect.set(load(), property, value);
    },
    deleteProperty(_target, property) {
      return Reflect.deleteProperty(load(), property);
    },
    defineProperty(_target, property, descriptor) {
      return Reflect.defineProperty(load(), property, descriptor);
    },
  });
}
