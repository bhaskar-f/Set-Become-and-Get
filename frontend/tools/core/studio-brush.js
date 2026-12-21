/* Brushes, retouching, selections and outlines of the Photo studio. Pictures are RGBA byte arrays. Plain functions, so tests
   run them in Node. Nothing here is a copy of another editor's code; every step is written out below. */
(function (root) {
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  /* ---------- The mark of a brush ---------- */
  // How strongly each pixel is touched by a brush of radius r moved along the points. hard: 0 (soft all the way) to 1 (sharp edge).
  // Returns the touched box { x, y, w, h, alpha } (alpha 0 to 255), or null when the mark is outside the picture.
  function strokeAlpha(points, r, hard, width, height) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [px, py] of points) { if (px < x0) x0 = px; if (py < y0) y0 = py; if (px > x1) x1 = px; if (py > y1) y1 = py; }
    x0 = Math.max(0, Math.floor(x0 - r - 1)); y0 = Math.max(0, Math.floor(y0 - r - 1));
    x1 = Math.min(width - 1, Math.ceil(x1 + r + 1)); y1 = Math.min(height - 1, Math.ceil(y1 + r + 1));
    if (!(x1 >= x0 && y1 >= y0)) return null;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, alpha = new Uint8Array(w * h);
    const inner = Math.max(0, Math.min(r * hard, r - 1)), span = Math.max(1e-6, r - inner);
    for (let i = 0; i < Math.max(1, points.length - 1); i++) {
      const [ax, ay] = points[i], [bx, by] = points[i + 1] || points[i];
      const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
      const sx = Math.max(x0, Math.floor(Math.min(ax, bx) - r)), ex = Math.min(x1, Math.ceil(Math.max(ax, bx) + r));
      const sy = Math.max(y0, Math.floor(Math.min(ay, by) - r)), ey = Math.min(y1, Math.ceil(Math.max(ay, by) + r));
      for (let y = sy; y <= ey; y++) for (let x = sx; x <= ex; x++) {
        const t = len ? clamp(((x - ax) * dx + (y - ay) * dy) / len, 0, 1) : 0;
        const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
        if (d >= r) continue;
        const s = d <= inner ? 1 : (r - d) / span;
        const v = Math.round(255 * s * s * (3 - 2 * s));
        const at = (y - y0) * w + x - x0;
        if (v > alpha[at]) alpha[at] = v;
      }
    }
    return { x: x0, y: y0, w, h, alpha };
  }

  /* ---------- Blur ---------- */
  // A box of the picture, averaged with its neighbours up to r pixels away (two passes, so it looks smooth). Returns RGB floats.
  function blurBox(data, width, height, box, r) {
    const pad = r * 2, X = Math.max(0, box.x - pad), Y = Math.max(0, box.y - pad);
    const W = Math.min(width, box.x + box.w + pad) - X, H = Math.min(height, box.y + box.h + pad) - Y;
    let from = new Float32Array(W * H * 3), to = new Float32Array(W * H * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((y + Y) * width + x + X) * 4, t = (y * W + x) * 3; from[t] = data[s]; from[t + 1] = data[s + 1]; from[t + 2] = data[s + 2]; }
    const line = (start, step, n) => {
      for (let c = 0; c < 3; c++) {
        let sum = 0, count = 0;
        for (let i = 0; i < Math.min(n, r + 1); i++) { sum += from[start + i * step + c]; count++; }
        for (let i = 0; i < n; i++) {
          to[start + i * step + c] = sum / count;
          if (i + r + 1 < n) { sum += from[start + (i + r + 1) * step + c]; count++; }
          if (i - r >= 0) { sum -= from[start + (i - r) * step + c]; count--; }
        }
      }
    };
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < H; y++) line(y * W * 3, 3, W);
      [from, to] = [to, from];
      for (let x = 0; x < W; x++) line(x * 3, W * 3, H);
      [from, to] = [to, from];
    }
    return { data: from, x: X, y: Y, w: W, h: H };
  }

  /* ---------- Spot heal ---------- */
  // Fills the touched spot with skin (or wall, or cloth) from close by: the patch whose edge fits best is chosen, and its brightness
  // and colour are then shifted smoothly so that the edge disappears.
  function heal(data, width, height, mark, r) {
    const pad = 3, X = Math.max(0, mark.x - pad), Y = Math.max(0, mark.y - pad);
    const W = Math.min(width, mark.x + mark.w + pad) - X, H = Math.min(height, mark.y + mark.h + pad) - Y;
    const inside = new Uint8Array(W * H);
    for (let y = 0; y < mark.h; y++) for (let x = 0; x < mark.w; x++) if (mark.alpha[y * mark.w + x] > 12) inside[(y + mark.y - Y) * W + x + mark.x - X] = 1;
    const masked = (x, y) => x >= X && y >= Y && x < X + W && y < Y + H && inside[(y - Y) * W + x - X] === 1;
    const ring = [], core = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const at = y * W + x;
      if (inside[at]) { core.push([x, y]); continue; }
      let near = false;
      for (let j = -2; j <= 2 && !near; j++) for (let i = -2; i <= 2; i++) if (x + i >= 0 && y + j >= 0 && x + i < W && y + j < H && inside[(y + j) * W + x + i]) { near = true; break; }
      if (near) ring.push([x, y]);
    }
    if (!core.length || !ring.length) return;
    const some = (list, n) => { const step = Math.max(1, Math.floor(list.length / n)); return list.filter((_, i) => i % step === 0); };
    const edge = some(ring, 300), mid = some(core, 160);
    let best = null;
    const long = Math.max(mark.w, mark.h);
    for (const far of [...new Set([r * 2.3, r * 3.4, r * 5, long * 1.1, long * 1.6].map(Math.round))]) for (let k = 0; k < 16; k++) {
      const ox = Math.round(Math.cos((k * Math.PI) / 8) * far), oy = Math.round(Math.sin((k * Math.PI) / 8) * far);
      let cost = far * 2;                       // a nearer patch wins when two fit equally well
      for (const [x, y] of edge) {
        const sx = x + X + ox, sy = y + Y + oy;
        if (sx < 0 || sy < 0 || sx >= width || sy >= height || masked(sx, sy)) { cost += 60000; continue; }
        const a = ((y + Y) * width + x + X) * 4, b = (sy * width + sx) * 4;
        cost += (data[a] - data[b]) ** 2 + (data[a + 1] - data[b + 1]) ** 2 + (data[a + 2] - data[b + 2]) ** 2;
        if (best && cost > best.cost) break;
      }
      for (const [x, y] of mid) { const sx = x + X + ox, sy = y + Y + oy; if (sx < 0 || sy < 0 || sx >= width || sy >= height || masked(sx, sy)) cost += 60000; }
      if (!best || cost < best.cost) best = { cost, ox, oy };
    }
    const { ox, oy } = best;
    const src = (x, y, c) => data[(clamp(y + Y + oy, 0, height - 1) * width + clamp(x + X + ox, 0, width - 1)) * 4 + c];
    // The difference along the edge, spread smoothly over the inside.
    const diff = [0, 1, 2].map((c) => {
      const d = new Float32Array(W * H);
      let mean = 0;
      for (const [x, y] of ring) { const v = data[((y + Y) * width + x + X) * 4 + c] - src(x, y, c); d[y * W + x] = v; mean += v; }
      mean /= ring.length;
      for (const [x, y] of core) d[y * W + x] = mean;
      const rounds = Math.min(140, 20 + Math.max(W, H));
      for (let n = 0; n < rounds; n++) for (const [x, y] of core) {
        const at = y * W + x;
        let sum = 0, count = 0;
        if (x) { sum += d[at - 1]; count++; } if (x < W - 1) { sum += d[at + 1]; count++; }
        if (y) { sum += d[at - W]; count++; } if (y < H - 1) { sum += d[at + W]; count++; }
        d[at] += 1.7 * (sum / count - d[at]);
      }
      return d;
    });
    const out = core.map(([x, y]) => [0, 1, 2].map((c) => src(x, y, c) + diff[c][y * W + x]));
    core.forEach(([x, y], i) => {
      const at = ((y + Y) * width + x + X) * 4, a = mark.alpha[(y + Y - mark.y) * mark.w + x + X - mark.x] / 255;
      for (let c = 0; c < 3; c++) data[at + c] = clamp(Math.round(data[at + c] + (out[i][c] - data[at + c]) * a), 0, 255);
    });
  }

  /* ---------- Covering words: the paper is filled in from just above and below them ---------- */
  // box: [x0, y0, x1, y1] in this picture's pixels. Each column goes smoothly from the paper above to the paper below, so
  // light and shadow across the page carry on; a little of the paper's own grain is added back so it does not look painted.
  function patch(data, width, height, box) {
    const x0 = clamp(Math.floor(Math.min(box[0], box[2])), 0, width - 1), x1 = clamp(Math.ceil(Math.max(box[0], box[2])), 0, width - 1);
    const y0 = clamp(Math.floor(Math.min(box[1], box[3])), 0, height - 1), y1 = clamp(Math.ceil(Math.max(box[1], box[3])), 0, height - 1);
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (w < 1 || h < 1) return null;
    const band = Math.max(1, Math.min(4, Math.round(h / 6)));
    const median = (values) => { values.sort((a, b) => a - b); return values[values.length >> 1]; };
    // The paper's colour along the top and the bottom edge (the middle of a few rows, so a stray mark does not count).
    const edge = (from, step) => [0, 1, 2].map((c) => {
      const line = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const values = [];
        for (let k = 1; k <= band; k++) { const y = clamp(from + step * k, 0, height - 1); values.push(data[(y * width + x0 + x) * 4 + c]); }
        line[x] = median(values);
      }
      // Smoothed along the line, so the fill has no stripes.
      const r = Math.max(2, Math.round(h / 3)), out = new Float32Array(w);
      for (let x = 0; x < w; x++) { let sum = 0, n = 0; for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) { sum += line[i]; n++; } out[x] = sum / n; }
      return out;
    });
    const top = edge(y0, -1), low = edge(y1, 1);
    // How grainy the paper is just outside the box.
    let spread = 0, count = 0;
    for (let x = 0; x < w; x += 2) for (const y of [y0 - 1, y1 + 1]) {
      if (y < 0 || y >= height) continue;
      const at = (y * width + x0 + x) * 4, v = (data[at] + data[at + 1] + data[at + 2]) / 3, m = (top[0][x] + top[1][x] + top[2][x]) / 3;
      spread += (v - m) ** 2; count++;
    }
    const grainSize = Math.min(6, Math.sqrt(spread / Math.max(1, count)));
    for (let y = 0; y < h; y++) {
      const t = h > 1 ? y / (h - 1) : 0.5;
      for (let x = 0; x < w; x++) {
        const at = ((y0 + y) * width + x0 + x) * 4, n = (chance((y0 + y) * 7919 + x0 + x) - 0.5) * 2 * grainSize;
        for (let c = 0; c < 3; c++) data[at + c] = clamp(Math.round(top[c][x] + (low[c][x] - top[c][x]) * t + n), 0, 255);
      }
    }
    return { x: x0, y: y0, w, h };
  }
  // The colour of the ink in a box: the part that differs most from the paper (dark on light, or light on dark).
  function inkOf(data, width, height, box) {
    const x0 = clamp(Math.floor(box[0]), 0, width - 1), x1 = clamp(Math.ceil(box[2]), 0, width - 1), y0 = clamp(Math.floor(box[1]), 0, height - 1), y1 = clamp(Math.ceil(box[3]), 0, height - 1);
    const all = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const at = (y * width + x) * 4; all.push([data[at] + data[at + 1] + data[at + 2], at]); }
    if (!all.length) return "#171512";
    all.sort((a, b) => a[0] - b[0]);
    // Most of the box is paper, so the middle value is the paper.
    const paper = all[all.length >> 1][0];
    if (all.at(-1)[0] - paper > paper - all[0][0]) all.reverse();
    const dark = all.slice(0, Math.max(1, Math.round(all.length * 0.08)));
    const mean = [0, 1, 2].map((c) => Math.round(dark.reduce((sum, [, at]) => sum + data[at + c], 0) / dark.length));
    return `#${mean.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  }

  // How light each part of a word is, as rows of small squares along its four corners (quad), so a word on a photo and
  // the same word drawn in a font can be laid over each other whatever their size and tilt.
  function inkGrid(data, width, height, [a, b, , d], cols, rows) {
    const grid = new Float32Array(cols * rows), fine = 3;
    for (let row = 0; row < rows * fine; row++) for (let col = 0; col < cols * fine; col++) {
      const s = (col + 0.5) / (cols * fine), t = (row + 0.5) / (rows * fine);
      const x = clamp(Math.floor(a[0] + (b[0] - a[0]) * s + (d[0] - a[0]) * t), 0, width - 1), y = clamp(Math.floor(a[1] + (b[1] - a[1]) * s + (d[1] - a[1]) * t), 0, height - 1), at = (y * width + x) * 4;
      grid[Math.floor(row / fine) * cols + Math.floor(col / fine)] += data[at] + data[at + 1] + data[at + 2];
    }
    return grid;
  }
  // 1: the same shapes, 0: nothing in common. Light words on dark count the same as dark words on light.
  function alike(one, two) {
    const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length, m1 = mean(one), m2 = mean(two);
    let both = 0, own1 = 0, own2 = 0;
    for (let i = 0; i < one.length; i++) { const p = one[i] - m1, q = two[i] - m2; both += p * q; own1 += p * p; own2 += q * q; }
    return own1 && own2 ? Math.abs(both) / Math.sqrt(own1 * own2) : 0;
  }

  // The reader's lines and words as units: { text, boxes to cover, quad: the four corners along the tilt of the page }.
  // The tilt is the middle value over all lines, from the first word of each line to its last.
  function wordUnits(read, width, height) {
    const cx = (b) => (b.x0 + b.x1) / 2, cy = (b) => (b.y0 + b.y1) / 2;
    const lines = read.lines.filter((line) => line.y1 - line.y0 >= 5 && line.x1 - line.x0 >= 5).map((line) => ({ line, words: read.words.filter((word) => cx(word) >= line.x0 && cx(word) <= line.x1 && cy(word) >= line.y0 && cy(word) <= line.y1) }));
    const slopes = lines.filter(({ words }) => words.length > 1).map(({ words }) => { const a = words.reduce((x, y) => (cx(y) < cx(x) ? y : x)), b = words.reduce((x, y) => (cx(y) > cx(x) ? y : x)); return [(cy(b) - cy(a)) / Math.max(1, cx(b) - cx(a)), cx(b) - cx(a)]; }).filter(([, run]) => run > width * 0.12).map(([slope]) => slope).sort((a, b) => a - b);
    let tilt = slopes.length ? slopes[slopes.length >> 1] : 0;
    if (Math.abs(tilt) < 0.006 || Math.abs(tilt) > 0.25) tilt = 0;
    const k = Math.hypot(1, tilt), u = [1 / k, tilt / k], v = [-tilt / k, 1 / k];
    const box = (p) => [Math.max(0, p.x0), Math.max(0, p.y0), Math.min(width, p.x1), Math.min(height, p.y1)];
    // One word without the tilt: how far along and how far down it starts, and its own width and height.
    const flat = (p) => {
      const w = p.x1 - p.x0, rise = Math.abs(tilt) * w, high = Math.max((p.y1 - p.y0) * 0.5, p.y1 - p.y0 - rise), x = p.x0, y = tilt < 0 ? p.y0 + rise : p.y0;
      return { text: p.text, along: x * u[0] + y * u[1], down: x * v[0] + y * v[1], wide: w, high };
    };
    const unit = (text, parts, boxes) => {
      const all = parts.map(flat), a0 = Math.min(...all.map((p) => p.along)), a1 = Math.max(...all.map((p) => p.along + p.wide)), d0 = Math.min(...all.map((p) => p.down)), d1 = Math.max(...all.map((p) => p.down + p.high));
      const at = (a, d) => [a * u[0] + d * v[0], a * u[1] + d * v[1]];
      return { text, boxes, quad: [at(a0, d0), at(a1, d0), at(a1, d1), at(a0, d1)], parts: all.map((p) => ({ text: p.text, down: p.down - d0, high: p.high })) };
    };
    const real = (text) => /[\p{L}\p{N}]/u.test(text);
    const found = lines.flatMap(({ line, words }) => {
      const list = words.filter((word) => real(word.text)).length ? [...words].sort((a, b) => a.x0 - b.x0) : [];
      if (!list.length) return real(line.text) && line.y1 - line.y0 >= 8 ? [unit(line.text, [line], [box(line)])] : [];
      // A wide gap means another column: "Percentages" and "2 hours" in one row are two things to change.
      const tall = list.map((word) => word.y1 - word.y0).sort((a, b) => a - b)[list.length >> 1], groups = [[list[0]]];
      for (const word of list.slice(1)) { const last = groups.at(-1); if (word.x0 - last.at(-1).x1 > tall * 2.2) groups.push([word]); else last.push(word); }
      // On a tilted page a line is covered word by word, so its box does not reach into the lines around it.
      return groups.map((group) => unit(groups.length > 1 ? group.map((word) => word.text).join(" ") : line.text, group, tilt ? group.map(box) : [[Math.min(...group.map((p) => p.x0)), Math.min(...group.map((p) => p.y0)), Math.max(...group.map((p) => p.x1)), Math.max(...group.map((p) => p.y1))]]));
    });
    // A ruled line is sometimes read as a letter or two: a box far too wide for its letters is not writing.
    const fits = ({ text, quad: [p, q, , t] }) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= Math.hypot(t[0] - p[0], t[1] - p[1]) * Math.max(2, text.length) * 1.8;
    return { lines: found.filter(fits), words: lines.flatMap(({ words }) => words.filter((word) => real(word.text)).map((word) => unit(word.text, [word], [box(word)]))).filter(fits) };
  }

  /* ---------- One retouching stroke, applied to the picture ---------- */
  // stroke: { kind, points, r, hard, dx, dy } in this picture's pixels. Returns the touched box, or null.
  function retouch(data, width, height, stroke) {
    if (stroke.kind === "patch") { let box = null; for (let i = 0; i + 1 < stroke.points.length; i += 2) box = patch(data, width, height, [...stroke.points[i], ...stroke.points[i + 1]]); return box; }
    const mark = strokeAlpha(stroke.points, stroke.r, stroke.hard, width, height);
    if (!mark) return null;
    if (stroke.kind === "heal") { heal(data, width, height, mark, stroke.r); return mark; }
    const copy = stroke.kind === "clone" ? data.slice() : null;
    const dx = Math.round(stroke.dx || 0), dy = Math.round(stroke.dy || 0);
    const soft = stroke.kind === "smooth" ? blurBox(data, width, height, mark, Math.max(1, Math.round(width / 170)))
      : stroke.kind === "blur" ? blurBox(data, width, height, mark, Math.max(1, Math.round(stroke.r / 4))) : null;
    for (let y = 0; y < mark.h; y++) for (let x = 0; x < mark.w; x++) {
      const a = mark.alpha[y * mark.w + x] / 255;
      if (!a) continue;
      const px = x + mark.x, py = y + mark.y, at = (py * width + px) * 4;
      if (copy) {
        const sx = px + dx, sy = py + dy;
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
        const s = (sy * width + sx) * 4;
        for (let c = 0; c < 4; c++) data[at + c] = Math.round(data[at + c] + (copy[s + c] - data[at + c]) * a);
      } else if (soft) {
        const s = ((py - soft.y) * soft.w + px - soft.x) * 3;
        let k = a;
        // Smooth skin keeps real edges (eyes, lips, hair): where the picture differs a lot from its surroundings, little changes.
        if (stroke.kind === "smooth") { const d = (Math.abs(data[at] - soft.data[s]) + Math.abs(data[at + 1] - soft.data[s + 1]) + Math.abs(data[at + 2] - soft.data[s + 2])) / 3; k *= 0.85 * Math.exp(-(d * d) / 500); }
        for (let c = 0; c < 3; c++) data[at + c] = Math.round(data[at + c] + (soft.data[s + c] - data[at + c]) * k);
      } else if (stroke.kind === "lighten") for (let c = 0; c < 3; c++) data[at + c] = Math.round(255 - (255 - data[at + c]) * (1 - 0.22 * a));
      else for (let c = 0; c < 3; c++) data[at + c] = Math.round(data[at + c] * (1 - 0.22 * a));
    }
    return mark;
  }

  /* ---------- Selecting ---------- */
  // The wand: everything joined to the touched point whose colour is close to it. tolerance: 0 to 100. Returns 0 or 255 per pixel.
  function wand(data, width, height, x, y, tolerance) {
    const out = new Uint8Array(width * height);
    x = clamp(Math.round(x), 0, width - 1); y = clamp(Math.round(y), 0, height - 1);
    const s = (y * width + x) * 4, r = data[s], g = data[s + 1], b = data[s + 2], limit = (tolerance * 2.51 + 4.5) ** 2 * 3;
    const near = (p) => !out[p] && (data[p * 4] - r) ** 2 + (data[p * 4 + 1] - g) ** 2 + (data[p * 4 + 2] - b) ** 2 <= limit;
    const stack = [y * width + x];
    out[stack[0]] = 255;
    while (stack.length) {
      const p = stack.pop(), px = p % width;
      for (const [ok, q] of [[px > 0, p - 1], [px < width - 1, p + 1], [p >= width, p - width], [p < width * (height - 1), p + width]]) if (ok && near(q)) { out[q] = 255; stack.push(q); }
    }
    return out;
  }
  // The outline of a mask (one byte per pixel) as lines of [x, y] points. Lines that reach the edge of the picture stay open there.
  function outline(mask, width, height, level = 128) {
    const at = (x, y) => mask[y * width + x];
    const spot = (x0, y0, x1, y1) => { const a = at(x0, y0), b = at(x1, y1), t = (level - a) / (b - a || 1); return [x0 + (x1 - x0) * t + 0.5, y0 + (y1 - y0) * t + 0.5]; };
    const links = new Map(), where = new Map();
    const join = (p, q) => { for (const [a, b] of [[p, q], [q, p]]) { if (!links.has(a)) links.set(a, []); links.get(a).push(b); } };
    for (let y = 0; y < height - 1; y++) for (let x = 0; x < width - 1; x++) {
      const tl = at(x, y) >= level, tr = at(x + 1, y) >= level, br = at(x + 1, y + 1) >= level, bl = at(x, y + 1) >= level;
      const kind = tl * 8 + tr * 4 + br * 2 + bl * 1;
      if (kind === 0 || kind === 15) continue;
      const T = (y * width + x) * 2, L = T + 1, B = ((y + 1) * width + x) * 2, R = (y * width + x + 1) * 2 + 1;
      if (tl !== tr) where.set(T, spot(x, y, x + 1, y));
      if (bl !== br) where.set(B, spot(x, y + 1, x + 1, y + 1));
      if (tl !== bl) where.set(L, spot(x, y, x, y + 1));
      if (tr !== br) where.set(R, spot(x + 1, y, x + 1, y + 1));
      if (kind === 1 || kind === 14) join(L, B); else if (kind === 2 || kind === 13) join(B, R); else if (kind === 3 || kind === 12) join(L, R);
      else if (kind === 4 || kind === 11) join(T, R); else if (kind === 6 || kind === 9) join(T, B); else if (kind === 7 || kind === 8) join(T, L);
      else if (kind === 5) { join(T, L); join(B, R); } else { join(T, R); join(L, B); }
    }
    const lines = [], used = new Set();
    const walk = (start) => {
      const line = [where.get(start)];
      let here = start;
      used.add(start);
      for (;;) {
        const next = links.get(here).find((key) => !used.has(key));
        if (next === undefined) { if (links.get(here).includes(start) && line.length > 2) line.push(where.get(start)); break; }
        used.add(next); line.push(where.get(next)); here = next;
      }
      return line;
    };
    for (const [key, to] of links) if (to.length === 1 && !used.has(key)) lines.push(walk(key));
    for (const key of links.keys()) if (!used.has(key)) lines.push(walk(key));
    return lines.filter((line) => line.length > 3);
  }

  /* ---------- Effects ---------- */
  // A number from 0 to 1 that is always the same for the same n, so grain and spray look the same on every redraw.
  function chance(n) { let t = (n + 0x6d2b79f5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function grain(data, width, height, amount) {
    const size = Math.max(1, Math.round(width / 700)), strength = amount * 0.6;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const v = (chance(Math.floor(y / size) * 7919 + Math.floor(x / size)) - 0.5) * strength, at = (y * width + x) * 4;
      data[at] = clamp(data[at] + v, 0, 255); data[at + 1] = clamp(data[at + 1] + v, 0, 255); data[at + 2] = clamp(data[at + 2] + v, 0, 255);
    }
  }
  function vignette(data, width, height, amount) {
    const cx = width / 2, cy = height / 2;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const t = clamp((Math.hypot((x - cx) / cx, (y - cy) / cy) - 0.55) / 0.45, 0, 1);
      if (!t) continue;
      const f = 1 - Math.min(0.97, amount / 73) * t, at = (y * width + x) * 4;
      data[at] *= f; data[at + 1] *= f; data[at + 2] *= f;
    }
  }
  // Blocks of one colour. amount 0 to 100: up to a twelfth of the width.
  function pixelate(data, width, height, amount) {
    const size = Math.max(1, Math.round((width * amount) / 1200));
    if (size < 2) return;
    for (let by = 0; by < height; by += size) for (let bx = 0; bx < width; bx += size) {
      const ex = Math.min(width, bx + size), ey = Math.min(height, by + size), sum = [0, 0, 0, 0], n = (ex - bx) * (ey - by);
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) for (let c = 0; c < 4; c++) sum[c] += data[(y * width + x) * 4 + c];
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) for (let c = 0; c < 4; c++) data[(y * width + x) * 4 + c] = Math.round(sum[c] / n);
    }
  }
  // Clarity: more (or less) difference between a spot and its surroundings. amount -100 to 100.
  function clarity(data, width, height, amount) {
    if (!amount) return;
    // The surroundings are a wide blur, so a small copy is enough: it is averaged down, blurred, and read back smoothly.
    const r = Math.max(1, Math.round(width / 60)), step = Math.max(1, Math.floor(r / 4)), w = Math.ceil(width / step), h = Math.ceil(height / step);
    const small = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ex = Math.min(width, (x + 1) * step), ey = Math.min(height, (y + 1) * step), n = (ex - x * step) * (ey - y * step);
      let red = 0, green = 0, blue = 0;
      for (let v = y * step; v < ey; v++) for (let u = x * step; u < ex; u++) { const at = (v * width + u) * 4; red += data[at]; green += data[at + 1]; blue += data[at + 2]; }
      const to = (y * w + x) * 4; small[to] = red / n; small[to + 1] = green / n; small[to + 2] = blue / n;
    }
    const soft = blurBox(small, w, h, { x: 0, y: 0, w, h }, Math.max(1, Math.round(r / step))).data, k = amount / 130;
    for (let y = 0; y < height; y++) {
      const fy = clamp((y + 0.5) / step - 0.5, 0, h - 1), y0 = Math.floor(fy), ty = fy - y0, up = y0 * w, low = Math.min(h - 1, y0 + 1) * w;
      for (let x = 0; x < width; x++) {
        const fx = clamp((x + 0.5) / step - 0.5, 0, w - 1), x0 = Math.floor(fx), tx = fx - x0, x1 = Math.min(w - 1, x0 + 1), at = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) {
          const a = soft[(up + x0) * 3 + c], b = soft[(low + x0) * 3 + c], top = a + (soft[(up + x1) * 3 + c] - a) * tx, base = b + (soft[(low + x1) * 3 + c] - b) * tx;
          data[at + c] = data[at + c] + (data[at + c] - (top + (base - top) * ty)) * k;
        }
      }
    }
  }

  const api = { strokeAlpha, blurBox, heal, patch, inkOf, inkGrid, alike, wordUnits, retouch, wand, outline, chance, grain, vignette, pixelate, clarity };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SetBGetStudioBrush = api;
})(typeof window !== "undefined" ? window : globalThis);
