const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');
const jobRoutes = require('./job.routes');
const { Job } = require('../models');

const jobFormat = require('../../../frontend/job-format.js');

// The exact payload the admin paste editor (frontend/admin.js renderPasteEditor) sends on Save Draft.
const answer = '```json\n' + JSON.stringify({
  title: 'SSC CGL Recruitment 2026', organization: 'Staff Selection Commission', board: 'SSC', boardType: 'SSC', category: 'Central Government',
  location: 'All India', totalVacancies: 10, dates: { applyStart: '2026-12-01', applyEnd: '2026-12-31' },
  links: { notification: 'https://ssc.gov.in/notice.pdf', apply: 'https://ssc.gov.in/apply' },
  posts: [{ name: 'Assistant', vacancies: 10, age: { min: 18, max: 30, cutoffDate: '2027-01-01' }, qualification: { level: 'BACHELORS', detail: 'Any degree' } }],
}) + '\n```\n```markdown\n## Overview\nApply online.\n\n## How to Apply\n1. Visit [the portal](https://ssc.gov.in/apply).\n```';
const parsed = jobFormat.parseAnswer(answer);
const authorSaveDraftPayload = JSON.parse(JSON.stringify(jobFormat.toJobPayload(parsed.data, parsed.markdown, parsed.document)));

function actualJobRoute(method, routePath) {
  const layer = jobRoutes.stack.find((entry) => entry.route?.path === routePath && entry.route.methods[method]);
  assert.ok(layer, `Expected ${method.toUpperCase()} ${routePath} to be registered on the jobs router`);
  return layer;
}

async function runAttachedValidator(route, body) {
  // Both create and edit routes are registered as auth, role, validate, controller.
  // Invoke the validator middleware attached to the real route, not a separately
  // imported schema that could drift away from route wiring.
  const validator = route.route.stack[2].handle;
  const req = { body: structuredClone(body) };
  await new Promise((resolve, reject) => validator(req, {}, (error) => error ? reject(error) : resolve()));
  return req.body;
}

test('Author create and edit route validators accept the browser Save Draft payload', async () => {
  const mount = app._router.stack.find((layer) => layer.handle === jobRoutes);
  assert.ok(mount, 'The jobs router must be mounted by the application');
  assert.match(String(mount.regexp), /api\\\/jobs/);

  const create = actualJobRoute('post', '/');
  const edit = actualJobRoute('patch', '/:id');
  for (const route of [create, edit]) {
    const body = await runAttachedValidator(route, authorSaveDraftPayload);
    assert.deepEqual(Object.keys(body).sort(), Object.keys(authorSaveDraftPayload).sort());
    assert.equal(body.formatVersion, 2);
    assert.equal(body.applicationDeadline.toISOString().slice(0, 10), '2026-12-31');
    assert.deepEqual(body.contentDocument, authorSaveDraftPayload.contentDocument);
  }
});

test('Author route validator rejects a qualification level outside the taxonomy', async () => {
  const invalidPayload = { ...authorSaveDraftPayload, posts: [{ name: 'Assistant', qualification: { level: 'graduate' } }] };
  await assert.rejects(
    runAttachedValidator(actualJobRoute('post', '/'), invalidPayload),
    (error) => error.code === 'VALIDATION_ERROR' && error.details.issues.some((issue) => issue.path.join('.') === 'posts.0.qualification.level'),
  );
});

test('Author GET /api/jobs/:id route returns the saved draft with its pasted answer to its owner', async () => {
  const id = '6ac5cce76c94a66e65f7a55f';
  const authorId = '65b000000000000000000001';
  const savedJob = {
    _id: id,
    author: authorId,
    status: 'DRAFT',
    ...authorSaveDraftPayload,
  };
  const originalFindOne = Job.findOne;
  let query;
  Job.findOne = (filter) => {
    query = filter;
    const result = {
      populate() { return result; },
      then(resolve, reject) { return Promise.resolve(savedJob).then(resolve, reject); },
    };
    return result;
  };

  try {
    const route = actualJobRoute('get', '/:id');
    const controller = route.route.stack[1].handle;
    let response;
    const res = {
      status(status) { this.statusCode = status; return this; },
      json(body) { response = body; return body; },
    };
    await controller({ params: { id }, user: { _id: authorId, role: 'AUTHOR' } }, res, (error) => { throw error; });
    assert.equal(res.statusCode, 200);
    assert.equal(query.$or[0]._id, id);
    assert.equal(response.data.status, 'DRAFT');
    assert.equal(response.data.article, authorSaveDraftPayload.article);
    assert.deepEqual(response.data.articleData, authorSaveDraftPayload.articleData);
  } finally {
    Job.findOne = originalFindOne;
  }
});

test('Public GET /api/jobs/public/:id returns the form\'s upload sizes but not the rest of the pasted answer', async () => {
  const uploads = [{ type: 'photo', widthPx: 200, heightPx: 230, minKb: 20, maxKb: 50 }];
  const originalFindOne = Job.findOne;
  const read = async (articleData) => {
    Job.findOne = () => {
      const result = { populate() { return result; }, then(resolve, reject) { return Promise.resolve({ _id: '6ac5cce76c94a66e65f7a55f', status: 'PUBLISHED', title: 'x', article: 'private', articleData }).then(resolve, reject); } };
      return result;
    };
    let response;
    const controller = actualJobRoute('get', '/public/:id').route.stack.at(-1).handle;
    await controller({ params: { id: 'x' } }, { status() { return this; }, json(body) { response = body; } }, (error) => { throw error; });
    return response.data;
  };
  try {
    const data = await read({ title: 'x', uploads });
    assert.deepEqual(data.uploads, uploads);
    assert.equal(data.articleData, undefined);
    assert.equal(data.article, undefined);
    assert.equal('uploads' in await read({ uploads: 'bad' }), false);
  } finally {
    Job.findOne = originalFindOne;
  }
});
