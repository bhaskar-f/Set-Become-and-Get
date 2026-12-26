const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const c = require('../controllers/event.controller');
const { asyncHandler, AppError } = require('../utils/http');
const { requireAuth } = require('../middleware/auth.middleware');
const { adminOnly } = require('../middleware/role.middleware');
const { validate } = require('../middleware/validate.middleware');
const { MongoRateLimitStore } = require('../middleware/mongo-rate-limit.store');

// Many people share one mobile network address, so limits here are for each account, not each address.
const perPerson = rateLimit({ windowMs: 60 * 1000, limit: 40, keyGenerator: (req) => String(req.user._id), store: new MongoRateLimitStore('event'), standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many tries. Wait a minute.' } } });
const jsonOnly = (req, res, next) => (req.method === 'GET' || req.is('application/json') ? next() : next(new AppError(415, 'JSON_ONLY', 'Send JSON.')));
const oneOf = (...names) => (req, res, next) => (names.includes(req.params.round) ? next() : next(new AppError(404, 'NOT_FOUND', 'Round not found.')));
const id = validate(z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }), 'params');

// No account is needed for the shared message, so this limit is by address and generous.
const perAddress = rateLimit({ windowMs: 60 * 1000, limit: 120, store: new MongoRateLimitStore('event-words'), standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many tries. Wait a minute.' } } });

router.use(jsonOnly);
router.get('/words', asyncHandler(c.wordsState));
router.get('/words/next', asyncHandler(c.wordNext));
router.post('/words', perAddress, validate(c.wordSchema), asyncHandler(c.wordTyped));
router.post('/unsubscribe', validate(z.object({ token: z.string().max(600) }).strict()), asyncHandler(c.unsubscribe));
router.get('/', asyncHandler(c.home));
router.get('/clock', asyncHandler(c.clock));
router.get('/live/:round/text', oneOf('practice', 'final'), asyncHandler(c.liveText));
router.get('/live/:round', oneOf('practice', 'final'), asyncHandler(c.live));
router.post('/progress', validate(c.progressSchema), asyncHandler(c.progress));
router.post('/finish', validate(c.progressSchema), asyncHandler(c.finish));
router.get('/me', requireAuth, asyncHandler(c.me));
router.post('/register', requireAuth, perPerson, validate(c.registerSchema), asyncHandler(c.register));
router.post('/start/:round', oneOf('qualify', 'practice', 'final'), requireAuth, perPerson, asyncHandler(c.start));

router.use('/admin', requireAuth, adminOnly);
router.get('/admin', asyncHandler(c.overview));
router.post('/admin/reminders', validate(c.mailSchema), asyncHandler(c.sendReminders));
router.put('/admin/settings', validate(c.settingsSchema), asyncHandler(c.updateSettings));
router.put('/admin/texts', validate(c.textsSchema), asyncHandler(c.replaceTexts));
router.get('/admin/people', asyncHandler(c.people));
router.post('/admin/people/:id', id, validate(c.personSchema), asyncHandler(c.updatePerson));
router.post('/admin/attempts/:id', id, validate(z.object({ voided: z.boolean() }).strict()), asyncHandler(c.voidAttempt));
router.post('/admin/finalists', asyncHandler(c.lockFinalists));
router.post('/admin/finalists/unlock', asyncHandler(c.unlockFinalists));
router.post('/admin/publish', validate(z.object({ published: z.boolean() }).strict()), asyncHandler(c.publish));
module.exports = router;
