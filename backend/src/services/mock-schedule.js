// When a scheduled mock test is open, which exam screen it uses, and streaks. All times are India time.
const catalogue = require('../data/exam-catalogue.json');
const IST_OFFSET = '+05:30';
const istDate = (time = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(time);

// Daily: the whole India-time day. Weekly: from startTime for windowHours. Practice: no window.
function windowOf(test) {
  if (!test.date || !['daily', 'weekly'].includes(test.kind)) return null;
  const opensAt = new Date(`${test.date}T${test.kind === 'weekly' ? test.startTime || '10:00' : '00:00'}:00${IST_OFFSET}`);
  const hours = test.kind === 'weekly' ? test.windowHours || 12 : 24;
  return { opensAt, closesAt: new Date(opensAt.getTime() + hours * 3600000) };
}
function phaseOf(test, now = new Date()) {
  const window = windowOf(test);
  if (!window) return 'practice';
  if (now < window.opensAt) return 'upcoming';
  return now < window.closesAt ? 'live' : 'closed';
}

// Exam screen styles. Exams held on paper (and anything not listed) use the general screen.
const NTA_EXAMS = ['UGC NET'];
const OFFLINE_EXAMS = ['CTET', 'State TET', 'General Practice'];
function interfaceFor(exam) {
  if (NTA_EXAMS.includes(exam)) return 'nta';
  if (OFFLINE_EXAMS.includes(exam)) return 'general';
  const category = catalogue.categories.find((c) => c.exams.includes(exam))?.id;
  if (category === 'banking' || category === 'insurance') return 'banking';
  if (category === 'ssc' || category === 'railway') return 'tcs';
  return 'general';
}

// Consecutive days with a daily attempt, ending today (or yesterday, if today is not done yet).
function streakOf(days, now = new Date()) {
  const done = new Set(days);
  const before = (day) => new Date(Date.parse(`${day}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
  let day = istDate(now);
  if (!done.has(day)) day = before(day);
  let streak = 0;
  while (done.has(day)) { streak += 1; day = before(day); }
  return streak;
}
module.exports = { istDate, windowOf, phaseOf, interfaceFor, streakOf };
