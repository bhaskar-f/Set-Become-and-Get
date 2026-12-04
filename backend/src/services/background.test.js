const test = require('node:test');
const assert = require('node:assert/strict');
const { background } = require('../utils/background');

const withVercel = async (value, run) => {
  const before = process.env.VERCEL;
  if (value) process.env.VERCEL = value; else delete process.env.VERCEL;
  try { await run(); } finally { if (before === undefined) delete process.env.VERCEL; else process.env.VERCEL = before; }
};

test('on Vercel the caller can wait for the work; elsewhere it runs on its own', async () => {
  let done = 0;
  const slow = () => new Promise((resolve) => setImmediate(() => { done += 1; resolve(); }));
  await withVercel('1', async () => { await background('x', slow); assert.equal(done, 1); });
  await withVercel('', async () => {
    assert.equal(background('x', slow), undefined);
    assert.equal(done, 1);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(done, 2);
  });
});

test('a failure is swallowed', async () => {
  const original = console.error;
  console.error = () => {};
  try { await withVercel('1', () => background('x', async () => { throw new Error('no'); })); }
  finally { console.error = original; }
});
