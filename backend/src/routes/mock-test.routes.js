const router = require('express').Router();
const fs = require('fs');
const path = require('path');
const { z } = require('zod');
const { asyncHandler } = require('../utils/http');
const { requireAuth } = require('../middleware/auth.middleware');
const { adminOnly } = require('../middleware/role.middleware');
const { validate } = require('../middleware/validate.middleware');
const c = require('../controllers/mock-test.controller');

const question = z.object({ text: z.string().trim().min(2).max(2000), options: z.array(z.string().trim().min(1).max(500)).min(2).max(5), answer: z.number().int().min(0), explanation: z.string().max(2000).optional() }).strict()
  .refine((q) => q.answer < q.options.length, { message: 'The answer must be one of the options.', path: ['answer'] });
const test = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(80), title: z.string().trim().min(3).max(160), exam: z.string().max(80).optional(),
  instructions: z.array(z.string().max(500)).max(20).optional(), durationMinutes: z.number().int().min(1).max(300),
  marksCorrect: z.number().min(0.25).max(10), negativeMarks: z.number().min(0).max(10),
  sections: z.array(z.object({ name: z.string().trim().min(1).max(80), questions: z.array(question).min(1).max(200) }).strict()).min(1).max(10),
  published: z.boolean(),
}).strict();
const answers = z.object({ answers: z.record(z.number().int()).refine((a) => Object.keys(a).length <= 2000) }).strict();
const catalogue = require('../data/exam-catalogue.json');
const PROMPT = `${fs.readFileSync(path.join(__dirname, '../data/mock-test-ai-prompt.md'), 'utf8')}\n## Allowed "exam" values (copy one exactly)\n${catalogue.categories.map((c) => `- ${c.name}: ${c.exams.join(', ')}`).join('\n')}\n`;

router.get('/', asyncHandler(c.list));
router.get('/admin/ai-prompt', requireAuth, adminOnly, (req, res) => res.json({ success: true, data: { prompt: PROMPT } }));
router.get('/admin/list', requireAuth, adminOnly, asyncHandler(c.adminList));
router.put('/admin', requireAuth, adminOnly, validate(test), asyncHandler(c.save));
router.delete('/admin/:slug', requireAuth, adminOnly, asyncHandler(c.remove));
router.get('/:slug', asyncHandler(c.get));
router.post('/:slug/submit', validate(answers), asyncHandler(c.submit));
module.exports = router;
module.exports.testSchema = test;
