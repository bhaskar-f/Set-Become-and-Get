const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('./event-rules');

const text = 'the quick brown fox jumps over the lazy dog';
test('only correct words earn speed, over the full time', () => {
  assert.deepEqual(rules.score(text, `${text} `, 1), { wpm: 8.8, accuracy: 100, words: 9 });
  const wrong = rules.score(text, 'the quikc brown ', 1);
  assert.equal(wrong.wpm, 2);
  assert.equal(wrong.accuracy, 62.5);
  assert.equal(rules.score(text, '', 1).accuracy, 0);
});
test('the unfinished last word counts up to its first mistake', () => {
  assert.equal(rules.score(text, 'the qui', 1).wpm, 1.4);
  assert.equal(rules.score(text, 'the qxi', 1).wpm, 1);
});
test('skipping hard words with a short wrong one costs the whole word', () => {
  assert.equal(rules.score('extraordinary a', 'x a ', 1).accuracy, 12.5);
});
test('random typing cannot pass the accuracy rule', () => {
  assert.ok(rules.score(text, 'a a a a a a a a a ', 1).accuracy < 90);
});
test('built text is long enough and uses each paragraph once before repeating', () => {
  const bodies = Array.from({ length: 30 }, (_, i) => `paragraph ${i} ${'word '.repeat(40).trim()}`);
  const built = rules.buildText(bodies, 5);
  assert.ok(built.length >= 5000);
  assert.ok(!/\s\s/.test(built));
});
test('markers need enough people and a real spread', () => {
  assert.equal(rules.markersFrom([30, 40, 50]), null);
  assert.equal(rules.markersFrom(Array(20).fill(40)), null);
  const m = rules.markersFrom(Array.from({ length: 21 }, (_, i) => 30 + i));
  assert.deepEqual(m, { mid: 40, fast: 48 });
  assert.equal(rules.finalScore(40, m), 100);
  assert.equal(rules.finalScore(48, m), 200);
  assert.equal(rules.finalScore(1, m), 0);
});
test('review marks bursts, pasting, scripts and the wrong device, and leaves honest typing alone', () => {
  const { limits } = rules.DEFAULTS;
  const samples = Array.from({ length: 15 }, (_, i) => ({ t: (i + 1) * 20000, n: (i + 1) * 80 }));
  const honest = { device: 'keyboard', typed: 'a'.repeat(1200), samples, signals: { keys: 1300, gaps: 1200, gapSpread: 0.6, touch: false }, wpm: 48, minutes: 5 };
  assert.deepEqual(rules.review(honest, limits), []);
  assert.ok(rules.review({ ...honest, samples: [...samples.slice(0, 14), { t: 300000, n: 3000 }] }, limits).includes('sudden burst'));
  assert.ok(rules.review({ ...honest, signals: { ...honest.signals, paste: 1, script: 2 } }, limits).length === 2);
  assert.ok(rules.review({ ...honest, device: 'phone' }, limits).includes('phone entry, no touch screen'));
});
test('names keep Bengali and Hindi letters and drop markup', () => {
  assert.equal(rules.cleanName('  রিয়া   দাস '), 'রিয়া দাস');
  assert.equal(rules.cleanName('<b>Asha</b>'), 'bAshab');
  assert.equal([...rules.cleanName('x'.repeat(50))].length, 20);
});
test('the last start leaves time to finish before qualifying ends', () => {
  const at = (value) => Date.parse(`2027-01-01T${value}+05:30`);
  assert.equal(rules.phase(rules.DEFAULTS, at('16:59:00')).qualify, 'before');
  assert.equal(rules.phase(rules.DEFAULTS, at('19:55:00')).qualify, 'open');
  assert.equal(rules.phase(rules.DEFAULTS, at('19:55:01')).qualify, 'closed');
});
