/* Finding the corners of a sheet of paper in a photo. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { detectCorners } = require('./tools/core/corners.js');

// A wooden-looking table with a sheet on it (corners in pixels, clockwise from top left), text lines on the sheet.
function photo(w, h, sheet, { paper = [240, 238, 232], table = [110, 80, 55], dark = false } = {}) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  const inside = (x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const a = sheet[i], b = sheet[(i + 1) % 4]; const cross = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); if (cross) { if (s && Math.sign(cross) !== s) return false; s = Math.sign(cross); } } return true; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    let c = inside(x, y) ? paper : table;
    if (inside(x, y) && y % 17 < 3 && x % 50 < 40) c = [40, 40, 40]; // printed lines
    if (dark) c = c === paper ? table : (c === table ? paper : c);
    const noise = ((x * 7 + y * 13) % 9) - 4;
    rgba[o] = c[0] + noise; rgba[o + 1] = c[1] + noise; rgba[o + 2] = c[2] + noise; rgba[o + 3] = 255;
  }
  return rgba;
}
const near = (found, truth, w, h, tolerance = 0.03) => found.every(([u, v], i) => Math.abs(u * w - truth[i][0]) < tolerance * w && Math.abs(v * h - truth[i][1]) < tolerance * h);

test('a tilted white sheet on a table: the four corners are found', () => {
  const w = 300, h = 400, sheet = [[50, 60], [250, 40], [270, 340], [30, 360]];
  const found = detectCorners(photo(w, h, sheet), w, h);
  assert.ok(found, 'a sheet was found');
  assert.ok(near(found, sheet, w, h), JSON.stringify(found));
});

test('a landscape photo and a straight sheet', () => {
  const w = 400, h = 300, sheet = [[40, 30], [360, 30], [360, 270], [40, 270]];
  const found = detectCorners(photo(w, h, sheet), w, h);
  assert.ok(near(found, sheet, w, h));
});

test('a light table with a darker sheet still works', () => {
  const w = 300, h = 300, sheet = [[60, 50], [240, 70], [230, 250], [50, 240]];
  const found = detectCorners(photo(w, h, sheet, { paper: [60, 60, 70], table: [225, 225, 220] }), w, h);
  assert.ok(found && near(found, sheet, w, h));
});

test('nothing sheet-like gives no answer, so the page keeps its default corners', () => {
  const w = 200, h = 200;
  const flat = new Uint8ClampedArray(w * h * 4).fill(128);
  assert.equal(detectCorners(flat, w, h), null);
  // A small bright speck is not a sheet.
  const speck = photo(w, h, [[90, 90], [110, 90], [110, 110], [90, 110]]);
  assert.equal(detectCorners(speck, w, h), null);
});
