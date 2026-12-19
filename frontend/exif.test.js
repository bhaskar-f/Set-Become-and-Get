/* Reading and removing a photo's hidden details. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { PDFDocument } = require('pdf-lib');
const { read, strip } = require('./tools/core/exif.js');

const jpeg = new Uint8Array(fs.readFileSync(path.join(__dirname, 'e2e/fixtures/forty.jpg')));
// An Exif segment: camera make and model, the date, and a place (28.6139 N, 77.2090 E), little-endian.
function exifSegment() {
  const ascii = (text) => [...Buffer.from(`${text}\0`, 'latin1')];
  const entries = [];
  const heap = [];
  const header = 8, count0 = 5, ifd0Size = 2 + count0 * 12 + 4;
  let heapAt = header + ifd0Size;
  const put = (bytes) => { const at = heapAt; heap.push(...bytes); heapAt += bytes.length; return at; };
  const u16 = (n) => [n & 255, n >> 8], u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  const entry = (tag, type, n, value) => [...u16(tag), ...u16(type), ...u32(n), ...value];
  const make = ascii('TestCam'), model = ascii('Model 1');
  const makeAt = put(make), modelAt = put(model);
  const date = ascii('2026:03:05 10:20:30');
  // Exif sub-IFD and GPS IFD follow the heap.
  const exifIfdAt = heapAt; const exifIfd = [...u16(1), ...entry(0x9003, 2, date.length, u32(0)), ...u32(0)];
  const exifIfdSize = exifIfd.length; heapAt += exifIfdSize;
  const dateAt = heapAt; heapAt += date.length;
  const gpsIfdAt = heapAt;
  const rational = (n, d) => [...u32(n), ...u32(d)];
  const latAt = gpsIfdAt + 2 + 4 * 12 + 4, lonAt = latAt + 24;
  const gpsIfd = [...u16(4), ...entry(1, 2, 2, [78, 0, 0, 0]), ...entry(2, 5, 3, u32(latAt)), ...entry(3, 2, 2, [69, 0, 0, 0]), ...entry(4, 5, 3, u32(lonAt)), ...u32(0), ...rational(28, 1), ...rational(36, 1), ...rational(50040, 1000), ...rational(77, 1), ...rational(12, 1), ...rational(32400, 1000)];
  exifIfd.splice(2 + 8, 4, ...u32(dateAt));
  const ifd0 = [...u16(count0), ...entry(0x010f, 2, make.length, u32(makeAt)), ...entry(0x0110, 2, model.length, u32(modelAt)), ...entry(0x0112, 3, 1, [1, 0, 0, 0]), ...entry(0x8769, 4, 1, u32(exifIfdAt)), ...entry(0x8825, 4, 1, u32(gpsIfdAt)), ...u32(0)];
  const tiff = [0x49, 0x49, 42, 0, 8, 0, 0, 0, ...ifd0, ...heap, ...exifIfd, ...date, ...gpsIfd];
  const body = [...Buffer.from('Exif\0\0', 'latin1'), ...tiff];
  const length = body.length + 2;
  return new Uint8Array([0xff, 0xe1, length >> 8, length & 255, ...body]);
}
const withExif = () => { const segment = exifSegment(); const out = new Uint8Array(jpeg.length + segment.length); out.set(jpeg.subarray(0, 2)); out.set(segment, 2); out.set(jpeg.subarray(2), 2 + segment.length); return out; };

test('camera, date and place are read from a JPEG', () => {
  const info = read(withExif());
  assert.equal(info.kind, 'jpeg');
  assert.equal(info.hasDetails, true);
  assert.deepEqual([info.make, info.model, info.taken, info.orientation], ['TestCam', 'Model 1', '2026:03:05 10:20:30', 1]);
  assert.ok(Math.abs(info.gps.lat - 28.6139) < 0.001 && Math.abs(info.gps.lon - 77.209) < 0.001, JSON.stringify(info.gps));
});

test('a photo without details says so, and removing details leaves the picture bytes as they were', async () => {
  assert.equal(read(jpeg).hasDetails, false);
  const marked = withExif();
  const clean = strip(marked);
  assert.equal(read(clean).hasDetails, false);
  assert.equal(read(clean).gps, null);
  assert.ok(clean.length < marked.length);
  // Everything from the first picture-data marker on is identical, and the file still opens as a picture.
  assert.deepEqual(Buffer.from(clean), Buffer.from(jpeg));
  const doc = await PDFDocument.create();
  await doc.embedJpg(clean);
});

test('PNG text chunks and time stamps are found and removed', () => {
  const crcTable = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; }
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(8 + data.length + 4); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), 8 + data.length); return out; };
  const header = Buffer.alloc(13); header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 2;
  const png = (extra) => new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), ...extra, chunk('IDAT', zlib.deflateSync(Buffer.from([0, 255, 0, 0]))), chunk('IEND', Buffer.alloc(0))]));
  const marked = png([chunk('tEXt', Buffer.from('Author\0Someone')), chunk('tIME', Buffer.alloc(7))]);
  assert.equal(read(marked).hasDetails, true);
  assert.equal(read(marked).textChunks, 2);
  const clean = strip(marked);
  assert.equal(read(clean).hasDetails, false);
  assert.deepEqual(Buffer.from(clean), Buffer.from(png([])));
});

test('a file that is neither is refused for removal', () => {
  assert.throws(() => strip(new Uint8Array([1, 2, 3, 4])), /not a JPG or PNG/);
  assert.equal(read(new Uint8Array([1, 2, 3, 4])).kind, 'other');
});
