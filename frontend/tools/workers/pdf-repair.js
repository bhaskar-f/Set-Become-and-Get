/* Repair a damaged PDF. A PDF finds its objects through a table at the end of the file; when that table, the end of the
   file or the start is broken, most readers give up. This reads the whole file for objects ("12 0 obj ... endobj"),
   writes them again with a new table, and checks the result opens. Plain functions on bytes, so tests run them in Node. */
const { PDFDocument } = require('pdf-lib');

class RepairError extends Error { constructor(code, message) { super(message || code); this.code = code; } }

const latin1 = (bytes) => { let out = ''; for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return out; };
const encode = (text) => { const out = new Uint8Array(text.length); for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 255; return out; };

// The objects found in the file: Map(number -> { gen, start, end }), later copies replacing earlier ones.
function scanObjects(text) {
  const objects = new Map();
  const header = /(?:^|[\r\n\s])(\d{1,7})\s+(\d{1,5})\s+obj\b/g;
  let match;
  while ((match = header.exec(text))) {
    const start = match.index + match[0].indexOf(match[1]);
    const bodyStart = header.lastIndex;
    // A stream's data may hold anything, so it is skipped as a whole: from "stream" to the next "endstream".
    const streamAt = text.indexOf('stream', bodyStart);
    const endObjAt = text.indexOf('endobj', bodyStart);
    let end;
    if (streamAt !== -1 && (endObjAt === -1 || streamAt < endObjAt) && /^\s*>>\s*$|>>\s*$/.test(text.slice(bodyStart, streamAt))) {
      const endStream = text.indexOf('endstream', streamAt);
      if (endStream === -1) { end = text.length; }
      else { const after = text.indexOf('endobj', endStream); end = after === -1 ? endStream + 9 : after + 6; }
    } else if (endObjAt !== -1) end = endObjAt + 6;
    else {
      const nextHeader = text.slice(bodyStart).search(/\d{1,7}\s+\d{1,5}\s+obj\b/);
      end = nextHeader === -1 ? text.length : bodyStart + nextHeader;
    }
    objects.set(Number(match[1]), { gen: Number(match[2]), start, end });
    header.lastIndex = end;
  }
  return objects;
}

function rebuild(bytes) {
  const text = latin1(bytes);
  const objects = scanObjects(text);
  if (!objects.size) throw new RepairError('nothing');
  let root = null, info = null, hasStreamsOfObjects = false;
  for (const [number, object] of objects) {
    const body = text.slice(object.start, Math.min(object.end, object.start + 4000));
    if (/\/Type\s*\/ObjStm/.test(body)) hasStreamsOfObjects = true;
    if (/\/Type\s*\/Catalog\b/.test(body)) root = number;
    if (/\/(?:Producer|Title|Author|CreationDate)\s*[(<]/.test(body) && !/\/Type\s*\//.test(body)) info = number;
  }
  if (hasStreamsOfObjects) throw new RepairError('packed');
  if (!root) throw new RepairError('nothing');
  const chunks = [encode('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n')];
  let offset = chunks[0].length;
  const offsets = new Map();
  for (const [number, object] of [...objects.entries()].sort((a, b) => a[0] - b[0])) {
    let raw = text.slice(object.start, object.end);
    if (!/endobj\s*$/.test(raw)) raw += '\nendobj';
    raw += '\n';
    // Streams of cross-reference data belong to the old table.
    if (/\/Type\s*\/XRef\b/.test(raw.slice(0, 600))) continue;
    const piece = encode(raw);
    offsets.set(number, offset);
    chunks.push(piece);
    offset += piece.length;
  }
  const size = Math.max(...offsets.keys()) + 1;
  let table = `xref\n0 ${size}\n`;
  for (let n = 0; n < size; n++) table += offsets.has(n) ? `${String(offsets.get(n)).padStart(10, '0')} ${String(objects.get(n).gen).padStart(5, '0')} n \n` : '0000000000 65535 f \n';
  const trailer = `trailer\n<< /Size ${size} /Root ${root} ${objects.get(root).gen} R${info && offsets.has(info) ? ` /Info ${info} ${objects.get(info).gen} R` : ''} >>\nstartxref\n${offset}\n%%EOF\n`;
  chunks.push(encode(table + trailer));
  const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  return out;
}

// Returns { bytes, pages, mode: 'clean' | 'rebuilt' }.
async function repair(bytes) {
  if (/\/Encrypt\b/.test(latin1(bytes.subarray(Math.max(0, bytes.length - 4000))))) throw new RepairError('locked');
  const open = (data) => PDFDocument.load(data, { updateMetadata: false, throwOnInvalidObject: false });
  let mode = 'clean', doc;
  try { doc = await open(bytes); if (!doc.getPageCount()) throw new Error('no pages'); }
  catch (first) {
    if (/encrypt/i.test(`${first.name} ${first.message}`)) throw new RepairError('locked');
    mode = 'rebuilt';
    try { doc = await open(rebuild(bytes)); } catch (error) { if (error instanceof RepairError) throw error; throw new RepairError('unrepairable', error.message); }
    if (!doc.getPageCount()) throw new RepairError('unrepairable');
  }
  return { bytes: await doc.save({ useObjectStreams: true }), pages: doc.getPageCount(), mode };
}

module.exports = { repair, rebuild, RepairError };
