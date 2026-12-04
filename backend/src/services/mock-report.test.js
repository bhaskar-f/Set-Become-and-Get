const test = require('node:test');
const assert = require('node:assert/strict');
const { buildReport } = require('./mock-report');
const item = (index, topic, chosen, extra = {}) => ({ index, section: 'Maths', topic, chosen, answer: 1, seconds: 10, text: 'Q', options: ['a', 'b'], ...extra });

test('report finds weak topics, negative marks and current mistakes', () => {
  const newer = { slug: 't', negativeMarks: 0.5, items: [item(0, 'Percentages', 1), item(1, 'Ratio', 0), item(2, 'Ratio', null)] };
  const older = { slug: 't', negativeMarks: 0.5, items: [item(0, 'Percentages', 0)] };
  const report = buildReport([newer, older]);
  assert.deepEqual([report.attempted, report.correct, report.negativeLost], [3, 1, 1]);
  assert.equal(report.topics[0].name, 'Ratio');
  assert.deepEqual([report.topics[0].accuracy, report.topics[0].skipped], [0, 1]);
  assert.deepEqual(report.mistakes.map((m) => m.index), [1]);
  assert.deepEqual(report.levels.unrated, { attempted: 3, correct: 1, total: 4 });
});

test('a learned mistake leaves the notebook', () => {
  assert.equal(buildReport([{ slug: 't', items: [item(0, 'Ratio', 0, { learned: true })] }]).mistakes.length, 0);
});
