/* Searchable PDFs from OCR results: invisible text on the page, found again by search, in English, Hindi and Bengali. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PDFDocument } = require('pdf-lib');
const { ops } = require('./tools/workers/pdf-ops.js');
const { setFontLoader } = require('./tools/workers/pdf-noto.js');

setFontLoader(async (name) => {
  const pkg = name.includes('devanagari') ? 'noto-sans-devanagari' : name.includes('bengali') ? 'noto-sans-bengali' : 'noto-sans';
  return new Uint8Array(fs.readFileSync(path.join(__dirname, 'node_modules/@fontsource', pkg, 'files', name)));
});
// A 1 x 1 JPEG.
const JPEG = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64'));
let pdfjs;
async function extract(bytes) {
  pdfjs = pdfjs || (await import('pdfjs-dist/legacy/build/pdf.mjs'));
  const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) pages.push((await (await doc.getPage(n)).getTextContent()).items.map((item) => item.str).join(' ').replace(/\s+/g, ' '));
  await doc.loadingTask.destroy();
  return pages;
}
const word = (text, x0, y0, x1, y1) => ({ text, x0, y0, x1, y1 });

test('text found by OCR goes on a scanned PDF page and the picture stays', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  page.drawImage(await doc.embedJpg(JPEG), { x: 0, y: 0, width: 600, height: 800 });
  const source = await doc.save();
  const result = await ops.ocrPdf(source, { pages: [{ width: 1200, height: 1600, words: [word('Admit', 100, 200, 400, 260), word('Card', 440, 200, 700, 260), word('Roll', 100, 300, 300, 360)] }] });
  assert.equal(result.kind, 'pdf');
  assert.equal(result.words, 3);
  const [text] = await extract(result.bytes);
  assert.match(text, /Admit/);
  assert.match(text, /Card/);
  assert.match(text, /Roll/);
  const out = await PDFDocument.load(result.bytes);
  assert.equal(out.getPageCount(), 1);
  assert.deepEqual(out.getPage(0).getSize(), { width: 600, height: 800 });
});

test('photos become a PDF with the text laid over each picture', async () => {
  const result = await ops.ocrPdf(null, { pages: [
    { width: 1500, height: 2100, jpeg: JPEG, words: [word('Hello', 100, 100, 500, 180)] },
    { width: 2100, height: 1500, jpeg: JPEG, words: [word('World', 100, 100, 500, 180)] },
  ] });
  const out = await PDFDocument.load(result.bytes);
  assert.equal(out.getPageCount(), 2);
  assert.ok(out.getPage(0).getWidth() <= 842 && out.getPage(0).getHeight() <= 842);
  const pages = await extract(result.bytes);
  assert.match(pages[0], /Hello/);
  assert.match(pages[1], /World/);
});

test('Hindi and Bengali words are written and found again', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([600, 800]);
  const result = await ops.ocrPdf(await doc.save(), { pages: [{ width: 600, height: 800, words: [word('भारत', 50, 50, 200, 90), word('বাংলা', 50, 120, 200, 160), word('India', 50, 200, 200, 240)] }] });
  const [text] = await extract(result.bytes);
  assert.match(text, /India/);
  assert.ok(text.includes('भ') && text.includes('र') && text.includes('त'));
  assert.ok(text.includes('ব') && text.includes('ং') && text.includes('ল'));
});

test('a page count that does not match, or no words, is refused', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([600, 800]);
  const source = await doc.save();
  await assert.rejects(() => ops.ocrPdf(source, { pages: [{ width: 1, height: 1, words: [word('a', 0, 0, 1, 1)] }, { width: 1, height: 1, words: [] }] }), { code: 'pages' });
  await assert.rejects(() => ops.ocrPdf(source, { pages: [{ width: 600, height: 800, words: [word('   ', 0, 0, 1, 1)] }] }), { code: 'nothing' });
});
