const test = require('node:test');
const assert = require('node:assert/strict');
const { score, paper } = require('./mock-test.controller');
const { testSchema } = require('../routes/mock-test.routes');
const sample = require('../data/sample-mock-test.json');

test('sample test is valid and its paper hides answers', () => {
  assert.equal(testSchema.safeParse({ ...sample, published: true }).success, true);
  const shown = JSON.stringify(paper(sample));
  assert.equal(shown.includes('explanation'), false);
  assert.equal(shown.includes('"answer"'), false);
});

test('scoring applies marks and negative marking and ignores bad choices', () => {
  const first = sample.sections[0].questions;
  const result = score(sample, { 0: first[0].answer, 1: (first[1].answer + 1) % 4, 2: 99 });
  assert.deepEqual([result.correct, result.wrong, result.skipped, result.total], [1, 1, 18, 20]);
  assert.equal(result.score, 1.5);
  assert.equal(result.maxScore, 40);
});

test('an answer outside the options is rejected', () => {
  const broken = { ...sample, published: false, sections: [{ name: 'A', questions: [{ text: 'Q?', options: ['x', 'y'], answer: 2 }] }] };
  assert.equal(testSchema.safeParse(broken).success, false);
});
