import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as board from "../src/board.js";
import * as referee from "../src/room.js";
import { PASSAGES } from "../src/passages.js";

test("the week starts on Monday, India time", () => {
  assert.equal(board.weekKey(Date.parse("2026-12-06T18:00:00Z")), "2026-11-30"); // Sunday 23:30 IST
  assert.equal(board.weekKey(Date.parse("2026-12-06T19:00:00Z")), "2026-12-07"); // Monday 00:30 IST
});

test("the leaderboard keeps one accurate best per device and hides ids", () => {
  const racer = (token, wpm, accuracy = 99, finishedAt = 1) => ({ token, name: token, wpm, accuracy, finishedAt });
  let list = board.record([], [racer("a", 50), racer("b", 70, 80), racer("c", 90, 99, 0), racer("d", 40)]);
  list = board.record(list, [racer("a", 45), racer("d", 60)]);
  assert.deepEqual(board.publicBoard(list), [{ name: "d", wpm: 60, accuracy: 99 }, { name: "a", wpm: 50, accuracy: 99 }]);
});

test("newcomers share a room until it is full, old or started", () => {
  let made = 0;
  const code = () => `room${++made}`;
  let room = board.assign(null, 0, code);
  for (let i = 0; i < 4; i++) room = board.assign(room, 1000, code);
  assert.equal(room.code, "room1");
  assert.equal(board.assign(room, 2000, code).code, "room2", "full");
  const fresh = board.assign(null, 0, code);
  assert.notEqual(board.assign(fresh, board.MATCH_WINDOW_MS + 1, code).code, fresh.code);
  assert.notEqual(board.assign(fresh, 1, code, fresh.code).code, fresh.code);
});

test("a public room starts itself once two have joined, and closes afterwards", () => {
  const room = Object.assign(referee.newRoom(), { public: true });
  referee.join(room, { name: "A" });
  referee.schedule(room, 100);
  assert.equal(room.autoAt, 0);
  referee.join(room, { name: "B" });
  referee.schedule(room, 100);
  assert.equal(room.autoAt, 100 + referee.PUBLIC_WAIT_MS);
  referee.start(room, 1, 10000);
  referee.end(room);
  assert.equal(referee.join(room, { name: "C" }).error, "started");
});

test("solo races use the same passages as the server", () => {
  const client = fs.readFileSync(new URL("../../frontend/typing/race.js", import.meta.url), "utf8");
  for (const passage of PASSAGES) assert.ok(client.includes(JSON.stringify(passage)), passage.slice(0, 30));
});
