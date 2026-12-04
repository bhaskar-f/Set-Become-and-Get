// Reads the AI's JSON answer for a mock test and reports problems before saving.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SetBGetMockFormat = api;
})(typeof self !== "undefined" ? self : this, function () {
  const text = (value) => (value == null ? "" : String(value).trim());
  const slugify = (value) => text(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
  function parseAnswer(answer, { exams = [] } = {}) {
    const errors = [], warnings = [];
    const source = text(answer);
    if (!source) return { test: null, errors: ["Paste the AI answer first."], warnings };
    const fence = source.match(/```(?:json)?[^\n]*\n([\s\S]*?)```/);
    let data;
    try { data = JSON.parse(fence ? fence[1] : source.slice(source.indexOf("{"), source.lastIndexOf("}") + 1)); }
    catch (error) { return { test: null, errors: [`The answer is not valid JSON: ${error.message}`], warnings }; }
    const title = text(data.title);
    if (title.length < 3) errors.push("The test needs a title.");
    const number = (value, label, min, max) => { if (typeof value !== "number" || value < min || value > max) errors.push(`${label} must be a number from ${min} to ${max}.`); return value; };
    const seen = new Set();
    let count = 0;
    const sections = (Array.isArray(data.sections) ? data.sections : []).map((section, s) => {
      const name = text(section?.name) || `Section ${s + 1}`;
      const questions = (Array.isArray(section?.questions) ? section.questions : []).map((q, i) => {
        const label = `${name}, question ${i + 1}`;
        const item = { text: text(q?.text), options: (Array.isArray(q?.options) ? q.options : []).map(text), answer: q?.answer, explanation: text(q?.explanation), topic: text(q?.topic), difficulty: ["easy", "medium", "hard"].includes(q?.difficulty) ? q.difficulty : "", image: text(q?.image) };
        if (item.image && !/^https:\/\//i.test(item.image)) errors.push(`${label}: image link must start with https://.`);
        count += 1;
        if (item.text.length < 2) errors.push(`${label}: no question text.`);
        if (item.options.length < 2 || item.options.length > 5 || item.options.some((o) => !o)) errors.push(`${label}: give 2 to 5 non-empty options.`);
        if (!Number.isInteger(item.answer) || item.answer < 0 || item.answer >= item.options.length) errors.push(`${label}: "answer" must be the position of an option, counting from 0.`);
        if (new Set(item.options.map((o) => o.toLowerCase())).size !== item.options.length) warnings.push(`${label}: two options are the same.`);
        if (seen.has(item.text.toLowerCase())) warnings.push(`${label}: the same question appears twice.`);
        seen.add(item.text.toLowerCase());
        if (!item.explanation) warnings.push(`${label}: no explanation.`);
        if (!item.topic) warnings.push(`${label}: no topic, so the weakness report can only use the section name.`);
        return item;
      });
      if (!questions.length) errors.push(`${name}: no questions.`);
      return Number.isInteger(section?.minutes) ? { name, minutes: section.minutes, questions } : { name, questions };
    });
    if (!count) errors.push("No questions found.");
    const test = {
      title, slug: slugify(data.slug || title), exam: text(data.exam),
      instructions: (Array.isArray(data.instructions) ? data.instructions : []).map(text).filter(Boolean),
      durationMinutes: number(data.durationMinutes, "durationMinutes", 1, 300),
      marksCorrect: number(data.marksCorrect, "marksCorrect", 0.25, 10),
      negativeMarks: number(data.negativeMarks, "negativeMarks", 0, 10),
      sections,
    };
    if (exams.length && !exams.includes(test.exam)) warnings.push(`Exam "${test.exam || "(none)"}" is not in the exam list, so it will show under General practice.`);
    return { test, errors, warnings };
  }
  // Every distinct question in the saved tests, grouped by topic.
  function questionBank(tests) {
    const topics = new Map(), seen = new Set();
    for (const test of tests) for (const section of test.sections || []) for (const q of section.questions || []) {
      const key = `${q.text}|${(q.options || []).join("|")}|${q.image || ""}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const topic = q.topic || section.name;
      if (!topics.has(topic)) topics.set(topic, []);
      topics.get(topic).push({ ...q, section: section.name });
    }
    return new Map([...topics].sort(([a], [b]) => a.localeCompare(b)));
  }
  // Picks the requested number per topic and groups the picks back into their sections.
  function buildFromBank(bank, counts, random = Math.random) {
    const sections = new Map();
    for (const [topic, wanted] of Object.entries(counts)) {
      const pool = [...(bank.get(topic) || [])];
      for (let i = 0; i < wanted && pool.length; i++) {
        const [{ section, ...question }] = pool.splice(Math.floor(random() * pool.length), 1);
        if (!sections.has(section)) sections.set(section, []);
        sections.get(section).push(question);
      }
    }
    return [...sections].map(([name, questions]) => ({ name, questions }));
  }
  const toAnswer = ({ published, kind, date, startTime, windowHours, ...test }) => `\`\`\`json\n${JSON.stringify(test, null, 2)}\n\`\`\``;
  return { parseAnswer, toAnswer, questionBank, buildFromBank };
});
