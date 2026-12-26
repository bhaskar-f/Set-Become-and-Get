process.env.JWT_SECRET ||= 'a-secret-used-only-by-this-test-file';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pieces, messageId } = require('./event-words');
const reminders = require('./event-reminders.service');
const rules = require('./event-rules');

test('the shared message is cut into short pieces that join back into it', () => {
  const message = rules.settings().words;
  const cut = pieces(message);
  assert.equal(cut.join(' '), message);
  assert.ok(cut.every((piece) => piece.length <= 60));
  assert.notEqual(messageId(message), messageId(`${message} Again.`));
});

test('reminders are due only on the practice day and on race day, in India time', () => {
  const cfg = rules.settings();
  assert.equal(reminders.due(cfg, Date.parse('2026-12-31T09:00:00+05:30')), 'practice');
  assert.equal(reminders.due(cfg, Date.parse('2027-01-01T09:00:00+05:30')), 'race');
  assert.equal(reminders.due(cfg, Date.parse('2026-12-30T09:00:00+05:30')), null);
});

test('a reminder says when to come and how to stop, and only its own link stops it', () => {
  const mail = reminders.message('practice', rules.settings(), { _id: 'abc', name: 'Asha' });
  assert.match(mail.text, /9:00 pm/);
  const token = decodeURIComponent(mail.text.split('unsubscribe?t=')[1]);
  assert.equal(reminders.entryFromToken(token), 'abc');
  assert.equal(reminders.entryFromToken('nonsense'), null);
});
