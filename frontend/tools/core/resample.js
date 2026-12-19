/* Making a picture bigger or smaller with the Lanczos method (sharp, few halos), and a light sharpening pass. Pictures are RGBA byte arrays.
   Plain functions, so tests run them in Node. */
(function (root) {
  const A = 3;
  const sinc = (x) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
  const lanczos = (x) => (Math.abs(x) >= A ? 0 : sinc(x) * sinc(x / A));
  // Weights for each output position along one direction.
  function weights(inSize, outSize) {
    const scale = outSize / inSize, support = scale < 1 ? A / scale : A, stretch = Math.min(1, scale);
    const out = new Array(outSize);
    for (let i = 0; i < outSize; i++) {
      const center = (i + 0.5) / scale - 0.5;
      const first = Math.max(0, Math.floor(center - support)), last = Math.min(inSize - 1, Math.ceil(center + support));
      const w = []; let sum = 0;
      for (let j = first; j <= last; j++) { const v = lanczos((j - center) * stretch); w.push(v); sum += v; }
      out[i] = { first, w: w.map((v) => v / (sum || 1)) };
    }
    return out;
  }
  // onRows(rowsDone, rowsTotal) is called now and then so a page can stay responsive; resize returns a promise.
  async function resize(src, width, height, newWidth, newHeight, onRows) {
    const wx = weights(width, newWidth), wy = weights(height, newHeight);
    const mid = new Float32Array(newWidth * height * 4);
    const tick = async (done, total) => { if (onRows && done % 64 === 0) await onRows(done, total); };
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < newWidth; x++) {
        const { first, w } = wx[x];
        let r = 0, g = 0, b = 0, a = 0;
        for (let k = 0; k < w.length; k++) { const o = (y * width + first + k) * 4; r += src[o] * w[k]; g += src[o + 1] * w[k]; b += src[o + 2] * w[k]; a += src[o + 3] * w[k]; }
        const o = (y * newWidth + x) * 4; mid[o] = r; mid[o + 1] = g; mid[o + 2] = b; mid[o + 3] = a;
      }
      await tick(y, height * 2);
    }
    const out = new Uint8ClampedArray(newWidth * newHeight * 4);
    for (let y = 0; y < newHeight; y++) {
      const { first, w } = wy[y];
      for (let x = 0; x < newWidth; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let k = 0; k < w.length; k++) { const o = ((first + k) * newWidth + x) * 4; r += mid[o] * w[k]; g += mid[o + 1] * w[k]; b += mid[o + 2] * w[k]; a += mid[o + 3] * w[k]; }
        const o = (y * newWidth + x) * 4; out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = a;
      }
      await tick(height + y, height * 2);
    }
    return out;
  }
  // Unsharp mask: the picture plus `amount` times what a 3 x 3 blur takes away. Edges are left alone.
  function sharpen(pixels, width, height, amount) {
    if (!amount) return pixels;
    const out = new Uint8ClampedArray(pixels);
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) for (let c = 0; c < 3; c++) {
      const o = (y * width + x) * 4 + c;
      const blur = (pixels[o - 4] + pixels[o + 4] + pixels[o - width * 4] + pixels[o + width * 4] + 4 * pixels[o]) / 8;
      out[o] = pixels[o] + amount * (pixels[o] - blur);
    }
    return out;
  }
  const api = { resize, sharpen };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SetBGetResample = api;
})(typeof window !== 'undefined' ? window : globalThis);
