/* Image tools: writing and reading DPI in JPG and PNG files without touching the pixels. */
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { setDpi, readDpi, crc32, encodeBmp, encodeIco, jpegOrientation } = require('./tools/core/images.js');

// A 1 × 1 PNG, and a tiny JPG start (SOI + JFIF APP0 + EOI) like the ones browsers write.
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
const JFIF = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9]);
const NO_JFIF = Uint8Array.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x02, 0xff, 0xd9]);

test('crc32 matches zlib', () => {
  const bytes = Buffer.from('pHYs set become get');
  assert.equal(crc32(bytes), zlib.crc32(bytes));
});

test('JPG: DPI written into the JFIF header, nothing else changes', () => {
  assert.equal(readDpi(JFIF), null);
  const out = setDpi(JFIF, 300);
  assert.equal(out.length, JFIF.length);
  assert.equal(readDpi(out), 300);
  assert.deepEqual([...out.subarray(18)], [...JFIF.subarray(18)]);
});

test('JPG without a JFIF header gets one', () => {
  const out = setDpi(NO_JFIF, 200);
  assert.equal(out.length, NO_JFIF.length + 18);
  assert.equal(readDpi(out), 200);
  assert.deepEqual([...out.subarray(20)], [...NO_JFIF.subarray(2)]);
});

test('PNG: a valid pHYs chunk after IHDR, replaced on a second write', () => {
  const once = setDpi(PNG, 300);
  assert.equal(once.length, PNG.length + 21);
  assert.equal(readDpi(once), 300);
  // The chunk sits right after IHDR (8 signature + 25 IHDR bytes) and its CRC is right.
  assert.equal(Buffer.from(once.subarray(37, 41)).toString('latin1'), 'pHYs');
  assert.equal(Buffer.from(once).readUInt32BE(50), crc32(once.subarray(37, 50)));
  const twice = setDpi(once, 200);
  assert.equal(twice.length, once.length);
  assert.equal(readDpi(twice), 200);
});

test('other files are left alone', () => {
  assert.equal(setDpi(Uint8Array.from([1, 2, 3, 4]), 300), null);
  assert.equal(readDpi(Uint8Array.from([1, 2, 3, 4])), null);
});

test('BMP: bottom-up rows in blue, green, red order, padded to 4 bytes', () => {
  // 1 wide, 2 high: red on top, blue below.
  const bmp = encodeBmp(Uint8Array.from([255, 0, 0, 255, 0, 0, 255, 255]), 1, 2);
  assert.equal(bmp.length, 54 + 4 * 2);
  assert.deepEqual([...bmp.slice(0, 2)], [0x42, 0x4d]);
  assert.deepEqual([...bmp.slice(54)], [255, 0, 0, 0, 0, 0, 255, 0]);
});

test('ICO: one PNG behind a 22-byte header; 256 px is written as 0', () => {
  const ico = encodeIco(PNG, 256);
  assert.deepEqual([...ico.slice(0, 8)], [0, 0, 1, 0, 1, 0, 0, 0]);
  assert.equal(new DataView(ico.buffer).getUint32(14, true), PNG.length);
  assert.deepEqual([...ico.slice(22)], [...PNG]);
});

test('JPG orientation tag is read, and is 1 when there is none', () => {
  const exif = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0, 0xff, 0xd9]);
  assert.equal(jpegOrientation(exif), 6);
  assert.equal(jpegOrientation(JFIF), 1);
  assert.equal(jpegOrientation(PNG), 1);
});
