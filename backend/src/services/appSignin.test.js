const test = require('node:test');
const assert = require('node:assert/strict');
const { issueCode, redeemCode, isChallenge, sha256 } = require('./appSignin.service');

const memory = () => {
  const rows = new Map();
  return {
    createIndex: async () => {},
    insertOne: async (row) => { rows.set(row._id, row); },
    findOneAndDelete: async ({ _id, expiresAt }) => {
      const row = rows.get(_id);
      if (!row || !(row.expiresAt > expiresAt.$gt)) return null;
      rows.delete(_id);
      return row;
    },
  };
};

test('a code works once, only with the secret that started the sign-in', async () => {
  const store = memory(), verifier = 'a'.repeat(64);
  const code = await issueCode('user-1', sha256(verifier), store);
  assert.equal(await redeemCode(code, verifier, store), 'user-1');
  assert.equal(await redeemCode(code, verifier, store), null, 'second use');
  const other = await issueCode('user-1', sha256(verifier), store);
  assert.equal(await redeemCode(other, 'b'.repeat(64), store), null, 'wrong secret');
  assert.equal(await redeemCode(other, verifier, store), null, 'burnt after a wrong secret');
});

test('a code expires and the challenge must be well formed', async () => {
  const store = memory(), verifier = 'c'.repeat(64);
  const code = await issueCode('u', sha256(verifier), store, new Date(0));
  assert.equal(await redeemCode(code, verifier, store, new Date(5 * 60 * 1000)), null);
  assert.equal(isChallenge(sha256('x')), true);
  assert.equal(isChallenge('javascript:alert(1)'), false);
});
