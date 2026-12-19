/* Taking a password off a PDF and putting one on. The locked files in e2e/fixtures/encrypted were made by pypdf
   (RC4 40 and 128 bit, AES 128 and 256 bit) with the user password "open123"; "owner-only" opens without a password. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ops } = require('./tools/workers/pdf-ops.js');
const { md5, rc4 } = require('./tools/workers/pdf-crypt.js');

const fixture = (name) => new Uint8Array(fs.readFileSync(path.join(__dirname, 'e2e/fixtures/encrypted', `${name}.pdf`)));
let pdfjs;
async function extract(bytes, password) {
  pdfjs = pdfjs || (await import('pdfjs-dist/legacy/build/pdf.mjs'));
  const doc = await pdfjs.getDocument({ data: bytes.slice(), password, isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) pages.push((await (await doc.getPage(n)).getTextContent()).items.map((item) => item.str).join(' '));
  await doc.loadingTask.destroy();
  return pages;
}

test('MD5 and RC4 match their published test values', () => {
  const hex = (bytes) => Buffer.from(bytes).toString('hex');
  assert.equal(hex(md5(new TextEncoder().encode(''))), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(hex(md5(new TextEncoder().encode('The quick brown fox jumps over the lazy dog'))), '9e107d9d372bb6826bd81d3542a419d6');
  assert.equal(hex(md5(new Uint8Array(1000).fill(97))), require('node:crypto').createHash('md5').update(Buffer.alloc(1000, 97)).digest('hex'));
  assert.equal(hex(rc4(new TextEncoder().encode('Key'), new TextEncoder().encode('Plaintext'))), 'bbf316e8d940af0ad3');
});

for (const name of ['rc4-40', 'rc4-128', 'aes-128', 'aes-256-r5', 'aes-256']) {
  test(`unlock a ${name} PDF with its password`, async () => {
    const source = fixture(name);
    const info = await ops.lockInfo(source);
    assert.equal(info.protected, true);
    assert.equal(info.needsPassword, true);
    await assert.rejects(ops.unlockPdf(source, { password: 'wrong' }), { code: 'password' });
    const result = await ops.unlockPdf(source, { password: 'open123' });
    // Opens with no password at all, with the same text.
    assert.deepEqual(await extract(result.bytes), ['Hello locked world 1', 'Second page text']);
    assert.equal((await ops.lockInfo(result.bytes)).protected, false);
  });
}

test('a PDF that only restricts printing or copying opens without a password', async () => {
  const source = fixture('owner-only');
  assert.deepEqual(await ops.lockInfo(source), { protected: true, needsPassword: false, method: 'AES128', bits: 128 });
  const result = await ops.unlockPdf(source, { password: '' });
  assert.deepEqual(await extract(result.bytes), ['Hello locked world 1', 'Second page text']);
});

test('an unprotected PDF is reported as such', async () => {
  const { PDFDocument } = require('pdf-lib');
  const doc = await PDFDocument.create();
  doc.addPage([100, 100]);
  const bytes = await doc.save();
  assert.deepEqual(await ops.lockInfo(bytes), { protected: false });
  await assert.rejects(ops.unlockPdf(bytes, { password: '' }), { code: 'notProtected' });
});

test('protect writes an AES PDF that needs the password, and unlock takes it off again', async () => {
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([300, 200]).drawText('Secret marks 98', { x: 20, y: 100, size: 14, font });
  doc.setTitle('Marksheet of Asha');
  const source = await doc.save();
  const locked = await ops.protectPdf(source, { userPassword: 'pass 123', ownerPassword: 'owner!', allow: { print: true, copy: false, edit: false } });
  const raw = Buffer.from(locked.bytes).toString('latin1');
  assert.ok(raw.includes('/Encrypt') && !raw.includes('Marksheet of Asha'));
  // Independent reader: pdf.js needs the password and reads the text with it.
  await assert.rejects(extract(locked.bytes), (error) => error.name === 'PasswordException');
  await assert.rejects(extract(locked.bytes, 'nope'), (error) => error.name === 'PasswordException');
  assert.deepEqual(await extract(locked.bytes, 'pass 123'), ['Secret marks 98']);
  assert.deepEqual(await extract(locked.bytes, 'owner!'), ['Secret marks 98']);
  // And our own unlock reads it back.
  const open = await ops.unlockPdf(locked.bytes, { password: 'pass 123' });
  assert.deepEqual(await extract(open.bytes), ['Secret marks 98']);
  await assert.rejects(ops.protectPdf(locked.bytes, { userPassword: 'x' }), { code: 'alreadyProtected' });
});
