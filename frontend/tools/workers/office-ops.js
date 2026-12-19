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
  // The document as styled paragraphs, tables and pictures, for drawing pages.
  docModel(bytes) { return docxModel(bytes); },
  // kind: "xlsx" or "csv"; returns sheets of rows.
  table(bytes, { kind }) {
    if (kind === 'csv') { const { rows, columns } = readCsv(new TextDecoder().decode(bytes)); return { sheets: [{ name: 'CSV', rows, columns, truncated: false }] }; }
    return readXlsx(bytes);
  },
  toCsv(_, { rows }) { return { bytes: strToU8(writeCsv(rows)) }; },
  toXlsx(_, { sheets }) { return { bytes: writeXlsx(sheets) }; },
};

module.exports = { ops, docxText, docxModel, readXlsx, writeXlsx, readCsv, writeCsv, serialToDate, columnName, ToolError };
