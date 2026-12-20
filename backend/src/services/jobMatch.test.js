const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateJobMatch } = require('./jobMatch.service');

const user = { preferences: {
  education: { level: 'BACHELORS', degrees: ['BSc'], fields: ['Physics'] },
  location: { state: 'Maharashtra', district: 'Pune' },
  jobCategories: ['Science'], preferredBoards: ['UPSC'],
} };
const base = { title: 'Scientific Officer', board: { name: 'UPSC' }, category: 'Science',
  location: 'Pune, Maharashtra', qualification: "Bachelor's degree in Physics" };

test('matches configured qualification, board, category, and district preferences', () => {
  const result = evaluateJobMatch(base, user);
  assert.equal(result.matched, true);
  assert.equal(result.level, 'POTENTIAL_MATCH');
});

test('rejects an explicit incompatible qualification and location', () => {
  assert.equal(evaluateJobMatch({ ...base, qualification: 'Master of Law' }, user).level, 'INCOMPATIBLE');
  assert.equal(evaluateJobMatch({ ...base, location: 'Gujarat' }, user).level, 'INCOMPATIBLE');
});

test('all India openings can match while unknown profile criteria remain explicit', () => {
  const result = evaluateJobMatch({ ...base, location: 'All India', qualification: '' }, user);
  assert.equal(result.level, 'PREFERENCE_MATCH');
  assert.match(result.unknown.join(' '), /qualification/);
});

test('does not recommend closed or already tracked jobs', () => {
  // Two days back is closed at any time of day; a job stays open through its last date in India.
  assert.equal(evaluateJobMatch({ ...base, applicationDeadline: new Date(Date.now() - 2 * 86400000) }, user).level, 'CLOSED');
  assert.equal(evaluateJobMatch(base, user, { status: 'APPLIED' }).level, 'ALREADY_TRACKED');
});

test('recommends a job through its last date in India and closes it after', (t) => {
  const job = { ...base, applicationDeadline: new Date('2026-07-15T00:00:00.000Z') };
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-07-15T23:59:59+05:30') });
  assert.equal(evaluateJobMatch(job, user).level, 'POTENTIAL_MATCH');
  t.mock.timers.setTime(new Date('2026-07-16T00:00:00+05:30').getTime());
  assert.equal(evaluateJobMatch(job, user).level, 'CLOSED');
});

test('format v2 jobs are matched per post with the shared eligibility rules', () => {
  const { evaluateJobMatch } = require('./jobMatch.service');
  const job = { formatVersion: 2, category: 'Healthcare', location: 'All India', applicationDeadline: new Date(Date.now() + 86400000), posts: [
    { name: 'Staff Nurse', age: { min: 21, max: 40, cutoffDate: '2026-01-01' }, relaxationYears: { SC: 5 }, qualification: { level: 'DIPLOMA' } },
    { name: 'Doctor', age: { min: 21, max: 40, cutoffDate: '2026-01-01' }, qualification: { level: 'PROFESSIONAL' } },
  ] };
  const user = (eligibility, level, dateOfBirth = '1984-03-10') => ({ dateOfBirth, preferences: { jobCategories: ['Healthcare'], education: { level }, eligibility } });
  const sc = evaluateJobMatch(job, user({ reservation: 'SC' }, 'DIPLOMA'));
  assert.equal(sc.level, 'POTENTIAL_MATCH');
  assert.match(sc.reasons.at(-1), /1 of 2 posts/);
  assert.equal(evaluateJobMatch(job, user({ reservation: 'General' }, 'DIPLOMA')).level, 'INCOMPATIBLE');
  assert.equal(evaluateJobMatch(job, user({}, undefined, null)).level, 'PREFERENCE_MATCH');
});
