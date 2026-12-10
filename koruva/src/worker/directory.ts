import { DurableObject } from "cloudflare:workers";
import type { GameMode } from "../../shared/protocol";
import type { Env } from "./env";

export interface PublishedServerRecord {
  code: string;
  name: string;
  mode: GameMode;
  createdAt: number;
  updatedAt: number;
}

interface StoredPublishedServer extends PublishedServerRecord {
  ownerHash: string;
}

async function fingerprintOwnerToken(token: string): Promise<string> {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(token)) return "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * One singleton registry serializes publication changes. Only a one-way hash of
 * the browser owner token is persisted; the secret itself never enters the list.
 */
export class PublicServerDirectory extends DurableObject<Env> {
  private queue: Promise<unknown> = Promise.resolve();

  private exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation, operation);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }

  private async records(): Promise<Map<string, StoredPublishedServer>> {
    return this.ctx.storage.list<StoredPublishedServer>({ prefix: "public:" });
  }

  async publish(
    ownerToken: string,
    entry: Omit<PublishedServerRecord, "updatedAt">,
  ): Promise<{ ok: boolean }> {
    const ownerHash = await fingerprintOwnerToken(ownerToken);
    if (!ownerHash || !/^[A-Z0-9]{6}$/.test(entry.code) || !entry.name.trim()) return { ok: false };
    return this.exclusive(async () => {
      const all = await this.records();
      for (const existing of all.values()) {
        if (existing.ownerHash === ownerHash && existing.code !== entry.code) return { ok: false };
      }
      const key = `public:${entry.code}`;
      const current = all.get(key);
      if (current && current.ownerHash !== ownerHash) return { ok: false };
      await this.ctx.storage.put<StoredPublishedServer>(key, {
        ...entry,
        updatedAt: Date.now(),
        ownerHash,
      });
      return { ok: true };
    });
  }

  async unpublish(ownerToken: string, code: string): Promise<boolean> {
    const ownerHash = await fingerprintOwnerToken(ownerToken);
    if (!ownerHash) return false;
    return this.exclusive(async () => {
      const key = `public:${code.toUpperCase()}`;
      const current = await this.ctx.storage.get<StoredPublishedServer>(key);
      if (!current || current.ownerHash !== ownerHash) return false;
      await this.ctx.storage.delete(key);
      return true;
    });
  }

  async forget(code: string): Promise<void> {
    await this.exclusive(async () => {
      await this.ctx.storage.delete(`public:${code.toUpperCase()}`);
    });
  }

  async list(): Promise<PublishedServerRecord[]> {
    // Listing is read-only. Do not queue it behind publish/unpublish writes:
    // the Worker coalesces frequent reads, and storage.list provides the snapshot.
    const all = await this.records();
    return Array.from(all.values())
      .sort((a, b) => b.updatedAt - a.updatedAt || a.code.localeCompare(b.code))
      .slice(0, 200)
      .map(({ ownerHash: _ownerHash, ...entry }) => entry);
  }
}
