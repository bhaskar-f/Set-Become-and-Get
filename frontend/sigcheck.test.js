const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { checkPdf, displayName, cert, fromBase64 } = require('./tools/core/sigcheck.js');
const ROOTS = require('./tools/core/cca-roots.js');

const fixture = (name) => new Uint8Array(fs.readFileSync(path.join(__dirname, 'e2e', 'fixtures', 'signed', name)));
const testRoot = fs.readFileSync(path.join(__dirname, 'e2e', 'fixtures', 'signed', 'test-root.pem'), 'utf8').replace(/-----[^-]+-----|\s/g, '');
const check = (name, roots = [testRoot]) => checkPdf(fixture(name), { roots });

test('India\'s six CCA root certificates are carried, each matching its fingerprint and name', () => {
  assert.equal(ROOTS.length, 6);
  for (const root of ROOTS) {
    const der = fromBase64(root.der);
    assert.equal(crypto.createHash('sha256').update(der).digest('hex'), root.sha256, root.name);
    const parsed = cert(der);
    assert.equal(parsed.subject.CN, root.name);
    assert.equal(parsed.subject.O, 'India PKI');
    assert.deepEqual(parsed.subjectDer, parsed.issuerDer, `${root.name} is self-signed`);
  }
});

test('A signed, unchanged PDF from a trusted chain is valid', async () => {
  const [result] = await check('good.pdf');
  assert.equal(result.verdict, 'ok');
  assert.equal(result.reason_code, 'valid');
  assert.deepEqual({ ...result.checks }, { intact: true, signature: true, trusted: 'yes', validAtSigning: true, revocation: 'unchecked', wholeFile: true, laterSignature: false });
  assert.equal(displayName(result.signer), 'Block Development Officer Testpur 1');
  assert.deepEqual(result.chain.map((c) => c.subject.CN), ['DS BLOCK DEVELOPMENT OFFICER TESTPUR 1', 'Test Sub CA 2026', 'Test Root 2026']);
  assert.ok(result.time instanceof Date && result.time.getUTCFullYear() >= 2026);
  assert.equal(result.reason, 'Certificate issued');
});

test('The older SHA-1 form of signature is checked too', async () => {
  const [result] = await check('sha1.pdf');
  assert.equal(result.verdict, 'ok');
  assert.equal(result.subFilter, 'adbe.pkcs7.sha1');
});

test('Without the root, the same signature cannot be confirmed (amber), and with India\'s roots only it is not trusted either', async () => {
  assert.equal((await check('good.pdf', []))[0].reason_code, 'incomplete');
  assert.equal((await check('good.pdf', ROOTS))[0].verdict, 'warn');
});

test('One changed byte makes it invalid', async () => {
  const [result] = await check('changed.pdf');
  assert.equal(result.verdict, 'bad');
  assert.equal(result.reason_code, 'changed');
  assert.equal(result.checks.intact, false);
});

test('Something added after signing makes it invalid, and the signed version can be cut out', async () => {
  const bytes = fixture('added.pdf');
  const [result] = await checkPdf(bytes, { roots: [testRoot] });
  assert.equal(result.reason_code, 'changedAfter');
  assert.equal(result.checks.intact, true);
  const signed = bytes.subarray(0, result.signedEnd);
  const [again] = await checkPdf(signed, { roots: [testRoot] });
  assert.equal(again.verdict, 'ok');
});

test('A self-made certificate gives "can\'t confirm who signed"', async () => {
  const [result] = await check('unknown.pdf');
  assert.equal(result.verdict, 'warn');
  assert.equal(result.reason_code, 'untrusted');
  assert.equal(result.checks.signature, true);
  assert.equal(displayName(result.signer), 'A Sen');
});

test('A PDF with no signature gives an empty list', async () => {
  assert.deepEqual(await check('unsigned.pdf'), []);
});

test('A certificate made by someone who may not issue certificates is not trusted, even under a real chain', async () => {
  const [result] = await check('rogue.pdf');
  assert.equal(result.checks.signature, true);
  assert.notEqual(result.checks.trusted, 'yes');
  assert.equal(result.verdict, 'warn');
});

test('Changing a signed file and signing it again with a self-made certificate does not keep the first signature valid', async () => {
  const [first, second] = await check('resigned.pdf');
  assert.equal(first.reason_code, 'changedAfter');
  assert.equal(first.verdict, 'bad');
  assert.equal(second.reason_code, 'untrusted');
  assert.equal(second.name, 'Second');
  assert.equal(first.name, 'Test Office');
});

test('An addition covered by a second valid signature is valid, and says who signed the addition', async () => {
  const [first, second] = await check('countersigned.pdf');
  assert.equal(first.reason_code, 'validThenSigned');
  assert.equal(displayName(first.laterBy), 'District Officer Testpur');
  assert.equal(second.reason_code, 'valid');
});

test('Added checking records are amber: never green, and not called a forgery', async () => {
  const [result] = await check('records.pdf');
  assert.equal(result.reason_code, 'addedRecords');
  assert.equal(result.verdict, 'warn');
});
