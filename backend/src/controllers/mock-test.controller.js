const MockTest = require('../models/mock-test.model');
const { AuditLog } = require('../models');
const { success, AppError } = require('../utils/http');

const questionCount = (test) => test.sections.reduce((total, section) => total + section.questions.length, 0);
const summary = (test) => ({ slug: test.slug, title: test.title, exam: test.exam, durationMinutes: test.durationMinutes, marksCorrect: test.marksCorrect, negativeMarks: test.negativeMarks, questions: questionCount(test), sections: test.sections.map((s) => s.name), published: test.published });
// The paper as a candidate sees it: no correct answers or explanations.
const paper = (test) => ({ ...summary(test), instructions: test.instructions, sections: test.sections.map((s) => ({ name: s.name, questions: s.questions.map((q) => ({ text: q.text, options: q.options })) })) });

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
      result.questions.push({ text: q.text, options: q.options, answer: q.answer, chosen, explanation: q.explanation || '' });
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
const list = async (req, res) => success(res, (await MockTest.find({ published: true }).sort({ updatedAt: -1 }).limit(100).lean()).map(summary));
const get = async (req, res) => success(res, paper(await published(req.params.slug)));
const submit = async (req, res) => success(res, score(await published(req.params.slug), req.body.answers));
const adminList = async (req, res) => success(res, await MockTest.find().sort({ updatedAt: -1 }).limit(200).select('-_id -__v -updatedBy -createdAt').lean());
const save = async (req, res) => {
  const item = await MockTest.findOneAndUpdate({ slug: req.body.slug }, { $set: { ...req.body, updatedBy: req.user._id } }, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }).lean();
  await AuditLog.create({ actor: req.user._id, actorRole: req.user.role, action: 'MOCK_TEST_SAVED', targetType: 'MockTest', targetId: String(item._id), summary: `Saved mock test ${item.title} (${item.published ? 'published' : 'draft'})` });
  success(res, summary(item));
};
const remove = async (req, res) => {
  const item = await MockTest.findOneAndDelete({ slug: String(req.params.slug) });
  if (!item) throw new AppError(404, 'MOCK_TEST_NOT_FOUND', 'Mock test not found.');
  await AuditLog.create({ actor: req.user._id, actorRole: req.user.role, action: 'MOCK_TEST_DELETED', targetType: 'MockTest', targetId: String(item._id), summary: `Deleted mock test ${item.title}` });
  success(res, { deleted: true });
};
module.exports = { score, paper, list, get, submit, adminList, save, remove };
