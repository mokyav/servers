import test from "node:test";
import assert from "node:assert/strict";
import {
  PUBLIC_SERVERS_PER_OWNER,
  SERVER_NAME_MAX_LENGTH,
  parseServerVisibility,
  normalizeServerVisibility,
  validateServerName,
  canJoinWithRoomCode,
  visibilityNeedsFutureIdentity,
} from "../shared/server-directory";

test("server names accept Japanese and are trimmed and normalized", () => {
  assert.equal(validateServerName("  みんなの建築サーバー  "), "みんなの建築サーバー");
  assert.equal(validateServerName("Cafe\u0301"), "Café");
  assert.equal(validateServerName("x".repeat(SERVER_NAME_MAX_LENGTH + 1)), null);
  assert.equal(validateServerName("bad\nname"), null);
  assert.equal(validateServerName("   "), null);
});

test("visibility values are explicit and unknown values fail closed", () => {
  assert.deepEqual(["private", "friends", "account", "public"].map(parseServerVisibility),
    ["private", "friends", "account", "public"]);
  assert.equal(parseServerVisibility("unlisted"), null);
  assert.equal(normalizeServerVisibility("unknown"), "private");
  assert.equal(canJoinWithRoomCode("private"), true);
  assert.equal(canJoinWithRoomCode("public"), true);
  assert.equal(visibilityNeedsFutureIdentity("friends"), true);
  assert.equal(visibilityNeedsFutureIdentity("account"), true);
  assert.equal(visibilityNeedsFutureIdentity("private"), false);
});

test("anonymous public server quota is intentionally one per owner token", () => {
  assert.equal(PUBLIC_SERVERS_PER_OWNER, 1);
});