const test = require('node:test');
const assert = require('node:assert/strict');
const { validate } = require('./validate.middleware');
const { jobDraft } = require('../validators/schemas');

test('validation middleware retains exact nested Zod paths for client diagnostics', () => {
  const req = { body: { posts: [{ name: 'Clerk', qualification: { level: 'graduate' } }] } };
  let captured;
  validate(jobDraft)(req, {}, (error) => { captured = error; });
  assert.equal(captured.code, 'VALIDATION_ERROR');
  assert.ok(captured.details.issues.some((issue) => issue.path.join('.') === 'posts.0.qualification.level'));
});
