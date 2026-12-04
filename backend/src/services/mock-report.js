// Builds a student's report from their saved answers. Records must be newest first.
const round = (value) => Math.round(value * 100) / 100;
function bucket(map, key) {
  if (!map.has(key)) map.set(key, { name: key, attempted: 0, correct: 0, seconds: 0, seen: 0 });
  return map.get(key);
}
const finish = (map) => [...map.values()].map((b) => ({ name: b.name, attempted: b.attempted, correct: b.correct, skipped: b.seen - b.attempted, accuracy: b.attempted ? Math.round((b.correct / b.attempted) * 100) : 0, averageSeconds: b.seen ? Math.round(b.seconds / b.seen) : 0 }))
  .sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted);

function buildReport(records) {
  const topics = new Map(), sections = new Map(), latest = new Map();
  const levels = Object.fromEntries(['easy', 'medium', 'hard', 'unrated'].map((name) => [name, { attempted: 0, correct: 0, total: 0 }]));
  let attempted = 0, correct = 0, negativeLost = 0;
  for (const record of records) {
    for (const item of record.items) {
      const answered = item.chosen !== null && item.chosen !== undefined;
      const right = answered && item.chosen === item.answer;
      for (const b of [bucket(topics, item.topic || item.section || 'Other'), bucket(sections, item.section || 'Other')]) {
        b.seen += 1; b.seconds += item.seconds || 0;
        if (answered) b.attempted += 1;
        if (right) b.correct += 1;
      }
      if (answered) attempted += 1;
      const level = levels[item.difficulty] || levels.unrated;
      level.total += 1;
      if (answered) level.attempted += 1;
      if (right) { level.correct += 1; correct += 1; }
      else if (answered) negativeLost += record.negativeMarks || 0;
      // The newest answer to a question decides whether it is still a mistake.
      const key = `${record.slug}:${item.index}`;
      if (!latest.has(key) && answered) latest.set(key, { record, item, right });
    }
  }
  const mistakes = [...latest.values()].filter(({ right, item }) => !right && !item.learned).slice(0, 100)
    .map(({ record, item }) => ({ slug: record.slug, index: item.index, title: record.title, topic: item.topic || item.section || 'Other', text: item.text, image: item.image || '', options: item.options, answer: item.answer, chosen: item.chosen, explanation: item.explanation || '' }));
  return {
    tests: records.length, attempted, correct, accuracy: attempted ? Math.round((correct / attempted) * 100) : 0, negativeLost: round(negativeLost), levels,
    topics: finish(topics), sections: finish(sections), mistakes,
    history: records.slice(0, 20).map((r) => ({ slug: r.slug, title: r.title, exam: r.exam, score: r.score, maxScore: r.maxScore, date: r.createdAt })).reverse(),
  };
}
module.exports = { buildReport };
