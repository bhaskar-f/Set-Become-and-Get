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

test("catalogue copies match, and unknown exam names are flagged", () => {
  const site = require("./data/exam-catalogue.json");
  assert.deepEqual(require("../backend/src/data/exam-catalogue.json"), site);
  const exams = site.categories.flatMap((c) => c.exams);
  assert.equal(new Set(exams).size, exams.length);
  assert.deepEqual(F.parseAnswer(F.toAnswer(sample), { exams }).warnings, []);
  assert.ok(F.parseAnswer(F.toAnswer({ ...sample, exam: "Made Up" }), { exams }).warnings.some((w) => /not in the exam list/.test(w)));
});

test("question bank removes duplicates and builds a test by topic", () => {
  const bank = F.questionBank([sample, sample]);
  assert.equal([...bank.values()].reduce((n, list) => n + list.length, 0), 20);
  const sections = F.buildFromBank(bank, { Percentages: 5, Synonyms: 1 }, () => 0);
  assert.deepEqual(sections.map((s) => [s.name, s.questions.length]), [["Quantitative Aptitude", 1], ["English", 1]]);
  assert.equal("section" in sections[0].questions[0], false);
});
