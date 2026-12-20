/* Word and Excel files for the file tools: read .docx text, read and write .xlsx, read and write CSV.
   A .docx or .xlsx is a zip of XML files; fflate opens the zip and small parsers read the XML, so no large
   library and nothing that needs eval (the tools pages forbid it). Plain functions on bytes, so tests run
   them in Node. Bundled by build.js into /tools/workers/office.worker.js. */
const { unzipSync, zipSync, strFromU8, strToU8 } = require('fflate');
const { docxModel } = require('./docx-model.js');

class ToolError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

function openZip(bytes) {
  try { return unzipSync(bytes); } catch (error) {
    throw new ToolError('unreadable', error.message);
  }
}
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, name) => {
  if (name[0] === '#') return String.fromCodePoint(name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1)));
  return ENTITIES[name] ?? match;
});
const encode = (text) => String(text).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])
  // Characters XML 1.0 cannot hold.
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const attribute = (tag, name) => { const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return match ? decode(match[1]) : null; };
const xmlFile = (files, name) => { const file = files[name]; return file ? strFromU8(file) : null; };

/* ---------- Word ---------- */
// Text of a .docx: paragraphs in order; table cells separated by tabs, rows by new lines.
function docxText(bytes) {
  const files = openZip(bytes);
  const xml = xmlFile(files, 'word/document.xml');
  if (xml === null) throw new ToolError('notWord');
  const body = xml.replace(/<w:(?:del|instrText|delText)\b[\s\S]*?<\/w:(?:del|instrText|delText)>/g, '');
  const paragraphs = [];
  // Rows of tables become one line each, cells joined by tabs.
  const parts = body.split(/(<w:tr\b[\s\S]*?<\/w:tr>)/);
  for (const part of parts) {
    if (part.startsWith('<w:tr')) {
      const cells = [...part.matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)].map(([cell]) => paragraphsOf(cell).join(' '));
      paragraphs.push(cells.join('\t'));
    } else paragraphs.push(...paragraphsOf(part));
  }
  const text = paragraphs.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const words = text ? (text.match(/[\p{L}\p{M}\p{N}]+(?:['’.-][\p{L}\p{M}\p{N}]+)*/gu) || []).length : 0;
  return { text, words, characters: [...text.replace(/\s/g, '')].length, paragraphs: paragraphs.filter((item) => item.trim()).length };
}
function paragraphsOf(xml) {
  return [...xml.matchAll(/<w:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:p>)/g)].map(([, inner = '']) => {
    let line = '';
    for (const [, text, mark] of inner.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/g)) {
      if (text !== undefined) line += decode(text);
      else line += mark === 'tab' ? '\t' : '\n';
    }
    return line;
  });
}


/* ---------- Changing the text of a .docx in place ---------- */
// The file's own XML is patched: each run keeps its font, size, colour and bold or italic. Letters you keep stay in
// their runs; new letters join the run next to them; removed letters leave the file. Paragraphs inside text boxes,
// headers and footers are not changed.
function matchChars(before, after) {
  const n = before.length, m = after.length;
  const source = new Array(m).fill(-1);
  if (n * m > 4e6) {
    let head = 0;
    while (head < n && head < m && before[head] === after[head]) head++;
    let tail = 0;
    while (tail < n - head && tail < m - head && before[n - 1 - tail] === after[m - 1 - tail]) tail++;
    for (let k = 0; k < head; k++) source[k] = k;
    for (let k = 0; k < tail; k++) source[m - 1 - k] = n - 1 - k;
    return source;
  }
  const width = m + 1;
  const table = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) table[i * width + j] = before[i] === after[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) { source[j] = i; i++; j++; } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++; else j++;
  }
  return source;
}
// Top-level paragraphs of the body, in order: { start, end } (end is after </w:p>), nested ones (text boxes) left out.
function topParagraphs(xml) {
  const list = [];
  let depth = 0, start = -1;
  for (const match of xml.matchAll(/<w:p\b[^>]*?(\/)?>|<\/w:p>/g)) {
    if (match[0] === '</w:p>') { depth--; if (depth === 0) list.push({ start, end: match.index + match[0].length, empty: false }); continue; }
    if (match[1]) { if (depth === 0) list.push({ start: match.index, end: match.index + match[0].length, empty: true }); continue; }
    if (depth === 0) start = match.index;
    depth++;
  }
  return list;
}
// The pieces of a paragraph that hold text, tabs or line breaks, outside nested paragraphs and deleted text.
function paragraphUnits(xml, paragraph) {
  const inner = xml.slice(paragraph.start, paragraph.end);
  const skip = [];
  let depth = 0, from = 0;
  for (const match of inner.matchAll(/<w:p\b[^>]*?(\/)?>|<\/w:p>/g)) {
    if (match[0] === '</w:p>') { depth--; if (depth === 1) skip.push([from, match.index + match[0].length]); continue; }
    if (match[1]) { if (depth === 1) skip.push([match.index, match.index + match[0].length]); continue; }
    depth++;
    if (depth === 2) from = match.index;
  }
  for (const match of inner.matchAll(/<w:(?:del|moveFrom)\b[^>]*>[\s\S]*?<\/w:(?:del|moveFrom)>/g)) skip.push([match.index, match.index + match[0].length]);
  const units = [];
  for (const match of inner.matchAll(/<w:t\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:t>)|<w:tab\s*\/>|<w:(?:br|cr)\s*\/>/g)) {
    if (skip.some(([a, b]) => match.index >= a && match.index < b)) continue;
    const kind = match[0].startsWith('<w:t ') || match[0].startsWith('<w:t>') ? 't' : match[0].startsWith('<w:tab') ? 'tab' : 'br';
    if (match[0].startsWith('<w:tbl') || match[0].startsWith('<w:tc')) continue;
    units.push({ kind, start: paragraph.start + match.index, end: paragraph.start + match.index + match[0].length, text: kind === 't' ? decode(match[1] || '') : kind === 'tab' ? '\t' : '\n' });
  }
  return units;
}
const unitText = (units) => units.map((unit) => unit.text).join('');
function docxParagraphs(bytes) {
  const files = openZip(bytes);
  const xml = xmlFile(files, 'word/document.xml');
  if (xml === null) throw new ToolError('notWord');
  const out = [];
  topParagraphs(xml).forEach((paragraph, index) => {
    if (paragraph.empty) return;
    const text = unitText(paragraphUnits(xml, paragraph));
    if (text.trim()) out.push({ index, text });
  });
  return { paragraphs: out };
}
const wtElement = (text) => `<w:t xml:space="preserve">${encode(text)}</w:t>`;
// Text with tabs and line breaks as the elements Word uses.
const textElements = (text) => text.split(/(\t|\n)/).map((part) => (part === '\t' ? '<w:tab/>' : part === '\n' ? '<w:br/>' : part ? wtElement(part) : '')).join('');
function rewriteParagraph(xml, paragraph, newText) {
  const units = paragraphUnits(xml, paragraph);
  const before = [...unitText(units)];
  const after = [...String(newText).replace(/\r\n?/g, '\n')];
  const source = matchChars(before, after);
  // Which unit each old letter belongs to.
  const owner = [];
  units.forEach((unit, index) => { for (let k = 0; k < [...unit.text].length; k++) owner.push(index); });
  const keptOld = new Set(source.filter((value) => value >= 0));
  const textUnits = units.map((unit, index) => (unit.kind === 't' ? index : -1)).filter((index) => index >= 0);
  const assigned = units.map(() => []);
  let lastUnit = -1;
  const pending = [];
  const nearest = (from) => {
    for (let k = from; k >= 0; k--) if (source[k] >= 0 && units[owner[source[k]]].kind === 't') return owner[source[k]];
    for (let k = from; k < source.length; k++) if (source[k] >= 0 && units[owner[source[k]]].kind === 't') return owner[source[k]];
    return textUnits.length ? textUnits[0] : -1;
  };
  after.forEach((char, j) => {
    if (source[j] >= 0) {
      const unit = owner[source[j]];
      if (units[unit].kind === 't') assigned[unit].push(char);
      lastUnit = unit;
    } else {
      const unit = nearest(j);
      if (unit >= 0) assigned[unit].push(char); else pending.push(char);
    }
  });
  // Rebuild from the end so the offsets stay right.
  const edits = [];
  units.forEach((unit, index) => {
    if (unit.kind === 't') edits.push({ start: unit.start, end: unit.end, text: assigned[index].length ? textElements(assigned[index].join('')) : '' });
    else {
      const first = units.slice(0, index).reduce((sum, item) => sum + [...item.text].length, 0);
      if (!keptOld.has(first)) edits.push({ start: unit.start, end: unit.end, text: '' });
    }
  });
  let text = xml;
  if (pending.length) {
    const close = paragraph.end - '</w:p>'.length;
    edits.push({ start: close, end: close, text: `<w:r>${textElements(pending.join(''))}</w:r>` });
  }
  for (const edit of edits.sort((a, b) => b.start - a.start)) text = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
  void lastUnit;
  return text;
}
function editDocx(bytes, { edits }) {
  const files = openZip(bytes);
  let xml = xmlFile(files, 'word/document.xml');
  if (xml === null) throw new ToolError('notWord');
  const paragraphs = topParagraphs(xml);
  const byIndex = new Map();
  for (const edit of edits) {
    if (!paragraphs[edit.index] || paragraphs[edit.index].empty) throw new ToolError('range');
    byIndex.set(edit.index, edit.text);
  }
  // From the last paragraph to the first, so earlier offsets do not move.
  for (const index of [...byIndex.keys()].sort((a, b) => b - a)) xml = rewriteParagraph(xml, topParagraphs(xml)[index], byIndex.get(index));
  files['word/document.xml'] = strToU8(xml);
  return { bytes: zipSync(files, { level: 6 }) };
}

/* ---------- Excel (.xlsx) ---------- */
// "B12" → column 1 (0-based)
const columnIndex = (ref) => {
  let n = 0;
  for (const char of ref.replace(/\d+$/, '')) n = n * 26 + (char.charCodeAt(0) - 64);
  return n - 1;
};
const columnName = (index) => { let name = ''; for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name; return name; };
const BUILT_IN_DATES = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
// Excel counts days from 1899-12-30 (with its 1900 leap-year quirk folded in).
function serialToDate(serial) {
  const ms = Math.round((serial - 25569) * 86400000);
  const date = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  const day = `${pad(date.getUTCDate())}-${pad(date.getUTCMonth() + 1)}-${date.getUTCFullYear()}`;
  const seconds = date.getUTCHours() * 3600 + date.getUTCMinutes() * 60 + date.getUTCSeconds();
  return seconds ? `${day} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}` : day;
}
// Which cell styles are dates: style index → true.
function dateStyles(files) {
  const xml = xmlFile(files, 'xl/styles.xml');
  if (!xml) return [];
  const custom = new Map([...xml.matchAll(/<numFmt\b[^>]*>/g)].map(([tag]) => [Number(attribute(tag, 'numFmtId')), attribute(tag, 'formatCode') || '']));
  const isDate = (id) => BUILT_IN_DATES.has(id) || (custom.has(id) && /[dmyh]/i.test(custom.get(id).replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')));
  const xfs = (xml.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/) || [''])[0];
  return [...xfs.matchAll(/<xf\b[^>]*>/g)].map(([tag]) => isDate(Number(attribute(tag, 'numFmtId') || 0)));
}
// A number as a person would read it: no float noise like 0.30000000000000004.
const tidyNumber = (value) => { const n = Number(value); return Number.isFinite(n) ? String(Number(n.toPrecision(15))) : value; };

function readXlsx(bytes, { maxRows = 200000 } = {}) {
  const files = openZip(bytes);
  const workbook = xmlFile(files, 'xl/workbook.xml');
  if (workbook === null) throw new ToolError(files['word/document.xml'] ? 'notExcel' : 'unreadable');
  const shared = [];
  const sharedXml = xmlFile(files, 'xl/sharedStrings.xml');
  if (sharedXml) for (const [, item] of sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(textOf(item));
  const dates = dateStyles(files);
  const rels = xmlFile(files, 'xl/_rels/workbook.xml.rels') || '';
  const targets = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => [attribute(tag, 'Id'), attribute(tag, 'Target')]));
  const sheets = [];
  for (const [tag] of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attribute(tag, 'name') || `Sheet${sheets.length + 1}`;
    let target = targets.get(attribute(tag, 'r:id')) || `worksheets/sheet${sheets.length + 1}.xml`;
    target = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    const xml = xmlFile(files, target);
    if (xml === null) continue;
    sheets.push({ name, ...sheetRows(xml, shared, dates, maxRows) });
  }
  if (!sheets.length) throw new ToolError('unreadable');
  return { sheets };
}
// An OpenDocument spreadsheet (.ods: what Google Sheets, LibreOffice and WPS also save). content.xml holds
// table:table elements of rows and cells; repeated rows and cells are written once with a count.
function readOds(bytes, { maxRows = 200000 } = {}) {
  const files = openZip(bytes);
  const content = xmlFile(files, 'content.xml');
  if (content === null) throw new ToolError(files['word/document.xml'] ? 'notExcel' : files['xl/workbook.xml'] ? 'unreadable' : 'unreadable');
  const sheets = [];
  for (const [, tableTag, inner] of content.matchAll(/(<table:table\b[^>]*>)([\s\S]*?)<\/table:table>/g)) {
    const rows = [];
    let width = 0, truncated = false, blank = 0;
    for (const [, rowTag, rowInner = ''] of inner.matchAll(/(<table:table-row\b[^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g)) {
      const row = [];
      for (const [, cellTag, cellInner = ''] of rowInner.matchAll(/(<table:(?:covered-)?table-cell\b[^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g)) {
        const type = attribute(cellTag, 'office:value-type');
        let value = '';
        if (type === 'float' || type === 'percentage' || type === 'currency') value = tidyNumber(attribute(cellTag, 'office:value') ?? '');
        else if (type === 'date') value = (attribute(cellTag, 'office:date-value') || '').replace(/T00:00:00$/, '');
        else if (type === 'boolean') value = attribute(cellTag, 'office:boolean-value') === 'true' ? 'TRUE' : 'FALSE';
        else value = [...cellInner.matchAll(/<text:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/text:p>)/g)].map(([, p = '']) => decode(p.replace(/<text:s\b[^>]*\/>/g, (tag) => ' '.repeat(Math.min(Number(attribute(tag, 'text:c')) || 1, 1000))).replace(/<text:tab\b[^>]*\/>/g, '\t').replace(/<text:line-break\b[^>]*\/>/g, '\n').replace(/<[^>]+>/g, ''))).join('\n');
        const times = Math.min(Number(attribute(cellTag, 'table:number-columns-repeated')) || 1, 16384);
        for (let k = 0; k < times; k++) row.push(value);
      }
      // A blank run at the end of a row (a spreadsheet often repeats empty cells to the last column) is dropped.
      while (row.length && row[row.length - 1] === '') row.pop();
      const times = Number(attribute(rowTag, 'table:number-rows-repeated')) || 1;
      // Empty rows are only counted: they are added when a filled row comes after them (a sheet ends with a million).
      if (!row.length) { blank += times; continue; }
      for (; blank > 0 && rows.length < maxRows; blank--) rows.push([]);
      for (let k = 0; k < times; k++) {
        if (rows.length >= maxRows) { truncated = true; break; }
        rows.push(k ? row.slice() : row);
      }
      width = Math.max(width, row.length);
      if (truncated || rows.length >= maxRows) { truncated = truncated || blank > 0; break; }
    }
    for (const row of rows) while (row.length < width) row.push('');
    sheets.push({ name: attribute(tableTag, 'table:name') || `Sheet${sheets.length + 1}`, rows, columns: width, truncated });
  }
  if (!sheets.length) throw new ToolError('unreadable');
  return { sheets };
}
function textOf(xml) {
  // Rich text runs and plain text; phonetic hints (rPh) are left out.
  return [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(([, text]) => decode(text)).join('');
}
function sheetRows(xml, shared, dates, maxRows) {
  const rows = [];
  let width = 0;
  let truncated = false;
  const data = (xml.match(/<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>/) || ['', ''])[1];
  let nextRow = 0;
  for (const [, rowTag, rowInner = ''] of data.matchAll(/(<row\b[^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const number = Number(attribute(rowTag, 'r')) || nextRow + 1;
    nextRow = number;
    if (number > maxRows) { truncated = true; break; }
    const row = [];
    let nextColumn = 0;
    for (const [, cellTag, inner = ''] of rowInner.matchAll(/(<c\b[^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attribute(cellTag, 'r');
      const column = ref ? columnIndex(ref) : nextColumn;
      nextColumn = column + 1;
      const type = attribute(cellTag, 't');
      const style = Number(attribute(cellTag, 's') || 0);
      const raw = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let value = '';
      if (type === 's') value = shared[Number(raw)] ?? '';
      else if (type === 'inlineStr') value = textOf(inner);
      else if (type === 'b') value = raw === '1' ? 'TRUE' : raw === '0' ? 'FALSE' : '';
      else if (type === 'str' || type === 'e') value = raw === undefined ? '' : decode(raw);
      else if (raw !== undefined) value = dates[style] && Number.isFinite(Number(raw)) ? serialToDate(Number(raw)) : tidyNumber(decode(raw));
      row[column] = value;
    }
    for (let index = 0; index < row.length; index++) if (row[index] === undefined) row[index] = '';
    // Empty rows in between keep their place, so row numbers match Excel.
    while (rows.length < number - 1) rows.push([]);
    rows.push(row);
    width = Math.max(width, row.length);
  }
  // Trailing empty rows and cells are dropped.
  while (rows.length && rows[rows.length - 1].every((cell) => cell === '')) rows.pop();
  return { rows, columns: width, truncated };
}

// One or more sheets of text cells → .xlsx bytes. Numbers stay numbers unless they would lose something
// (leading zeros such as roll numbers "0071", very long digit runs such as Aadhaar or phone numbers).
const looksNumeric = (value) => /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(value);
function writeXlsx(sheets) {
  const names = new Set();
  const safeName = (name, index) => {
    let clean = String(name || `Sheet${index + 1}`).replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || `Sheet${index + 1}`;
    while (names.has(clean.toLowerCase())) clean = `${clean.slice(0, 28)} ${index + 1}`;
    names.add(clean.toLowerCase());
    return clean;
  };
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet, index) => `<sheet name="${encode(safeName(sheet.name, index))}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')}</Relationships>`,
  };
  sheets.forEach((sheet, index) => {
    const rows = sheet.rows.map((row, r) => `<row r="${r + 1}">${row.map((value, c) => {
      const text = String(value ?? '');
      if (text === '') return '';
      const ref = `${columnName(c)}${r + 1}`;
      return looksNumeric(text) ? `<c r="${ref}"><v>${text}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${encode(text)}</t></is></c>`;
    }).join('')}</row>`).join('');
    files[`xl/worksheets/sheet${index + 1}.xml`] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`;
  });
  const entries = {};
  for (const [name, text] of Object.entries(files)) entries[name] = strToU8(text);
  return zipSync(entries, { level: 6 });
}


/* ---------- Changing cells of an .xlsx in place ---------- */
// The file's own XML is patched, so styles, widths, merged cells and other sheets stay as they are. A value that
// replaces text is also removed from the shared strings when nothing else uses it, so the old words are gone.
function sheetPaths(files) {
  const workbook = xmlFile(files, 'xl/workbook.xml');
  if (workbook === null) throw new ToolError(files['word/document.xml'] ? 'notExcel' : 'unreadable');
  const rels = xmlFile(files, 'xl/_rels/workbook.xml.rels') || '';
  const targets = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => [attribute(tag, 'Id'), attribute(tag, 'Target')]));
  const out = [];
  for (const [tag] of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    let target = targets.get(attribute(tag, 'r:id')) || `worksheets/sheet${out.length + 1}.xml`;
    target = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    out.push(target);
  }
  return out;
}
const cellXml = (ref, style, value) => {
  const s = style ? ` s="${style}"` : '';
  const text = String(value ?? '');
  if (text === '') return `<c r="${ref}"${s}/>`;
  if (looksNumeric(text)) return `<c r="${ref}"${s}><v>${text}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${encode(text)}</t></is></c>`;
};
// edits: [{ row, col, value }], zero-based. Returns the new XML, the shared strings it stopped using, and whether a formula was replaced.
function patchSheet(xml, edits) {
  const freed = new Set();
  let formula = false;
  const open = xml.match(/<sheetData\b[^>]*?(\/)?>/);
  if (!open) throw new ToolError('unreadable');
  const startAt = open.index;
  let dataEnd, inner = '';
  if (open[1]) dataEnd = startAt + open[0].length;
  else { const close = xml.indexOf('</sheetData>', startAt); dataEnd = close + '</sheetData>'.length; inner = xml.slice(startAt + open[0].length, close); }
  const rows = new Map();
  for (const [, tag, body = ''] of inner.matchAll(/(<row\b[^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const number = Number(attribute(tag, 'r'));
    const cells = [];
    for (const [whole, cellTag] of body.matchAll(/(<c\b[^>]*?)(?:\/>|>[\s\S]*?<\/c>)/g)) cells.push({ col: columnIndex(attribute(cellTag, 'r') || 'A1'), xml: whole, tag: cellTag });
    rows.set(number, { tag, cells });
  }
  let maxRow = 0, maxCol = 0;
  for (const edit of edits) {
    const number = edit.row + 1;
    if (!rows.has(number)) rows.set(number, { tag: `<row r="${number}"`, cells: [] });
    const row = rows.get(number);
    row.tag = row.tag.replace(/\sspans="[^"]*"/, '');
    const ref = `${columnName(edit.col)}${number}`;
    const at = row.cells.findIndex((cell) => cell.col === edit.col);
    let style = null;
    if (at >= 0) {
      const old = row.cells[at];
      style = attribute(old.tag, 's');
      if (attribute(old.tag, 't') === 's') { const index = (old.xml.match(/<v>(\d+)<\/v>/) || [])[1]; if (index !== undefined) freed.add(Number(index)); }
      if (/<f\b/.test(old.xml)) formula = true;
    }
    const made = { col: edit.col, xml: cellXml(ref, style, edit.value) };
    made.tag = made.xml.match(/<c\b[^>]*?(?=\/?>)/)[0];
    if (at >= 0) row.cells[at] = made;
    else { row.cells.push(made); row.cells.sort((a, b) => a.col - b.col); }
    maxRow = Math.max(maxRow, number); maxCol = Math.max(maxCol, edit.col);
  }
  const body = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => (row.cells.length ? `${row.tag}>${row.cells.map((cell) => cell.xml).join('')}</row>` : `${row.tag}/>`)).join('');
  let out = `${xml.slice(0, startAt)}<sheetData>${body}</sheetData>${xml.slice(dataEnd)}`;
  out = out.replace(/<dimension\b[^>]*ref="([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?"[^>]*\/>/, (whole, c1, r1, c2, r2) => {
    const lastCol = Math.max(columnIndex(`${c2 || c1}1`), maxCol);
    const lastRow = Math.max(Number(r2 || r1), maxRow);
    return `<dimension ref="${c1}${r1}:${columnName(lastCol)}${lastRow}"/>`;
  });
  return { xml: out, freed, formula };
}
function editXlsx(bytes, { edits }) {
  const files = openZip(bytes);
  const paths = sheetPaths(files);
  const bySheet = new Map();
  for (const edit of edits) {
    if (!paths[edit.sheet] || !(edit.row >= 0 && edit.row < 1048576 && edit.col >= 0 && edit.col < 16384)) throw new ToolError('range');
    if (!bySheet.has(edit.sheet)) bySheet.set(edit.sheet, []);
    bySheet.get(edit.sheet).push(edit);
  }
  const freed = new Set();
  let formula = false;
  for (const [sheet, list] of bySheet) {
    const xml = xmlFile(files, paths[sheet]);
    if (xml === null) throw new ToolError('unreadable');
    const patched = patchSheet(xml, list);
    files[paths[sheet]] = strToU8(patched.xml);
    patched.freed.forEach((index) => freed.add(index));
    formula = formula || patched.formula;
  }
  // Shared strings nothing points to any more are emptied.
  const sharedXml = xmlFile(files, 'xl/sharedStrings.xml');
  if (sharedXml && freed.size) {
    const used = new Set();
    for (const path of paths) for (const [whole] of (xmlFile(files, path) || '').matchAll(/<c\b[^>]*\bt="s"[^>]*>[\s\S]*?<\/c>/g)) { const index = (whole.match(/<v>(\d+)<\/v>/) || [])[1]; if (index !== undefined) used.add(Number(index)); }
    let position = -1;
    files['xl/sharedStrings.xml'] = strToU8(sharedXml.replace(/<si\b[^>]*?(?:\/>|>[\s\S]*?<\/si>)/g, (whole) => { position++; return freed.has(position) && !used.has(position) ? '<si><t></t></si>' : whole; }));
  }
  if (formula) {
    // A replaced formula must not stay in the calculation chain, and Excel recalculates the rest when it opens the file.
    delete files['xl/calcChain.xml'];
    const types = xmlFile(files, '[Content_Types].xml');
    if (types) files['[Content_Types].xml'] = strToU8(types.replace(/<Override\b[^>]*calcChain[^>]*\/>/g, ''));
    const rels = xmlFile(files, 'xl/_rels/workbook.xml.rels');
    if (rels) files['xl/_rels/workbook.xml.rels'] = strToU8(rels.replace(/<Relationship\b[^>]*calcChain[^>]*\/>/g, ''));
    let book = xmlFile(files, 'xl/workbook.xml');
    if (/<calcPr\b/.test(book)) book = book.replace(/<calcPr\b([^>]*?)(\/?)>/, (whole, attrs, end) => `<calcPr${attrs.replace(/\sfullCalcOnLoad="[^"]*"/, '')} fullCalcOnLoad="1"${end}>`);
    else book = book.replace(/(<oleSize\b|<customWorkbookViews\b|<pivotCaches\b|<extLst\b|<\/workbook>)/, '<calcPr fullCalcOnLoad="1"/>$1');
    files['xl/workbook.xml'] = strToU8(book);
  }
  return { bytes: zipSync(files, { level: 6 }), formula };
}

/* ---------- CSV ---------- */
// Reads CSV text (comma, semicolon or tab, guessed from the first line); quotes as in RFC 4180.
function readCsv(text) {
  text = String(text).replace(/^﻿/, '');
  const first = text.slice(0, text.search(/\r?\n|$/));
  const counts = [',', ';', '\t'].map((mark) => [mark, first.split(mark).length]);
  const separator = counts.sort((a, b) => b[1] - a[1])[0][1] > 1 ? counts[0][0] : ',';
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"') { if (text[index + 1] === '"') { field += '"'; index++; } else quoted = false; }
      else field += char;
    } else if (char === '"' && field === '') quoted = true;
    else if (char === separator) { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += char;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  while (rows.length && rows[rows.length - 1].every((cell) => cell === '')) rows.pop();
  return { rows, columns: Math.max(0, ...rows.map((item) => item.length)), separator };
}
// Rows → CSV text with a byte-order mark, so Excel opens Hindi and Bengali text correctly.
function writeCsv(rows) {
  const cell = (value) => { const text = String(value ?? ''); return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
  return `﻿${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

/* ---------- Jobs the worker runs ---------- */
const ops = {
  docx(bytes) { return docxText(bytes); },
  docxParagraphs(bytes) { return docxParagraphs(bytes); },
  editDocx(bytes, args) { return editDocx(bytes, args); },
  // The document as styled paragraphs, tables and pictures, for drawing pages.
  docModel(bytes) { return docxModel(bytes); },
  // kind: "xlsx", "ods" or "csv"; returns sheets of rows.
  table(bytes, { kind }) {
    if (kind === 'csv') { const { rows, columns } = readCsv(new TextDecoder().decode(bytes)); return { sheets: [{ name: 'CSV', rows, columns, truncated: false }] }; }
    return kind === 'ods' ? readOds(bytes) : readXlsx(bytes);
  },
  toCsv(_, { rows }) { return { bytes: strToU8(writeCsv(rows)) }; },
  /* Several tables into one .xlsx. files: [{ name, sheets: [{ name, rows }] }].
     mode "sheets": every sheet of every file becomes a sheet. mode "stack": the rows of all sheets one under the other
     in one sheet; with header, the first row is kept once (later files' identical first rows are dropped);
     sourceColumn adds the file name as the first column. */
  mergeTables(_, { files, mode, header = true, sourceColumn = false }) {
    if (!files || !files.length) throw new ToolError('notTable');
    if (mode === 'sheets') {
      const sheets = [];
      for (const file of files) {
        const base = String(file.name).replace(/\.[a-z0-9]+$/i, '');
        for (const sheet of file.sheets) sheets.push({ name: file.sheets.length === 1 ? base : `${base} ${sheet.name}`, rows: sheet.rows });
      }
      return { bytes: writeXlsx(sheets), sheets: sheets.length };
    }
    const rows = [];
    let top = null;
    let count = 0;
    for (const file of files) {
      for (const sheet of file.sheets) {
        sheet.rows.forEach((row, index) => {
          if (header && index === 0) {
            if (top === null) { top = row; rows.push(sourceColumn ? ['Source file', ...row] : row.slice()); return; }
            if (row.length === top.length && row.every((cell, at) => cell === top[at])) return;
          }
          if (row.every((cell) => cell === '') ) return;
          rows.push(sourceColumn ? [file.name, ...row] : row.slice());
          count++;
        });
      }
    }
    return { bytes: writeXlsx([{ name: 'Merged', rows }]), rows: count, sheets: 1 };
  },
  toXlsx(_, { sheets }) { return { bytes: writeXlsx(sheets) }; },
  editXlsx(bytes, args) { return editXlsx(bytes, args); },
};

module.exports = { readOds, editXlsx, editDocx, docxParagraphs, ops, docxText, docxModel, readXlsx, writeXlsx, readCsv, writeCsv, serialToDate, columnName, ToolError };
