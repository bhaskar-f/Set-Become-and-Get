const test = require("node:test");
const assert = require("node:assert/strict");
const format = require("./job-format.js");
const { jobDraft, job: publishable } = require("../backend/src/validators/schemas");

const answer = `Here is the post:

\`\`\`json
{
  "title": "DHFWS South 24 Parganas Recruitment 2026",
  "organization": "District Health & Family Welfare Samiti, South 24 Parganas",
  "board": "DHFWS",
  "boardType": "State Recruitment Board",
  "category": "Healthcare",
  "location": "South 24 Parganas, West Bengal",
  "advertisementNumber": "01/2026",
  "totalVacancies": 50,
  "dates": { "applyStart": "2026-12-01", "applyEnd": "2026-12-20", "feeLastDate": null, "exam": null },
  "links": { "notification": "https://s24pgs.gov.in/notice.pdf", "apply": "https://example.com/apply", "website": null },
  "posts": [
    { "name": "Staff Nurse", "vacancies": 40, "age": { "min": 21, "max": 40, "cutoffDate": "2026-01-01" },
      "relaxationYears": { "OBC": 3, "SC": 5, "ST": 5, "EWS": null, "PwD": 10, "ExServicemen": null },
      "qualification": { "level": "DIPLOMA", "detail": "GNM or B.Sc Nursing" }, "gender": "any",
      "domicileRequired": "West Bengal", "otherConditions": ["Registered with West Bengal Nursing Council"] },
    { "name": "Community Health Assistant", "vacancies": 9, "age": { "min": 18, "max": 40, "cutoffDate": "2026-01-01" },
      "relaxationYears": {}, "qualification": { "level": "CLASS_12", "detail": "12th pass" } }
  ]
}
\`\`\`

\`\`\`markdown
## Overview
DHFWS South 24 Parganas invites applications for **50 posts**. Apply by 20 December 2026.

## Important Dates
| Event | Date |
|---|---|
| Apply start | 01-12-2026 |
| Last date | 20-12-2026 | extra |

## How to Apply
1. Visit [the portal](https://s24pgs.gov.in/apply).
2. Fill the form.

## Notes
- See https://s24pgs.gov.in for updates.
\`\`\`
`;

test("parses a fenced AI answer and reports warnings without errors", () => {
  const result = format.parseAnswer(answer, { today: new Date("2026-12-04"), categories: ["Healthcare"], boardTypes: ["State Recruitment Board"] });
  assert.deepEqual(result.errors, []);
  assert.equal(result.data.posts.length, 2);
  assert.ok(result.warnings.some((w) => w.includes("add up to 49")));
  assert.ok(result.warnings.some((w) => w.includes("example.com")));
  assert.ok(result.warnings.some((w) => w.includes('Unexpected section "Notes"')));
});

test("converts Markdown into valid document nodes with equal table widths", () => {
  const nodes = format.markdownToDocument(format.extractBlocks(answer).markdown);
  assert.deepEqual(nodes.map((n) => n.type), ["h2", "p", "h2", "table", "h2", "ol", "h2", "ul"]);
  const rows = nodes[3].content.flatMap((part) => part.content);
  assert.ok(rows.every((row) => row.content.length === 2));
  assert.equal(nodes[5].content[0].content[1].type, "a");
  assert.equal(nodes[7].content[0].content[1].attrs.href, "https://s24pgs.gov.in");
});

test("builds a payload the backend accepts for drafts and publishing", () => {
  const parsed = format.parseAnswer(answer);
  const payload = format.toJobPayload(parsed.data, parsed.markdown, parsed.document);
  assert.equal(payload.ageMin, 18);
  assert.equal(payload.ageMax, 40);
  assert.equal(payload.description.startsWith("DHFWS South 24 Parganas invites"), true);
  assert.deepEqual(payload.tags, ["State Recruitment Board", "DHFWS"]);
  for (const schema of [jobDraft, publishable]) {
    const result = schema.safeParse(payload);
    assert.equal(result.success, true, JSON.stringify(result.error?.issues?.slice(0, 3)));
  }
  assert.equal(format.extractBlocks(format.jobToAnswer(payload)).markdown, parsed.markdown);
});

test("accepts bare JSON followed by Markdown and reports bad JSON", () => {
  const bare = format.parseAnswer('{"title":"A","organization":"B","posts":[{"name":"X"}]}\n## Overview\nHi\n## How to Apply\nOnline');
  assert.deepEqual(bare.errors, []);
  assert.equal(bare.document[0].type, "h2");
  assert.match(format.parseAnswer("```json\n{oops}\n```\n```markdown\n## Overview\n```").errors[0], /not valid JSON/);
});

test("evaluates eligibility with category and PwD relaxation", () => {
  const post = format.parseAnswer(answer).data.posts[0];
  const job = { applicationDeadline: "2026-12-20" };
  const base = { dateOfBirth: "1983-06-01", qualificationLevel: "DIPLOMA" };
  assert.equal(format.evaluatePost(post, { ...base, reservation: "General" }, job).status, "not_eligible");
  const sc = format.evaluatePost(post, { ...base, reservation: "SC" }, job);
  assert.equal(sc.status, "eligible");
  assert.ok(sc.checks.includes("Must be a resident of West Bengal."));
  assert.equal(format.evaluatePost(post, { ...base, reservation: "General", pwd: true }, job).status, "eligible");
  assert.equal(format.evaluatePost(post, { dateOfBirth: "2000-01-01", qualificationLevel: "CLASS_12" }, job).status, "not_eligible");
  assert.equal(format.evaluatePost(post, { dateOfBirth: "2000-01-01", qualificationLevel: "BACHELORS" }, job).fails.length, 0);
  assert.equal(format.evaluatePost(post, {}, job).status, "incomplete");
});

test("backend eligibility module is an exact copy of the site's eligibility block", () => {
  const fs = require("node:fs");
  const block = (file) => { const s = fs.readFileSync(file, "utf8"); return s.slice(s.indexOf("// <eligibility>"), s.indexOf("// </eligibility>")); };
  const site = block(require.resolve("./job-format.js"));
  assert.ok(site.length > 1000);
  assert.equal(block(require.resolve("../backend/src/services/eligibility.js")), site);
});

test("gender and ex-servicemen rules", () => {
  const post = { name: "CHA", age: { min: 18, max: 40, cutoffDate: "2026-01-01" }, relaxationYears: { ExServicemen: 3 }, gender: "female" };
  const base = { dateOfBirth: "1980-01-01", reservation: "General" };
  assert.equal(format.evaluatePost(post, { ...base, gender: "male" }).fails.some((f) => f.includes("female")), true);
  assert.equal(format.evaluatePost({ ...post, age: {} }, { gender: "female" }).status, "eligible");
  const exsm = format.evaluatePost(post, { ...base, gender: "female", exServiceman: true });
  assert.equal(exsm.status, "eligible");
  assert.ok(exsm.checks.some((c) => c.includes("Ex-servicemen")));
  assert.equal(format.evaluatePost(post, { ...base, gender: "female" }).status, "not_eligible");
});

test("uploads: sizes from the notice are checked and open the right tool already set up", () => {
  const withUploads = (uploads) => format.parseAnswer(answer.replace('"posts": [', `"uploads": ${JSON.stringify(uploads)}, "posts": [`), { today: new Date("2026-12-04") });
  const good = withUploads([{ type: "photo", widthPx: 200, heightPx: 230, minKb: 20, maxKb: 50, format: "jpg" }]);
  assert.deepEqual(good.errors, []);
  assert.ok(!good.warnings.some((w) => w.includes("uploads")));
  assert.ok(format.parseAnswer(answer).warnings.some((w) => w.includes("uploads")), "missing sizes are pointed out, not blocked");
  const bad = withUploads([{ type: "selfie" }, { type: "photo", minKb: 60, maxKb: 50 }, { type: "photo", widthPx: "200" }]).errors.join(" ");
  assert.match(bad, /type must be one of/); assert.match(bad, /minKb is above maxKb/); assert.match(bad, /widthPx must be a number/);

  const href = (upload) => format.uploadTool(format.cleanUploads([upload])[0], "ssc-cgl-2026").href;
  assert.equal(href({ type: "photo", widthPx: 200, heightPx: 230, minKb: 20, maxKb: 50 }), "/tools/photo-resize/?kind=photo&w=200&h=230&min=20&max=50&job=ssc-cgl-2026");
  assert.equal(href({ type: "photo", widthCm: 3.5, heightCm: 4.5, maxKb: 50, nameAndDate: true }), "/tools/photo-name-date/?w=413&h=531&max=50&job=ssc-cgl-2026");
  assert.equal(href({ type: "signature", widthCm: 4, heightCm: 2 }), "/tools/photo-resize/?kind=signature&w=472&h=236&dpi=300&job=ssc-cgl-2026");
  assert.equal(href({ type: "document", format: "pdf", maxKb: 200 }), "/tools/compress-pdf/?max=200&job=ssc-cgl-2026");
  assert.equal(href({ type: "document", format: "pdf" }), "/tools/merge-pdf/?job=ssc-cgl-2026");
  assert.equal(format.uploadTool({ type: "photo" }, "../x").href, "/tools/photo-resize/?kind=photo", "an odd job address is left out");
  assert.equal(format.uploadRule(format.cleanUploads([{ type: "photo", widthCm: 3.5, heightCm: 4.5, minKb: 20, maxKb: 50, format: "jpg" }])[0]), "3.5 × 4.5 cm · 20–50 KB · JPG");
  assert.deepEqual(format.cleanUploads("x"), []);
  for (const slug of ["photo-resize", "photo-name-date", "compress-pdf", "merge-pdf", "resize-image"]) assert.ok(require("./tools/registry.js").find(slug), slug);
});
