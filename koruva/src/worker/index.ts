import { MAX_PLAYERS, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "../../shared/constants";
import { sanitizeMode, sanitizeToken } from "../../shared/validate";
import { createAsyncTtlCache } from "../../shared/async-ttl-cache.js";
import { parseServerVisibility, validateServerName, type PublicServerSummary } from "../../shared/server-directory";
import type { Env } from "./env";

export { Room } from "./room";
export { PublicServerDirectory } from "./directory";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function generateCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH));
  return Array.from(bytes, (b) => ROOM_CODE_ALPHABET[b % ROOM_CODE_ALPHABET.length]).join("");
}

function roomStub(env: Env, code: string) {
  return env.ROOMS.get(env.ROOMS.idFromName(code));
}

function directoryStub(env: Env) {
  return env.PUBLIC_SERVERS.get(env.PUBLIC_SERVERS.idFromName("public-server-directory"));
}

// Public browser refreshes are expensive: each published room needs a Durable Object RPC.
// Keep one short-lived snapshot per Worker isolate and coalesce concurrent refreshes.
const publicServerListCache = createAsyncTtlCache<{ servers: PublicServerSummary[] }>(5_000);

function restrictedVisibility(visibility: string): boolean {
  return visibility === "friends" || visibility === "account";
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // Public browser. The directory contains only explicitly published servers.
    if (path === "/api/servers" && request.method === "GET") {
      const body = await publicServerListCache.get(async () => {
        const directory = directoryStub(env);
        const entries = await directory.list();
        const resolved: (PublicServerSummary | null)[] = new Array(entries.length).fill(null);
        let nextIndex = 0;
        // Bound the cold-cache fan-out. A single directory refresh must not start
        // hundreds of Room Durable Object RPCs at the same time.
        const workerCount = Math.min(16, entries.length);
        await Promise.all(Array.from({ length: workerCount }, async () => {
          while (true) {
            const index = nextIndex++;
            if (index >= entries.length) return;
            const entry = entries[index];
            try {
              const info = await roomStub(env, entry.code).info();
              if (!info.exists || info.visibility !== "public") {
                await directory.forget(entry.code);
                continue;
              }
              resolved[index] = {
                code: entry.code,
                name: info.name,
                mode: info.mode,
                players: info.players,
                maxPlayers: info.max,
                running: info.running,
                createdAt: info.createdAt,
              };
            } catch {
              // Keep a transiently unreachable room visible with its published metadata.
              resolved[index] = {
                code: entry.code,
                name: entry.name,
                mode: entry.mode,
                players: 0,
                maxPlayers: MAX_PLAYERS,
                running: false,
                createdAt: entry.createdAt,
              };
            }
          }
        }));
        return { servers: resolved.filter((entry): entry is PublicServerSummary => entry !== null) };
      });
      return json(body);
    }

    // Create a room. A public room is reserved in the directory before the
    // Durable Object is created, so the one-public-server limit is atomic.
    if (path === "/api/rooms" && request.method === "POST") {
      let body: { mode?: unknown; name?: unknown; visibility?: unknown; ownerToken?: unknown } = {};
      try { body = (await request.json()) as typeof body; } catch { /* use safe defaults */ }
      const mode = sanitizeMode(body?.mode);
      const name = validateServerName(body?.name) ?? "Koruva Server";
      const visibility = parseServerVisibility(body?.visibility) ?? "private";
      const ownerToken = sanitizeToken(body?.ownerToken) || crypto.randomUUID();
      const hostToken = crypto.randomUUID();
      const directory = visibility === "public" ? directoryStub(env) : null;

      for (let i = 0; i < 8; i++) {
        const code = generateCode();
        const seed = crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
        if (directory) {
          const reservation = await directory.publish(ownerToken, { code, name, mode, createdAt: Date.now() });
          if (!reservation.ok) {
            return json({ error: "このブラウザで保有できる公開サーバーは1つまでです。既存サーバーを非公開にしてから作成してください" }, 409);
          }
        }
        const ok = await roomStub(env, code).create(code, seed, mode, hostToken, name, visibility, ownerToken);
        if (ok) {
          if (directory) publicServerListCache.invalidate();
          return json({ code, mode, hostToken, name, visibility });
        }
        if (directory) await directory.unpublish(ownerToken, code);
      }
      return json({ error: "サーバーを作成できませんでした" }, 503);
    }

    const roomMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9]{6})$/);
    if (roomMatch && request.method === "GET") {
      const code = roomMatch[1].toUpperCase();
      const room = roomStub(env, code);
      const info = await room.info();
      if (info.exists && restrictedVisibility(info.visibility)) {
        const ownerToken = sanitizeToken(request.headers.get("x-koruva-owner"));
        if (!(await room.isOwner(ownerToken))) {
          return json({ error: info.visibility === "friends"
            ? "このサーバーはフレンドのみです。現在フレンド認証は未実装です"
            : "このサーバーはアカウントのみです。アカウントでログインしていないため参加できません" }, 403);
        }
      }
      return json(info);
    }

    if (roomMatch && request.method === "PATCH") {
      const code = roomMatch[1].toUpperCase();
      const room = roomStub(env, code);
      const previous = await room.info();
      if (!previous.exists) return json({ error: "サーバーが見つかりません" }, 404);
      let body: { name?: unknown; visibility?: unknown; ownerToken?: unknown } = {};
      try { body = (await request.json()) as typeof body; }
      catch { return json({ error: "設定データが正しくありません" }, 400); }
      const name = validateServerName(body.name);
      const visibility = parseServerVisibility(body.visibility);
      const ownerToken = sanitizeToken(body.ownerToken);
      if (!name || !visibility || !ownerToken) return json({ error: "サーバー名または公開範囲が正しくありません" }, 400);

      const updated = await room.updateSettings(ownerToken, name, visibility);
      if (!updated.ok) return json({ error: "サーバー所有者として認証できませんでした" }, 403);

      const directory = directoryStub(env);
      if (visibility === "public") {
        const published = await directory.publish(ownerToken, {
          code, name, mode: previous.mode, createdAt: previous.createdAt || Date.now(),
        });
        if (!published.ok) {
          await room.updateSettings(ownerToken, previous.name, previous.visibility);
          return json({ error: "公開サーバーは1つまでです。ほかの公開サーバーを非公開にしてから変更してください" }, 409);
        }
      } else if (previous.visibility === "public") {
        await directory.unpublish(ownerToken, code);
      }
      publicServerListCache.invalidate();
      return json({ ok: true, name, visibility });
    }

    // WebSocket handshake. The room validates host/future-identity visibility
    // after the first hello message; this keeps the owner able to manage settings.
    const ws = path.match(/^\/ws\/([A-Za-z0-9]{6})$/);
    if (ws) {
      if (request.headers.get("Upgrade") !== "websocket") {
        return new Response("Expected WebSocket", { status: 426 });
      }
      const code = ws[1].toUpperCase();
      try {
        const response = await roomStub(env, code).fetch(request);
        if (response.status !== 101) {
          let detail = "";
          try { detail = (await response.clone().text()).slice(0, 160); } catch { /* no body */ }
          console.error(`[Koruva WS] room=${code} rejected status=${response.status} body=${detail}`);
        }
        return response;
      } catch (error) {
        console.error(`[Koruva WS] room=${code} forwarding failed`, error);
        return new Response("WebSocket room service unavailable", { status: 503 });
      }
    }

    if (path.startsWith("/api/")) return json({ error: "not found" }, 404);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
