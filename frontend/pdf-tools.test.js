/* PDF tools: the operations the background worker runs, and page-range parsing. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { PDFDocument, degrees } = require('pdf-lib');
const { unzipSync } = require('fflate');
const { ops, placeOnPage } = require('./tools/workers/pdf-ops.js');
const { parseRanges, chunks } = require('./tools/core/pages.js');

// A 1 × 1 PNG.
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));

async function makePdf(count, { rotate = 0, form = false } = {}) {
  const doc = await PDFDocument.create();
  for (let index = 0; index < count; index++) {
    const page = doc.addPage([200 + index, 300]);
    if (rotate) page.setRotation(degrees(rotate));
  }
  if (form) {
    const fields = doc.getForm();
    fields.createTextField('applicant.name').addToPage(doc.getPage(0), { x: 10, y: 10, width: 150, height: 20 });
    fields.createCheckBox('agree').addToPage(doc.getPage(0), { x: 10, y: 40, width: 15, height: 15 });
  }
  return doc.save();
}
const widths = async (bytes) => (await PDFDocument.load(bytes)).getPages().map((page) => Math.round(page.getWidth()));

test('page ranges', () => {
  assert.deepEqual(parseRanges('1-3, 5', 9), [1, 2, 3, 5]);
  assert.deepEqual(parseRanges('7-', 9), [7, 8, 9]);
  assert.deepEqual(parseRanges('-2', 9), [1, 2]);
  assert.deepEqual(parseRanges('3-1', 9), [3, 2, 1]);
  assert.equal(parseRanges('0', 9), null);
  assert.equal(parseRanges('10', 9), null);
  assert.equal(parseRanges('a', 9), null);
  assert.equal(parseRanges('', 9), null);
  assert.deepEqual(chunks(5, 2), [[1, 2], [3, 4], [5]]);
});

test('info lists pages, form fields and digital signatures', async () => {
  const info = await ops.info(await makePdf(2, { rotate: 90, form: true }));
  assert.equal(info.pages.length, 2);
  assert.deepEqual(info.pages[0], { width: 300, height: 200, rotation: 90 });
  assert.deepEqual(info.fields.map((field) => [field.name, field.type]), [['applicant.name', 'text'], ['agree', 'checkbox']]);
  assert.equal(info.signed, false);
});

test('split keeps chosen pages, or makes a zip of several files', async () => {
  const source = await makePdf(5);
  const one = await ops.split(source, { groups: [[0, 2, 4]] });
  assert.equal(one.kind, 'pdf');
  assert.deepEqual(await widths(one.bytes), [200, 202, 204]);
  const many = await ops.split(source, { groups: [[0, 1], [2, 3], [4]], baseName: 'marks' });
  assert.equal(many.kind, 'zip');
  const files = unzipSync(many.bytes);
  assert.deepEqual(Object.keys(files), ['marks-page-1-2.pdf', 'marks-page-3-4.pdf', 'marks-page-5.pdf']);
  assert.deepEqual(await widths(files['marks-page-5.pdf']), [204]);
  await assert.rejects(ops.split(source, { groups: [[5]] }), { code: 'pages' });
});

test('organize reorders, turns and leaves out pages', async () => {
  const result = await ops.organize(await makePdf(3, { rotate: 90 }), { order: [{ index: 2, rotate: 90 }, { index: 0, rotate: 0 }] });
  const doc = await PDFDocument.load(result.bytes);
  assert.deepEqual(doc.getPages().map((page) => [Math.round(page.getWidth()), page.getRotation().angle]), [[202, 180], [200, 90]]);
});

test('a box on the page lands in the same place whatever the page rotation', async () => {
  const rect = { u: 0, v: 0, w: 0.5, h: 0.25 };
  const at = async (rotate) => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 300]);
    page.setRotation(degrees(rotate));
    const place = placeOnPage(page, rect);
    return [place.x, place.y, place.width, place.height, place.rotate.angle];
  };
  assert.deepEqual(await at(0), [0, 225, 100, 75, 0]);
  assert.deepEqual(await at(90), [50, 0, 150, 50, 90]);
  assert.deepEqual(await at(180), [200, 75, 100, 75, 180]);
  assert.deepEqual(await at(270), [150, 300, 150, 50, 270]);
});

test('stamp draws a picture on the chosen pages', async () => {
  const result = await ops.stamp(await makePdf(2), { stamps: [{ page: 1, image: PNG, rect: { u: 0.1, v: 0.1, w: 0.2, h: 0.1 }, opacity: 0.5 }] });
  const doc = await PDFDocument.load(result.bytes);
  assert.equal(doc.getPageCount(), 2);
  assert.ok(result.bytes.length > 0);
  await assert.rejects(ops.stamp(await makePdf(1), { stamps: [{ page: 3, image: PNG, rect: { u: 0, v: 0, w: 1, h: 1 } }] }), { code: 'pages' });
});

test('fill writes answers, locks them, and keeps Hindi for the reader to draw', async () => {
  const source = await makePdf(1, { form: true });
  const filled = await ops.fill(source, { values: { 'applicant.name': 'Asha', agree: true } });
  const form = (await PDFDocument.load(filled.bytes)).getForm();
  assert.equal(form.getTextField('applicant.name').getText(), 'Asha');
  assert.equal(form.getCheckBox('agree').isChecked(), true);
  const locked = await ops.fill(source, { values: { 'applicant.name': 'Asha' }, flatten: true });
  assert.equal((await PDFDocument.load(locked.bytes)).getForm().getFields().length, 0);
  const hindi = await ops.fill(source, { values: { 'applicant.name': 'आशा' } });
  assert.equal(hindi.readerDraws, true);
  assert.equal((await PDFDocument.load(hindi.bytes)).getForm().getTextField('applicant.name').getText(), 'आशा');
  await assert.rejects(ops.fill(source, { values: { 'applicant.name': 'आशा' }, flatten: true }), { code: 'flattenScript' });
});

test('replacePages swaps a page for its picture and keeps the rest', async () => {
  const result = await ops.replacePages(await makePdf(3), { pages: [{ index: 1, image: PNG }] });
  const doc = await PDFDocument.load(result.bytes);
  assert.deepEqual(doc.getPages().map((page) => Math.round(page.getWidth())), [200, 201, 202]);
});

test('replacePages leaves no trace of a replaced page\'s text in the file', async () => {
  const doc = await PDFDocument.create();
  for (const word of ['HIDE-ME-AADHAAR', 'KEEP-ME-VISIBLE']) {
    const page = doc.addPage([200, 300]);
    page.pushOperators(require('pdf-lib').PDFOperator.of('BT'), require('pdf-lib').PDFOperator.of('Tj', [require('pdf-lib').PDFString.of(word)]), require('pdf-lib').PDFOperator.of('ET'));
  }
  const source = await doc.save({ useObjectStreams: false });
  const raw = (bytes) => Buffer.from(bytes).toString('latin1');
  const inflated = (bytes) => {
    // Content streams may be compressed: open every Flate stream and look inside too.
    let text = raw(bytes);
    for (const match of text.matchAll(/stream\r?\n/g)) {
      try { text += Buffer.from(require('fflate').unzlibSync(bytes.subarray(match.index + match[0].length))).toString('latin1'); } catch { /* not a Flate stream */ }
    }
    return text;
  };
  assert.ok(inflated(source).includes('HIDE-ME-AADHAAR'));
  const result = await ops.replacePages(source, { pages: [{ index: 0, image: PNG }] });
  const text = inflated(result.bytes);
  assert.ok(!text.includes('HIDE-ME-AADHAAR'), 'the replaced page\'s text must be gone');
  assert.ok(text.includes('KEEP-ME-VISIBLE'));
});

test('bad input gives a clear error code', async () => {
  await assert.rejects(ops.info(new TextEncoder().encode('not a pdf at all')), { code: 'unreadable' });
  const zip = await ops.zip(null, { files: [{ name: 'a.txt', bytes: new TextEncoder().encode('hi') }] });
  assert.deepEqual(Object.keys(unzipSync(zip.bytes)), ['a.txt']);
});

test('shapes are drawn in the right place on every page rotation', async () => {
  const { displayMatrix } = require('./tools/workers/pdf-ops.js');
  const { toView } = require('./tools/workers/pdf-textedit.js');
  for (const rotate of [0, 90, 180, 270]) {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 300]);
    page.setRotation(degrees(rotate));
    const [a, b, c, d, e, f] = displayMatrix(page);
    const { width: DW, height: DH } = require('./tools/workers/pdf-ops.js').pageView(page);
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0.25, 0.7]]) {
      const dx = u * DW, dy = v * DH;
      const x = a * dx + c * dy + e, y = b * dx + d * dy + f;
      const back = toView(page.getCropBox(), rotate, x, y);
      assert.ok(Math.abs(back.u - u) < 1e-9 && Math.abs(back.v - v) < 1e-9, `rotation ${rotate} point ${u},${v}`);
    }
  }
});

test('drawShapes adds shapes without changing the page text or count', async () => {
  const source = await makePdf(2);
  const result = await ops.drawShapes(source, { shapes: [
    { page: 0, type: 'rect', rect: { u: 0.1, v: 0.1, w: 0.3, h: 0.2 }, color: '#ff0000', filled: true },
    { page: 0, type: 'ellipse', rect: { u: 0.5, v: 0.5, w: 0.3, h: 0.2 }, color: '#0000ff' },
    { page: 1, type: 'highlight', rect: { u: 0.1, v: 0.6, w: 0.5, h: 0.05 }, color: '#ffe600' },
    { page: 1, type: 'line', rect: { u: 0.1, v: 0.9, w: 0.5, h: 0.01 }, color: '#000000', width: 3 },
  ] });
  assert.equal(result.shapes, 4);
  assert.deepEqual(await widths(result.bytes), [200, 201]);
  await assert.rejects(ops.drawShapes(source, { shapes: [{ page: 5, type: 'rect', rect: { u: 0, v: 0, w: 1, h: 1 } }] }), { code: 'pages' });
});

test('insertPages puts blank pages or pages of another PDF where asked', async () => {
  const source = await makePdf(3);
  const blank = await ops.insertPages(source, { after: 0, blank: { count: 2, width: 595, height: 842 } });
  assert.equal(blank.inserted, 2);
  assert.deepEqual(await widths(blank.bytes), [200, 595, 595, 201, 202]);
  const start = await ops.insertPages(source, { after: -1, blank: { count: 1, width: 100, height: 100 } });
  assert.deepEqual(await widths(start.bytes), [100, 200, 201, 202]);
  const other = await ops.insertPages(source, { after: 2, other: await makePdf(2) });
  assert.deepEqual(await widths(other.bytes), [200, 201, 202, 200, 201]);
  await assert.rejects(ops.insertPages(source, { after: 3, blank: { count: 1, width: 100, height: 100 } }), { code: 'pages' });
  await assert.rejects(ops.insertPages(source, { after: 0 }), { code: 'pages' });
  await assert.rejects(ops.insertPages(source, { after: 0, blank: { count: 99, width: 100, height: 100 } }), { code: 'pages' });
});
