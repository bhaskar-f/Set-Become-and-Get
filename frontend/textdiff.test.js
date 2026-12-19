/* Word-by-word differences. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { diffWords, counts } = require('./tools/core/textdiff.js');

const show = (ops) => ops.map((op) => (op.type === 'same' ? op.text : op.type === 'del' ? `[-${op.text}-]` : `{+${op.text}+}`)).join(' ');

test('same text has no differences', () => {
  const ops = diffWords('Last date is 5 March', 'Last  date is 5\nMarch');
  assert.deepEqual(ops, [{ type: 'same', text: 'Last date is 5 March' }]);
  assert.deepEqual(counts(ops), { added: 0, removed: 0 });
});

test('a changed date and an added word show where they are', () => {
  const ops = diffWords('Last date is 5 March 2026 for all candidates', 'Last date is 12 March 2026 for all eligible candidates');
  assert.equal(show(ops), 'Last date is [-5-] {+12+} March 2026 for all {+eligible+} candidates');
  assert.deepEqual(counts(ops), { added: 2, removed: 1 });
});

test('Hindi and Bengali words are compared too', () => {
  const ops = diffWords('अंतिम तिथि 5 मार्च', 'अंतिम तिथि 12 मार्च');
  assert.equal(show(ops), 'अंतिम तिथि [-5-] {+12+} मार्च');
  assert.equal(show(diffWords('শেষ তারিখ ৫ মার্চ', 'শেষ তারিখ ৫ এপ্রিল')), 'শেষ তারিখ ৫ [-মার্চ-] {+এপ্রিল+}');
});

test('empty sides and very different texts still give an answer', () => {
  assert.equal(show(diffWords('', 'new text')), '{+new text+}');
  assert.equal(show(diffWords('old text', '')), '[-old text-]');
  const a = Array.from({ length: 2500 }, (_, i) => `a${i}`).join(' '), b = Array.from({ length: 2500 }, (_, i) => `b${i}`).join(' ');
  const ops = diffWords(a, b);
  assert.deepEqual(counts(ops), { added: 2500, removed: 2500 });
});
