const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("./daily-format.js");

const words = (n) => Array.from({ length: n }, (_, i) => ({ word: `Word${i}`, meaning: "m", example: "e", synonyms: ["a", "b"] }));
const day = (extra = {}) => ({ date: "2026-12-04", currentAffairs: [{ title: "Title", summary: "Summary", sourceUrl: "https://pib.gov.in/x" }], vocabulary: words(10), ...extra });

test("reads a fenced answer, cleans fields and round-trips", () => {
  const result = F.parseAnswer("Here:\n```json\n" + JSON.stringify({ days: [day()] }) + "\n```");
  assert.deepEqual([result.errors, result.warnings], [[], []]);
  assert.equal(result.days[0].vocabulary[0].synonyms, "a, b");
  assert.deepEqual(F.parseAnswer(F.toAnswer(result.days)).days, result.days);
});

test("flags blocking errors", () => {
  assert.match(F.parseAnswer("{oops}").errors[0], /not valid JSON/);
  const bad = F.parseAnswer(JSON.stringify({ days: [day({ date: "2026-02-30" }), day({ vocabulary: [{ word: "x" }], currentAffairs: [{ title: "T" }] })] }));
  assert.ok(bad.errors.some((e) => /YYYY-MM-DD/.test(e)));
  assert.ok(bad.errors.some((e) => /title and a summary/.test(e)));
  assert.ok(bad.errors.some((e) => /meaning and example/.test(e)));
});

test("warns about missing source, short word list and reused words", () => {
  const result = F.parseAnswer(JSON.stringify(day({ currentAffairs: [{ title: "Title", summary: "Summary" }], vocabulary: words(2) })), { usedWords: new Map([["word1", "2026-11-30"]]) });
  assert.deepEqual(result.errors, []);
  for (const pattern of [/no source link/, /2 of 10 words/, /already used on 2026-11-30/]) assert.ok(result.warnings.some((w) => pattern.test(w)), String(pattern));
});
