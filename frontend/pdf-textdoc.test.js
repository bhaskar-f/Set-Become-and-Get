/* A PDF made from typed text. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ops } = require('./tools/workers/pdf-ops.js');
const { setFontLoader } = require('./tools/workers/pdf-noto.js');
const marks = require('./tools/core/marks.js');

setFontLoader(async (name) => {
  const pkg = name.includes('devanagari') ? 'noto-sans-devanagari' : name.includes('bengali') ? 'noto-sans-bengali' : 'noto-sans';
  return new Uint8Array(fs.readFileSync(path.join(__dirname, 'node_modules/@fontsource', pkg, 'files', name)));
});
let pdfjs;
async function pages(bytes) {
  pdfjs = pdfjs || (await import('pdfjs-dist/legacy/build/pdf.mjs'));
  const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, verbosity: 0 }).promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) out.push((await (await doc.getPage(n)).getTextContent()).items.map((item) => item.str).join(' ').replace(/\s+/g, ' '));
  await doc.loadingTask.destroy();
  return out;
}

test('typed English, Hindi and Bengali become real, searchable text', async () => {
  const result = await ops.textToPdf(null, { title: 'Application', text: 'I request leave from 5 March.\nमैं 5 मार्च से छुट्टी का अनुरोध करता हूँ।\nআমি ৫ মার্চ থেকে ছুটি চাই।', size: 12 });
  assert.equal(result.kind, 'pdf');
  const [text] = await pages(result.bytes);
  assert.match(text, /Application/);
  assert.match(text, /request leave from 5 March/);
  assert.ok(text.includes('छुट्टी') || text.includes('मार्च'));
  // pdf.js lists shaped Indic glyphs in drawing order; the exact words are attached for viewers that copy and search by them.
  const { PDFDocument, PDFArray, decodePDFRawStream } = require('pdf-lib');
  const loaded = await PDFDocument.load(result.bytes);
  const entry = loaded.getPage(0).node.Contents();
  const streams = entry instanceof PDFArray ? entry.asArray().map((ref) => loaded.context.lookup(ref)) : [entry];
  const content = streams.map((stream) => Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1')).join('\n');
  const hex = (word) => `<FEFF${[...word].map((ch) => ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join('')}>`;
  for (const word of ['আমি', 'ছুটি', 'छुट्टी', 'मार्च']) assert.ok(content.includes(hex(word)), `${word} is attached as its exact text`);
});

test('a long text runs onto more pages, and an empty text is refused', async () => {
  const long = Array.from({ length: 120 }, (_, i) => `Line ${i + 1} of a long letter that goes on and on with plenty of ordinary words in it.`).join('\n');
  const result = await ops.textToPdf(null, { text: long, size: 12 });
  assert.ok(result.pages >= 3, `${result.pages} pages`);
  const all = (await pages(result.bytes)).join(' ');
  assert.match(all, /Line 1 of/);
  assert.match(all, /Line 120 of/);
  await assert.rejects(async () => ops.textToPdf(null, { text: '  \n ', title: '' }), { code: 'empty' });
});

test('marks, percentage and CGPA conversions', () => {
  assert.equal(marks.marksToPercent(425, 500), 85);
  assert.equal(marks.marksToPercent(33, 100), 33);
  assert.equal(marks.marksToPercent(600, 500), null);
  assert.equal(marks.cgpaToPercent(8.4), 79.8);
  assert.equal(marks.cgpaToPercent(8.4, 10), 84);
  assert.equal(marks.cgpaToPercent(11), null);
  assert.equal(marks.percentToCgpa(79.8), 8.4);
  assert.equal(marks.percentToCgpa(101), null);
  assert.deepEqual(marks.subjects([{ obtained: 80, total: 100 }, { obtained: 66, total: 100 }, { obtained: 74, total: 100 }]), { obtained: 220, total: 300, percent: 73.33 });
  assert.equal(marks.subjects([{ obtained: 101, total: 100 }]), null);
  assert.deepEqual([60, 59.9, 45, 33, 32.9].map(marks.division), ['first', 'second', 'second', 'third', 'fail']);
});
