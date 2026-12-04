const MockTest = require('../models/mock-test.model');
const MockAttempt = require('../models/mock-attempt.model');
const MockRecord = require('../models/mock-record.model');
const MockReport = require('../models/mock-report.model');
const { buildReport } = require('../services/mock-report');
const { windowOf, phaseOf, interfaceFor, streakOf } = require('../services/mock-schedule');
const { AuditLog } = require('../models');
const { success, AppError } = require('../utils/http');

const questionCount = (test) => test.sections.reduce((total, section) => total + section.questions.length, 0);
const summary = (test) => ({ slug: test.slug, title: test.title, exam: test.exam, durationMinutes: test.durationMinutes, marksCorrect: test.marksCorrect, negativeMarks: test.negativeMarks, questions: questionCount(test), sections: test.sections.map((s) => s.name), published: test.published,
  kind: test.kind || 'practice', date: test.date, phase: phaseOf(test), ...(windowOf(test) || {}), interface: interfaceFor(test.exam) });
// The paper as a candidate sees it: no correct answers or explanations.
const paper = (test) => ({ ...summary(test), instructions: test.instructions, sections: test.sections.map((s) => ({ name: s.name, minutes: s.minutes, questions: s.questions.map((q) => ({ text: q.text, options: q.options, image: q.image || '' })) })) });

// answers: { "0": 2, "5": 0 } keyed by the question's position across all sections.
function score(test, answers = {}) {
  let index = 0, correct = 0, wrong = 0;
  const sections = test.sections.map((section) => {
    const result = { name: section.name, correct: 0, wrong: 0, skipped: 0, questions: [] };
    for (const q of section.questions) {
      const chosen = Number.isInteger(answers[index]) && answers[index] >= 0 && answers[index] < q.options.length ? answers[index] : null;
      if (chosen === null) result.skipped += 1;
      else if (chosen === q.answer) { result.correct += 1; correct += 1; }
      else { result.wrong += 1; wrong += 1; }
      result.questions.push({ text: q.text, options: q.options, answer: q.answer, chosen, explanation: q.explanation || '', topic: q.topic || '', difficulty: q.difficulty || '', image: q.image || '' });
      index += 1;
    }
    return result;
  });
  const round = (value) => Math.round(value * 100) / 100;
  return { correct, wrong, skipped: index - correct - wrong, total: index, score: round(correct * test.marksCorrect - wrong * test.negativeMarks), maxScore: round(index * test.marksCorrect), sections };
}

async function published(slug) {
  const test = await MockTest.findOne({ slug: String(slug), published: true }).lean();
  if (!test) throw new AppError(404, 'MOCK_TEST_NOT_FOUND', 'Mock test not found.');
  return test;
}
const GRACE_MS = 60000;
const secondsFor = (times, i) => Math.min(36000, Math.max(0, Math.round(Number(times?.[i]) || 0)));
// Keeps a signed-in student's answers for their report. A failure here must not lose the result.
async function remember(req, test, result) {
  if (!req.user || req.user.role !== 'USER') return;
  const questions = test.sections.flatMap((section) => section.questions.map((q) => ({ q, section: section.name })));
  const answered = result.sections.flatMap((s) => s.questions);
  const items = questions.map(({ q, section }, i) => ({ index: i, section, topic: q.topic || '', difficulty: q.difficulty || '', chosen: answered[i].chosen, answer: q.answer, seconds: secondsFor(req.body.times, i), text: q.text, options: q.options, explanation: q.explanation || '', image: q.image || '' }));
  const closes = phaseOf(test) === 'live' ? windowOf(test).closesAt : new Date();
  try { await MockRecord.create({ user: req.user._id, slug: test.slug, title: test.title, exam: test.exam, score: result.score, maxScore: result.maxScore, negativeMarks: test.negativeMarks, visibleFrom: closes, items }); }
  catch (error) { console.error({ event: 'mock_record_failure', code: error.code || error.name }); }
}
// While a scheduled test is open, correct answers are withheld so they cannot be passed around.
const withoutSolutions = (result) => ({ ...result, solutionsHidden: true, sections: result.sections.map((s) => ({ ...s, questions: [] })) });
const forStatus = (test, result) => (phaseOf(test) === 'live' ? withoutSolutions(result) : result);
const displayNameFor = (name) => {
  const [first = 'Student', ...rest] = String(name || '').trim().split(/\s+/).filter(Boolean);
  return rest.length ? `${first} ${rest.at(-1)[0].toUpperCase()}.` : first;
};

const list = async (req, res) => success(res, (await MockTest.find({ published: true }).sort({ date: -1, updatedAt: -1 }).limit(200).lean()).map(summary));
// A scheduled paper is only handed out through start() until its window has closed.
const get = async (req, res) => {
  const test = await published(req.params.slug);
  const phase = phaseOf(test);
  if (phase === 'upcoming' || phase === 'live') return success(res, { ...summary(test), instructions: test.instructions, sections: [], sectionNames: test.sections.map((s) => s.name), locked: true });
  success(res, paper(test));
};
const submit = async (req, res) => {
  const test = await published(req.params.slug);
  const phase = phaseOf(test);
  if (phase === 'upcoming' || phase === 'live') throw new AppError(403, 'RANKED_TEST_OPEN', 'This test is open for ranked attempts. Sign in and start it.');
  const result = score(test, req.body.answers);
  await remember(req, test, result);
  success(res, result);
};

const start = async (req, res) => {
  const test = await published(req.params.slug);
  const existing = await MockAttempt.findOne({ slug: test.slug, user: req.user._id }).lean();
  if (existing?.submittedAt) throw new AppError(409, 'ALREADY_ATTEMPTED', 'You have already taken this test.');
  if (!existing && phaseOf(test) !== 'live') throw new AppError(403, 'TEST_NOT_OPEN', 'This test is not open right now.');
  const now = new Date();
  const attempt = existing || (await MockAttempt.create({ slug: test.slug, kind: test.kind, date: test.date, user: req.user._id, displayName: displayNameFor(req.user.name), startedAt: now, deadline: new Date(now.getTime() + test.durationMinutes * 60000) })).toObject();
  success(res, { ...paper(test), attempt: { startedAt: attempt.startedAt, deadline: attempt.deadline, serverNow: now } });
};
const finish = async (req, res) => {
  const test = await published(req.params.slug);
  const attempt = await MockAttempt.findOne({ slug: test.slug, user: req.user._id });
  if (!attempt) throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Start the test first.');
  if (attempt.submittedAt) throw new AppError(409, 'ALREADY_ATTEMPTED', 'You have already taken this test.');
  const now = new Date();
  const result = score(test, req.body.answers);
  const inTime = now.getTime() <= attempt.deadline.getTime() + GRACE_MS;
  const staff = req.user.role !== 'USER';
  // Claim the attempt atomically so a double submit cannot score twice.
  const saved = await MockAttempt.findOneAndUpdate({ _id: attempt._id, submittedAt: null }, { $set: { submittedAt: now, answers: req.body.answers, times: req.body.times || {}, score: result.score, maxScore: result.maxScore, correct: result.correct, wrong: result.wrong, timeSeconds: Math.round((Math.min(now, attempt.deadline) - attempt.startedAt) / 1000), ranked: inTime && !staff } }, { new: true });
  if (!saved) throw new AppError(409, 'ALREADY_ATTEMPTED', 'You have already taken this test.');
  await remember(req, test, result);
  success(res, { ...forStatus(test, result), ranked: saved.ranked, late: !inTime });
};
const myResult = async (req, res) => {
  const test = await published(req.params.slug);
  const attempt = await MockAttempt.findOne({ slug: test.slug, user: req.user._id }).lean();
  if (!attempt?.submittedAt) return success(res, null);
  success(res, { ...forStatus(test, score(test, attempt.answers || {})), ranked: attempt.ranked, times: attempt.times || null });
};
// Visible after you have submitted, or to anyone once the window has closed.
const leaderboard = async (req, res) => {
  const test = await published(req.params.slug);
  const phase = phaseOf(test);
  if (phase === 'practice' || phase === 'upcoming') return success(res, { available: false, entries: [] });
  const mine = req.user ? await MockAttempt.findOne({ slug: test.slug, user: req.user._id }).lean() : null;
  if (phase === 'live' && !mine?.submittedAt) return success(res, { available: false, entries: [] });
  const top = await MockAttempt.find({ slug: test.slug, ranked: true }).sort({ score: -1, timeSeconds: 1, submittedAt: 1 }).limit(50).lean();
  let myRank = null, percentile = null;
  if (mine?.ranked) myRank = 1 + await MockAttempt.countDocuments({ slug: test.slug, ranked: true, $or: [{ score: { $gt: mine.score } }, { score: mine.score, timeSeconds: { $lt: mine.timeSeconds } }] });
  // Share of the other ranked candidates you finished ahead of. Needs at least five to mean anything.
  if (myRank) {
    const total = await MockAttempt.countDocuments({ slug: test.slug, ranked: true });
    if (total >= 5) percentile = Math.round(((total - myRank) / (total - 1)) * 100);
  }
  success(res, { available: true, final: phase === 'closed', myRank, percentile, entries: top.map((a, i) => ({ rank: i + 1, name: a.displayName, score: a.score, maxScore: a.maxScore, timeSeconds: a.timeSeconds, me: Boolean(mine && String(a._id) === String(mine._id)) })) });
};
const me = async (req, res) => {
  const attempts = await MockAttempt.find({ user: req.user._id, submittedAt: { $ne: null } }).sort({ submittedAt: -1 }).limit(400).lean();
  const days = [...new Set(attempts.filter((a) => a.kind === 'daily').map((a) => a.date))];
  const titles = new Map((await MockTest.find({ slug: { $in: attempts.slice(0, 20).map((a) => a.slug) } }).select('slug title').lean()).map((t) => [t.slug, t.title]));
  success(res, { streak: streakOf(days), days, attempted: attempts.map((a) => a.slug), recent: attempts.slice(0, 20).map((a) => ({ slug: a.slug, title: titles.get(a.slug) || a.slug, score: a.score, maxScore: a.maxScore, submittedAt: a.submittedAt, ranked: a.ranked })) });
};
const report = async (req, res) => success(res, buildReport(await MockRecord.find({ user: req.user._id, visibleFrom: { $lte: new Date() } }).sort({ createdAt: -1 }).limit(200).lean()));
const learned = async (req, res) => {
  await MockRecord.updateMany({ user: req.user._id, slug: req.body.slug }, { $set: { 'items.$[q].learned': true } }, { arrayFilters: [{ 'q.index': req.body.index }] });
  success(res, { learned: true });
};
const reportQuestion = async (req, res) => {
  const test = await published(req.params.slug);
  const question = test.sections.flatMap((s) => s.questions)[req.body.question];
  if (!question) throw new AppError(404, 'QUESTION_NOT_FOUND', 'Question not found.');
  await MockReport.updateOne({ user: req.user._id, slug: test.slug, question: req.body.question }, { $set: { reason: req.body.reason, text: question.text, resolved: false } }, { upsert: true });
  success(res, { reported: true });
};
const adminReports = async (req, res) => success(res, await MockReport.find({ resolved: false }).sort({ createdAt: -1 }).limit(100).select('slug question text reason createdAt').lean());
const resolveReport = async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id) || !(await MockReport.findByIdAndUpdate(req.params.id, { resolved: true }))) throw new AppError(404, 'REPORT_NOT_FOUND', 'Report not found.');
  success(res, { resolved: true });
};
const adminList = async (req, res) => success(res, await MockTest.find().sort({ updatedAt: -1 }).limit(200).select('-_id -__v -updatedBy -createdAt').lean());
const save = async (req, res) => {
  const item = await MockTest.findOneAndUpdate({ slug: req.body.slug }, { $set: { ...req.body, updatedBy: req.user._id } }, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }).lean();
  await AuditLog.create({ actor: req.user._id, actorRole: req.user.role, action: 'MOCK_TEST_SAVED', targetType: 'MockTest', targetId: String(item._id), summary: `Saved mock test ${item.title} (${item.published ? 'published' : 'draft'})` });
  success(res, summary(item));
};
const remove = async (req, res) => {
  const item = await MockTest.findOneAndDelete({ slug: String(req.params.slug) });
  if (!item) throw new AppError(404, 'MOCK_TEST_NOT_FOUND', 'Mock test not found.');
  await Promise.all([MockAttempt.deleteMany({ slug: item.slug }), MockRecord.deleteMany({ slug: item.slug }), MockReport.deleteMany({ slug: item.slug })]);
  await AuditLog.create({ actor: req.user._id, actorRole: req.user.role, action: 'MOCK_TEST_DELETED', targetType: 'MockTest', targetId: String(item._id), summary: `Deleted mock test ${item.title}` });
  success(res, { deleted: true });
};
module.exports = { score, paper, displayNameFor, list, get, submit, start, finish, myResult, leaderboard, me, report, learned, reportQuestion, adminReports, resolveReport, adminList, save, remove };
