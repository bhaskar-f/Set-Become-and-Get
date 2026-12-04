const { rateLimit } = require('express-rate-limit');
const { MongoRateLimitStore } = require('./mongo-rate-limit.store');
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, store: new MongoRateLimitStore('auth'), standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Try again later.' } } });
// Session refresh runs on page loads, so it must not share the sign-in budget: a visitor browsing
// a dozen pages would otherwise be blocked from signing in. Requests without a refresh cookie have
// nothing to guess and are skipped; real refreshes get a separate, larger budget.
const hasRefreshCookie = req => Boolean(req.cookies?.jinfo_refresh);
const refreshLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, skip: req => !hasRefreshCookie(req), store: new MongoRateLimitStore('refresh'), standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many session refreshes. Try again later.' } } });
const otpLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, store: new MongoRateLimitStore('otp'), standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, error: { code: 'OTP_RATE_LIMITED', message: 'Too many OTP requests. Try later.' } } });
module.exports = { authLimiter, refreshLimiter, hasRefreshCookie, otpLimiter };
