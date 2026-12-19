/* Repairing damaged PDFs: a broken table, a cut-off end, junk at the start. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { PDFDocument, StandardFonts } = require('pdf-lib');
const { ops } = require('./tools/workers/pdf-ops.js');

let pdfjs;
async function extract(bytes) {
  pdfjs = pdfjs || (await import('pdfjs-dist/legacy/build/pdf.mjs'));
  const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) pages.push((await (await doc.getPage(n)).getTextContent()).items.map((item) => item.str).join(' '));
  await doc.loadingTask.destroy();
  return pages;
}
async function sample() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const text of ['First page text', 'Second page text', 'Third page text']) doc.addPage([300, 300]).drawText(text, { x: 20, y: 200, size: 16, font });
  doc.setTitle('Sample');
  return doc.save({ useObjectStreams: false });
}
const cut = (bytes, from) => bytes.slice(0, from);
const asText = (bytes) => Buffer.from(bytes).toString('latin1');

test('a healthy file is only tidied', async () => {
  const result = await ops.repairPdf(await sample());
  assert.equal(result.mode, 'clean');
  assert.equal(result.pages, 3);
});

test('a file cut off before its table and end marker is repaired', async () => {
  const bytes = await sample();
  const damaged = cut(bytes, asText(bytes).lastIndexOf('xref'));
  const result = await ops.repairPdf(damaged);
  assert.equal(result.pages, 3);
  assert.deepEqual((await extract(result.bytes)).map((t) => t.trim()), ['First page text', 'Second page text', 'Third page text']);
});

test('a wrong table address (startxref) and junk before the header are repaired', async () => {
  const bytes = await sample();
  const text = asText(bytes).replace(/startxref\s+\d+/, 'startxref\n999999');
  const junk = Buffer.from(`GARBAGE LINE\n\n${text}`, 'latin1');
  const result = await ops.repairPdf(new Uint8Array(junk));
  assert.equal(result.pages, 3);
  assert.match((await extract(result.bytes))[1], /Second page text/);
});

test('a damaged table with wrong offsets is repaired', async () => {
  const bytes = await sample();
  const text = asText(bytes);
  const at = text.indexOf('xref');
  const wrecked = text.slice(0, at) + text.slice(at).replace(/\d{10} 00000 n/g, '0000000042 00000 n');
  const result = await ops.repairPdf(new Uint8Array(Buffer.from(wrecked, 'latin1')));
  assert.equal(result.pages, 3);
});

test('the rebuild itself (when a reader cannot recover on its own) gives a file that opens with all pages and text', async () => {
  const { rebuild } = require('./tools/workers/pdf-repair.js');
  const bytes = await sample();
  const damaged = bytes.slice(0, asText(bytes).lastIndexOf('xref'));
  const rebuilt = rebuild(damaged);
  assert.equal((await PDFDocument.load(rebuilt)).getPageCount(), 3);
  assert.deepEqual((await extract(rebuilt)).map((t) => t.trim()), ['First page text', 'Second page text', 'Third page text']);
  assert.throws(() => rebuild(new Uint8Array(Buffer.from('nothing here'))), { code: 'nothing' });
});

test('files that cannot be repaired say so', async () => {
  await assert.rejects(() => ops.repairPdf(new Uint8Array(Buffer.from('this is not a pdf at all'))), { code: 'nothing' });
  const bytes = await sample();
  // Only a few objects left: no page tree to recover.
  const text = asText(bytes);
  const stub = text.slice(0, text.indexOf('2 0 obj'));
  await assert.rejects(() => ops.repairPdf(new Uint8Array(Buffer.from(stub, 'latin1'))), (error) => ['nothing', 'unrepairable'].includes(error.code));
});
