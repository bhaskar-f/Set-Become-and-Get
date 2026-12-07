/* Picture helpers shared by the image tools: hit a KB range, write the DPI into a JPG or PNG, read it back,
   and draw a picture into a frame. Everything stays in this browser. The byte functions are plain, so tests
   run them in Node. */
(() => {
/* ---------- DPI in the file ---------- */
// JPG keeps DPI in the JFIF header (APP0); PNG keeps pixels per metre in a pHYs chunk. The pixels are untouched.
const isJpeg = (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8;
const isPng = (bytes) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;

function jfifAt(bytes) {
  // The APP0 JFIF segment, when it comes right after the start marker (where encoders put it).
  return bytes[2] === 0xff && bytes[3] === 0xe0 && String.fromCharCode(...bytes.subarray(6, 11)) === "JFIF\0" ? 4 : -1;
}
let crcTable = null;
function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
// PNG chunks after the 8-byte signature: [{ type, start (of length field), end }]
function pngChunks(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks = [];
  for (let at = 8; at + 12 <= bytes.length;) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    chunks.push({ type, start: at, end: at + 12 + length });
    if (type === "IEND") break;
    at += 12 + length;
  }
  return chunks;
}

// Returns new bytes with the DPI set, or null if the file is neither JPG nor PNG.
function setDpi(bytes, dpi) {
  dpi = Math.max(1, Math.min(65535, Math.round(dpi)));
  if (isJpeg(bytes)) {
    let out;
    const at = jfifAt(bytes);
    if (at >= 0) out = bytes.slice();
    else {
      // No JFIF header: add one after the start marker.
      const app0 = Uint8Array.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0, 0, 0, 0, 0x00, 0x00]);
      out = new Uint8Array(bytes.length + app0.length);
      out.set(bytes.subarray(0, 2), 0);
      out.set(app0, 2);
      out.set(bytes.subarray(2), 2 + app0.length);
    }
    // Density units (1 = dots per inch), then X and Y density.
    out[13] = 1;
    out[14] = dpi >> 8; out[15] = dpi & 0xff;
    out[16] = dpi >> 8; out[17] = dpi & 0xff;
    return out;
  }
  if (isPng(bytes)) {
    const perMetre = Math.round(dpi / 0.0254);
    const chunk = new Uint8Array(21);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, 9);
    chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
    view.setUint32(8, perMetre);
    view.setUint32(12, perMetre);
    chunk[16] = 1; // unit: metre
    view.setUint32(17, crc32(chunk.subarray(4, 17)));
    const chunks = pngChunks(bytes);
    const old = chunks.find((item) => item.type === "pHYs");
    const ihdr = chunks.find((item) => item.type === "IHDR");
    if (!ihdr) return null;
    const cutStart = old ? old.start : ihdr.end;
    const cutEnd = old ? old.end : ihdr.end;
    const out = new Uint8Array(bytes.length - (cutEnd - cutStart) + chunk.length);
    out.set(bytes.subarray(0, cutStart), 0);
    out.set(chunk, cutStart);
    out.set(bytes.subarray(cutEnd), cutStart + chunk.length);
    return out;
  }
  return null;
}
// The DPI written in a JPG or PNG, or null when the file does not say.
function readDpi(bytes) {
  if (isJpeg(bytes)) {
    const at = jfifAt(bytes);
    if (at < 0) return null;
    const units = bytes[13];
    const x = (bytes[14] << 8) | bytes[15];
    if (units === 1) return x;
    if (units === 2) return Math.round(x * 2.54);
    return null;
  }
  if (isPng(bytes)) {
    const chunk = pngChunks(bytes).find((item) => item.type === "pHYs");
    if (!chunk) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset + chunk.start, 21);
    return view.getUint8(16) === 1 ? Math.round(view.getUint32(8) * 0.0254) : null;
  }
  return null;
}

// A 24-bit BMP from canvas pixels (RGBA, top row first). Transparency is not kept.
function encodeBmp(rgba, width, height) {
  const row = Math.ceil((width * 3) / 4) * 4;
  const out = new Uint8Array(54 + row * height);
  const view = new DataView(out.buffer);
  out.set([0x42, 0x4d]);
  view.setUint32(2, out.length, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // positive: rows are stored bottom up
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, row * height, true);
  view.setInt32(38, 2835, true); // 72 DPI
  view.setInt32(42, 2835, true);
  for (let y = 0; y < height; y++) {
    let to = 54 + (height - 1 - y) * row;
    for (let from = y * width * 4, end = from + width * 4; from < end; from += 4) {
      out[to++] = rgba[from + 2];
      out[to++] = rgba[from + 1];
      out[to++] = rgba[from];
    }
  }
  return out;
}

// An ICO file holding one PNG picture of at most 256 × 256.
function encodeIco(png, size) {
  const out = new Uint8Array(22 + png.length);
  const view = new DataView(out.buffer);
  view.setUint16(2, 1, true); // icon
  view.setUint16(4, 1, true); // one picture
  out[6] = size >= 256 ? 0 : size;
  out[7] = out[6];
  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, png.length, true);
  view.setUint32(18, 22, true);
  out.set(png, 22);
  return out;
}

// The "this way up" tag of a JPG (EXIF orientation): 1 means upright, which is also the answer when there is none.
function jpegOrientation(bytes) {
  if (!isJpeg(bytes)) return 1;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 2; at + 4 <= bytes.length && bytes[at] === 0xff; at += 2 + view.getUint16(at + 2)) {
    if (bytes[at + 1] === 0xda) break;
    if (bytes[at + 1] !== 0xe1 || at + 18 > bytes.length || view.getUint32(at + 4) !== 0x45786966) continue;
    const tiff = at + 10;
    const little = view.getUint16(tiff) === 0x4949;
    const ifd = tiff + view.getUint32(tiff + 4, little);
    if (ifd + 2 > bytes.length) break;
    for (let i = 0, count = view.getUint16(ifd, little); i < count && ifd + 14 + i * 12 <= bytes.length; i++)
      if (view.getUint16(ifd + 2 + i * 12, little) === 0x0112) return view.getUint16(ifd + 10 + i * 12, little) || 1;
  }
  return 1;
}

const pure = { jpegOrientation, setDpi, readDpi, crc32, isJpeg, isPng, encodeBmp, encodeIco };
if (typeof window === "undefined") { module.exports = pure; return; }
const kit = window.SetBGetToolKit;
const { toBlob, make } = kit;

/* ---------- Hitting a KB range ---------- */
// The best JPG of this canvas inside min–max KB: the sharpest that is not over max. If even the lowest
// quality is too big, the smallest is returned with fits: false; the caller says what to do.
async function fitJpeg(canvas, { min = 0, max = Infinity, type = "image/jpeg" } = {}) {
  let best = await toBlob(canvas, type, 0.95);
  if (best.size > max * 1024) {
    let low = 0.05, high = 0.95;
    best = await toBlob(canvas, type, low);
    for (let step = 0; step < 9; step++) {
      const middle = (low + high) / 2;
      const blob = await toBlob(canvas, type, middle);
      if (blob.size <= max * 1024) { best = blob; low = middle; } else high = middle;
    }
  }
  if (best.size < min * 1024) {
    const sharpest = await toBlob(canvas, type, 1);
    if (sharpest.size <= max * 1024) best = sharpest;
  }
  const size = best.size / 1024;
  return { blob: best, fits: size >= min && size <= max, tooBig: size > max, tooSmall: size < min };
}
// A blob with the DPI written in (JPG and PNG only; other types come back unchanged).
async function withDpi(blob, dpi) {
  if (!dpi) return blob;
  const bytes = setDpi(new Uint8Array(await blob.arrayBuffer()), dpi);
  return bytes ? new Blob([bytes], { type: blob.type }) : blob;
}

/* ---------- Drawing ---------- */
// Draws an image to cover (crop) or fit inside the box x, y, w, h. posX/posY (0–1) choose which part stays.
function drawInto(context, image, x, y, w, h, { fit = "fill", posX = 0.5, posY = 0.5 } = {}) {
  const iw = image.naturalWidth || image.width;
  const ih = image.naturalHeight || image.height;
  const scale = (fit === "fit" ? Math.min : Math.max)(w / iw, h / ih);
  const dw = iw * scale, dh = ih * scale;
  context.save();
  context.beginPath();
  context.rect(x, y, w, h);
  context.clip();
  context.imageSmoothingQuality = "high";
  context.drawImage(image, x + (w - dw) * posX, y + (h - dh) * posY, dw, dh);
  context.restore();
}
function whiteCanvas(width, height) {
  const canvas = make("canvas", { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) });
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, context };
}
// Writes text centred in a box, shrinking it until it fits (any script: English, Hindi, Bengali).
function fitText(context, text, x, y, w, h, { weight = 600, color = "#000000" } = {}) {
  let size = h * 0.8;
  const family = '"Noto Sans", "Noto Sans Devanagari", "Noto Sans Bengali", sans-serif';
  context.font = `${weight} ${size}px ${family}`;
  while (size > 6 && context.measureText(text).width > w * 0.94) {
    size *= 0.92;
    context.font = `${weight} ${size}px ${family}`;
  }
  context.fillStyle = color;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, x + w / 2, y + h / 2);
}
const loadFonts = (text) => Promise.all(["Noto Sans", "Noto Sans Devanagari", "Noto Sans Bengali"].map((name) => document.fonts?.load?.(`600 32px "${name}"`, text)?.catch(() => {})));
// "photo.jpeg" → "photo"
const stem = (name) => (String(name).replace(/\.[a-z0-9]+$/i, "").replace(/[\\/:*?"<>|]+/g, "-").trim() || "picture").slice(0, 80);

// HEIC (iPhone photos) and TIFF (scanners): most browsers cannot open them, so a decoder is loaded when needed.
const libraries = {};
function loadScript(src) {
  libraries[src] = libraries[src] || new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => { delete libraries[src]; script.remove(); reject(new Error("library-load-failed")); };
    document.head.append(script);
  });
  return libraries[src];
}
function canvasFor(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
async function decodeHeic(buffer) {
  await loadScript("/tools/lib/heif.js");
  const heif = await window.libheif();
  const [picture] = new heif.HeifDecoder().decode(new Uint8Array(buffer));
  if (!picture) throw new Error("unreadable");
  const canvas = canvasFor(picture.get_width(), picture.get_height());
  const context = canvas.getContext("2d");
  const pixels = context.createImageData(canvas.width, canvas.height);
  await new Promise((resolve, reject) => picture.display(pixels, (done) => (done ? resolve() : reject(new Error("unreadable")))));
  context.putImageData(pixels, 0, 0);
  return canvas;
}
// The first page of a TIFF.
async function decodeTiff(buffer) {
  await loadScript("/tools/lib/tiff.js");
  const tiff = window.SetBGetTiff;
  const [page] = tiff.decode(buffer);
  tiff.decodeImage(buffer, page);
  const rgba = tiff.toRGBA8(page);
  const canvas = canvasFor(page.width, page.height);
  canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length), page.width, page.height), 0, 0);
  return canvas;
}
// The browser opens what it can (Safari opens HEIC and TIFF itself); otherwise decode to PNG first.
async function openPicture(file) {
  try {
    return await kit.loadImage(file);
  } catch (error) {
    const decode = /\.(heic|heif)$/i.test(file.name) || /^image\/hei[cf]/i.test(file.type) ? decodeHeic
      : /\.tiff?$/i.test(file.name) || file.type === "image/tiff" ? decodeTiff : null;
    if (!decode) throw error;
    return kit.loadImage(await kit.toBlob(await decode(await file.arrayBuffer()), "image/png"));
  }
}

// A picture ready to put on a PDF page, the right way up. An upright JPG goes in untouched.
async function uprightPicture(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isJpeg(bytes) && jpegOrientation(bytes) === 1) return { bytes, png: false };
  // Drawing an <img> applies its orientation tag.
  const { image, url } = await openPicture(file);
  const png = !isJpeg(bytes) && !/hei[cf]/i.test(`${file.type} ${file.name}`);
  const canvas = canvasFor(image.naturalWidth || 1024, image.naturalHeight || 1024);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  const blob = await kit.toBlob(canvas, png ? "image/png" : "image/jpeg", 0.92);
  return { bytes: new Uint8Array(await blob.arrayBuffer()), png };
}

window.SetBGetImages = { openPicture, uprightPicture, ...pure, fitJpeg, withDpi, drawInto, whiteCanvas, fitText, loadFonts, stem };
})();
