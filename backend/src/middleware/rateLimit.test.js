const test = require('node:test');
const assert = require('node:assert/strict');
const { hasRefreshCookie } = require('./rateLimit.middleware');
const authRoutes = require('../routes/auth.routes');

test('refresh only counts against its limit when a refresh cookie is present', () => {
  assert.equal(hasRefreshCookie({ cookies: {} }), false);
  assert.equal(hasRefreshCookie({}), false);
  assert.equal(hasRefreshCookie({ cookies: { jinfo_refresh: 'token' } }), true);
});

test('refresh no longer shares the sign-in limiter', () => {
  const layer = authRoutes.stack.find((entry) => entry.route?.path === '/refresh');
  const names = layer.route.stack.map((entry) => entry.handle);
  const { authLimiter, refreshLimiter } = require('./rateLimit.middleware');
  assert.ok(names.includes(refreshLimiter));
  assert.ok(!names.includes(authLimiter));
});
