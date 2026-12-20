/* Word and Excel tools: reading .docx text, reading and writing .xlsx and CSV. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { zipSync, strToU8 } = require('fflate');
const { docxText, readXlsx, writeXlsx, readCsv, writeCsv, serialToDate, columnName } = require('./tools/workers/office-ops.js');

const zip = (files) => zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));

test('docx: paragraphs, tabs, breaks, tables, entities; deleted text left out', () => {
  const body = `<w:document><w:body>
    <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>Notice &amp; </w:t></w:r><w:r><w:t xml:space="preserve">dates</w:t></w:r></w:p>
    <w:p><w:r><w:t>Name</w:t><w:tab/><w:t>आशा</w:t><w:br/><w:t>Line two</w:t></w:r></w:p>
    <w:p/>
    <w:p><w:del><w:r><w:delText>removed</w:delText></w:r></w:del><w:r><w:t>kept</w:t></w:r></w:p>
    <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Roll</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>0071</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
  </w:body></w:document>`;
  const result = docxText(zip({ 'word/document.xml': body }));
  assert.equal(result.text, 'Notice & dates\nName\tआशा\nLine two\n\nkept\nRoll\t0071');
  assert.equal(result.words, 9);
  assert.equal(result.paragraphs, 4);
  assert.throws(() => docxText(zip({ 'xl/workbook.xml': '<workbook/>' })), { code: 'notWord' });
  assert.throws(() => docxText(new Uint8Array([1, 2, 3])), { code: 'unreadable' });
});

test('xlsx: shared and inline strings, numbers, booleans, dates, gaps and two sheets', () => {
  const files = {
    'xl/workbook.xml': '<workbook><sheets><sheet name="Merit &amp; list" sheetId="1" r:id="rId1"/><sheet name="Two" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/other.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><t>Name</t></si><si><r><t>Ra</t></r><r><t>vi</t></r></si><si><t>आशा</t><rPh><t>x</t></rPh></si></sst>',
    'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="14"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData>
      <row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Marks</t></is></c></row>
      <row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3" s="1"><v>45292</v></c><c r="C3"><v>0.30000000000000004</v></c><c r="D3" t="b"><v>1</v></c></row>
      <row r="4"><c r="A4" t="s"><v>2</v></c><c r="C4"><f>C3*2</f><v>0.6</v></c><c r="E4" t="str"><v>x&lt;y</v></c></row>
      <row r="5"/>
    </sheetData></worksheet>`,
    'xl/worksheets/other.xml': '<worksheet><sheetData><row r="1"><c r="B1"><v>7</v></c></row></sheetData></worksheet>',
  };
  const { sheets } = readXlsx(zip(files));
  assert.deepEqual(sheets.map((sheet) => sheet.name), ['Merit & list', 'Two']);
  assert.deepEqual(sheets[0].rows, [['Name', '', 'Marks'], [], ['Ravi', '01-01-2024', '0.3', 'TRUE'], ['आशा', '', '0.6', '', 'x<y']]);
  assert.equal(sheets[0].columns, 5);
  assert.deepEqual(sheets[1].rows, [['', '7']]);
  assert.throws(() => readXlsx(zip({ 'word/document.xml': '<w:document/>' })), { code: 'notExcel' });
});

test('xlsx written here reads back the same, keeping roll numbers and long digit runs as text', () => {
  const rows = [['Roll', 'Name', 'Marks', 'Aadhaar'], ['0071', 'আশা <দেবী> & co', '88.5', '123456789012345678'], ['', 'Ravi', '-3', '']];
  const bytes = writeXlsx([{ name: 'Result/2026', rows }, { name: 'result/2026', rows: [['a']] }]);
  const { sheets } = readXlsx(bytes);
  assert.deepEqual(sheets[0].rows, rows.map((row) => { const copy = [...row]; while (copy.length && copy[copy.length - 1] === '') copy.pop(); return copy; }));
  assert.equal(sheets[0].name, 'Result 2026');
  assert.notEqual(sheets[1].name.toLowerCase(), sheets[0].name.toLowerCase());
  const xml = Buffer.from(bytes).toString('latin1');
  assert.ok(xml.length > 0);
});

test('CSV: quotes, separators, new lines inside quotes, byte-order mark', () => {
  assert.deepEqual(readCsv('﻿a,b\r\n"x, y","he said ""hi"""\n"two\nlines",3').rows, [['a', 'b'], ['x, y', 'he said "hi"'], ['two\nlines', '3']]);
  assert.deepEqual(readCsv('a;b;c\n1;2;3\n').rows, [['a', 'b', 'c'], ['1', '2', '3']]);
  assert.equal(readCsv('a\tb\n1\t2').separator, '\t');
  const text = writeCsv([['Name', 'Note'], ['आशा', 'a, "b"'], ['0071', ' x']]);
  assert.ok(text.startsWith('﻿'));
  assert.deepEqual(readCsv(text).rows, [['Name', 'Note'], ['आशा', 'a, "b"'], ['0071', ' x']]);
});

test('dates and column names', () => {
  assert.equal(serialToDate(45292), '01-01-2024');
  assert.equal(serialToDate(45292.5), '01-01-2024 12:00');
  assert.deepEqual([0, 25, 26, 701, 702].map(columnName), ['A', 'Z', 'AA', 'ZZ', 'AAA']);
});

test('docx model: styles, list numbering, table, picture, page break and page size', () => {
  const { docxModel } = require('./tools/workers/docx-model.js');
  const { makeDocx } = require('./e2e/fixtures/make-docx.js');
  const model = docxModel(new Uint8Array(makeDocx()));
  assert.equal(Math.round(model.page.width), 595);
  assert.equal(model.page.left, 72);
  const [heading, mixed, one, two, table, picture, second] = model.blocks;
  assert.equal(heading.align, 'center');
  assert.equal(heading.runs[0].b, true);
  assert.equal(heading.runs[0].size, 18);
  assert.equal(heading.runs[0].color, '1F3864');
  assert.equal(heading.before, 12);
  assert.deepEqual(mixed.runs.map((run) => !!run.b), [true, false]);
  assert.equal(mixed.runs[1].size, 11);
  assert.equal(one.list.fmt, 'decimal');
  assert.equal(one.list.text, '%1.');
  assert.equal(two.left, 36);
  assert.equal(two.first, -18);
  assert.equal(table.type, 'table');
  assert.equal(table.lined, true);
  assert.deepEqual(table.grid, [150, 150]);
  assert.equal(table.rows[1].cells[1].blocks[0].runs[0].text, '120');
  assert.equal(picture.runs[0].picture.width, 100);
  assert.equal(picture.runs[0].picture.height, 50);
  assert.equal(model.images[picture.runs[0].picture.id].type, 'image/png');
  assert.equal(second.runs[0].brk, 'page');
  assert.throws(() => docxModel(new Uint8Array([1, 2, 3])), { code: 'unreadable' });
});

test('xlsx editing patches cells in place: styles stay, old text leaves the file, formulas are recalculated', () => {
  const { editXlsx } = require('./tools/workers/office-ops.js');
  const files = {
    '[Content_Types].xml': '<Types><Override PartName="/xl/calcChain.xml" ContentType="x"/><Override PartName="/xl/workbook.xml" ContentType="y"/></Types>',
    'xl/workbook.xml': '<workbook><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId9" Target="calcChain.xml"/></Relationships>',
    'xl/calcChain.xml': '<calcChain><c r="C2"/></calcChain>',
    'xl/sharedStrings.xml': '<sst><si><t>Name</t></si><si><t>SECRET-ROLL</t></si><si><t>Keep me</t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><dimension ref="A1:C2"/><sheetData><row r="1" spans="1:3"><c r="A1" t="s"><v>0</v></c><c r="B1" s="4" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2"><v>5</v></c><c r="C2"><f>A2*2</f><v>10</v></c></row></sheetData></worksheet>',
  };
  const source = zip(files);
  const result = editXlsx(source, { edits: [
    { sheet: 0, row: 0, col: 1, value: 'New <name> & co' },
    { sheet: 0, row: 1, col: 0, value: '8' },
    { sheet: 0, row: 4, col: 3, value: '0071' },
  ] });
  const read = readXlsx(result.bytes).sheets[0];
  assert.equal(read.rows[0][1], 'New <name> & co');
  assert.equal(read.rows[0][2], 'Keep me');
  assert.equal(read.rows[1][0], '8');
  assert.deepEqual(read.rows[4], ['', '', '', '0071']);
  const { unzipSync, strFromU8 } = require('fflate');
  const out = unzipSync(result.bytes);
  const sheet = strFromU8(out['xl/worksheets/sheet1.xml']);
  assert.match(sheet, /<c r="B1" s="4" t="inlineStr">/, 'the cell keeps its style');
  assert.match(sheet, /<dimension ref="A1:D5"\/>/);
  assert.ok(!strFromU8(out['xl/sharedStrings.xml']).includes('SECRET-ROLL'), 'the old text is gone from the shared strings');
  assert.ok(strFromU8(out['xl/sharedStrings.xml']).includes('Keep me'));
  assert.equal(result.formula, false);
  // Replacing a formula cell drops the calculation chain and asks Excel to recalculate.
  const second = editXlsx(source, { edits: [{ sheet: 0, row: 1, col: 2, value: '3' }] });
  const files2 = unzipSync(second.bytes);
  assert.equal(second.formula, true);
  assert.ok(!files2['xl/calcChain.xml']);
  assert.ok(!strFromU8(files2['[Content_Types].xml']).includes('calcChain'));
  assert.ok(strFromU8(files2['xl/workbook.xml']).includes('fullCalcOnLoad="1"'));
  assert.throws(() => editXlsx(source, { edits: [{ sheet: 3, row: 0, col: 0, value: 'x' }] }), { code: 'range' });
});

test('docx editing keeps run formatting, tabs and other paragraphs, and removes the old words', () => {
  const { editDocx, docxParagraphs } = require('./tools/workers/office-ops.js');
  const { unzipSync, strFromU8 } = require('fflate');
  const body = `<w:document><w:body>
    <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>NOTICE</w:t></w:r></w:p>
    <w:p><w:r><w:t xml:space="preserve">Last date is </w:t></w:r><w:r><w:rPr><w:b/><w:color w:val="FF0000"/></w:rPr><w:t>SECRET-12 March</w:t></w:r><w:r><w:t xml:space="preserve"> for all.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Name</w:t><w:tab/><w:t>Roll</w:t></w:r></w:p>
    <w:p><w:r><w:t>inside box</w:t><w:drawing><w:txbxContent><w:p><w:r><w:t>boxed text</w:t></w:r></w:p></w:txbxContent></w:drawing></w:r></w:p>
    <w:p/>
    <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Cell</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
  </w:body></w:document>`;
  const source = zip({ 'word/document.xml': body, 'word/header1.xml': '<w:hdr><w:p><w:r><w:t>Header</w:t></w:r></w:p></w:hdr>' });
  const listed = docxParagraphs(source).paragraphs;
  assert.deepEqual(listed.map((item) => item.text), ['NOTICE', 'Last date is SECRET-12 March for all.', 'Name\tRoll', 'inside box', 'Cell']);
  const result = editDocx(source, { edits: [
    { index: listed[1].index, text: 'Last date is 30 April for all candidates.' },
    { index: listed[2].index, text: 'Name\tRoll no.' },
  ] });
  const out = strFromU8(unzipSync(result.bytes)['word/document.xml']);
  assert.ok(!out.includes('SECRET'), 'old words are gone');
  assert.match(out, /<w:rPr><w:b\/><w:color w:val="FF0000"\/><\/w:rPr><w:t xml:space="preserve"> April<\/w:t>/, 'the red bold run keeps its look');
  assert.ok(out.includes('boxed text') && out.includes('Header') === false);
  assert.equal(docxParagraphs(result.bytes).paragraphs[1].text, 'Last date is 30 April for all candidates.');
  assert.equal(docxParagraphs(result.bytes).paragraphs[2].text, 'Name\tRoll no.');
  assert.throws(() => editDocx(source, { edits: [{ index: 99, text: 'x' }] }), { code: 'range' });
  // Deleting a tab removes it; typing a tab adds one.
  const tabs = editDocx(source, { edits: [{ index: listed[2].index, text: 'NameRoll' }] });
  assert.equal(docxParagraphs(tabs.bytes).paragraphs.find((item) => item.text.startsWith('Name')).text, 'NameRoll');
});

test('merging tables: every sheet as a sheet, or all rows stacked with one header', () => {
  const { ops } = require('./tools/workers/office-ops.js');
  const files = [
    { name: 'list-a.xlsx', sheets: [{ name: 'Sheet1', rows: [['Name', 'Roll'], ['Asha', '0071']] }] },
    { name: 'list-b.csv', sheets: [{ name: 'CSV', rows: [['Name', 'Roll'], ['Ravi', '0072'], ['', ''], ['Meena', '0073']] }] },
  ];
  const sheets = readXlsx(ops.mergeTables(null, { files, mode: 'sheets' }).bytes).sheets;
  assert.deepEqual(sheets.map((sheet) => sheet.name), ['list-a', 'list-b']);
  const stacked = ops.mergeTables(null, { files, mode: 'stack', header: true, sourceColumn: true });
  assert.equal(stacked.rows, 3);
  assert.deepEqual(readXlsx(stacked.bytes).sheets[0].rows, [['Source file', 'Name', 'Roll'], ['list-a.xlsx', 'Asha', '0071'], ['list-b.csv', 'Ravi', '0072'], ['list-b.csv', 'Meena', '0073']]);
  assert.throws(() => ops.mergeTables(null, { files: [], mode: 'stack' }), { code: 'notTable' });
});

test('a Google Sheets / LibreOffice .ods file is read as sheets of rows', () => {
  const { readOds } = require('./tools/workers/office-ops.js');
  const { zipSync, strToU8 } = require('fflate');
  const content = `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:spreadsheet>
    <table:table table:name="Merit list">
      <table:table-row><table:table-cell office:value-type="string"><text:p>Roll</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Name</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Marks</text:p></table:table-cell></table:table-row>
      <table:table-row><table:table-cell office:value-type="string"><text:p>0071</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Asha&amp;<text:s text:c="2"/>Rao</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="88.5"><text:p>88.50</text:p></table:table-cell><table:table-cell table:number-columns-repeated="1020"/></table:table-row>
      <table:table-row table:number-rows-repeated="2"><table:table-cell office:value-type="date" office:date-value="2026-03-01"><text:p>01/03/26</text:p></table:table-cell><table:table-cell table:number-columns-repeated="2"/></table:table-row>
      <table:table-row table:number-rows-repeated="1048570"><table:table-cell table:number-columns-repeated="1024"/></table:table-row>
    </table:table>
    <table:table table:name="Two"><table:table-row><table:table-cell office:value-type="boolean" office:boolean-value="true"><text:p>TRUE</text:p></table:table-cell></table:table-row></table:table>
  </office:spreadsheet></office:body></office:document-content>`;
  const bytes = zipSync({ mimetype: strToU8('application/vnd.oasis.opendocument.spreadsheet'), 'content.xml': strToU8(content) });
  const { sheets } = readOds(bytes);
  assert.deepEqual(sheets.map((sheet) => sheet.name), ['Merit list', 'Two']);
  assert.deepEqual(sheets[0].rows, [['Roll', 'Name', 'Marks'], ['0071', 'Asha&  Rao', '88.5'], ['2026-03-01', '', ''], ['2026-03-01', '', '']]);
  assert.equal(sheets[0].columns, 3);
  assert.deepEqual(sheets[1].rows, [['TRUE']]);
});
