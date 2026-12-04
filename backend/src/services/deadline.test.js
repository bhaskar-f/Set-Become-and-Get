const test = require("node:test");
const assert = require("node:assert/strict");
const { earliestOpenDeadline } = require("../utils/deadline");

const lastDate = new Date("2026-12-09"); // how the job editor's date is stored
const isOpen = (now) => lastDate >= earliestOpenDeadline(new Date(now));

test("a job stays open for the whole of its last date in India", () => {
  assert.equal(isOpen("2026-12-09T00:00:00+05:30"), true);
  assert.equal(isOpen("2026-12-09T05:31:00+05:30"), true);
  assert.equal(isOpen("2026-12-09T23:59:59+05:30"), true);
});

test("a job closes when the next day starts in India", () => {
  assert.equal(isOpen("2026-12-10T00:00:00+05:30"), false);
});
