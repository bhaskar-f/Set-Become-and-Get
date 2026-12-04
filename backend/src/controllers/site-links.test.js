const test = require('node:test');
const assert = require('node:assert/strict');
const { schema } = require('./site-links.controller');

test('accepts each platform\'s own https links and empty values', () => {
  schema.parse({ whatsapp: 'https://whatsapp.com/channel/abc', telegram: 'https://t.me/abc', youtube: '', x: 'https://www.x.com/abc' });
});

test('rejects other sites, plain http, scripts and unknown names', () => {
  for (const body of [{ telegram: 'https://evil.example/t.me' }, { whatsapp: 'http://wa.me/1' }, { instagram: 'javascript:alert(1)' }, { tiktok: 'https://tiktok.com/a' }])
    assert.equal(schema.safeParse(body).success, false, JSON.stringify(body));
});
