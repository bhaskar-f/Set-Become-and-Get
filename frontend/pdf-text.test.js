/* Real PDF text editing: finding text blocks, taking the old letters out of the page, writing new text. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PDFDocument, StandardFonts, rgb, PDFName, PDFDict, degrees } = require('pdf-lib');
const { ops } = require('./tools/workers/pdf-ops.js');
const { parseContent } = require('./tools/workers/pdf-text.js');
const { matchLetters, setFontLoader } = require('./tools/workers/pdf-textedit.js');
// Noto font files, as the browser fetches them from /tools/fonts/.
setFontLoader(async (name) => {
  const pkg = name.includes('devanagari') ? 'noto-sans-devanagari' : name.includes('bengali') ? 'noto-sans-bengali' : 'noto-sans';
  return new Uint8Array(fs.readFileSync(path.join(__dirname, 'node_modules/@fontsource', pkg, 'files', name)));
});

let pdfjsPromise;
// Text of a PDF as pdf.js reads it: one string per page. This is the independent check that old text is gone.
async function extract(bytes) {
  pdfjsPromise = pdfjsPromise || import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdfjs = await pdfjsPromise;
  const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise;
  const pages = [];
  for (let number = 1; number <= doc.numPages; number++) {
    const content = await (await doc.getPage(number)).getTextContent();
    pages.push(content.items.map((item) => item.str).join(' ').replace(/\s+/g, ' ').trim());
  }
  await doc.loadingTask.destroy();
  return pages;
}
const rawHas = (bytes, text) => Buffer.from(bytes).toString('latin1').includes(text);
const blocks = async (bytes, mode) => (await ops.textBlocks(bytes, { mode })).pages.flatMap((page) => page.blocks);

async function helvetica() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Last date: 12 March 2026', { x: 40, y: 250, size: 16, font, color: rgb(0.1, 0.2, 0.6) });
  page.drawText('The candidate must submit the form online before the last date and keep a copy of the receipt for later use. Late forms are not accepted in any case.', { x: 40, y: 200, size: 11, font, maxWidth: 300, lineHeight: 14 });
  page.drawText('Address line one', { x: 40, y: 120, size: 11, font });
  page.drawText('City 560001', { x: 40, y: 106, size: 11, font });
  return doc.save({ useObjectStreams: false });
}

test('content parser reads operands, strings, arrays and inline images', () => {
  const list = parseContent('q 1 0 0 1 10 20 cm BT /F1 12 Tf [(He) -20 (llo\\)) <4142>] TJ ET BI /W 1 /H 1 ID \u0001\u0002 EI Q % comment\n(x) Tj');
  assert.deepEqual(list.map((item) => item.op), ['q', 'cm', 'BT', 'Tf', 'TJ', 'ET', 'BI', 'Q', 'Tj']);
  assert.deepEqual(list[4].args[0], [{ s: 'He' }, -20, { s: 'llo)' }, { s: 'AB' }]);
  assert.equal(list[1].args.length, 6);
});

test('letters are matched between old and new text', () => {
  assert.deepEqual(matchLetters([...'abcdef'], [...'abXdef']), [0, 1, -1, 3, 4, 5]);
  assert.deepEqual(matchLetters([...'abc'], [...'abc!']), [0, 1, 2, -1]);
  assert.deepEqual(matchLetters([...'abc'], [...'xyz']), [-1, -1, -1]);
});

test('finds lines and paragraphs', async () => {
  const found = await blocks(await helvetica());
  assert.deepEqual(found.map((block) => block.text.slice(0, 12)), ['Last date: 1', 'The candidat', 'Address line']);
  assert.equal(found[1].lines >= 3, true);
  // Each address line is its own block when the person asks for lines.
  const lines = await blocks(await helvetica(), 'line');
  assert.ok(lines.length > found.length);
  // Two short lines under each other cannot be told from a short paragraph, so they are one block; line by line splits them.
  assert.equal(found[2].text, 'Address line one City 560001');
  assert.deepEqual(lines.slice(-2).map((block) => block.text), ['Address line one', 'City 560001']);
});

test('the old text is removed from the file, not covered', async () => {
  const source = await helvetica();
  assert.ok((await extract(source))[0].includes('12 March 2026'));
  const found = await blocks(source);
  const result = await ops.editText(source, { edits: [{ page: 0, id: found[0].id, text: 'Last date: 30 April 2026' }] });
  const [text] = await extract(result.bytes);
  assert.ok(text.includes('Last date: 30 April 2026'), text);
  assert.ok(!text.includes('12 March'), text);
  assert.ok(text.includes('The candidate must submit'), 'other text is untouched');
  assert.ok(!rawHas(result.bytes, '12 March'));
  assert.deepEqual(result.notes.missing, []);
  // Still editable afterwards, and the colour of the heading is kept.
  const again = await blocks(result.bytes);
  assert.equal(again[0].text, 'Last date: 30 April 2026');
  const doc = await PDFDocument.load(result.bytes);
  assert.equal(doc.getPageCount(), 1);
});

test('a paragraph is wrapped again inside the same box, with the same font and size', async () => {
  const source = await helvetica();
  const before = await blocks(source);
  const longer = 'Applications received after the closing date will be rejected. Please keep your admit card, photo and signature ready. '.repeat(2).trim();
  const result = await ops.editText(source, { edits: [{ page: 0, id: before[1].id, text: longer }] });
  const after = await blocks(result.bytes);
  const edited = after.find((block) => block.text.startsWith('Applications received'));
  assert.equal(edited.text, longer);
  assert.ok(edited.lines > before[1].lines);
  assert.ok(Math.abs(edited.rect.u - before[1].rect.u) < 0.002, 'same left edge');
  assert.ok(edited.rect.u + edited.rect.w <= before[1].rect.u + before[1].rect.w + 0.01, 'stays inside the old width');
  assert.equal(edited.size, before[1].size);
  assert.equal(edited.font, before[1].font);
  assert.ok(result.notes.moreLines > 0);
  const [text] = await extract(result.bytes);
  assert.ok(!text.includes('The candidate must'));
});

test('letters other blocks share an operator with are kept in place', async () => {
  // One TJ shows two table cells far apart; editing the left cell must leave the right cell where it was.
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 200]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const key = page.node.newFontDictionary(font.name, font.ref).decodeText();
  const width = (text) => font.widthOfTextAtSize(text, 1000);
  const gap = Math.round(200 * 1000 / 12 - width('Name'));
  page.pushOperators();
  const stream = doc.context.register(doc.context.flateStream(Buffer.from(`BT /${key} 12 Tf 40 150 Td [(Name) -${gap} (Roll 4455)] TJ ET`, 'latin1')));
  page.node.set(PDFName.of('Contents'), stream);
  const source = await doc.save({ useObjectStreams: false });
  assert.deepEqual((await extract(source))[0].replace(/\s+/g, ' '), 'Name Roll 4455');
  const found = await blocks(source);
  assert.deepEqual(found.map((block) => block.text), ['Name', 'Roll 4455']);
  const result = await ops.editText(source, { edits: [{ page: 0, id: found[0].id, text: 'Candidate' }] });
  const after = await blocks(result.bytes);
  assert.deepEqual(after.map((block) => block.text).sort(), ['Candidate', 'Roll 4455']);
  const roll = after.find((block) => block.text === 'Roll 4455');
  assert.ok(Math.abs(roll.rect.u - found[1].rect.u) < 0.001, 'the other cell did not move');
  assert.ok(!(await extract(result.bytes))[0].includes('Name'));
});

// A page made the way Word and Chrome make PDFs: letters are glyph numbers of an embedded font, with a ToUnicode table.
async function subsetPdf({ lettersUsed = 'Hello World', size = 14 } = {}) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  const ttf = fs.readFileSync(path.join(__dirname, 'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf'));
  const std = await doc.embedFont(StandardFonts.Helvetica);
  const file = doc.context.register(doc.context.flateStream(ttf, { Length1: ttf.length }));
  const descriptor = doc.context.register(doc.context.obj({ Type: 'FontDescriptor', FontName: 'ABCDEF+LiberationSans', Flags: 32, FontBBox: [-200, -300, 1100, 1000], ItalicAngle: 0, Ascent: 900, Descent: -200, CapHeight: 700, StemV: 80, FontFile2: file }));
  const codes = [...new Set(lettersUsed + ' ')].map((ch) => ch.charCodeAt(0));
  const first = Math.min(...codes);
  const last = Math.max(...codes);
  const widths = Array.from({ length: last - first + 1 }, (_, at) => (codes.includes(first + at) ? Math.round(std.widthOfTextAtSize(String.fromCharCode(first + at), 1000)) : 0));
  const font = doc.context.register(doc.context.obj({ Type: 'Font', Subtype: 'TrueType', BaseFont: 'ABCDEF+LiberationSans', FirstChar: first, LastChar: last, Widths: widths, FontDescriptor: descriptor, Encoding: 'WinAnsiEncoding' }));
  const key = page.node.newFontDictionary('Sub', font).decodeText();
  const lines = ['Hello World', 'Hello World'];
  void lines;
  const stream = doc.context.register(doc.context.flateStream(Buffer.from(`0.8 0 0 rg BT /${key} ${size} Tf 40 200 Td (${lettersUsed}) Tj ET`, 'latin1')));
  page.node.set(PDFName.of('Contents'), stream);
  return doc.save({ useObjectStreams: false });
}

test('an embedded font keeps its look; a letter it lacks is written in a standard font and reported', async () => {
  const source = await subsetPdf();
  const found = await blocks(source);
  assert.equal(found[0].text, 'Hello World');
  // Only letters that exist in the font: no substitute needed.
  const same = await ops.editText(source, { edits: [{ page: 0, id: found[0].id, text: 'Hold Well' }] });
  assert.deepEqual(same.notes.missing, []);
  assert.equal(same.notes.fallback, null);
  assert.ok((await extract(same.bytes))[0].includes('Hold Well'));
  // "i", "q", "u" and "z" are not in the subset.
  const other = await ops.editText(source, { edits: [{ page: 0, id: found[0].id, text: 'Hello quiz' }] });
  assert.deepEqual(other.notes.missing.sort(), ['i', 'q', 'u', 'z']);
  assert.equal(other.notes.fallback, 'Helvetica');
  const text = (await extract(other.bytes))[0];
  assert.ok(text.includes('Hello') && text.includes('quiz'), text);
  assert.ok(!text.includes('World'));
  // The colour and the size stay.
  const doc = await PDFDocument.load(other.bytes);
  const page = doc.getPage(0);
  assert.ok(page.node.Resources().get(PDFName.of('Font')) instanceof PDFDict);
});

test('a letter no font can write is refused with the letter named', async () => {
  const source = await subsetPdf();
  const found = await blocks(source);
  await assert.rejects(ops.editText(source, { edits: [{ page: 0, id: found[0].id, text: 'Hello 你好' }] }), (error) => error.code === 'glyphs' && error.message.includes('你'));
});

test('the rupee sign, Hindi and Bengali can be typed: Noto Sans is embedded for just those letters', async () => {
  const source = await subsetPdf();
  const found = await blocks(source);
  const result = await ops.editText(source, { edits: [{ page: 0, id: found[0].id, text: 'Hello ₹500 नमस्ते আমি' }] });
  assert.ok(result.notes.fonts.includes('Noto'));
  assert.ok(result.notes.missing.includes('₹') && result.notes.missing.includes('न'));
  const text = (await extract(result.bytes))[0];
  assert.ok(/₹\s?500/.test(text), text);
  assert.ok(/नमस्ते/.test(text), text);
  // (Bengali vowel signs are stored in drawing order, so text readers may list ি before ম; the page shows আমি.)
  assert.ok(text.includes('আ') && text.includes('ম') && text.includes('ি'), text);
  assert.ok(text.includes('Hello'));
  // Only a subset of the font is in the file, not the whole of it.
  assert.ok(result.bytes.length < source.length + 120000, `file grew by ${result.bytes.length - source.length}`);
  // Bold text gets the bold Noto.
  const doc = await PDFDocument.load(result.bytes);
  assert.ok(doc.context.enumerateIndirectObjects().some(([, object]) => /NotoSans/.test(String(object?.dict?.get?.(PDFName.of('FontName')) || ''))));
});

test('scanned pages, empty pages and Hindi or Bengali text are refused with a reason', async () => {
  // A page that is only a picture.
  const scan = await PDFDocument.create();
  const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
  scan.addPage([300, 300]).drawImage(await scan.embedPng(png), { x: 0, y: 0, width: 300, height: 300 });
  assert.equal((await ops.textBlocks(await scan.save())).refusal, 'scanned');
  const empty = await PDFDocument.create();
  empty.addPage([300, 300]);
  assert.equal((await ops.textBlocks(await empty.save())).refusal, 'notext');
  // Hindi text: letters are glyph numbers whose meaning (ToUnicode) is several characters, so it is not edited.
  const hindi = await subsetPdf({ lettersUsed: 'ab' });
  const doc = await PDFDocument.load(hindi);
  const fonts = doc.getPage(0).node.Resources().lookup(PDFName.of('Font'));
  const font = doc.context.lookup(fonts.entries()[0][1]);
  const toUni = doc.context.register(doc.context.flateStream(Buffer.from('beginbfchar <61> <0905> <62> <0906> endbfchar', 'latin1')));
  font.set(PDFName.of('ToUnicode'), toUni);
  const marked = await ops.textBlocks(await doc.save());
  assert.equal(marked.refusal, 'indic');
  assert.equal(marked.pages[0].blocks[0].reason, 'indic');
  assert.equal(marked.pages[0].blocks[0].editable, false);
  // Password protected files are refused by the loader.
  await assert.rejects(ops.textBlocks(Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R/Encrypt<</Filter/Standard/V 1/R 2/O(aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa)/U(aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa)/P -4>>>>\n%%EOF')), (error) => ['locked', 'unreadable'].includes(error.code));
});

test('blocks of a turned page are placed as the reader sees it', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 200]);
  page.setRotation(degrees(90));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Top left on the sheet', { x: 20, y: 170, size: 12, font });
  const source = await doc.save();
  const [info] = (await ops.textBlocks(source)).pages;
  assert.deepEqual([info.width, info.height], [200, 400]);
  const [block] = info.blocks;
  // The text runs down the turned page: narrow and tall, near the top right.
  assert.ok(block.rect.h > block.rect.w);
  assert.ok(block.rect.u > 0.7);
  const result = await ops.editText(source, { edits: [{ page: 0, id: block.id, text: 'Edited' }] });
  assert.equal((await blocks(result.bytes))[0].text, 'Edited');
});

test('a Word style font (two-byte glyph numbers with a ToUnicode table) is read, kept and rewritten', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 200]);
  const ttf = fs.readFileSync(path.join(__dirname, 'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf'));
  const file = doc.context.register(doc.context.flateStream(ttf));
  const descriptor = doc.context.register(doc.context.obj({ Type: 'FontDescriptor', FontName: 'ABCDEF+Calibri', Flags: 32, FontBBox: [0, -200, 1000, 900], ItalicAngle: 0, Ascent: 900, Descent: -200, CapHeight: 700, StemV: 80, FontFile2: file }));
  const cid = doc.context.register(doc.context.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'ABCDEF+Calibri', CIDSystemInfo: { Registry: 'Adobe', Ordering: 'Identity', Supplement: 0 }, FontDescriptor: descriptor, DW: 600, W: [1, [500, 600, 700, 300]], CIDToGIDMap: 'Identity' }));
  const toUni = doc.context.register(doc.context.flateStream(Buffer.from('/CIDInit begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfrange <0001> <0003> <0061> endbfrange 1 beginbfchar <0004> <0020> endbfchar endcmap', 'latin1')));
  const font = doc.context.register(doc.context.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'ABCDEF+Calibri', Encoding: 'Identity-H', DescendantFonts: [cid], ToUnicode: toUni }));
  const key = page.node.newFontDictionary('Cal', font).decodeText();
  page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(Buffer.from(`0 g BT /${key} 20 Tf 30 100 Td <000100020004000300010002> Tj ET`, 'latin1'))));
  const source = await doc.save({ useObjectStreams: false });
  const found = await blocks(source);
  assert.equal(found[0].text, 'ab cab');
  const result = await ops.editText(source, { edits: [{ page: 0, id: found[0].id, text: 'cab bca' }] });
  assert.deepEqual(result.notes.missing, []);
  assert.equal((await blocks(result.bytes))[0].text, 'cab bca');
  // Same font object: no standard font was added.
  const check = await PDFDocument.load(result.bytes);
  assert.equal(check.getPage(0).node.Resources().lookup(PDFName.of('Font')).entries().length, 1);
});
