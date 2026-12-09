import type { ClientMsg, GameMode, ServerMsg } from "../../shared/protocol";
import type { PublicServerSummary, ServerVisibility } from "../../shared/server-directory";

export type NetHandler = (msg: ServerMsg) => void;
export interface NetCloseInfo {
  code: number;
  reason: string;
  wasClean: boolean;
  ageMs: number;
  lastPongAgeMs: number;
}

const CONNECT_TIMEOUT_MS = 30_000;
const PING_INTERVAL_MS = 10_000;
const PENDING_PING_TIMEOUT_MS = 10_000;
const HEARTBEAT_INTERVAL_MS = 15_000;
const HEARTBEAT_TIMEOUT_MS = 45_000;
// Position snapshots are replaceable; never let a slow connection queue them indefinitely.
const MAX_BUFFERED_POSITION_BYTES = 256 * 1024;

export interface RoomInfo {
  exists: boolean;
  players: number;
  max: number;
  mode: GameMode;
  name: string;
  visibility: ServerVisibility;
  createdAt: number;
  running: boolean;
}

async function responseError(response: Response, fallback: string): Promise<Error> {
  try {
    const body = await response.json() as { error?: unknown };
    if (typeof body.error === "string" && body.error.trim()) return new Error(body.error);
  } catch { /* error body is optional */ }
  return new Error(fallback);
}

export async function createRoom(
  mode: GameMode,
  name: string,
  visibility: ServerVisibility,
  ownerToken: string,
): Promise<{ code: string; hostToken: string; name: string; visibility: ServerVisibility }> {
  const res = await fetch("/api/rooms", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mode, name, visibility, ownerToken }),
  });
  if (!res.ok) throw await responseError(res, "サーバーを作成できませんでした");
  return (await res.json()) as { code: string; hostToken: string; name: string; visibility: ServerVisibility };
}

export async function checkRoom(code: string, ownerToken = ""): Promise<RoomInfo> {
  const headers = new Headers();
  if (ownerToken) headers.set("x-koruva-owner", ownerToken);
  const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`, { headers });
  if (!res.ok) throw await responseError(res, "サーバー情報を取得できませんでした");
  const info = (await res.json()) as RoomInfo;
  if (!info.exists) throw new Error("そのサーバーは存在しません");
  if (info.players >= info.max) throw new Error("サーバーが満員です");
  return info;
}

export async function listPublicServers(): Promise<PublicServerSummary[]> {
  const res = await fetch("/api/servers", { cache: "no-store" });
  if (!res.ok) throw await responseError(res, "公開サーバー一覧を取得できませんでした");
  const body = await res.json() as { servers?: unknown };
  return Array.isArray(body.servers) ? body.servers.filter((server): server is PublicServerSummary => {
    if (!server || typeof server !== "object") return false;
    const entry = server as Partial<PublicServerSummary>;
    return typeof entry.code === "string" && /^[A-Z0-9]{6}$/.test(entry.code)
      && typeof entry.name === "string" && typeof entry.players === "number"
      && typeof entry.maxPlayers === "number" && typeof entry.mode === "string"
      && typeof entry.running === "boolean";
  }) : [];
}

export async function updateRoomSettings(
  code: string,
  ownerToken: string,
  name: string,
  visibility: ServerVisibility,
): Promise<{ ok: boolean; name: string; visibility: ServerVisibility }> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ownerToken, name, visibility }),
  });
  if (!res.ok) throw await responseError(res, "サーバー設定を保存できませんでした");
  return (await res.json()) as { ok: boolean; name: string; visibility: ServerVisibility };
}

export class Net {
  private ws: WebSocket | null = null;
  private connectTimer = 0;
  private pingTimer = 0;
  private heartbeatTimer = 0;
  onMessage: NetHandler = () => {};
  onPing: (ms: number) => void = () => {};
  onClose: (reason: string, info?: NetCloseInfo) => void = () => {};
  pingMs: number | null = null;

  private clearTimers(connect: number, ping: number, heartbeat: number) {
    if (connect) window.clearTimeout(connect);
    if (ping) window.clearInterval(ping);
    if (heartbeat) window.clearInterval(heartbeat);
    if (this.connectTimer === connect) this.connectTimer = 0;
    if (this.pingTimer === ping) this.pingTimer = 0;
    if (this.heartbeatTimer === heartbeat) this.heartbeatTimer = 0;
  }

  connect(code: string, hello: Extract<ClientMsg, { t: "hello" }>): Promise<void> {
    // A previous socket must never share timers or callbacks with a new connection.
    this.close();
    this.pingMs = null;
    return new Promise((resolve, reject) => {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${proto}://${location.host}/ws/${code}`);
      this.ws = ws;
      let opened = false;
      let settled = false;
      let openedAt = 0;
      let lastPongAt = 0;
      let pendingPingAt = 0;
      let connectTimer = 0, pingTimer = 0, heartbeatTimer = 0;

      const clear = () => this.clearTimers(connectTimer, pingTimer, heartbeatTimer);
      const failBeforeOpen = (error: Error) => {
        if (settled || opened) return;
        settled = true;
        clear();
        if (this.ws === ws) this.ws = null;
        try { ws.close(4000, "connect-failed"); } catch { /* already closed */ }
        reject(error);
      };

      connectTimer = window.setTimeout(() => {
        if (opened || settled) return;
        failBeforeOpen(new Error("サーバーへの接続が30秒以内に完了しませんでした"));
      }, CONNECT_TIMEOUT_MS);
      this.connectTimer = connectTimer;

      ws.onopen = () => {
        if (settled) {
          try { ws.close(4000, "connect-cancelled"); } catch { /* already closed */ }
          return;
        }
        opened = true;
        settled = true;
        openedAt = Date.now();
        lastPongAt = openedAt;
        if (connectTimer) { window.clearTimeout(connectTimer); connectTimer = 0; }
        if (this.connectTimer) this.connectTimer = 0;
        try {
          ws.send(JSON.stringify(hello));
        } catch (error) {
          if (this.ws === ws) this.ws = null;
          clear();
          try { ws.close(4000, "hello-send-failed"); } catch { /* already closed */ }
          reject(error instanceof Error ? error : new Error("接続情報を送信できませんでした"));
          return;
        }
        pingTimer = window.setInterval(() => {
          if (ws.readyState !== WebSocket.OPEN) return;
          const now = performance.now();
          if (pendingPingAt > 0 && now - pendingPingAt < PENDING_PING_TIMEOUT_MS) return;
          pendingPingAt = now;
          try { ws.send("ping"); }
          catch {
            pendingPingAt = 0;
            this.failHeartbeat(ws, openedAt, lastPongAt, clear);
          }
        }, PING_INTERVAL_MS);
        heartbeatTimer = window.setInterval(() => {
          if (ws.readyState !== WebSocket.OPEN) return;
          if (Date.now() - lastPongAt > HEARTBEAT_TIMEOUT_MS) {
            this.failHeartbeat(ws, openedAt, lastPongAt, clear);
          }
        }, HEARTBEAT_INTERVAL_MS);
        this.pingTimer = pingTimer;
        this.heartbeatTimer = heartbeatTimer;
        resolve();
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== "string") return;
        if (event.data === "pong") {
          lastPongAt = Date.now();
          if (pendingPingAt > 0) {
            const ms = Math.max(0, Math.min(60_000, Math.round(performance.now() - pendingPingAt)));
            pendingPingAt = 0;
            this.pingMs = ms;
            this.onPing(ms);
            try { ws.send(JSON.stringify({ t: "ms", ms } satisfies ClientMsg)); }
            catch { this.failHeartbeat(ws, openedAt, lastPongAt, clear); }
          }
          return;
        }
        try { this.onMessage(JSON.parse(event.data) as ServerMsg); }
        catch (error) { console.error("[Koruva WS] invalid server message", error); }
      };

      ws.onerror = () => {
        console.error("[Koruva WS] connection error", { url: ws.url, readyState: ws.readyState, opened });
        failBeforeOpen(new Error("サーバーに接続できませんでした"));
      };

      ws.onclose = (event) => {
        clear();
        const now = Date.now();
        const info: NetCloseInfo = {
          code: event.code,
          reason: event.reason,
          wasClean: event.wasClean,
          ageMs: openedAt ? Math.max(0, now - openedAt) : 0,
          lastPongAgeMs: lastPongAt ? Math.max(0, now - lastPongAt) : 0,
        };
        console.warn("[Koruva WS] connection closed", info);
        if (!opened && !settled) {
          settled = true;
          reject(new Error(`サーバーに接続できませんでした (close ${event.code})`));
        } else if (opened && this.ws === ws) {
          this.ws = null;
          this.pingMs = null;
          this.onClose("サーバーとの接続が切れました", info);
        }
      };
    });
  }

  private failHeartbeat(
    ws: WebSocket,
    openedAt: number,
    lastPongAt: number,
    clear: () => void,
  ) {
    if (this.ws !== ws) return;
    const now = Date.now();
    const info: NetCloseInfo = {
      code: 4005,
      reason: "heartbeat-timeout",
      wasClean: false,
      ageMs: Math.max(0, now - openedAt),
      lastPongAgeMs: Math.max(0, now - lastPongAt),
    };
    this.ws = null;
    this.pingMs = null;
    clear();
    try { ws.close(4005, "heartbeat-timeout"); } catch { /* already closed */ }
    console.error("[Koruva WS] heartbeat lost; scheduling room recovery", info);
    this.onClose("サーバーからの応答が45秒間ありません", info);
  }

  get connected() { return this.ws?.readyState === WebSocket.OPEN; }

  send(msg: ClientMsg): boolean {
    const ws = this.ws;
    if (ws?.readyState !== WebSocket.OPEN) return false;
    // A newer position packet supersedes older queued positions. Drop only this
    // high-frequency snapshot; never discard commands, inventory, or interactions.
    if (msg.t === "pos" && ws.bufferedAmount > MAX_BUFFERED_POSITION_BYTES) return false;
    try {
      ws.send(JSON.stringify(msg));
      return true;
    } catch (error) {
      console.error("[Koruva WS] send failed", error);
      const now = Date.now();
      if (this.ws === ws) {
        this.ws = null;
        this.clearTimers(this.connectTimer, this.pingTimer, this.heartbeatTimer);
        this.onClose("サーバーへの送信に失敗しました", {
          code: 4005, reason: "send-failed", wasClean: false, ageMs: 0, lastPongAgeMs: 0,
        });
      }
      try { ws.close(4005, "send-failed"); } catch { /* already closed */ }
      return false;
    }
  }

  close() {
    const ws = this.ws;
    this.ws = null;
    this.pingMs = null;
    this.clearTimers(this.connectTimer, this.pingTimer, this.heartbeatTimer);
    try { ws?.close(1000, "client-close"); } catch { /* already closed */ }
  }
}
