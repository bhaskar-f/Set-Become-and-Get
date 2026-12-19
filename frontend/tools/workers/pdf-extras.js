/* Small PDF jobs: crop pages, read and clear document information, and pull the pictures out of a PDF.
   Plain functions on bytes, so tests run them in Node. */
const { PDFDocument, PDFName, PDFRawStream, PDFDict, PDFArray, PDFNumber, PDFString, PDFHexString } = require('pdf-lib');
const { zlibSync, unzlibSync, zipSync, strToU8 } = require('fflate');

class ExtraError extends Error { constructor(code, message) { super(message || code); this.code = code; } }

/* ---------- Crop ---------- */
// rect is given on the page as the reader sees it (u, v, w, h as 0-1 from the top left); view(page) gives that page's
// size and box; matrix(page) turns a point on the page as seen into the page's own coordinates.
function cropPages(doc, rect, targets, { pageView, displayMatrix }) {
  const pages = doc.getPages();
  for (const index of targets) {
    const page = pages[index];
    if (!page) throw new ExtraError('pages');
    const { width: DW, height: DH } = pageView(page);
    const [a, b, c, d, e, f] = displayMatrix(page);
    const at = (x, y) => [a * x + c * y + e, b * x + d * y + f];
    const p = at(rect.u * DW, rect.v * DH), q = at((rect.u + rect.w) * DW, (rect.v + rect.h) * DH);
    const x = Math.min(p[0], q[0]), y = Math.min(p[1], q[1]), w = Math.abs(p[0] - q[0]), h = Math.abs(p[1] - q[1]);
    if (w < 8 || h < 8) throw new ExtraError('small');
    page.setCropBox(x, y, w, h);
    page.setMediaBox(x, y, w, h);
    for (const key of ['TrimBox', 'BleedBox', 'ArtBox']) page.node.delete(PDFName.of(key));
  }
}

/* ---------- Document information ---------- */
const readText = (dict, key) => {
  const value = dict?.get(PDFName.of(key));
  return value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : '';
};
function getInfo(doc) {
  const info = doc.context.lookup(doc.context.trailerInfo.Info, PDFDict);
  return {
    title: readText(info, 'Title'), author: readText(info, 'Author'), subject: readText(info, 'Subject'), keywords: readText(info, 'Keywords'),
    creator: readText(info, 'Creator'), producer: readText(info, 'Producer'), created: readText(info, 'CreationDate'), modified: readText(info, 'ModDate'),
    xmp: doc.catalog.has(PDFName.of('Metadata')), pages: doc.getPageCount(),
  };
}
// fields: { title, author, subject, keywords } (empty text clears one); clear: remove everything about who made the file and when.
function setInfo(doc, fields, clear) {
  let info = doc.context.lookup(doc.context.trailerInfo.Info, PDFDict);
  if (!info) { info = doc.context.obj({}); doc.context.trailerInfo.Info = doc.context.register(info); }
  const names = { title: 'Title', author: 'Author', subject: 'Subject', keywords: 'Keywords' };
  for (const [field, key] of Object.entries(names)) {
    if (clear || fields?.[field] === '') info.delete(PDFName.of(key));
    else if (typeof fields?.[field] === 'string') info.set(PDFName.of(key), PDFHexString.fromText(fields[field]));
  }
  if (clear) for (const key of ['Creator', 'Producer', 'CreationDate', 'ModDate', 'Trapped']) info.delete(PDFName.of(key));
  if (clear) doc.catalog.delete(PDFName.of('Metadata'));
}

/* ---------- Pictures ---------- */
const CRC = (() => { const table = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; } return table; })();
const crc32 = (bytes) => { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
function png(width, height, colorType, idat, palette) {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width); view.setUint32(4, height); header[8] = 8; header[9] = colorType;
  const parts = [Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), chunk('IHDR', header)];
  if (palette) parts.push(chunk('PLTE', palette));
  parts.push(chunk('IDAT', idat), chunk('IEND', new Uint8Array(0)));
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}
const nameOf = (value) => (value instanceof PDFName ? value.decodeText() : null);
const numberOf = (value, fallback = 0) => (value instanceof PDFNumber ? value.asNumber() : fallback);
const filtersOf = (dict) => {
  const value = dict.lookup(PDFName.of('Filter'));
  if (value instanceof PDFArray) return value.asArray().map((item) => nameOf(dict.context.lookup(item)));
  return value ? [nameOf(value)] : [];
};

// One picture object to a file: { ext, bytes } or null when it is a kind this tool cannot save as a picture.
function pictureOf(stream) {
  const dict = stream.dict;
  const width = numberOf(dict.lookup(PDFName.of('Width'))), height = numberOf(dict.lookup(PDFName.of('Height')));
  const filters = filtersOf(dict);
  const space = dict.lookup(PDFName.of('ColorSpace'));
  const spaceName = nameOf(space) || (space instanceof PDFArray ? nameOf(dict.context.lookup(space.get(0))) : null);
  if (filters.length === 1 && filters[0] === 'DCTDecode') return spaceName === 'DeviceCMYK' ? null : { ext: 'jpg', bytes: stream.contents, width, height };
  if (filters.length !== 1 || filters[0] !== 'FlateDecode') return null;
  if (numberOf(dict.lookup(PDFName.of('BitsPerComponent')), 8) !== 8) return null;
  let colors, colorType, palette = null;
  if (spaceName === 'DeviceGray' || spaceName === 'CalGray') { colors = 1; colorType = 0; }
  else if (spaceName === 'DeviceRGB' || spaceName === 'CalRGB') { colors = 3; colorType = 2; }
  else if (spaceName === 'Indexed' && space instanceof PDFArray) {
    const base = dict.context.lookup(space.get(1));
    const baseName = nameOf(base) || (base instanceof PDFArray ? nameOf(dict.context.lookup(base.get(0))) : null);
    if (baseName !== 'DeviceRGB') return null;
    const table = dict.context.lookup(space.get(3));
    palette = table instanceof PDFRawStream ? table.contents : table?.asBytes?.();
    if (!palette) return null;
    colors = 1; colorType = 3;
  } else return null;
  const parms = dict.lookup(PDFName.of('DecodeParms'));
  const predictor = parms instanceof PDFDict ? numberOf(parms.lookup(PDFName.of('Predictor')), 1) : 1;
  if (predictor >= 10) {
    // The rows are already PNG-filtered: the same compressed data is the picture's pixel data.
    const columns = numberOf(parms.lookup(PDFName.of('Columns')), 1), parmColors = numberOf(parms.lookup(PDFName.of('Colors')), 1);
    if (columns !== width || parmColors !== colors) return null;
    return { ext: 'png', bytes: png(width, height, colorType, stream.contents, palette), width, height };
  }
  if (predictor !== 1) return null;
  const raw = unzlibSync(stream.contents);
  const row = width * colors;
  if (raw.length < row * height) return null;
  const rows = new Uint8Array((row + 1) * height);
  for (let y = 0; y < height; y++) rows.set(raw.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);
  return { ext: 'png', bytes: png(width, height, colorType, zlibSync(rows), palette), width, height };
}

// Every picture in the document of at least minSize pixels each way, in the order they are stored.
function extractPictures(doc, { minSize = 24 } = {}) {
  const found = [];
  let skipped = 0;
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream) || nameOf(object.dict.lookup(PDFName.of('Subtype'))) !== 'Image') continue;
    if (object.dict.has(PDFName.of('ImageMask'))) continue;
    const width = numberOf(object.dict.lookup(PDFName.of('Width'))), height = numberOf(object.dict.lookup(PDFName.of('Height')));
    if (width < minSize || height < minSize) continue;
    let picture = null;
    try { picture = pictureOf(object); } catch { picture = null; }
    if (picture) found.push(picture); else skipped++;
  }
  return { found, skipped };
}
function picturesZip(found) {
  const files = {};
  found.forEach((picture, index) => { files[`picture-${String(index + 1).padStart(2, '0')}.${picture.ext}`] = [picture.bytes, { level: 0 }]; });
  return zipSync(files);
}

/* ---------- A Word file from paragraphs ---------- */
const xmlText = (text) => String(text).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// paragraphs: [{ text, pageBreak }]; pageBreak starts the paragraph on a new page. Plain text only (no styles or tables).
function makeDocx(paragraphs) {
  if (!paragraphs.length) throw new ExtraError('empty');
  const body = paragraphs.map((paragraph) => `<w:p>${paragraph.pageBreak ? '<w:pPr><w:pageBreakBefore/></w:pPr>' : ''}<w:r><w:t xml:space="preserve">${xmlText(paragraph.text)}</w:t></w:r></w:p>`).join('');
  const files = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  };
  const entries = {};
  for (const [name, text] of Object.entries(files)) entries[name] = strToU8(text);
  return zipSync(entries);
}

module.exports = { makeDocx, ExtraError, cropPages, getInfo, setInfo, extractPictures, picturesZip };
