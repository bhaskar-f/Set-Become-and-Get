/* Finds the four corners of a sheet of paper in a photo (the scanner's starting guess; the person can still drag them).
   Works on a small copy of the picture: the paper is taken to be the biggest bright (or dark) patch, and its corners are
   the extreme points of that patch along the two diagonals. Returns [[u, v] ×4] as fractions of the picture, in the order
   top-left, top-right, bottom-right, bottom-left, or null when no sheet-like patch is found. A plain function, so tests run it in Node. */
(function (root) {
  function grey(rgba, w, h) {
    const out = new Float32Array(w * h);
    for (let i = 0; i < out.length; i++) out[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
    return out;
  }
  function blur(src, w, h, r) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += src[y * w + xx]; n++; } } tmp[y * w + x] = s / n; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; n++; } } out[y * w + x] = s / n; }
    return out;
  }
  function otsu(values) {
    const hist = new Array(256).fill(0);
    for (const v of values) hist[Math.max(0, Math.min(255, Math.round(v)))]++;
    const total = values.length;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, best = 0, threshold = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue;
      const wF = total - wB; if (!wF) break;
      sumB += t * hist[t];
      const mB = sumB / wB, mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; threshold = t; }
    }
    return threshold;
  }
  // The biggest 4-connected patch of `on` pixels: its extreme points along the diagonals, and its size.
  function biggestPatch(on, w, h) {
    const seen = new Uint8Array(w * h);
    let best = null;
    const stack = [];
    for (let start = 0; start < w * h; start++) {
      if (!on[start] || seen[start]) continue;
      let area = 0;
      const ext = { tl: null, tr: null, br: null, bl: null, tlv: Infinity, trv: -Infinity, brv: -Infinity, blv: Infinity };
      stack.push(start); seen[start] = 1;
      while (stack.length) {
        const p = stack.pop(); const x = p % w, y = (p - x) / w;
        area++;
        const a = x + y, b = x - y;
        if (a < ext.tlv) { ext.tlv = a; ext.tl = [x, y]; }
        if (a > ext.brv) { ext.brv = a; ext.br = [x, y]; }
        if (b > ext.trv) { ext.trv = b; ext.tr = [x, y]; }
        if (b < ext.blv) { ext.blv = b; ext.bl = [x, y]; }
        if (x > 0 && on[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack.push(p - 1); }
        if (x < w - 1 && on[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack.push(p + 1); }
        if (y > 0 && on[p - w] && !seen[p - w]) { seen[p - w] = 1; stack.push(p - w); }
        if (y < h - 1 && on[p + w] && !seen[p + w]) { seen[p + w] = 1; stack.push(p + w); }
      }
      if (!best || area > best.area) best = { area, corners: [ext.tl, ext.tr, ext.br, ext.bl] };
    }
    return best;
  }
  const quadArea = (q) => Math.abs(q.reduce((s, p, i) => { const n = q[(i + 1) % 4]; return s + (p[0] * n[1] - n[0] * p[1]); }, 0)) / 2;
  const convex = (q) => { let sign = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4]; const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (cross) { if (sign && Math.sign(cross) !== sign) return false; sign = Math.sign(cross); } } return true; };

  function detectCorners(rgba, w, h) {
    const smooth = blur(grey(rgba, w, h), w, h, 2);
    const threshold = otsu(smooth);
    let best = null;
    for (const bright of [true, false]) {
      const on = new Uint8Array(w * h);
      for (let i = 0; i < on.length; i++) on[i] = (smooth[i] > threshold) === bright ? 1 : 0;
      const patch = biggestPatch(on, w, h);
      if (!patch) continue;
      const q = patch.corners;
      const share = quadArea(q) / (w * h);
      const fill = patch.area / Math.max(1, quadArea(q));
      // A sheet: a convex four-sided patch that takes 15% to 99% of the picture and fills most of its corners' outline.
      if (share < 0.15 || share > 0.99 || !convex(q) || fill < 0.7) continue;
      const score = patch.area * fill;
      if (!best || score > best.score) best = { score, q };
    }
    return best ? best.q.map(([x, y]) => [Math.min(1, Math.max(0, x / (w - 1))), Math.min(1, Math.max(0, y / (h - 1)))]) : null;
  }
  const api = { detectCorners };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SetBGetCorners = api;
})(typeof window !== 'undefined' ? window : globalThis);
