/* Crop, document information and picture extraction. */
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { PDFDocument, rgb } = require('pdf-lib');
const { unzipSync } = require('fflate');
const { ops } = require('./tools/workers/pdf-ops.js');

const JPEG = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64'));
function makePng(width, height, pixel) {
  const crcTable = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; }
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(8 + data.length + 4); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), 8 + data.length); return out; };
  const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const o = y * (width * 3 + 1) + 1 + x * 3; const [r, g, b] = pixel(x, y); raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; }
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
// The pixels of a PNG made by this tool (8 bit, no filtering).
function pixelsOf(bytes) {
  const buf = Buffer.from(bytes);
  let at = 8, width = 0, height = 0, colorType = 0; const idat = [];
  while (at < buf.length) {
    const length = buf.readUInt32BE(at), type = buf.toString('latin1', at + 4, at + 8), body = buf.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') { width = body.readUInt32BE(0); height = body.readUInt32BE(4); colorType = body[9]; }
    if (type === 'IDAT') idat.push(body);
    at += 12 + length;
  }
  return { width, height, colorType, raw: zlib.inflateSync(Buffer.concat(idat)) };
}

test('crop keeps the chosen part of every page, also on a turned page', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([600, 800]);
  const turned = doc.addPage([400, 300]);
  turned.setRotation({ type: 'degrees', angle: 90 });
  const out = await ops.cropPdf(await doc.save(), { rect: { u: 0.25, v: 0.1, w: 0.5, h: 0.5 }, pages: 'all' });
  const cropped = await PDFDocument.load(out.bytes);
  const first = cropped.getPage(0);
  assert.deepEqual([first.getCropBox().x, first.getCropBox().y, first.getCropBox().width, first.getCropBox().height], [150, 320, 300, 400]);
  assert.deepEqual([first.getMediaBox().width, first.getMediaBox().height], [300, 400]);
  // The second page is 400 x 300 turned to show as 300 x 400: half its width and height again.
  const second = cropped.getPage(1).getCropBox();
  assert.ok(Math.abs(second.width * second.height - 150 * 200) < 1, `${second.width} x ${second.height}`);
  const oneOnly = await ops.cropPdf(await doc.save(), { rect: { u: 0, v: 0, w: 0.5, h: 0.5 }, pages: [1] });
  const check = await PDFDocument.load(oneOnly.bytes);
  assert.equal(check.getPage(0).getCropBox().width, 600);
  assert.notEqual(check.getPage(1).getCropBox().width, 400);
  await assert.rejects(async () => ops.cropPdf(await doc.save(), { rect: { u: 0, v: 0, w: 0.001, h: 0.001 }, pages: 'all' }), { code: 'small' });
});

test('document information is read, changed and cleared', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([200, 200]);
  doc.setTitle('Old title'); doc.setAuthor('Someone'); doc.setCreator('Word'); doc.setProducer('Printer');
  const bytes = await doc.save();
  const before = await ops.pdfInfo(bytes);
  assert.equal(before.title, 'Old title');
  assert.equal(before.author, 'Someone');
  const changed = await ops.setPdfInfo(bytes, { fields: { title: 'नया शीर्षक', author: '' } });
  assert.equal(changed.info.title, 'नया शीर्षक');
  assert.equal(changed.info.author, '');
  assert.equal(changed.info.subject, '');
  const cleared = await ops.setPdfInfo(changed.bytes, { clear: true });
  assert.deepEqual([cleared.info.title, cleared.info.creator, cleared.info.producer, cleared.info.created], ['', '', '', '']);
});

test('pictures come out of a PDF: JPEG as it is, other pictures as PNG with the same pixels', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 300]);
  const jpg = await doc.embedJpg(makeJpeg());
  const pixel = (x, y) => [x * 8 % 256, y * 8 % 256, (x + y) * 4 % 256];
  const png = await doc.embedPng(makePng(32, 32, pixel));
  page.drawImage(jpg, { x: 0, y: 0, width: 100, height: 100 });
  page.drawImage(png, { x: 100, y: 0, width: 100, height: 100 });
  page.drawRectangle({ x: 0, y: 200, width: 50, height: 50, color: rgb(1, 0, 0) });
  const result = await ops.extractImages(await doc.save({ useObjectStreams: false }));
  assert.equal(result.kind, 'zip');
  assert.equal(result.count, 2);
  const files = unzipSync(result.bytes);
  const names = Object.keys(files).sort();
  assert.deepEqual(names.map((name) => name.split('.').pop()).sort(), ['jpg', 'png']);
  const picture = pixelsOf(files[names.find((name) => name.endsWith('.png'))]);
  assert.deepEqual([picture.width, picture.height, picture.colorType], [32, 32, 2]);
  for (const [x, y] of [[0, 0], [5, 9], [31, 31]]) assert.deepEqual([...picture.raw.subarray(y * 97 + 1 + x * 3, y * 97 + 4 + x * 3)], pixel(x, y));
  const jpeg = files[names.find((name) => name.endsWith('.jpg'))];
  assert.equal(jpeg[0], 0xff); assert.equal(jpeg[1], 0xd8);
  const blank = await PDFDocument.create();
  blank.addPage([100, 100]);
  await assert.rejects(async () => ops.extractImages(await blank.save()), { code: 'none' });
});
function makeJpeg() { return new Uint8Array(require('node:fs').readFileSync(require('node:path').join(__dirname, 'e2e/fixtures/forty.jpg'))); }

test('a Word file is made from paragraphs, in English, Hindi and Bengali, with page breaks, and reads back', async () => {
  const { docxParagraphs } = require('./tools/workers/office-ops.js');
  const result = await ops.makeDocx(null, { paragraphs: [{ text: 'Notice <1> & more' }, { text: 'अंतिम तिथि 5 मार्च' }, { text: 'শেষ তারিখ ৫ মার্চ', pageBreak: true }] });
  assert.equal(result.kind, 'docx');
  const read = await docxParagraphs(result.bytes);
  const texts = (read.paragraphs || read).map((item) => item.text ?? item);
  assert.deepEqual(texts.filter(Boolean), ['Notice <1> & more', 'अंतिम तिथि 5 मार्च', 'শেষ তারিখ ৫ মার্চ']);
  assert.match(Buffer.from(unzipSync(result.bytes)['word/document.xml']).toString(), /pageBreakBefore/);
  await assert.rejects(async () => ops.makeDocx(null, { paragraphs: [] }), { code: 'empty' });
});
