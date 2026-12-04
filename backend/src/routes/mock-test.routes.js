const router = require('express').Router();
const fs = require('fs');
const path = require('path');
const { z } = require('zod');
const { asyncHandler } = require('../utils/http');
const { requireAuth, optionalAuth } = require('../middleware/auth.middleware');
const { adminOnly } = require('../middleware/role.middleware');
const { validate } = require('../middleware/validate.middleware');
const c = require('../controllers/mock-test.controller');

const question = z.object({ text: z.string().trim().min(2).max(2000), options: z.array(z.string().trim().min(1).max(500)).min(2).max(5), answer: z.number().int().min(0), explanation: z.string().max(2000).optional(), topic: z.string().trim().max(60).optional(), difficulty: z.enum(['easy','medium','hard']).or(z.literal('')).optional(), image: z.string().url().max(1000).refine((u) => u.startsWith('https://'), 'Image links must use HTTPS.').or(z.literal('')).optional() }).strict()
  .refine((q) => q.answer < q.options.length, { message: 'The answer must be one of the options.', path: ['answer'] });
const test = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(80), title: z.string().trim().min(3).max(160), exam: z.string().max(80).optional(),
  instructions: z.array(z.string().max(500)).max(20).optional(), durationMinutes: z.number().int().min(1).max(300),
  marksCorrect: z.number().min(0.25).max(10), negativeMarks: z.number().min(0).max(10),
  sections: z.array(z.object({ name: z.string().trim().min(1).max(80), minutes: z.number().int().min(1).max(300).optional(), questions: z.array(question).min(1).max(200) }).strict()).min(1).max(10),
  published: z.boolean(),
  kind: z.enum(['practice','daily','weekly']).optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal('')).optional(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(), windowHours: z.number().int().min(1).max(48).optional(),
}).strict().refine((t) => !['daily','weekly'].includes(t.kind) || t.date, { message: 'Daily and weekly tests need a date.', path: ['date'] });
const answers = z.object({ answers: z.record(z.number().int()).refine((a) => Object.keys(a).length <= 2000), times: z.record(z.number().min(0)).refine((a) => Object.keys(a).length <= 2000).optional() }).strict();
const learnedSchema = z.object({ slug: z.string().max(80), index: z.number().int().min(0) }).strict();
const reportSchema = z.object({ question: z.number().int().min(0), reason: z.string().trim().min(3).max(300) }).strict();
const catalogue = require('../data/exam-catalogue.json');
const PROMPT = `${fs.readFileSync(path.join(__dirname, '../data/mock-test-ai-prompt.md'), 'utf8')}\n## Allowed "exam" values (copy one exactly)\n${catalogue.categories.map((c) => `- ${c.name}: ${c.exams.join(', ')}`).join('\n')}\n`;

router.get('/', asyncHandler(c.list));
router.get('/admin/ai-prompt', requireAuth, adminOnly, (req, res) => res.json({ success: true, data: { prompt: PROMPT } }));
router.get('/admin/list', requireAuth, adminOnly, asyncHandler(c.adminList));
router.put('/admin', requireAuth, adminOnly, validate(test), asyncHandler(c.save));
router.delete('/admin/:slug', requireAuth, adminOnly, asyncHandler(c.remove));
router.get('/me', requireAuth, asyncHandler(c.me));
router.get('/me/report', requireAuth, asyncHandler(c.report));
router.post('/me/learned', requireAuth, validate(learnedSchema), asyncHandler(c.learned));
router.get('/admin/reports', requireAuth, adminOnly, asyncHandler(c.adminReports));
router.post('/admin/reports/:id/resolve', requireAuth, adminOnly, asyncHandler(c.resolveReport));
router.get('/:slug', asyncHandler(c.get));
router.post('/:slug/start', requireAuth, asyncHandler(c.start));
router.post('/:slug/finish', requireAuth, validate(answers), asyncHandler(c.finish));
router.get('/:slug/result', requireAuth, asyncHandler(c.myResult));
router.get('/:slug/leaderboard', optionalAuth, asyncHandler(c.leaderboard));
router.post('/:slug/submit', optionalAuth, validate(answers), asyncHandler(c.submit));
router.post('/:slug/report', requireAuth, validate(reportSchema), asyncHandler(c.reportQuestion));
module.exports = router;
module.exports.testSchema = test;
