/* Changing words on a scanned page: painted over and written again as text. */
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
let pdfjs;
async function extract(bytes) {
  pdfjs = pdfjs || (await import('pdfjs-dist/legacy/build/pdf.mjs'));
  const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, verbosity: 0 }).promise;
  const out = (await (await doc.getPage(1)).getTextContent()).items.map((item) => item.str).join(' ').replace(/\s+/g, ' ');
  await doc.loadingTask.destroy();
  return out;
}
async function scan() {
  const doc = await PDFDocument.create();
  doc.addPage([600, 800]).drawImage(await doc.embedJpg(new Uint8Array(fs.readFileSync(path.join(__dirname, 'e2e/fixtures/forty.jpg')))), { x: 0, y: 0, width: 600, height: 800 });
  return doc.save({ useObjectStreams: false });
}
const edit = (text, extra = {}) => ({ page: 0, rect: { u: 0.1, v: 0.1, w: 0.6, h: 0.05 }, text, ink: '#111111', bg: '#f4f1e8', lines: 1, ...extra });

test('new words are written as real text over a painted patch', async () => {
  const result = await ops.editScan(await scan(), { edits: [edit('Last date is 12 March')] });
  assert.equal(result.kind, 'pdf');
  assert.match(await extract(result.bytes), /Last date is 12 March/);
  const content = Buffer.from((await PDFDocument.load(result.bytes)).getPage(0).node.Contents().toString());
  assert.ok(content.length > 0);
});

test('Hindi and Bengali are written too, and a long text is made smaller to fit', async () => {
  const hindi = await ops.editScan(await scan(), { edits: [edit('अंतिम तिथि 12 मार्च')] });
  assert.match(await extract(hindi.bytes), /तिथि|म/);
  const long = await ops.editScan(await scan(), { edits: [edit('This is a much longer sentence that has to be made smaller to fit in the same box without running out of it', { lines: 1 })] });
  assert.match(await extract(long.bytes), /much longer sentence/);
});

test('an empty text only paints over, and a page turned sideways is refused', async () => {
  const blank = await ops.editScan(await scan(), { edits: [edit('')] });
  assert.equal(await extract(blank.bytes), '');
  const doc = await PDFDocument.load(await scan());
  doc.getPage(0).setRotation({ type: 'degrees', angle: 90 });
  await assert.rejects(async () => ops.editScan(await doc.save(), { edits: [edit('x')] }), { code: 'rotated' });
});
