import test from "node:test";
import assert from "node:assert/strict";
import * as referee from "../src/room.js";
import { PASSAGES } from "../src/passages.js";
import { allowedOrigin } from "../src/worker.js";

const two = () => {
  const room = referee.newRoom();
  const a = referee.join(room, { name: "Asha", token: "a" }).racer;
  const b = referee.join(room, { name: "Bimal", token: "b", device: "phone" }).racer;
  return { room, a, b };
};
// Types the whole passage, one word every `step` milliseconds.
const typeAll = (room, id, step = 1000) => {
  room.passage.split(" ").forEach((text, index) => referee.word(room, id, { index, text, round: room.round }, room.startsAt + (index + 1) * step));
};

test("passages are plain keys with single spaces", () => {
  for (const passage of PASSAGES) assert.match(passage, /^[A-Za-z,.]+( [A-Za-z,.]+)+$/);
});

test("only the host starts, and only with two or more racers", () => {
  const room = referee.newRoom();
  const a = referee.join(room, { name: "Asha" }).racer;
  assert.equal(referee.start(room, a.id, 0), false);
  const b = referee.join(room, { name: "Bimal" }).racer;
  assert.equal(referee.start(room, b.id, 0), false);
  assert.equal(referee.start(room, a.id, 0), true);
  assert.equal(room.phase, "countdown");
});

test("words must be correct, in order, after the countdown and at human speed", () => {
  const { room, a } = two();
  referee.start(room, a.id, 0);
  const list = room.passage.split(" ");
  const round = room.round;
  assert.equal(referee.word(room, a.id, { index: 0, text: list[0], round }, 100), false, "before the start");
  assert.equal(referee.word(room, a.id, { index: 0, text: "wrong", round }, 5000), false);
  assert.equal(referee.word(room, a.id, { index: 1, text: list[1], round }, 5000), false, "skipping");
  assert.equal(referee.word(room, a.id, { index: 0, text: list[0], round }, 5000), true);
  for (let index = 1; index < list.length; index++) referee.word(room, a.id, { index, text: list[index], round }, 5001);
  assert.ok(a.words < 8, "a burst of words is refused");
});

test("finishing order is the server's, and the race ends when everyone is done or gone", () => {
  const { room, a, b } = two();
  referee.start(room, a.id, 0);
  typeAll(room, b.id, 1000);
  assert.equal(b.place, 1);
  assert.equal(room.phase, "racing");
  referee.leave(room, a.id, 99999);
  assert.equal(room.phase, "finished");
  assert.equal(a.place, 2);
});

test("a lobby seat is freed on leaving, a racer keeps theirs and can return", () => {
  const { room, a, b } = two();
  referee.leave(room, b.id, 0);
  assert.equal(room.racers.length, 1);
  referee.join(room, { name: "Bimal", token: "b" });
  referee.start(room, a.id, 0);
  referee.leave(room, a.id, 100);
  assert.equal(referee.join(room, { name: "x", token: "a" }).racer.id, a.id);
  assert.equal(referee.join(room, { name: "Late" }).error, "started");
});

test("names are cleaned, rooms are capped and tokens stay private", () => {
  const room = referee.newRoom();
  assert.equal(referee.join(room, { name: " \u0000‮ " }).error, "name");
  for (let i = 0; i < referee.MAX_RACERS; i++) referee.join(room, { name: `racer ${i} with a very long name`, token: `secret${i}` });
  assert.equal(referee.join(room, { name: "one more" }).error, "full");
  assert.ok(room.racers.every((racer) => racer.name.length <= 16));
  assert.ok(!JSON.stringify(referee.view(room, 0)).includes("secret"));
});

test("only listed sites may connect", () => {
  assert.equal(allowedOrigin("https://www.setbget.in", "https://www.setbget.in,https://setbget.in"), true);
  assert.equal(allowedOrigin("https://evil.example", "https://www.setbget.in"), false);
  assert.equal(allowedOrigin(null, "https://www.setbget.in"), false);
});

test("live typing is shared as counts only, for the racer's own current word", () => {
  const { room, a } = two();
  referee.start(room, a.id, 0);
  const round = room.round;
  assert.equal(referee.at(room, a.id, { index: 0, chars: 1, wrong: 0, round }, 100), null, "before the start");
  assert.deepEqual(referee.at(room, a.id, { index: 0, chars: 1, wrong: 2, round, text: "hello" }, 5000), { t: "at", id: a.id, index: 0, chars: 1, wrong: 2 });
  for (const bad of [{ index: 1, chars: 0, wrong: 0 }, { index: 0, chars: 99, wrong: 0 }, { index: 0, chars: "1", wrong: 0 }, { index: 0, chars: 0, wrong: 50 }])
    assert.equal(referee.at(room, a.id, { ...bad, round }, 5000), null);
});

test("accuracy comes from the letters typed and the mistakes reported", () => {
  const { room, a } = two();
  referee.start(room, a.id, 0);
  const first = room.passage.split(" ")[0];
  referee.word(room, a.id, { index: 0, text: first, round: room.round, errors: first.length }, 9000);
  assert.equal(a.accuracy, 50);
  assert.equal(a.errors, first.length);
  referee.word(room, a.id, { index: 1, text: room.passage.split(" ")[1], round: room.round, errors: -5 }, 12000);
  assert.equal(a.errors, first.length, "nonsense is ignored");
});
