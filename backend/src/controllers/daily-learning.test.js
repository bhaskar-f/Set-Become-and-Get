const test = require('node:test');
const assert = require('node:assert/strict');
const DailyLearning = require('../models/daily-learning.model');
const { publicRange } = require('./daily-learning.controller');

async function run(query, rows = []) {
  const original = DailyLearning.find;
  const originalOne = DailyLearning.findOne;
  DailyLearning.findOne = () => ({ sort() { return this; }, select() { return this; }, lean: async () => rows[0] || null });
  const seen = {};
  DailyLearning.find = (filter) => { seen.filter = filter; return { sort() { return this; }, select() { return this; }, lean: async () => rows }; };
  const res = { status() { return this; }, json(body) { seen.body = body; return this; } };
  try { await publicRange({ query }, res); return seen; } finally { DailyLearning.find = original; DailyLearning.findOne = originalOne; }
}

test('range returns only published days and never future ones', async () => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const from = new Date(Date.parse(today) - 5 * 86400000).toISOString().slice(0, 10);
  const to = new Date(Date.parse(today) + 20 * 86400000).toISOString().slice(0, 10);
  const seen = await run({ from, to }, [{ date: from, currentAffairs: [], vocabulary: [], updatedBy: 'secret' }]);
  assert.deepEqual(seen.filter, { published: true, date: { $gte: from, $lte: today } });
  assert.equal(seen.body.data.today, today);
  assert.deepEqual(Object.keys(seen.body.data.days[0]), ['date', 'currentAffairs', 'vocabulary']);
});

test('range rejects bad, reversed and oversized requests', async () => {
  for (const query of [{}, { from: '2026-02-30', to: '2026-03-01' }, { from: '2026-03-02', to: '2026-03-01' }, { from: '2026-01-01', to: '2026-12-31' }])
    await assert.rejects(run(query), (error) => error.code === 'INVALID_RANGE');
});
