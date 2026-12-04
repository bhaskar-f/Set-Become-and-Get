const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./mock-schedule');
const { displayNameFor } = require('../controllers/mock-test.controller');

test('daily and weekly windows follow India time', () => {
  const daily = { kind: 'daily', date: '2026-12-04' };
  assert.equal(S.windowOf(daily).opensAt.toISOString(), '2026-12-03T18:30:00.000Z');
  assert.equal(S.phaseOf(daily, new Date('2026-12-03T18:00:00Z')), 'upcoming');
  assert.equal(S.phaseOf(daily, new Date('2026-12-04T10:00:00Z')), 'live');
  assert.equal(S.phaseOf(daily, new Date('2026-12-04T18:31:00Z')), 'closed');
  const weekly = { kind: 'weekly', date: '2026-12-06', startTime: '10:00', windowHours: 2 };
  assert.equal(S.windowOf(weekly).closesAt.toISOString(), '2026-12-06T06:30:00.000Z');
  assert.equal(S.phaseOf({ kind: 'practice' }), 'practice');
});

test('each exam gets its screen, with a general fallback', () => {
  assert.deepEqual(['SSC CGL', 'RRB NTPC', 'SBI PO', 'UGC NET', 'UPSC Civil Services', 'Unknown'].map(S.interfaceFor), ['tcs', 'tcs', 'banking', 'nta', 'general', 'general']);
});

test('streak counts consecutive days and survives until the day ends', () => {
  const now = new Date('2026-12-04T10:00:00Z');
  assert.equal(S.streakOf(['2026-12-04', '2026-12-03', '2026-12-01'], now), 2);
  assert.equal(S.streakOf(['2026-12-03', '2026-12-02'], now), 2);
  assert.equal(S.streakOf(['2026-12-01'], now), 0);
});

test('leaderboard names never include a full surname', () => {
  assert.equal(displayNameFor('Priya Das Sharma'), 'Priya S.');
  assert.equal(displayNameFor('Priya'), 'Priya');
  assert.equal(displayNameFor(''), 'Student');
});
