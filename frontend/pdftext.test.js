/* Lines, paragraphs and table rows from the text pieces of a page. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { PDFDocument, StandardFonts } = require('pdf-lib');
const { lines, paragraphs, rows, looksLikeTable } = require('./tools/core/pdftext.js');

const item = (str, x, y, w = str.length * 6, h = 12) => ({ str, transform: [h, 0, 0, h, x, y], width: w, height: h });

test('pieces on one level become one line, in reading order, with spaces where there are gaps', () => {
  const result = lines([item('world', 60, 700), item('Hello', 20, 700), item('Next', 20, 680)]);
  assert.deepEqual(result.map((line) => line.text), ['Hello world', 'Next']);
});

test('paragraphs split at a bigger gap than the usual line spacing', () => {
  const page = [item('First line of one', 20, 700), item('and its second line', 20, 686), item('Another paragraph here', 20, 640), item('with two lines', 20, 626)];
  assert.deepEqual(paragraphs(page), ['First line of one and its second line', 'Another paragraph here with two lines']);
});

test('a table of names and marks gives rows and columns, with a wrapped cell kept together', () => {
  const page = [
    item('Roll', 20, 700), item('Name', 100, 700), item('Marks', 300, 700),
    item('101', 20, 684), item('Asha Kumari', 100, 684), item('82', 300, 684),
    item('102', 20, 668), item('Ravi', 100, 668), item('Singh', 128, 668), item('78', 300, 668),
  ];
  const table = rows(page);
  assert.deepEqual(table, [['Roll', 'Name', 'Marks'], ['101', 'Asha Kumari', '82'], ['102', 'Ravi Singh', '78']]);
  assert.equal(looksLikeTable(table), true);
  assert.equal(looksLikeTable(rows([item('Just a sentence of plain text', 20, 700), item('and another one below', 20, 686)])), false);
});

test('text pieces read by pdf.js from a real PDF come out as the same lines', async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([400, 300]);
  page.drawText('Application form', { x: 30, y: 250, size: 18, font });
  page.drawText('Name', { x: 30, y: 200, size: 12, font }); page.drawText('Asha', { x: 200, y: 200, size: 12, font });
  page.drawText('City', { x: 30, y: 180, size: 12, font }); page.drawText('Patna', { x: 200, y: 180, size: 12, font });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loaded = await pdfjs.getDocument({ data: await doc.save(), isEvalSupported: false, verbosity: 0 }).promise;
  const content = await (await loaded.getPage(1)).getTextContent();
  assert.deepEqual(lines(content.items).map((line) => line.text), ['Application form', 'Name Asha', 'City Patna']);
  assert.deepEqual(rows(content.items).slice(1), [['Name', 'Asha'], ['City', 'Patna']]);
  await loaded.loadingTask.destroy();
});
