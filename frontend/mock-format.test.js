const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("./mock-format.js");
const { testSchema } = require("../backend/src/routes/mock-test.routes");
const sample = require("../backend/src/data/sample-mock-test.json");

test("a pasted test round-trips and passes the backend validator", () => {
  const result = F.parseAnswer(F.toAnswer(sample));
  assert.deepEqual(result.errors, []);
  assert.equal(testSchema.safeParse({ ...result.test, published: true }).success, true);
});

test("reports bad answers, missing options and bad JSON", () => {
  assert.match(F.parseAnswer("{x}").errors[0], /not valid JSON/);
  const bad = F.parseAnswer(JSON.stringify({ title: "Test", durationMinutes: 10, marksCorrect: 1, negativeMarks: 0, sections: [{ name: "A", questions: [{ text: "Q?", options: ["x"], answer: 3 }] }] }));
  assert.ok(bad.errors.some((e) => /2 to 5/.test(e)));
  assert.ok(bad.errors.some((e) => /counting from 0/.test(e)));
});
