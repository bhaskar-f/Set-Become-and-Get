/* The picture maths of the Photo studio: tone and colour changes, curves, filters, sharpening, and the turn / flip / straighten / crop
   geometry. Pictures are RGBA byte arrays. Plain functions, so tests run them in Node. */
(function (root) {
  const clamp = (v, lo = 0, hi = 255) => (v < lo ? lo : v > hi ? hi : v);
  const DEFAULT_ADJUST = Object.freeze({ exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, saturation: 0, vibrance: 0, warmth: 0, tint: 0, vignette: 0, sharpen: 0, clarity: 0 });
  const ADJUST_KEYS = Object.keys(DEFAULT_ADJUST);
  const isNeutral = (adjust) => ADJUST_KEYS.every((key) => !adjust[key]);

  /* ---------- Curves ---------- */
  // A smooth, never-overshooting curve through the points ([x, y] pairs from 0 to 255), as a 256-entry table.
  function curveLut(points) {
    const lut = new Uint8Array(256);
    const pts = [...(points || [])].filter((p) => Array.isArray(p)).map(([x, y]) => [clamp(x), clamp(y)]).sort((a, b) => a[0] - b[0]);
    if (pts.length < 2) { for (let i = 0; i < 256; i++) lut[i] = i; return lut; }
    if (pts[0][0] > 0) pts.unshift([0, pts[0][1]]);
    if (pts[pts.length - 1][0] < 255) pts.push([255, pts[pts.length - 1][1]]);
    const n = pts.length, dx = [], slope = [];
    for (let i = 0; i < n - 1; i++) { dx.push(Math.max(1e-6, pts[i + 1][0] - pts[i][0])); slope.push((pts[i + 1][1] - pts[i][1]) / dx[i]); }
    const m = new Array(n);
    m[0] = slope[0]; m[n - 1] = slope[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (slope[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
      const a = m[i] / slope[i], b = m[i + 1] / slope[i], h = Math.hypot(a, b);
      if (h > 3) { m[i] = (3 * a * slope[i]) / h; m[i + 1] = (3 * b * slope[i]) / h; }
    }
    let seg = 0;
    for (let x = 0; x < 256; x++) {
      while (seg < n - 2 && x > pts[seg + 1][0]) seg++;
      const t = (x - pts[seg][0]) / dx[seg], t2 = t * t, t3 = t2 * t;
      const y = (2 * t3 - 3 * t2 + 1) * pts[seg][1] + (t3 - 2 * t2 + t) * dx[seg] * m[seg] + (-2 * t3 + 3 * t2) * pts[seg + 1][1] + (t3 - t2) * dx[seg] * m[seg + 1];
      lut[x] = Math.round(clamp(y));
    }
    return lut;
  }
  // The four curves together (all colours, then red, green and blue) as three tables, or nothing when no curve changes anything.
  function curveTables(curves) {
    if (!curves || ["all", "r", "g", "b"].every((key) => isIdentityCurve(curves[key]))) return null;
    const all = curveLut(curves.all);
    return ["r", "g", "b"].map((key) => { const own = isIdentityCurve(curves[key]) ? null : curveLut(curves[key]); return own ? all.map((v) => own[v]) : all; });
  }
  const isIdentityCurve = (points) => !points || points.length < 2 || points.every(([x, y]) => x === y);

  /* ---------- Tone and colour ---------- */
  // Changes the pixels in place. Every control runs from -100 to 100 (0 changes nothing).
  function applyAdjust(data, width, height, adjust, curve) {
    const a = { ...DEFAULT_ADJUST, ...adjust };
    const gain = Math.pow(2, a.exposure / 50);                  // up to two stops either way
    const contrast = 1 + a.contrast / 100;
    const sat = 1 + a.saturation / 100;
    const warm = a.warmth * 0.35;
    const hi = a.highlights / 100, sh = a.shadows / 100;
    const vig = a.vignette / 100;
    const wh = a.whites / 100, bl = a.blacks / 100, vib = a.vibrance / 100, tint = a.tint * 0.3;
    // One table for all colours, or one each for red, green and blue.
    const tables = !curve ? null : curve.length === 256 ? [curve, curve, curve] : curve;
    const cx = width / 2, cy = height / 2, maxD = Math.hypot(cx, cy) || 1;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      let r = data[i] * gain, g = data[i + 1] * gain, b = data[i + 2] * gain;
      // Highlights and shadows: lift or lower the bright or dark part of the picture only.
      if (hi || sh || wh || bl) {
        const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        const bright = l * l, dark = (1 - l) * (1 - l);
        const lift = hi * bright * 60 + sh * dark * 60 + wh * bright * bright * 55 + bl * dark * dark * 55;
        r += lift; g += lift; b += lift;
      }
      if (contrast !== 1) { r = (r - 128) * contrast + 128; g = (g - 128) * contrast + 128; b = (b - 128) * contrast + 128; }
      if (sat !== 1) { const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b; r = gray + (r - gray) * sat; g = gray + (g - gray) * sat; b = gray + (b - gray) * sat; }
      // Vibrance: dull colours gain more than strong ones.
      if (vib) { const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b, most = Math.max(r, g, b), k = 1 + vib * (1 - (most > 0 ? (most - Math.min(r, g, b)) / most : 0)); r = gray + (r - gray) * k; g = gray + (g - gray) * k; b = gray + (b - gray) * k; }
      if (warm) { r += warm; b -= warm; }
      if (tint) { r += tint / 2; g -= tint; b += tint / 2; }
      if (vig) {
        const x = p % width, y = (p / width) | 0;
        const d = Math.hypot(x - cx, y - cy) / maxD;
        const f = 1 - vig * Math.max(0, d - 0.35) * 1.5;
        r *= f; g *= f; b *= f;
      }
      r = clamp(Math.round(r)); g = clamp(Math.round(g)); b = clamp(Math.round(b));
      if (tables) { r = tables[0][r]; g = tables[1][g]; b = tables[2][b]; }
      data[i] = r; data[i + 1] = g; data[i + 2] = b;
    }
  }
  // Unsharp mask with a 3 x 3 blur. amount runs from 0 to 100.
  function sharpen(data, width, height, amount) {
    if (!amount) return;
    const k = (amount / 100) * 1.4;
    const copy = new Uint8ClampedArray(data);
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      const at = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const blur = (copy[at + c - 4] + copy[at + c + 4] + copy[at + c - width * 4] + copy[at + c + width * 4] + copy[at + c] * 4) / 8;
        data[at + c] = clamp(Math.round(copy[at + c] + (copy[at + c] - blur) * k));
      }
    }
  }

  /* ---------- Filters ---------- */
  // A filter is a bundle of adjustments; its strength (0 to 100) scales the bundle.
  const FILTERS = [
    { id: "none", adjust: {} },
    { id: "bright", group: "portrait", adjust: { exposure: 10, contrast: 5, shadows: 12, vibrance: 14 } },
    { id: "warm", group: "portrait", adjust: { warmth: 34, tint: -9, exposure: 4, contrast: 2, saturation: 14 } },
    { id: "cool", group: "film", adjust: { warmth: -45, contrast: 6, saturation: 4 } },
    { id: "film", group: "film", adjust: { contrast: -12, saturation: -18, warmth: 18, exposure: 6, blacks: 22 } },
    { id: "punch", group: "film", adjust: { contrast: 28, saturation: 35, highlights: -10 } },
    { id: "mono", group: "bw", adjust: { saturation: -100, contrast: 18 } },
    { id: "fade", group: "film", adjust: { contrast: -22, shadows: 35, saturation: -15, exposure: 8 } },
    { id: "soft", group: "portrait", adjust: { clarity: -35, shadows: 16, exposure: 5, warmth: 8 } },
    { id: "rosy", group: "portrait", adjust: { tint: 26, warmth: 10, exposure: 6 } },
    { id: "vintage", group: "film", adjust: { warmth: 30, saturation: -25, vignette: 40, contrast: 10 } },
    { id: "noir", group: "bw", adjust: { saturation: -100, contrast: 48, vignette: 30 } },
    { id: "silver", group: "bw", adjust: { saturation: -100, contrast: -10, exposure: 10, whites: 12 } },
  ];
  const filterById = (id) => FILTERS.find((item) => item.id === id) || FILTERS[0];
  // The person's own adjustments plus the filter, scaled by its strength.
  function combine(adjust, filter) {
    const out = { ...DEFAULT_ADJUST, ...adjust };
    if (filter && filter.id !== "none") {
      const scale = (filter.strength ?? 100) / 100;
      const bundle = filterById(filter.id).adjust;
      for (const key of Object.keys(bundle)) out[key] = clamp(out[key] + bundle[key] * scale, -100, 100);
    }
    return out;
  }

  /* ---------- Turn, flip, straighten and crop ---------- */
  // doc: { rotate: 0..3 quarter turns, flipH, flipV, straighten: degrees (-45..45), crop: {x, y, w, h} as 0..1 of the turned picture or null }
  function turnedSize(width, height, doc) {
    const quarter = (doc.rotate || 0) % 2 === 1;
    return quarter ? { w: height, h: width } : { w: width, h: height };
  }
  // How far the straightened picture is enlarged so no empty corner shows.
  function straightenZoom(w, h, degrees) {
    const t = Math.abs(degrees) * Math.PI / 180;
    if (!t) return 1;
    const long = Math.max(w, h), short = Math.min(w, h);
    return Math.cos(t) + (long / short) * Math.sin(t);
  }
  function cropRect(width, height, doc) {
    const turned = turnedSize(width, height, doc);
    const c = doc.crop || { x: 0, y: 0, w: 1, h: 1 };
    const x = clamp(c.x, 0, 1), y = clamp(c.y, 0, 1);
    return { x: x * turned.w, y: y * turned.h, w: Math.max(1, clamp(c.w, 0.02, 1 - x + 1e-9) * turned.w), h: Math.max(1, clamp(c.h, 0.02, 1 - y + 1e-9) * turned.h), turned };
  }
  // The size of the finished picture (before any resizing for export).
  function outputSize(width, height, doc) {
    const rect = cropRect(width, height, doc);
    return { w: Math.max(1, Math.round(rect.w)), h: Math.max(1, Math.round(rect.h)) };
  }
  // Draws source (width x height) into ctx, turned, flipped, straightened and cropped, scaled to outW x outH.
  function drawTransformed(ctx, source, width, height, doc, outW, outH) {
    const rect = cropRect(width, height, doc);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(outW / rect.w, outH / rect.h);
    ctx.translate(-rect.x, -rect.y);
    ctx.translate(rect.turned.w / 2, rect.turned.h / 2);
    const zoom = straightenZoom(rect.turned.w, rect.turned.h, doc.straighten || 0);
    ctx.rotate(((doc.straighten || 0) * Math.PI) / 180);
    ctx.scale(zoom, zoom);
    ctx.scale(doc.flipH ? -1 : 1, doc.flipV ? -1 : 1);
    ctx.rotate(((doc.rotate || 0) * Math.PI) / 2);
    ctx.translate(-width / 2, -height / 2);
    ctx.drawImage(source, 0, 0, width, height);
    ctx.restore();
  }
  // Maps a point in the finished picture (0..outW, 0..outH) back to the original picture's pixels.
  function toSource(x, y, width, height, doc, outW, outH) {
    const rect = cropRect(width, height, doc);
    let px = (x / outW) * rect.w + rect.x - rect.turned.w / 2, py = (y / outH) * rect.h + rect.y - rect.turned.h / 2;
    const zoom = straightenZoom(rect.turned.w, rect.turned.h, doc.straighten || 0);
    const t = -((doc.straighten || 0) * Math.PI) / 180;
    [px, py] = [px * Math.cos(t) - py * Math.sin(t), px * Math.sin(t) + py * Math.cos(t)];
    px /= zoom; py /= zoom;
    const q = -((doc.rotate || 0) * Math.PI) / 2;
    // Undo the quarter turn first, then the flips (they were applied before it).
    [px, py] = [px * Math.cos(q) - py * Math.sin(q), px * Math.sin(q) + py * Math.cos(q)];
    if (doc.flipH) px = -px;
    if (doc.flipV) py = -py;
    return { x: Math.round((px + width / 2) * 1000) / 1000, y: Math.round((py + height / 2) * 1000) / 1000 };
  }
  // A crop frame with a fixed shape (ratio = width / height, or 0 for free), as large as fits and centred.
  function cropForRatio(width, height, doc, ratio) {
    const turned = turnedSize(width, height, doc);
    if (!ratio) return { x: 0, y: 0, w: 1, h: 1 };
    let w = turned.w, h = turned.w / ratio;
    if (h > turned.h) { h = turned.h; w = turned.h * ratio; }
    return { x: (turned.w - w) / 2 / turned.w, y: (turned.h - h) / 2 / turned.h, w: w / turned.w, h: h / turned.h };
  }

  /* ---------- Layers ---------- */
  // The picture is always the bottom layer. The rest sit above it, in order. Every change returns a new list.
  const BLENDS = [["normal", "source-over"], ["multiply", "multiply"], ["screen", "screen"], ["overlay", "overlay"], ["soft", "soft-light"]];
  const blendOp = (name) => (BLENDS.find(([key]) => key === name) || BLENDS[0])[1];
  const nextLayerId = (doc) => { doc.n = (doc.n || 0) + 1; return `L${doc.n}`; };
  // Moves one step up (delta 1) or down (delta -1). The picture stays at the bottom; nothing goes below it.
  function layerMove(layers, index, delta) {
    const to = index + delta;
    if (index < 1 || to < 1 || to >= layers.length) return layers.slice();
    const out = layers.slice();
    [out[index], out[to]] = [out[to], out[index]];
    return out;
  }
  function layerRemove(layers, index) { return index < 1 ? layers.slice() : layers.filter((_, i) => i !== index); }
  // A copy sits just above the original. The picture itself cannot be copied (use a cut-out for that).
  function layerDuplicate(layers, index, id) {
    if (index < 1 || !layers[index]) return layers.slice();
    const copy = { ...JSON.parse(JSON.stringify(layers[index])), id, copyOf: layers[index].id };
    const out = layers.slice();
    out.splice(index + 1, 0, copy);
    return out;
  }
  const layerIndex = (layers, id) => layers.findIndex((layer) => layer.id === id);

  const api = { BLENDS, blendOp, nextLayerId, layerMove, layerRemove, layerDuplicate, layerIndex, DEFAULT_ADJUST, ADJUST_KEYS, isNeutral, curveLut, curveTables, isIdentityCurve, applyAdjust, sharpen, FILTERS, filterById, combine, turnedSize, straightenZoom, cropRect, outputSize, drawTransformed, toSource, cropForRatio };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SetBGetStudio = api;
})(typeof window !== "undefined" ? window : globalThis);
