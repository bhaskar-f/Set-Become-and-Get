const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createVercelHandler } = require('../src/config/vercel-handler');

test('split Vercel projects have independent static and Express roots with protected production schedules', () => {
  const frontend = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'vercel.json'), 'utf8'));
  const backend = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  assert.equal(frontend.outputDirectory, 'public');
  assert.ok(frontend.rewrites.every(rule => !rule.source.startsWith('/api')));
  assert.ok(frontend.rewrites.some(rule => rule.source === '/admin/:path*'));
  assert.ok(frontend.rewrites.some(rule => rule.source === '/jobs/:id'));
  assert.ok(fs.existsSync(path.join(__dirname, '..', '..', 'frontend', 'build.js')));
  assert.ok(fs.existsSync(path.join(__dirname, 'index.js')));
  assert.equal(backend.framework, null);
  // Prompt files are read from disk at load, so they must be packaged with the function.
  assert.equal(backend.functions['api/index.js'].includeFiles, 'src/data/**');
  assert.deepEqual(backend.rewrites, [{ source: '/api/(.*)', destination: '/api/index' }]);
  assert.deepEqual(backend.crons.map(job => job.path), [
    '/api/cron/recruitment', '/api/cron/application-reminders',
    '/api/cron/deadline-notifications', '/api/cron/event-reminders', '/api/cron/expire-jobs',
  ]);
  assert.deepEqual(backend.crons.map(job => job.schedule), [
    '0 3 * * *', '41 2 * * *', '11 2 * * *', '30 3 * * *', '17 1 * * *',
  ]);
  assert.ok(backend.crons.every(job => job.schedule.split(' ')[2] === '*'
    && job.schedule.split(' ')[4] === '*'
    && !job.schedule.includes('*/')));
});

test('Vercel handler initializes once and forwards requests to the shared Express app', async () => {
  let initializations = 0;
  let appCalls = 0;
  const handler = createVercelHandler({
    initialize: async () => { initializations++; },
    application: () => { appCalls++; },
  });
  await Promise.all([handler({}, {}), handler({}, {})]);
  assert.equal(initializations, 1);
  assert.equal(appCalls, 2);
});

test('Vercel handler returns safe JSON when initialization fails', async () => {
  const handler = createVercelHandler({ initialize: async () => { throw Object.assign(new Error('private detail'), { code: 'PRIVATE' }); }, application: () => assert.fail('app must not run') });
  const originalError = console.error;
  console.error = () => {};
  let statusCode;
  let responseBody;
  try {
    await handler({}, {
      headersSent: false,
      setHeader() {},
      set statusCode(value) { statusCode = value; },
      end(body) { responseBody = JSON.parse(body); },
    });
  } finally {
    console.error = originalError;
  }
  assert.equal(statusCode, 503);
  assert.deepEqual(responseBody, { success: false, error: { code: 'SERVICE_UNAVAILABLE', message: 'Service is temporarily unavailable.' } });
});

test('the first request does not wait for the index checks', async () => {
  const { createStartup } = require('../src/config/vercel-startup');
  const order = [];
  let finishIndex;
  const slowIndex = () => new Promise(resolve => { finishIndex = () => { order.push('indexes done'); resolve(); }; });
  const startup = createStartup({
    validateEnv: () => order.push('settings'), connectDatabase: async () => { order.push('connected'); },
    mongoUri: 'mongodb://x', afterConnect: [slowIndex],
  });
  await startup();
  order.push('first request can run');
  assert.deepEqual(order, ['settings', 'connected', 'first request can run']);
  await new Promise(resolve => setImmediate(resolve));
  finishIndex();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(order.at(-1), 'indexes done');
});
test('a failing index check is logged and never stops the API starting', async () => {
  const { createStartup } = require('../src/config/vercel-startup');
  const logged = [];
  const startup = createStartup({ validateEnv() {}, connectDatabase: async () => {}, mongoUri: 'x', afterConnect: [async () => { const e = new Error('no'); e.code = 'NOPE'; throw e; }], log: { warn: entry => logged.push(entry) } });
  await startup();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(logged, [{ event: 'startup_task_failed', errorType: 'Error', code: 'NOPE' }]);
});
