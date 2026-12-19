/* Lanczos enlarging and sharpening. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { resize, sharpen } = require('./tools/core/resample.js');

const gradient = (w, h) => { const p = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; p[o] = x * 255 / (w - 1); p[o + 1] = y * 255 / (h - 1); p[o + 2] = 128; p[o + 3] = 255; } return p; };

test('enlarging a smooth gradient stays smooth and keeps its colours', async () => {
  const out = await resize(gradient(8, 6), 8, 6, 32, 24);
  assert.equal(out.length, 32 * 24 * 4);
  assert.ok(Math.abs(out[0] - 0) < 8 && Math.abs(out[(0 * 32 + 31) * 4] - 255) < 8, 'left and right ends of the red ramp');
  for (let x = 1; x < 32; x++) assert.ok(out[(12 * 32 + x) * 4] >= out[(12 * 32 + x - 1) * 4] - 3, 'ramp keeps rising');
  assert.ok(out.every((value, i) => i % 4 !== 3 || value === 255), 'alpha stays opaque');
});

test('a hard edge stays sharp when enlarged, and an even colour does not change', async () => {
  const w = 10, h = 4, src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; src[o] = src[o + 1] = src[o + 2] = x < 5 ? 0 : 255; src[o + 3] = 255; }
  const big = await resize(src, w, h, 40, 16);
  assert.ok(big[(8 * 40 + 14) * 4] < 40 && big[(8 * 40 + 25) * 4] > 215, 'dark left, light right, a quick change in between');
  const flat = await resize(new Uint8ClampedArray(w * h * 4).fill(100), w, h, 30, 12);
  assert.ok(flat.every((value, i) => i % 4 === 3 || Math.abs(value - 100) <= 1));
});

test('making smaller works too, and sharpening raises contrast at an edge only', async () => {
  const small = await resize(gradient(40, 40), 40, 40, 10, 10);
  assert.equal(small.length, 400);
  const src = new Uint8ClampedArray(5 * 5 * 4).fill(120);
  for (let y = 0; y < 5; y++) for (let x = 3; x < 5; x++) { const o = (y * 5 + x) * 4; src[o] = src[o + 1] = src[o + 2] = 180; }
  const sharp = sharpen(src, 5, 5, 1);
  assert.ok(sharp[(2 * 5 + 2) * 4] < 120 && sharp[(2 * 5 + 3) * 4] > 180);
  assert.equal(sharp[(2 * 5 + 1) * 4], 120);
  assert.equal(sharpen(src, 5, 5, 0), src);
});
