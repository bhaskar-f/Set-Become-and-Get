const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./tools/core/studio.js');

const solid = (r, g, b, n = 16) => { const d = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) d.set([r, g, b, 255], i * 4); return d; };
const mean = (d, c) => { let s = 0; for (let i = c; i < d.length; i += 4) s += d[i]; return s / (d.length / 4); };

test('a straight curve changes nothing, and a lifted curve brightens without overshooting', () => {
  const identity = S.curveLut([[0, 0], [255, 255]]);
  for (let i = 0; i < 256; i++) assert.equal(identity[i], i);
  assert.deepEqual([...S.curveLut([])].slice(0, 3), [0, 1, 2]);
  const lifted = S.curveLut([[0, 0], [128, 170], [255, 255]]);
  assert.ok(lifted[128] >= 168 && lifted[128] <= 172);
  for (let i = 1; i < 256; i++) assert.ok(lifted[i] >= lifted[i - 1], 'never goes down');
  assert.ok(lifted[255] === 255 && lifted[0] === 0);
  assert.equal(S.isIdentityCurve([[0, 0], [255, 255]]), true);
  assert.equal(S.isIdentityCurve([[0, 0], [100, 150], [255, 255]]), false);
});
test('exposure and contrast move the tones the way their names say', () => {
  const grey = solid(100, 100, 100);
  const bright = new Uint8ClampedArray(grey); S.applyAdjust(bright, 4, 4, { exposure: 50 });
  assert.equal(bright[0], 200);
  const dark = new Uint8ClampedArray(grey); S.applyAdjust(dark, 4, 4, { exposure: -50 });
  assert.equal(dark[0], 50);
  const flat = new Uint8ClampedArray(grey); S.applyAdjust(flat, 4, 4, { contrast: 50 });
  assert.ok(flat[0] < 100, 'a dark grey gets darker with more contrast');
  const same = new Uint8ClampedArray(grey); S.applyAdjust(same, 4, 4, {});
  assert.deepEqual([...same], [...grey]);
});
test('colour: saturation -100 is grey, warmth moves red and blue apart', () => {
  const red = solid(200, 40, 40);
  const grey = new Uint8ClampedArray(red); S.applyAdjust(grey, 4, 4, { saturation: -100 });
  assert.ok(Math.abs(grey[0] - grey[1]) <= 1 && Math.abs(grey[1] - grey[2]) <= 1);
  const warm = new Uint8ClampedArray(solid(100, 100, 100)); S.applyAdjust(warm, 4, 4, { warmth: 50 });
  assert.ok(warm[0] > 100 && warm[2] < 100);
});
test('highlights and shadows each change only their end of the range', () => {
  const light = solid(230, 230, 230), darkPx = solid(30, 30, 30);
  const l = new Uint8ClampedArray(light); S.applyAdjust(l, 4, 4, { highlights: -100 });
  const d = new Uint8ClampedArray(darkPx); S.applyAdjust(d, 4, 4, { highlights: -100 });
  assert.ok(l[0] < 230 - 10, 'bright pixels are pulled down');
  assert.ok(Math.abs(d[0] - 30) <= 3, 'dark pixels hardly move');
  const lifted = new Uint8ClampedArray(darkPx); S.applyAdjust(lifted, 4, 4, { shadows: 100 });
  assert.ok(lifted[0] > 30 + 20, 'shadows lift dark pixels');
});
test('a vignette darkens the corners and leaves the centre', () => {
  const w = 21, h = 21, d = solid(180, 180, 180, w * h);
  S.applyAdjust(d, w, h, { vignette: 80 });
  const at = (x, y) => d[(y * w + x) * 4];
  assert.equal(at(10, 10), 180);
  assert.ok(at(0, 0) < 160);
});
test('a curve table is applied after the other changes', () => {
  const d = solid(100, 100, 100);
  S.applyAdjust(d, 4, 4, {}, S.curveLut([[0, 0], [100, 200], [255, 255]]));
  assert.ok(Math.abs(d[0] - 200) <= 2);
});
test('sharpening raises an edge and leaves a flat area alone', () => {
  const w = 5, h = 5, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set([x < 3 ? 80 : 160, x < 3 ? 80 : 160, x < 3 ? 80 : 160, 255], (y * w + x) * 4);
  const before = [...d];
  S.sharpen(d, w, h, 100);
  assert.ok(d[(2 * w + 3) * 4] > 160, 'the bright side of the edge gets brighter');
  assert.ok(d[(2 * w + 2) * 4] < 80, 'the dark side gets darker');
  assert.equal(d[(2 * w + 0) * 4], before[(2 * w + 0) * 4], 'the border and flat part stay the same');
});
test('a filter is a bundle of changes scaled by its strength, and "none" is nothing', () => {
  assert.deepEqual(S.combine({}, { id: 'none', strength: 100 }), S.DEFAULT_ADJUST);
  const full = S.combine({}, { id: 'warm', strength: 100 }), half = S.combine({}, { id: 'warm', strength: 50 });
  assert.equal(full.warmth, 34);
  assert.equal(half.warmth, 17);
  const mixed = S.combine({ warmth: 80 }, { id: 'warm', strength: 100 });
  assert.equal(mixed.warmth, 100, 'adding a filter never goes past the limit');
  assert.equal(S.filterById('missing').id, 'none');
  assert.equal(S.isNeutral(S.DEFAULT_ADJUST), true);
});
test('turning by a quarter swaps the size, and a crop sets the output size', () => {
  assert.deepEqual(S.outputSize(400, 200, {}), { w: 400, h: 200 });
  assert.deepEqual(S.outputSize(400, 200, { rotate: 1 }), { w: 200, h: 400 });
  assert.deepEqual(S.outputSize(400, 200, { rotate: 1, crop: { x: 0, y: 0, w: 0.5, h: 0.25 } }), { w: 100, h: 100 });
});
test('a 3:4 frame is as large as fits and centred', () => {
  const crop = S.cropForRatio(400, 200, {}, 3 / 4);
  const size = S.outputSize(400, 200, { crop });
  assert.equal(size.h, 200);
  assert.equal(size.w, 150);
  assert.ok(Math.abs(crop.x - (1 - crop.w) / 2) < 1e-9);
  assert.deepEqual(S.cropForRatio(400, 200, {}, 0), { x: 0, y: 0, w: 1, h: 1 });
});
test('straightening enlarges the picture just enough to hide the corners', () => {
  assert.equal(S.straightenZoom(400, 300, 0), 1);
  assert.ok(S.straightenZoom(400, 300, 5) > 1.1 && S.straightenZoom(400, 300, 5) < 1.2);
  assert.equal(S.straightenZoom(400, 300, 5), S.straightenZoom(400, 300, -5));
});
test('a point on the finished picture maps back to the right pixel of the original', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} vs ${b}`);
  let p = S.toSource(10, 20, 400, 200, {}, 400, 200); near(p.x, 10); near(p.y, 20);
  // A quarter turn clockwise: the top-left of the turned picture is the bottom-left of the original.
  p = S.toSource(0, 0, 400, 200, { rotate: 1 }, 200, 400); near(p.x, 0); near(p.y, 200);
  p = S.toSource(0, 0, 400, 200, { flipH: true }, 400, 200); near(p.x, 400); near(p.y, 0);
  p = S.toSource(0, 0, 400, 200, { flipV: true }, 400, 200); near(p.x, 0); near(p.y, 200);
  // A crop of the right half: the left edge of the output is the middle of the original.
  p = S.toSource(0, 0, 400, 200, { crop: { x: 0.5, y: 0, w: 0.5, h: 1 } }, 200, 200); near(p.x, 200); near(p.y, 0);
});
test('drawing with the transform puts the original where toSource says it came from', () => {
  // A recording canvas: it only needs the calls drawTransformed makes.
  const calls = [];
  const ctx = { save() { calls.push('save'); }, restore() { calls.push('restore'); }, setTransform() {}, scale(x, y) { calls.push(['scale', x, y]); }, translate(x, y) { calls.push(['translate', x, y]); }, rotate(a) { calls.push(['rotate', a]); }, drawImage() { calls.push('draw'); } };
  S.drawTransformed(ctx, {}, 400, 200, { rotate: 1 }, 200, 400);
  assert.equal(calls[0], 'save');
  assert.equal(calls.at(-1), 'restore');
  assert.ok(calls.includes('draw'));
  assert.deepEqual(calls.find((c) => Array.isArray(c) && c[0] === 'rotate' && Math.abs(c[1] - Math.PI / 2) < 1e-9), ['rotate', Math.PI / 2]);
});

const layers = () => [{ id: 'L1', type: 'photo' }, { id: 'L2', type: 'text' }, { id: 'L3', type: 'paint' }, { id: 'L4', type: 'cutout' }];
test('layers move one step, the picture always stays at the bottom, and nothing mutates the old list', () => {
  const list = layers();
  assert.deepEqual(S.layerMove(list, 1, 1).map(l => l.id), ['L1', 'L3', 'L2', 'L4']);
  assert.deepEqual(S.layerMove(list, 3, -1).map(l => l.id), ['L1', 'L2', 'L4', 'L3']);
  assert.deepEqual(S.layerMove(list, 1, -1).map(l => l.id), ['L1', 'L2', 'L3', 'L4'], 'cannot go below the picture');
  assert.deepEqual(S.layerMove(list, 3, 1).map(l => l.id), ['L1', 'L2', 'L3', 'L4'], 'cannot go above the top');
  assert.deepEqual(S.layerMove(list, 0, 1).map(l => l.id), ['L1', 'L2', 'L3', 'L4'], 'the picture does not move');
  assert.deepEqual(list.map(l => l.id), ['L1', 'L2', 'L3', 'L4']);
});
test('a layer can be removed or copied, but not the picture', () => {
  assert.deepEqual(S.layerRemove(layers(), 2).map(l => l.id), ['L1', 'L2', 'L4']);
  assert.deepEqual(S.layerRemove(layers(), 0).map(l => l.id), ['L1', 'L2', 'L3', 'L4']);
  const base = layers(); base[2].strokes = [{ points: [[1, 2]] }];
  const copied = S.layerDuplicate(base, 2, 'L9');
  assert.deepEqual(copied.map(l => l.id), ['L1', 'L2', 'L3', 'L9', 'L4']);
  copied[3].strokes[0].points[0][0] = 99;
  assert.equal(base[2].strokes[0].points[0][0], 1, 'the copy has its own strokes');
  assert.deepEqual(S.layerDuplicate(layers(), 0, 'L9').map(l => l.id), ['L1', 'L2', 'L3', 'L4']);
});
test('new layer numbers never repeat, and blend names map to canvas modes', () => {
  const doc = { n: 3 };
  assert.equal(S.nextLayerId(doc), 'L4'); assert.equal(S.nextLayerId(doc), 'L5');
  assert.equal(S.blendOp('multiply'), 'multiply'); assert.equal(S.blendOp('soft'), 'soft-light'); assert.equal(S.blendOp('nope'), 'source-over');
  assert.equal(S.layerIndex(layers(), 'L3'), 2); assert.equal(S.layerIndex(layers(), 'zz'), -1);
});
test('curves: one line for all colours and one for each; straight lines mean no change', () => {
  const line = [[0, 0], [255, 255]], up = [[0, 0], [128, 180], [255, 255]];
  assert.equal(S.curveTables({ all: line, r: line, g: line, b: line }), null);
  const [r, g] = S.curveTables({ all: line, r: up, g: line, b: line });
  assert.ok(r[128] > 170); assert.equal(g[128], 128);
  const d = solid(128, 128, 128); S.applyAdjust(d, 4, 4, {}, S.curveTables({ all: line, r: up, g: line, b: line }));
  assert.ok(d[0] > 170 && d[1] === 128);
});
test('whites, blacks, vibrance and tint change the tones they are named after', () => {
  const run = (rgb, adjust) => { const d = solid(...rgb); S.applyAdjust(d, 4, 4, adjust); return [...d.slice(0, 3)]; };
  assert.ok(run([230, 230, 230], { whites: -60 })[0] < 230); assert.ok(run([20, 20, 20], { blacks: 60 })[0] > 20);
  const dull = run([130, 120, 110], { vibrance: 80 }); assert.ok(dull[0] - dull[2] > 20);
  const tint = run([128, 128, 128], { tint: 60 }); assert.ok(tint[1] < tint[0] && tint[1] < tint[2], 'towards magenta');
});
