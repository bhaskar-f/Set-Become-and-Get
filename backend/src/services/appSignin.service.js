// Google refuses to sign people in inside an app's own window, so the app signs in with the
// phone's browser. The browser hands the app a one-time code; only the app that started the
// sign-in knows the secret needed to exchange it, so a stolen code is useless.
const crypto = require('crypto');
const mongoose = require('mongoose');

const LIFETIME_MS = 2 * 60 * 1000;
const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');
const isChallenge = (value) => /^[a-f0-9]{64}$/.test(String(value || ''));
const collection = () => mongoose.connection.db.collection('app_signin_codes');

async function issueCode(userId, challenge, store = collection(), now = new Date()) {
  const code = crypto.randomBytes(32).toString('hex');
  await store.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await store.insertOne({ _id: sha256(code), user: userId, challenge, expiresAt: new Date(now.getTime() + LIFETIME_MS) });
  return code;
}

// Returns the user's id, or null. A code works once, whether or not the secret matches.
async function redeemCode(code, verifier, store = collection(), now = new Date()) {
  const found = await store.findOneAndDelete({ _id: sha256(code), expiresAt: { $gt: now } });
  const record = found && 'value' in found ? found.value : found;
  if (!record || record.challenge !== sha256(verifier)) return null;
  return record.user;
}

module.exports = { issueCode, redeemCode, isChallenge, sha256 };
