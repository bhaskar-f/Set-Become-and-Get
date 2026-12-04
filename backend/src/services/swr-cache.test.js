const test = require("node:test");
const assert = require("node:assert/strict");
const { staleWhileRevalidate } = require("../utils/swr-cache");

test("serves fresh and stale answers at once, and waits only when too old", async () => {
  let time = 0, calls = 0;
  const cached = staleWhileRevalidate({ freshMs: 10, staleMs: 100, now: () => time });
  const loader = async () => ++calls;
  assert.equal(await cached("a", loader), 1);
  time = 5;
  assert.equal(await cached("a", loader), 1);
  time = 50;
  assert.equal(await cached("a", loader), 1, "old answer returned immediately");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await cached("a", loader), 2, "refreshed in the background");
  time = 500;
  assert.equal(await cached("a", loader), 3);
});

test("a failed load is not remembered", async () => {
  const cached = staleWhileRevalidate({ freshMs: 10, staleMs: 100 });
  await assert.rejects(cached("a", async () => { throw new Error("down"); }));
  assert.equal(await cached("a", async () => "ok"), "ok");
});
