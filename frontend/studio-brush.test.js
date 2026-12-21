const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('./tools/core/studio-brush.js');

const W = 60, H = 40;
const picture = (colour = () => [200, 150, 120]) => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d.set([...colour(x, y), 255], (y * W + x) * 4); return d; };
const at = (d, x, y) => [...d.slice((y * W + x) * 4, (y * W + x) * 4 + 3)];
const near = (a, b, by = 4) => a.every((v, i) => Math.abs(v - b[i]) <= by);

test('a brush mark is full in the middle, fades at the edge, and stays inside the picture', () => {
  const m = B.strokeAlpha([[10, 10], [30, 10]], 6, 0.5, W, H);
  const a = (x, y) => m.alpha[(y - m.y) * m.w + x - m.x];
  assert.equal(a(20, 10), 255);
  assert.ok(a(20, 15) > 0 && a(20, 15) < 255);
  assert.ok(m.x >= 0 && m.y >= 0 && m.x + m.w <= W && m.y + m.h <= H);
  assert.equal(B.strokeAlpha([[-50, -50]], 5, 1, W, H), null);
});
test('healing a spot makes it look like the skin around it, also on a slope of colour', () => {
  const skin = (x) => [180 + x * 0.5, 130 + x * 0.5, 100];
  const d = picture((x, y) => (Math.hypot(x - 30, y - 20) < 3 ? [60, 10, 10] : skin(x)));
  B.retouch(d, W, H, { kind: 'heal', points: [[30, 20]], r: 6, hard: 0.8 });
  assert.ok(near(at(d, 30, 20), skin(30), 6), String(at(d, 30, 20)));
  assert.deepEqual(at(d, 5, 5), at(picture(skin), 5, 5), 'the rest is not touched');
});
test('healing near the edge of the picture, or all of it, does not fail', () => {
  for (const points of [[[0, 0]], [[59, 39]], [[-3, 10], [63, 10]]]) B.retouch(picture(), W, H, { kind: 'heal', points, r: 8, hard: 0.5 });
  B.retouch(picture(), W, H, { kind: 'heal', points: [[30, 20]], r: 200, hard: 1 });
});
test('clone, lighten, darken, blur and smooth do what they say', () => {
  const two = () => picture((x) => (x < 30 ? [200, 0, 0] : [0, 0, 200]));
  const run = (d, stroke) => { B.retouch(d, W, H, { r: 5, hard: 1, ...stroke }); return d; };
  assert.deepEqual(at(run(two(), { kind: 'clone', points: [[45, 20]], dx: -30, dy: 0 }), 45, 20), [200, 0, 0]);
  assert.ok(at(run(picture(), { kind: 'lighten', points: [[20, 20]] }), 20, 20)[0] > 200);
  assert.ok(at(run(picture(), { kind: 'darken', points: [[20, 20]] }), 20, 20)[0] < 200);
  const soft = at(run(two(), { kind: 'blur', points: [[29, 20]] }), 29, 20);
  assert.ok(soft[0] < 200 && soft[2] > 0);
  assert.ok(near(at(run(two(), { kind: 'smooth', points: [[29, 20]] }), 29, 20), [200, 0, 0], 6), 'a real edge stays');
});
test('the wand takes joined parts of one colour, and the outline goes round them', () => {
  const d = picture((x) => (x < 20 || x > 40 ? [255, 255, 255] : [0, 0, 0])), hit = B.wand(d, W, H, 5, 5, 10);
  assert.equal(hit[5 * W + 10], 255); assert.equal(hit[5 * W + 30], 0); assert.equal(hit[5 * W + 50], 0, 'the same colour elsewhere is not joined');
  assert.equal(B.wand(d, W, H, 5, 5, 100).every((v) => v === 255), true);
  const box = new Uint8Array(W * H); for (let y = 10; y < 20; y++) box.fill(255, y * W + 10, y * W + 30);
  const lines = B.outline(box, W, H);
  assert.equal(lines.length, 1);
  assert.deepEqual(lines[0][0], lines[0].at(-1), 'a closed line');
  assert.equal(B.outline(new Uint8Array(W * H), W, H).length, 0);
});
test('effects: the vignette darkens only the edges, grain is the same every time, blocks have one colour, clarity 0 changes nothing', () => {
  const v = picture(); B.vignette(v, W, H, 60);
  assert.deepEqual(at(v, 30, 20), [200, 150, 120]); assert.ok(at(v, 0, 0)[0] < 60);
  const a = picture(), b = picture(); B.grain(a, W, H, 50); B.grain(b, W, H, 50);
  assert.deepEqual(a, b); assert.notDeepEqual(a, picture());
  const p = picture((x) => [x * 4, 0, 0]); B.pixelate(p, W, H, 100); assert.deepEqual(at(p, 0, 0), at(p, 4, 4));
  const c = picture((x) => [x * 4, 0, 0]), same = c.slice(); B.clarity(c, W, H, 0); assert.deepEqual(c, same); B.clarity(c, W, H, 80); assert.notDeepEqual(c, same);
});

test('covering words fills the box from the paper above and below, keeps the light across the page, and finds the ink colour', () => {
  // Paper that gets darker downwards, with dark-blue writing in a box.
  const paper = (x, y) => [240 - y, 236 - y, 225 - y];
  const d = picture((x, y) => (x >= 10 && x < 50 && y >= 15 && y < 25 && (x + y) % 3 === 0 ? [30, 40, 90] : paper(x, y)));
  assert.equal(B.inkOf(d, W, H, [10, 15, 49, 24]), '#1e285a');
  const box = B.patch(d, W, H, [10, 15, 49, 24]);
  assert.deepEqual(box, { x: 10, y: 15, w: 40, h: 10 });
  for (const [x, y] of [[12, 15], [30, 20], [48, 24]]) {
    const at = (y * W + x) * 4, [r, g, b] = paper(x, y);
    assert.ok(Math.abs(d[at] - r) <= 4 && Math.abs(d[at + 1] - g) <= 4 && Math.abs(d[at + 2] - b) <= 4, `${x},${y}: ${d[at]},${d[at + 1]},${d[at + 2]}`);
  }
  // Outside the box nothing changes.
  assert.deepEqual([...d.slice((14 * W + 30) * 4, (14 * W + 30) * 4 + 3)], paper(30, 14));
  // As a retouch step, too.
  const again = picture((x, y) => (y === 20 && x > 20 && x < 30 ? [0, 0, 0] : paper(x, y)));
  B.retouch(again, W, H, { kind: 'patch', points: [[18, 18], [32, 22]], r: 1 });
  assert.ok(again[(20 * W + 25) * 4] > 200);
});

test('a word is compared by its shape, whatever its size and colours', () => {
  const quad = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  // An L, small and dark on light; and the same L twice as large, light on dark; and a T.
  const small = picture((x, y) => (x >= 10 && x < 20 && y >= 10 && y < 20 && (x < 13 || y >= 17) ? [20, 20, 20] : [240, 240, 240]));
  const large = picture((x, y) => (x >= 5 && x < 25 && y >= 5 && y < 25 && (x < 11 || y >= 19) ? [240, 240, 240] : [20, 20, 20]));
  const tee = picture((x, y) => (x >= 10 && x < 20 && y >= 10 && y < 20 && (y < 13 || (x >= 14 && x < 17)) ? [20, 20, 20] : [240, 240, 240]));
  const one = B.inkGrid(small, W, H, quad(10, 10, 20, 20), 10, 10);
  assert.ok(B.alike(one, B.inkGrid(large, W, H, quad(5, 5, 25, 25), 10, 10)) > 0.95);
  assert.ok(B.alike(one, B.inkGrid(tee, W, H, quad(10, 10, 20, 20), 10, 10)) < 0.6);
});

test('light words on a dark picture: the ink is the light part', () => {
  assert.equal(B.inkOf(picture((x, y) => ((x + y) % 5 === 0 ? [250, 250, 240] : [20, 30, 40])), W, H, [5, 5, 50, 30]), '#fafaf0');
});

test('found words become units; on a tilted page a line keeps its tilt and is covered word by word', () => {
  const word = (text, x0, y0, x1, y1) => ({ text, x0, y0, x1, y1 });
  const flat = B.wordUnits({ lines: [word('Goal: 90 marks', 100, 50, 400, 80)], words: [word('Goal:', 100, 50, 180, 80), word('90', 200, 50, 240, 80), word('marks', 260, 50, 400, 80)] }, 1000, 800);
  assert.deepEqual(flat.lines[0].boxes, [[100, 50, 400, 80]]);
  assert.deepEqual(flat.lines[0].quad, [[100, 50], [400, 50], [400, 80], [100, 80]]);
  assert.deepEqual(flat.words.map((unit) => unit.text), ['Goal:', '90', 'marks']);
  // 5 in 100 downwards to the right.
  const tilted = B.wordUnits({ lines: [word('Goal: 90 marks', 100, 50, 400, 95)], words: [word('Goal:', 100, 50, 180, 84), word('90', 200, 55, 240, 87), word('marks', 260, 58, 400, 95)] }, 1000, 800);
  assert.equal(tilted.lines[0].boxes.length, 3);
  const [a, b] = tilted.lines[0].quad, slope = (b[1] - a[1]) / (b[0] - a[0]);
  assert.ok(slope > 0.03 && slope < 0.07, `${slope}`);
});

test('a ruled line is not words, and two columns in one row are two things to change', () => {
  const word = (text, x0, y0, x1, y1) => ({ text, x0, y0, x1, y1 });
  const row = [word('Reading', 100, 100, 220, 130), word('practice', 235, 100, 360, 130), word('1', 700, 100, 712, 130), word('hour', 725, 100, 790, 130)];
  const units = B.wordUnits({ lines: [word('Reading practice 1 hour', 100, 100, 790, 130), word('a —', 100, 200, 900, 212)], words: [...row, word('a', 100, 200, 900, 212)] }, 1000, 800);
  assert.deepEqual(units.lines.map((unit) => unit.text), ['Reading practice', '1 hour']);
  assert.deepEqual(units.words.map((unit) => unit.text), ['Reading', 'practice', '1', 'hour']);
});
