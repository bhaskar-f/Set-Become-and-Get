/* Counting words, letters and sentences in English, Hindi and Bengali. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { stats } = require('./tools/core/textstats.js');

test('English text', () => {
  const result = stats('Last date is 5 March.  Apply early!\n\nSecond paragraph here');
  assert.equal(result.words, 10);
  assert.equal(result.sentences, 3);
  assert.equal(result.paragraphs, 2);
  assert.equal(result.lines, 2);
  assert.equal(result.chars, 'Last date is 5 March.  Apply early!\n\nSecond paragraph here'.length);
});

test('Hindi and Bengali: letters count as a reader sees them, and the danda ends a sentence', () => {
  const hindi = stats('अंतिम तिथि 5 मार्च है। जल्दी आवेदन करें।');
  assert.equal(hindi.words, 8);
  assert.equal(hindi.sentences, 2);
  assert.ok(hindi.chars < [...'अंतिम तिथि 5 मार्च है। जल्दी आवेदन करें।'].length, 'signs are not counted as letters on their own');
  const bengali = stats('শেষ তারিখ ৫ মার্চ। আবেদন করুন।');
  assert.equal(bengali.words, 6);
  assert.equal(bengali.sentences, 2);
});

test('empty and symbol-only text count as nothing', () => {
  assert.deepEqual([stats('').words, stats('').sentences, stats('').lines, stats('   \n ').words], [0, 0, 0, 0]);
  assert.equal(stats('--- ***').words, 0);
});
