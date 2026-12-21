// Photo studio: crop, tone and curves, selecting, background, retouching, filters, text, drawing, effects, layers with masks, and
// saving at a size you choose. Runs in this browser; nothing is uploaded. The picture is never changed: the edits are a list that is
// drawn again on every change, so Undo is exact and the saved picture is made from the original, not from a screenshot.
(() => {
const { T, $, $$, kb, make, setUrl, loadImage, loadPdfLibrary, dropTarget, offerSave } = window.SetBGetToolKit;
const S = window.SetBGetStudio, B = window.SetBGetStudioBrush, ICONS = window.SetBGetStudioIcons;
const { stem, fitJpeg, withDpi } = window.SetBGetImages;

const MAX_SOURCE = 3200;     // longer sides are made smaller, so a phone does not run out of memory
const PREVIEW_SIDE = 1200;
const HISTORY = 40;
const DPI = 300;             // what centimetres and inches mean in pixels
const COLORS = ["#171512", "#ffffff", "#bd3a20", "#e0a12b", "#2c7a3a", "#2264a6", "#6c47a4"];
const BACKS = [["clear", "bgClearShort"], ["#ffffff", "bgWhite"], ["#a9cdea", "bgBlue"], ["#cfcfcb", "bgGreyShort"], ["#b3322a", "bgRed"]];
const FONTS = [["Anek Latin", "Anek", "Aa", "800 21px"], ["Noto Sans", "Noto", "Aa", "500 20px"], ["Georgia", "Serif", "Aa", "400 21px"], ["Noto Sans Devanagari", "हिन्दी", "अआ", "600 18px"], ["Noto Sans Bengali", "বাংলা", "অআ", "600 18px"], ["Courier New", "fontType", "Aa", "500 18px"]];
const FALLBACK = '"Noto Sans", "Noto Sans Devanagari", "Noto Sans Bengali", sans-serif';
const FORMS = [["fmPhoto", 200, 230, 20, 50], ["fmPhotoLarge", 413, 531, 20, 50], ["fmPassport", 350, 450, 20, 100], ["fmSign", 140, 60, 10, 20], ["fmSignWide", 350, 150, 10, 20], ["fmThumb", 240, 240, 20, 50]];
const root = $("#psStudio"), stage = $("#psStage"), view = $("#psView"), overlay = $("#psOverlay"), panel = $("#psPanel"), foot = $("#psFoot"), rail = $("#psRail");
const ctx = view.getContext("2d", { willReadFrequently: true }), octx = overlay.getContext("2d");

const straight = () => [[0, 0], [255, 255]];
const noCurves = () => ({ all: straight(), r: straight(), g: straight(), b: straight() });
const photoLayer = () => ({ id: "L1", type: "photo", nameKey: "lyPhoto", visible: true, opacity: 1, blend: "normal" });
const fresh = () => ({ rotate: 0, flipH: false, flipV: false, straighten: 0, crop: null, out: null, limit: null, adjust: { ...S.DEFAULT_ADJUST }, curves: noCurves(), filter: { id: "none", strength: 100 }, fx: {}, retouch: [], select: null, layers: [photoLayer()], n: 1 });
const state = {
  file: null, src: null, W: 0, H: 0, doc: fresh(), past: [], future: [], tool: "home", entry: null, sel: "L1", store: {}, busy: false, saved: null, uid: 0,
  rect: { x: 0, y: 0, w: 1, h: 1 }, zoom: { k: 1, x: 0, y: 0 }, live: null, drag: null, hintTimer: 0,
  adjTab: "light", adjKey: { light: "exposure", colour: "saturation", detail: "sharpen" }, channel: "all", point: -1,
  selTool: "tap", selMode: "add", selShape: "rect", selSize: 30, tolerance: 18,
  retouch: "heal", retouchSize: 28, hard: 60, from: null, offset: null, aim: null, opts: true,
  fltTab: "all", textTab: "font", textColor: "#ffffff", brush: "brush", brushSize: 18, brushOpacity: 100, brushColor: "#bd3a20",
  fxKey: "vignette", picKey: "opacity", fileName: "", backTab: "colour", shape: "box", maskMode: "erase", maskSize: 30, pad: [], padColor: "#171512", form: 0, formKb: 0,
  words: { lang: "", mode: "lines", found: null, key: "", busy: false, pick: null, tab: "blend" },
  compare: false, split: 0.5, lock: true, unit: "px", type: "image/jpeg", made: null,
};
const clone = (doc) => JSON.parse(JSON.stringify(doc));
const layers = () => state.doc.layers;
const selLayer = () => layers().find((layer) => layer.id === state.sel) || layers()[0];
const uid = () => ++state.uid;
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const icon = (name, size = 23) => `<svg class="lu" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const canvasOf = (w, h) => make("canvas", { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const signed = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`;
const FLOAT = { text: 1, image: 1, shape: 1, sign: 1 };       // layers that can be moved, turned and resized on the picture

function layerName(layer) {
  if (layer.type === "text") return String(layer.text).trim().split("\n")[0] || T("lyText");
  if (layer.type === "fill") return layer.fill.color ? (BACKS.find(([c]) => c === layer.fill.color) ? T(BACKS.find(([c]) => c === layer.fill.color)[1]) : T("lyFill")) : layer.fill.blur ? T("lyBlur") : T("lyBackPhoto");
  return `${T(layer.nameKey)}${layer.num > 1 ? ` ${layer.num}` : ""}`;
}
function layerNote(layer) {
  const kind = layer.type === "cutout" ? T("lnCut") : layer.type === "photo" ? T("lnOriginal") : layer.type === "fill" && layer.fill.color ? T("lyFill") : layer.type === "text" ? T("lyText") : T({ paint: "lnDraw", image: "lnPicture", shape: "lnShape", sign: "lnDraw", tone: "lnTone", fill: "psBackground" }[layer.type]);
  return `${kind}${layer.mask && layer.type !== "cutout" ? `, ${T("lnMask")}` : ""}${layer.visible ? "" : `, ${T("lnHidden")}`}`;
}
function addLayer(layer, at = layers().length) {
  const same = layers().filter((item) => item.nameKey === layer.nameKey).length;
  const made = { visible: true, opacity: 1, blend: "normal", ...layer, id: S.nextLayerId(state.doc), num: same + 1 };
  layers().splice(at, 0, made);
  state.sel = made.id;
  return made;
}
// A short message on the picture.
function hint(text, ms = 3200) {
  clearTimeout(state.hintTimer);
  const line = $("#psHint");
  line.textContent = text || ""; line.hidden = !text;
  sizeChip();
  if (text && ms) state.hintTimer = setTimeout(() => hint(""), ms);
}

/* ---------- History: the edits are a list, so Undo is exact. A tool counts as one step once it is applied. ---------- */
function remember() {
  state.past.push(clone(state.doc));
  if (state.past.length > HISTORY) { state.past.shift(); if (state.entry) state.entry.past = Math.max(0, state.entry.past - 1); }
  state.future = []; buttons();
}
const floor = () => (state.entry ? state.entry.past : 0);
function buttons() { $("#psUndo").disabled = state.past.length <= floor(); $("#psRedo").disabled = !state.future.length; }
function undo() { if (state.past.length <= floor()) return; state.future.push(clone(state.doc)); state.doc = state.past.pop(); afterJump(); }
function redo() { if (!state.future.length) return; state.past.push(clone(state.doc)); state.doc = state.future.pop(); afterJump(); }
function afterJump() { if (!layers().some((layer) => layer.id === state.sel)) state.sel = layers().at(-1).id; state.point = -1; buttons(); drawPanel(); render(); if (state.tool === "export" || state.tool === "form") measure(); }

/* ---------- Drawing the picture ---------- */
// Each use (the screen, the saved file, small thumbnails, the "before" side) keeps its own finished steps, so they do not push each other out.
const slots = {};
const slot = (name) => (slots[name] ||= { paint: {}, masks: new Map() });
const sideScale = (side = PREVIEW_SIDE) => Math.min(1, side / Math.max(state.W, state.H));
// Smooth blur that works in every browser: draw small, average, draw large.
function softBlur(source, radius) {
  if (radius < 0.4) return source;
  const down = Math.max(1, radius / 3), w = Math.max(1, Math.round(source.width / down)), h = Math.max(1, Math.round(source.height / down));
  let small = canvasOf(w, h);
  let c = small.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(source, 0, 0, w, h);
  const r = Math.max(1, Math.round(radius / down));
  // Shifted copies added together are an average; it works on colour and on transparency alike.
  for (let pass = 0; pass < 2; pass++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const next = canvasOf(w, h), n = next.getContext("2d");
    let count = 0;
    for (let i = -r; i <= r; i++) { count++; n.globalAlpha = 1 / count; n.globalCompositeOperation = count === 1 ? "copy" : "source-over"; if (count === 1) { n.drawImage(small, dx * i, dy * i); n.globalCompositeOperation = "source-over"; } else mixIn(n, small, dx * i, dy * i, 1 / count); }
    small = next;
  }
  const out = canvasOf(source.width, source.height);
  c = out.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(small, 0, 0, out.width, out.height);
  return out;
}
// Averages a picture into a canvas, transparency included: keep (1 - share) of what is there, then add the share.
function mixIn(c, source, x, y, share) {
  c.globalAlpha = share; c.globalCompositeOperation = "destination-out"; c.fillStyle = "#000"; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.globalCompositeOperation = "lighter"; c.drawImage(source, x, y);
  c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
}
function plain(scale, s) {
  if (s.plain?.scale === scale && s.plain.src === state.src) return s.plain;
  const canvas = canvasOf(state.W * scale, state.H * scale), c = canvas.getContext("2d", { willReadFrequently: true });
  c.imageSmoothingQuality = "high"; c.drawImage(state.src, 0, 0, canvas.width, canvas.height);
  return (s.plain = { scale, src: state.src, canvas });
}
const scaled = (stroke, scale) => ({ ...stroke, points: stroke.points.map(([x, y]) => [x * scale, y * scale]), r: Math.max(1, stroke.r * scale), dx: (stroke.dx || 0) * scale, dy: (stroke.dy || 0) * scale });
// The picture with its retouching. Finished strokes are kept, so only a new one costs time.
function retouched(d, scale, s) {
  const base = plain(scale, s);
  const live = state.live?.kind === "retouch" && d.retouch.includes(state.live.stroke) ? state.live.stroke : null;
  const done = d.retouch.filter((stroke) => stroke !== live);
  if (!d.retouch.length) return { canvas: base.canvas, key: "" };
  const ids = done.map((stroke) => stroke.u);
  let kept = s.retouch;
  if (!kept || kept.base !== base || kept.ids.some((id, i) => id !== ids[i])) {
    const w = base.canvas.width, h = base.canvas.height;
    kept = s.retouch = { base, ids: [], data: base.canvas.getContext("2d").getImageData(0, 0, w, h), canvas: canvasOf(w, h) };
  }
  for (const stroke of done.slice(kept.ids.length)) { B.retouch(kept.data.data, kept.data.width, kept.data.height, scaled(stroke, scale)); kept.ids.push(stroke.u); }
  const c = kept.canvas.getContext("2d");
  // Healing is worked out when the finger is lifted; the other brushes show while painting.
  if (live && live.kind !== "heal") { const now = new ImageData(new Uint8ClampedArray(kept.data.data), kept.data.width, kept.data.height); B.retouch(now.data, now.width, now.height, scaled(live, scale)); c.putImageData(now, 0, 0); }
  else c.putImageData(kept.data, 0, 0);
  return { canvas: kept.canvas, key: `${ids.join()}${live ? `+${live.points.length}` : ""}` };
}
function applyTone(c, w, h, adjust, curves) {
  const tables = S.curveTables(curves);
  if (S.isNeutral(adjust) && !tables) return;
  const data = c.getImageData(0, 0, w, h);
  S.applyAdjust(data.data, w, h, adjust, tables);
  B.clarity(data.data, w, h, adjust.clarity);
  S.sharpen(data.data, w, h, adjust.sharpen);
  c.putImageData(data, 0, 0);
}
function adjusted(d, scale, s) {
  const from = retouched(d, scale, s), look = S.combine({}, d.filter);
  if (S.isNeutral(d.adjust) && S.isNeutral(look) && !S.curveTables(d.curves)) return from.canvas;
  const key = JSON.stringify([scale, d.adjust, look, d.curves, from.key, state.opened]);
  if (s.tone?.key === key) return s.tone.canvas;
  const canvas = canvasOf(from.canvas.width, from.canvas.height), c = canvas.getContext("2d", { willReadFrequently: true });
  c.drawImage(from.canvas, 0, 0);
  // Your own changes first and the filter over them, so black and white stays black and white.
  applyTone(c, canvas.width, canvas.height, d.adjust, d.curves);
  applyTone(c, canvas.width, canvas.height, look, noCurves());
  s.tone = { key, canvas };
  return canvas;
}

/* ---------- Strokes, masks and selections ---------- */
// Draws a brush mark: a plain line when its edge is sharp, worked out pixel by pixel when it is soft.
function mark(c, points, r, hard, color, scale) {
  const pts = points.map(([x, y]) => [x * scale, y * scale]), radius = Math.max(0.6, r * scale);
  if (hard >= 0.95 || radius < 2) {
    c.strokeStyle = c.fillStyle = color; c.lineCap = c.lineJoin = "round"; c.lineWidth = radius * 2;
    c.beginPath();
    if (pts.length === 1) { c.arc(pts[0][0], pts[0][1], radius, 0, Math.PI * 2); c.fill(); return; }
    c.moveTo(...pts[0]); for (const p of pts.slice(1)) c.lineTo(...p); c.stroke();
    return;
  }
  const box = B.strokeAlpha(pts, radius, hard, c.canvas.width, c.canvas.height);
  if (!box) return;
  const sheet = canvasOf(box.w, box.h), t = sheet.getContext("2d"), data = t.createImageData(box.w, box.h);
  const [red, green, blue] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  for (let i = 0; i < box.alpha.length; i++) { data.data[i * 4] = red; data.data[i * 4 + 1] = green; data.data[i * 4 + 2] = blue; data.data[i * 4 + 3] = box.alpha[i]; }
  t.putImageData(data, 0, 0);
  c.drawImage(sheet, box.x, box.y);
}
// A mask is a list too: what it starts from (the person, everything, nothing) and what was added, taken away or turned over.
const newMask = (base, kind = "") => ({ base, kind, ops: [], feather: 0 });
const maskKey = (mask, w) => `${w}|${mask.base}|${mask.feather}|${mask.ops.map((op) => `${op.u}:${op.points ? op.points.length : ""}${op.box ? op.box.join() : ""}`).join()}`;
function maskCanvas(mask, w, h, s) {
  const key = `${state.opened}|${maskKey(mask, w)}`;
  if (s.masks.has(key)) return s.masks.get(key);
  const scale = w / state.W;
  let canvas = canvasOf(w, h), c = canvas.getContext("2d");
  c.fillStyle = "#000"; c.imageSmoothingQuality = "high";
  if (mask.base === "all") c.fillRect(0, 0, w, h); else if (mask.base !== "none" && state.store[mask.base]) c.drawImage(state.store[mask.base], 0, 0, w, h);
  for (const op of mask.ops) {
    if (op.op === "invert") { const turned = canvasOf(w, h), t = turned.getContext("2d"); t.fillStyle = "#000"; t.fillRect(0, 0, w, h); t.globalCompositeOperation = "destination-out"; t.drawImage(canvas, 0, 0); canvas = turned; c = t; c.globalCompositeOperation = "source-over"; continue; }
    c.globalCompositeOperation = op.mode === "erase" ? "destination-out" : "source-over"; c.fillStyle = "#000";
    if (op.op === "brush") mark(c, op.points, op.r, op.hard ?? 0.7, "#000000", scale);
    else if (op.op === "lasso") { c.beginPath(); op.points.forEach(([x, y], i) => (i ? c.lineTo(x * scale, y * scale) : c.moveTo(x * scale, y * scale))); c.closePath(); c.fill(); }
    else if (op.op === "shape") { const [x, y, bw, bh] = op.box.map((v) => v * scale); c.beginPath(); if (op.shape === "oval") c.ellipse(x + bw / 2, y + bh / 2, Math.abs(bw / 2), Math.abs(bh / 2), 0, 0, Math.PI * 2); else c.rect(x, y, bw, bh); c.fill(); }
    else if (op.op === "stored" && state.store[op.store]) c.drawImage(state.store[op.store], 0, 0, w, h);
  }
  if (mask.feather > 0) canvas = softBlur(canvas, (mask.feather * w) / 700);
  s.masks.set(key, canvas);
  if (s.masks.size > 10) s.masks.delete(s.masks.keys().next().value);
  return canvas;
}

/* ---------- Layers ---------- */
const unit = () => state.W / 1000;
function paintStroke(c, stroke, scale) {
  const r = stroke.r;
  c.save();
  c.globalAlpha = stroke.opacity;
  if (stroke.kind === "erase") { c.globalCompositeOperation = "destination-out"; c.globalAlpha = 1; mark(c, stroke.points, r, 1, "#000000", scale); }
  else if (stroke.kind === "brush") mark(c, stroke.points, r, 0.55, stroke.color, scale);
  else if (stroke.kind === "spray") {
    c.fillStyle = stroke.color;
    const dot = Math.max(0.6, r * scale * 0.06);
    stroke.points.forEach(([x, y], i) => { for (let n = 0; n < 14; n++) { const seed = stroke.u * 100003 + i * 41 + n, a = B.chance(seed) * Math.PI * 2, d = Math.sqrt(B.chance(seed + 7777777)) * r; c.beginPath(); c.arc((x + Math.cos(a) * d) * scale, (y + Math.sin(a) * d) * scale, dot, 0, Math.PI * 2); c.fill(); } });
  } else if (stroke.kind === "marker") {
    c.globalAlpha = stroke.opacity * 0.55; c.strokeStyle = stroke.color; c.lineCap = "square"; c.lineJoin = "bevel"; c.lineWidth = Math.max(1, r * 2 * scale);
    c.beginPath(); stroke.points.forEach(([x, y], i) => (i ? c.lineTo(x * scale, y * scale) : c.moveTo(x * scale, y * scale))); if (stroke.points.length === 1) c.lineTo(stroke.points[0][0] * scale + 0.1, stroke.points[0][1] * scale); c.stroke();
  } else mark(c, stroke.points, r * 0.6, 1, stroke.color, scale);
  c.restore();
}
function paintSheet(layer, w, h, scale, s) {
  const live = state.live?.kind === "paint" && layer.strokes.includes(state.live.stroke) ? state.live.stroke : null;
  const done = layer.strokes.filter((stroke) => stroke !== live), ids = done.map((stroke) => stroke.u);
  let kept = s.paint[layer.id];
  if (!kept || kept.canvas.width !== w || kept.opened !== state.opened || kept.ids.some((id, i) => id !== ids[i])) kept = s.paint[layer.id] = { ids: [], canvas: canvasOf(w, h), opened: state.opened };
  for (const stroke of done.slice(kept.ids.length)) { paintStroke(kept.canvas.getContext("2d"), stroke, scale); kept.ids.push(stroke.u); }
  const out = canvasOf(w, h), c = out.getContext("2d");
  c.drawImage(kept.canvas, 0, 0);
  if (live) paintStroke(c, live, scale);
  return out;
}
const fontOf = (item, px) => `${item.bold ? (item.font === "Anek Latin" ? 800 : 700) : item.font === "Anek Latin" ? 600 : 400} ${Math.max(4, px)}px "${item.font}", ${item.font === "Courier New" ? '"Noto Sans Mono", monospace' : item.font === "Georgia" ? '"Noto Serif", serif, ' + FALLBACK : FALLBACK}`;
const probe = make("canvas").getContext("2d");
const SPACING = "letterSpacing" in probe;
function textSize(item) {
  const px = item.size * state.W;
  probe.font = fontOf(item, px); if (SPACING) probe.letterSpacing = `${((item.spacing || 0) / 100) * px}px`;
  const lines = String(item.text || " ").split("\n");
  return { w: Math.max(px * 0.4, ...lines.map((line) => probe.measureText(line).width)), h: px * (1.25 * lines.length + 0.1), lines, px };
}
const itemSize = (layer) => (layer.type === "text" ? textSize(layer) : { w: layer.w, h: layer.h });
// Text, pictures, shapes and signatures are drawn around their own centre, then turned.
// An added photo with its own light and colour (kept until they change).
const tonedKept = new Map();
function toned(layer) {
  const picture = state.store[layer.store], adjust = layer.adjust;
  if (!picture || !adjust || S.isNeutral({ ...S.DEFAULT_ADJUST, ...adjust })) return picture;
  const key = `${layer.store}|${JSON.stringify(adjust)}`;
  if (!tonedKept.has(key)) {
    const canvas = canvasOf(picture.width, picture.height), c = canvas.getContext("2d", { willReadFrequently: true });
    c.drawImage(picture, 0, 0); applyTone(c, canvas.width, canvas.height, { ...S.DEFAULT_ADJUST, ...adjust }, noCurves());
    tonedKept.set(key, canvas);
    if (tonedKept.size > 8) tonedKept.delete(tonedKept.keys().next().value);
  }
  return tonedKept.get(key);
}
function drawItem(c, layer, scale) {
  const size = itemSize(layer), w = size.w * scale, h = size.h * scale;
  c.save();
  c.translate(layer.x * scale, layer.y * scale); c.rotate(layer.rot || 0); if (layer.mirror) c.scale(-1, 1);
  if (layer.type === "text") {
    const px = size.px * scale;
    c.font = fontOf(layer, px); if (SPACING) c.letterSpacing = `${((layer.spacing || 0) / 100) * px}px`;
    c.textAlign = layer.align; c.textBaseline = "alphabetic"; c.lineJoin = "round";
    const x = layer.align === "left" ? -w / 2 : layer.align === "right" ? w / 2 : 0;
    size.lines.forEach((line, i) => {
      const y = (i - (size.lines.length - 1) / 2) * px * 1.25 + px * 0.325;
      if (layer.outline) { c.strokeStyle = layer.outlineColor || "#171512"; c.lineWidth = (layer.outline / 100) * px * 0.6; c.strokeText(line, x, y); }
      c.fillStyle = layer.color; c.fillText(line, x, y);
    });
  } else if (layer.type === "image") { const picture = toned(layer); c.imageSmoothingQuality = "high"; if (picture) c.drawImage(picture, -w / 2, -h / 2, w, h); }
  else if (layer.type === "sign") {
    c.strokeStyle = c.fillStyle = layer.color; c.lineCap = c.lineJoin = "round"; c.lineWidth = Math.max(1, layer.thick * w);
    for (const line of layer.lines) { c.beginPath(); line.forEach(([x, y], i) => (i ? c.lineTo((x - 0.5) * w, (y - 0.5) * h) : c.moveTo((x - 0.5) * w, (y - 0.5) * h))); if (line.length === 1) c.lineTo((line[0][0] - 0.5) * w + 0.1, (line[0][1] - 0.5) * h); c.stroke(); }
  } else {
    c.strokeStyle = c.fillStyle = layer.color; c.lineWidth = Math.max(1, layer.thick * unit() * scale); c.lineJoin = "round"; c.lineCap = "round";
    const x = -w / 2, y = -h / 2;
    c.beginPath();
    if (layer.shape === "oval") c.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
    else if (layer.shape === "round") c.roundRect(x, y, w, h, Math.min(w, h) * 0.2);
    else if (layer.shape === "star") for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 0.42 : 1; c[i ? "lineTo" : "moveTo"](Math.cos(a) * r * (w / 2), Math.sin(a) * r * (h / 2)); }
    else if (layer.shape === "line" || layer.shape === "arrow") { c.moveTo(x, 0); c.lineTo(-x, 0); if (layer.shape === "arrow") { const a = Math.min(w * 0.3, c.lineWidth * 4 + 6 * scale); c.moveTo(-x - a, -a * 0.8); c.lineTo(-x, 0); c.lineTo(-x - a, a * 0.8); } }
    else c.rect(x, y, w, h);
    if (layer.shape !== "line" && layer.shape !== "arrow") c.closePath();
    if (layer.solid && layer.shape !== "line" && layer.shape !== "arrow") c.fill(); else c.stroke();
  }
  c.restore();
}
function fillSheet(layer, base, d, s) {
  const w = base.width, h = base.height, sheet = canvasOf(w, h), c = sheet.getContext("2d"), fill = layer.fill;
  if (fill.color) { c.fillStyle = fill.color; c.fillRect(0, 0, w, h); return sheet; }
  if (fill.photo) { const p = state.store[fill.photo]; if (p) { const k = Math.max(w / p.width, h / p.height); c.imageSmoothingQuality = "high"; c.drawImage(p, (w - p.width * k) / 2, (h - p.height * k) / 2, p.width * k, p.height * k); } return sheet; }
  // The blurred room behind the person: the person is taken out first, so their colours do not bleed into it.
  const r = Math.max(1, (fill.blur / 100) * w * 0.06), cut = d.layers.find((item) => item.type === "cutout");
  c.drawImage(softBlur(base, r), 0, 0);
  if (cut) { const room = canvasOf(w, h), q = room.getContext("2d"); q.drawImage(base, 0, 0); q.globalCompositeOperation = "destination-out"; q.drawImage(maskCanvas({ ...cut.mask, feather: Math.max(2, cut.mask.feather) }, w, h, s), 0, 0); const soft = softBlur(room, r); for (let i = 0; i < 5; i++) c.drawImage(soft, 0, 0); }
  return sheet;
}
// One layer as a sheet the size of the picture.
function sheetFor(layer, scale, base, d, s) {
  const w = base.width, h = base.height;
  if (layer.type === "photo" && !layer.mask) return base;
  let sheet;
  if (layer.type === "photo" || layer.type === "cutout") { sheet = canvasOf(w, h); sheet.getContext("2d").drawImage(base, 0, 0); }
  else if (layer.type === "paint") sheet = paintSheet(layer, w, h, scale, s);
  else if (layer.type === "fill") sheet = fillSheet(layer, base, d, s);
  else { sheet = canvasOf(w, h); drawItem(sheet.getContext("2d"), layer, scale); }
  if (layer.mask) { const c = sheet.getContext("2d"); c.globalCompositeOperation = "destination-in"; c.drawImage(maskCanvas(layer.mask, w, h, s), 0, 0); }
  return sheet;
}
// Every visible layer, bottom to top, with its opacity and blend.
function compose(d, scale, name) {
  const s = slot(name), base = adjusted(d, scale, s);
  const canvas = canvasOf(base.width, base.height), c = canvas.getContext("2d", { willReadFrequently: true });
  for (const layer of d.layers) {
    if (!layer.visible) continue;
    let sheet;
    // An adjustment layer changes what is under it, only where its mask is.
    if (layer.type === "tone") {
      if (S.isNeutral(layer.adjust) && !S.curveTables(layer.curves)) continue;
      sheet = canvasOf(base.width, base.height);
      const t = sheet.getContext("2d", { willReadFrequently: true });
      t.drawImage(canvas, 0, 0); applyTone(t, base.width, base.height, { ...S.DEFAULT_ADJUST, ...layer.adjust }, layer.curves);
      t.globalCompositeOperation = "destination-in"; t.drawImage(maskCanvas(layer.mask, base.width, base.height, s), 0, 0);
    } else sheet = sheetFor(layer, scale, base, d, s);
    c.globalAlpha = layer.opacity; c.globalCompositeOperation = S.blendOp(layer.blend);
    c.drawImage(sheet, 0, 0);
  }
  c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
  return canvas;
}
// The finished frame: turned, cropped, and with the effects, at w x h.
function frame(d, w, h, name, { whole = false, checks = false, side } = {}) {
  const geo = whole ? { ...d, crop: null } : d;
  const full = whole ? S.turnedSize(state.W, state.H, d) : S.outputSize(state.W, state.H, d);
  // Never smaller than the screen's copy, so a retouched spot looks in the file as it did on the screen.
  const scale = side ? sideScale(side) : Math.min(1, Math.max(w / full.w, h / full.h, sideScale()));
  const comp = compose(d, scale, name);
  const canvas = canvasOf(w, h), c = canvas.getContext("2d", { willReadFrequently: true });
  c.imageSmoothingQuality = "high";
  S.drawTransformed(c, comp, comp.width, comp.height, geo, canvas.width, canvas.height);
  effects(c, d, geo, name);
  if (!checks) return canvas;
  const back = canvasOf(w, h), b = back.getContext("2d", { willReadFrequently: true }), step = Math.max(4, Math.round(w / 36));
  b.fillStyle = "#ffffff"; b.fillRect(0, 0, w, h); b.fillStyle = "#d3d0c8";
  for (let y = 0, row = 0; y < h; y += step, row++) for (let x = row % 2 ? step : 0; x < w; x += step * 2) b.fillRect(x, y, step, step);
  b.drawImage(canvas, 0, 0);
  return back;
}
function effects(c, d, geo, name) {
  const fx = d.fx || {}, w = c.canvas.width, h = c.canvas.height;
  if (!Object.values(fx).some(Boolean)) return;
  if (fx.back && state.store.person) {
    const sharp = canvasOf(w, h), q = sharp.getContext("2d");
    q.drawImage(c.canvas, 0, 0);
    const m = maskCanvas(newMask("person"), Math.round(state.W * sideScale(700)), Math.round(state.H * sideScale(700)), slot(name));
    const cut = canvasOf(w, h); S.drawTransformed(cut.getContext("2d"), m, m.width, m.height, geo, w, h);
    q.globalCompositeOperation = "destination-in"; q.drawImage(cut, 0, 0);
    c.drawImage(softBlur(c.canvas, (fx.back / 100) * w * 0.04), 0, 0); c.drawImage(sharp, 0, 0);
  }
  if (fx.glow) { const soft = softBlur(c.canvas, w * 0.025); c.globalAlpha = (fx.glow / 100) * 0.6; c.globalCompositeOperation = "screen"; c.drawImage(soft, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; }
  if (!(fx.pixel || fx.sharp || fx.vignette || fx.grain)) return;
  const data = c.getImageData(0, 0, w, h);
  if (fx.pixel) B.pixelate(data.data, w, h, fx.pixel);
  if (fx.sharp) S.sharpen(data.data, w, h, fx.sharp);
  if (fx.vignette) B.vignette(data.data, w, h, fx.vignette);
  if (fx.grain) B.grain(data.data, w, h, fx.grain);
  c.putImageData(data, 0, 0);
}

/* ---------- The screen ---------- */
const framing = () => state.tool === "crop" || state.tool === "form";     // the whole picture shows, with the crop frame on it
const shown = () => (framing() ? { ...state.doc, crop: null } : state.doc);
const finalSize = (d = state.doc) => d.out || S.outputSize(state.W, state.H, d);
function place() {
  const full = framing() ? S.turnedSize(state.W, state.H, state.doc) : S.outputSize(state.W, state.H, state.doc);
  const room = { w: stage.clientWidth, h: stage.clientHeight }, gap = framing() ? 12 : 0;
  const k = Math.min((room.w - gap * 2) / full.w, (room.h - gap * 2) / full.h), z = framing() ? { k: 1, x: 0, y: 0 } : state.zoom;
  const w = full.w * k * z.k, h = full.h * k * z.k;
  const free = (size, space, at) => { const slack = Math.max(0, (size - space) / 2); return (space - size) / 2 + Math.max(-slack, Math.min(slack, at)); };
  state.rect = { x: free(w, room.w, z.x), y: free(h, room.h, z.y), w, h };
}
let queued = 0;
function render() { cancelAnimationFrame(queued); queued = requestAnimationFrame(draw); }
function draw() {
  if (!state.src || root.hidden) return;
  place();
  const { rect } = state, dpr = Math.min(2, devicePixelRatio || 1);
  const k = Math.min(dpr, PREVIEW_SIDE / Math.max(rect.w, rect.h));
  const picture = frame(state.doc, Math.max(8, Math.round(rect.w * k)), Math.max(8, Math.round(rect.h * k)), "view", { whole: framing(), checks: true, side: PREVIEW_SIDE });
  view.width = picture.width; view.height = picture.height;
  ctx.drawImage(picture, 0, 0);
  Object.assign(view.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
  const ow = Math.round(stage.clientWidth * dpr), oh = Math.round(stage.clientHeight * dpr);
  if (overlay.width !== ow || overlay.height !== oh) { overlay.width = ow; overlay.height = oh; }
  sizeChip();
  overlayDraw();
}
function sizeChip() {
  const size = finalSize(), chip = $("#psSize");
  chip.textContent = `${size.w} × ${size.h} px`;
  chip.hidden = !framing() || !$("#psHint").hidden;
}
// From the original picture's pixels to the screen, and back.
function toScreen() {
  const { rect } = state, d = shown();
  const at = (x, y) => S.toSource(x, y, state.W, state.H, d, rect.w, rect.h);
  const o = at(0, 0), a = at(rect.w, 0), b = at(0, rect.h);
  return new DOMMatrix([(a.x - o.x) / rect.w, (a.y - o.y) / rect.w, (b.x - o.x) / rect.h, (b.y - o.y) / rect.h, o.x, o.y]).inverse().multiplySelf(new DOMMatrix()).preMultiplySelf(new DOMMatrix([1, 0, 0, 1, rect.x, rect.y]));
}
const through = (m, x, y) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f });
const toSource = (p) => { const s = S.toSource(p.x - state.rect.x, p.y - state.rect.y, state.W, state.H, shown(), state.rect.w, state.rect.h); return [s.x, s.y]; };
// How to turn new things so that they stand upright on a turned or mirrored picture.
function upright() {
  const d = state.doc, q = (d.rotate * Math.PI) / 2, s = (d.straighten * Math.PI) / 180, one = d.flipH !== d.flipV;
  return { rot: one ? -q + s + (d.flipV ? Math.PI : 0) : -q - s + (d.flipH ? Math.PI : 0), mirror: one };
}
// The four corners of a layer on the screen, and the spot of its turning handle.
function boxOf(layer) {
  const m = toScreen(), { w, h } = itemSize(layer), pad = layer.type === "text" ? itemSize(layer).px * 0.29 : 0, c = Math.cos(layer.rot || 0), s = Math.sin(layer.rot || 0), f = layer.mirror ? -1 : 1;
  const at = (x, y) => through(m, layer.x + x * f * c - y * s, layer.y + x * f * s + y * c);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => at((x * w) / 2 + x * pad, (y * Math.max(h, 1)) / 2));
  const centre = at(0, 0), top = { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 };
  const long = Math.hypot(top.x - centre.x, top.y - centre.y) || 1;
  let knob = { x: top.x + ((top.x - centre.x) / long) * 22, y: top.y + ((top.y - centre.y) / long) * 22 };
  if (layer.type === "shape" && layer.h < 1) knob = { x: top.x, y: top.y - 22 };
  return { corners, centre, knob };
}
const inPoly = (p, poly) => poly.every((a, i) => { const b = poly[(i + 1) % poly.length]; return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= -1; }) || poly.every((a, i) => { const b = poly[(i + 1) % poly.length]; return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) <= 1; });

/* ---------- What is drawn over the picture ---------- */
// The outline of a mask on the screen, kept until the mask or the view changes.
const outlines = new Map();
function outlineOf(mask) {
  const { rect } = state, d = shown(), key = [maskKey(mask, 0), state.opened, d.rotate, d.flipH, d.flipV, d.straighten, JSON.stringify(d.crop), rect.w, rect.h].join("|");
  if (outlines.has(key)) return outlines.get(key);
  const w = Math.round(Math.min(420, rect.w)), h = Math.max(1, Math.round((w * rect.h) / rect.w));
  const source = maskCanvas({ ...mask, feather: 0 }, Math.round(state.W * sideScale(700)), Math.round(state.H * sideScale(700)), slot("view"));
  const canvas = canvasOf(w, h), c = canvas.getContext("2d", { willReadFrequently: true });
  S.drawTransformed(c, source, source.width, source.height, d, w, h);
  const rgba = c.getImageData(0, 0, w, h).data, bytes = new Uint8Array(w * h);
  for (let i = 0; i < bytes.length; i++) bytes[i] = rgba[i * 4 + 3];
  const path = new Path2D(), kx = rect.w / w, ky = rect.h / h;
  for (const line of B.outline(bytes, w, h)) {
    // Every point becomes the middle of a soft bend, so the line is smooth and not a staircase.
    const pts = line.filter((_, i) => i % 3 === 0 || i === line.length - 1).map(([x, y]) => [x * kx, y * ky]);
    path.moveTo(...pts[0]);
    for (let i = 1; i < pts.length - 1; i++) path.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    path.lineTo(...pts.at(-1));
  }
  const made = { path, canvas };
  outlines.set(key, made);
  if (outlines.size > 6) outlines.delete(outlines.keys().next().value);
  return made;
}
const dot = (x, y, r, fill = "#fff", stroke = "#171512", width = 1.5) => { octx.beginPath(); octx.arc(x, y, r, 0, Math.PI * 2); octx.fillStyle = fill; octx.fill(); octx.strokeStyle = stroke; octx.lineWidth = width; octx.stroke(); };
function overlayDraw() {
  const k = overlay.width / Math.max(1, stage.clientWidth), { rect } = state;
  octx.setTransform(k, 0, 0, k, 0, 0); octx.clearRect(0, 0, stage.clientWidth, stage.clientHeight);
  const comparing = state.compare || state.tool === "backg";
  $("#psBefore").hidden = $("#psAfter").hidden = !comparing;
  if (framing()) drawCrop();
  if (state.tool === "adjust" && state.adjTab === "curves") drawCurve();
  if (state.tool === "select" && state.doc.select) {
    const line = outlineOf(state.doc.select), tint = canvasOf(line.canvas.width, line.canvas.height), t = tint.getContext("2d");
    t.fillStyle = "#bd3a20"; t.fillRect(0, 0, tint.width, tint.height); t.globalCompositeOperation = "destination-out"; t.drawImage(line.canvas, 0, 0);
    octx.globalAlpha = 0.3; octx.drawImage(tint, rect.x, rect.y, rect.w, rect.h); octx.globalAlpha = 1;
    octx.save(); octx.translate(rect.x, rect.y); octx.lineWidth = 2.5; octx.strokeStyle = "#171512"; octx.stroke(line.path);
    octx.setLineDash([7, 7]); octx.lineDashOffset = -((performance.now() / 1000) % 1) * 14 * (calm ? 0 : -1); octx.strokeStyle = "#fff"; octx.stroke(line.path); octx.restore();
  }
  if (state.tool === "select" && state.live?.kind === "area") drawArea(state.live.op);
  if (state.tool === "layers" && selLayer().mask && selLayer().visible) { octx.save(); octx.translate(rect.x, rect.y); octx.lineWidth = 2; octx.strokeStyle = "#fff"; octx.stroke(outlineOf(selLayer().mask).path); octx.restore(); }
  if (state.tool === "mask" && selLayer().mask) { const line = outlineOf(selLayer().mask); octx.save(); octx.translate(rect.x, rect.y); octx.lineWidth = 1.5; octx.strokeStyle = "#171512"; octx.stroke(line.path); octx.setLineDash([5, 5]); octx.strokeStyle = "#fff"; octx.stroke(line.path); octx.restore(); }
  if (state.tool === "words") drawWords();
  if (["home", "text", "shape", "layers", "sign", "picture"].includes(state.tool) && FLOAT[selLayer().type] && selLayer().visible) {
    const box = boxOf(selLayer());
    octx.strokeStyle = "#fff"; octx.lineWidth = 1.5; octx.beginPath(); box.corners.forEach((p, i) => (i ? octx.lineTo(p.x, p.y) : octx.moveTo(p.x, p.y))); octx.closePath(); octx.stroke();
    for (const p of box.corners) dot(p.x, p.y, 6);
    dot(box.knob.x, box.knob.y, 11);
    octx.save(); octx.translate(box.knob.x, box.knob.y); octx.lineCap = "round"; octx.strokeStyle = "#171512"; octx.lineWidth = 1.5; octx.stroke(TURN); octx.restore();
  }
  if (state.tool === "retouch") drawAim();
  if ((state.tool === "draw" || state.tool === "mask" || state.tool === "select") && state.aim?.down && state.aim.r > 2) { octx.beginPath(); octx.arc(state.aim.x, state.aim.y, state.aim.r, 0, Math.PI * 2); octx.strokeStyle = "#fff"; octx.lineWidth = 1.5; octx.stroke(); }
  if (comparing) drawCompare();
}
const TURN = new Path2D("M4.5 -2.5A5 5 0 1 0 5 1M5 -5v3H2");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
function cropBox() { const c = state.doc.crop || { x: 0, y: 0, w: 1, h: 1 }, { rect } = state; return { x: rect.x + c.x * rect.w, y: rect.y + c.y * rect.h, w: c.w * rect.w, h: c.h * rect.h }; }
function drawCrop() {
  const { x, y, w, h } = cropBox(), { rect } = state;
  octx.beginPath(); octx.rect(rect.x, rect.y, rect.w, rect.h); octx.rect(x, y, w, h); octx.fillStyle = "rgba(23,21,18,.58)"; octx.fill("evenodd");
  octx.strokeStyle = "rgba(255,255,255,.6)"; octx.lineWidth = 0.8; octx.beginPath();
  for (let i = 1; i < 3; i++) { octx.moveTo(x + (w * i) / 3, y); octx.lineTo(x + (w * i) / 3, y + h); octx.moveTo(x, y + (h * i) / 3); octx.lineTo(x + w, y + (h * i) / 3); }
  octx.stroke();
  octx.strokeStyle = "#fff"; octx.lineWidth = 1.2; octx.strokeRect(x, y, w, h);
  octx.lineWidth = 4.5; octx.beginPath();
  for (const [cx, cy, sx, sy] of [[x - 2, y - 2, 1, 1], [x + w + 2, y - 2, -1, 1], [x + w + 2, y + h + 2, -1, -1], [x - 2, y + h + 2, 1, -1]]) { octx.moveTo(cx, cy + 26 * sy); octx.lineTo(cx, cy); octx.lineTo(cx + 26 * sx, cy); }
  octx.stroke();
}
function drawArea(op) {
  const m = toScreen();
  octx.beginPath();
  if (op.op === "lasso") op.points.forEach(([x, y], i) => { const p = through(m, x, y); if (i) octx.lineTo(p.x, p.y); else octx.moveTo(p.x, p.y); });
  else { const [x, y, w, h] = op.box; const a = through(m, x, y), b = through(m, x + w, y + h); if (op.shape === "oval") octx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2); else octx.rect(a.x, a.y, b.x - a.x, b.y - a.y); }
  octx.lineWidth = 2.5; octx.strokeStyle = "#171512"; octx.stroke(); octx.setLineDash([7, 7]); octx.strokeStyle = "#fff"; octx.stroke(); octx.setLineDash([]);
}
// The round brush mark, and the magnifier in the corner while the finger is down.
function drawAim() {
  const aim = state.aim, m = toScreen();
  if (state.live?.kind === "retouch" && state.live.stroke.kind === "heal") { octx.save(); octx.beginPath(); octx.lineCap = octx.lineJoin = "round"; octx.lineWidth = aim.r * 2; octx.strokeStyle = "rgba(255,255,255,.4)"; state.live.stroke.points.forEach(([x, y], i) => { const p = through(m, x, y); if (i) octx.lineTo(p.x, p.y); else octx.moveTo(p.x, p.y); }); if (state.live.stroke.points.length === 1) octx.lineTo(aim.x + 0.1, aim.y); octx.stroke(); octx.restore(); }
  if (state.retouch === "clone" && state.from) { const p = through(m, ...(state.live && state.offset ? [state.live.stroke.points.at(-1)[0] + state.offset[0], state.live.stroke.points.at(-1)[1] + state.offset[1]] : state.from)); octx.lineWidth = 3; octx.strokeStyle = "#171512"; const cross = () => { octx.beginPath(); octx.moveTo(p.x - 9, p.y); octx.lineTo(p.x + 9, p.y); octx.moveTo(p.x, p.y - 9); octx.lineTo(p.x, p.y + 9); octx.stroke(); }; cross(); octx.lineWidth = 1.5; octx.strokeStyle = "#fff"; cross(); }
  if (!aim) return;
  octx.lineWidth = 2; octx.strokeStyle = "#fff"; octx.beginPath(); octx.arc(aim.x, aim.y, aim.r, 0, Math.PI * 2); octx.stroke();
  octx.lineWidth = 1; octx.strokeStyle = "#171512"; octx.beginPath(); octx.arc(aim.x, aim.y, aim.r + 1.5, 0, Math.PI * 2); octx.stroke();
  if (!aim.down) return;
  const { rect } = state, R = 50, cx = aim.x < 150 && aim.y < 150 ? stage.clientWidth - 24 - R : 24 + R, cy = 26 + R;
  octx.save(); octx.beginPath(); octx.arc(cx, cy, R, 0, Math.PI * 2); octx.clip();
  octx.fillStyle = "#262320"; octx.fillRect(cx - R, cy - R, R * 2, R * 2);
  octx.translate(cx, cy); octx.scale(3, 3); octx.translate(-aim.x, -aim.y); octx.drawImage(view, rect.x, rect.y, rect.w, rect.h);
  octx.restore();
  octx.lineWidth = 3; octx.strokeStyle = "#fff"; octx.beginPath(); octx.arc(cx, cy, R, 0, Math.PI * 2); octx.stroke();
  octx.lineWidth = 1.5; octx.beginPath(); octx.moveTo(cx - 6, cy); octx.lineTo(cx + 6, cy); octx.moveTo(cx, cy - 6); octx.lineTo(cx, cy + 6); octx.stroke();
}
let beforeKept = null;
function drawCompare() {
  const { rect } = state, d = state.doc;
  // In Background: the picture as it was when the tool was opened. Otherwise the original, only turned and cropped the same way.
  const old = state.tool === "backg" && state.entry ? state.entry.doc : { ...fresh(), rotate: d.rotate, flipH: d.flipH, flipV: d.flipV, straighten: d.straighten, crop: d.crop };
  const key = `${state.opened}|${JSON.stringify(old)}|${view.width}x${view.height}`;
  if (beforeKept?.key !== key) beforeKept = { key, canvas: frame({ ...old, crop: d.crop }, view.width, view.height, "before", { checks: true, side: PREVIEW_SIDE }) };
  const x = rect.x + rect.w * state.split;
  octx.save(); octx.beginPath(); octx.rect(0, 0, x, stage.clientHeight); octx.clip(); octx.drawImage(beforeKept.canvas, rect.x, rect.y, rect.w, rect.h); octx.restore();
  octx.lineWidth = 2; octx.strokeStyle = "#fff"; octx.beginPath(); octx.moveTo(x, Math.max(0, rect.y)); octx.lineTo(x, Math.min(stage.clientHeight, rect.y + rect.h)); octx.stroke();
  const y = rect.y + rect.h * 0.747;
  octx.beginPath(); octx.arc(x, y, 15, 0, Math.PI * 2); octx.fillStyle = "#fff"; octx.fill();
  octx.strokeStyle = "#171512"; octx.lineCap = octx.lineJoin = "round"; octx.beginPath(); octx.moveTo(x - 4, y - 6); octx.lineTo(x - 10, y); octx.lineTo(x - 4, y + 6); octx.moveTo(x + 4, y - 6); octx.lineTo(x + 10, y); octx.lineTo(x + 4, y + 6); octx.stroke(); octx.lineCap = octx.lineJoin = "miter";
}
setInterval(() => { if (!root.hidden && !calm && state.tool === "select" && state.doc.select && !document.hidden) overlayDraw(); }, 70);

/* ---------- The tone curve, on the picture ---------- */
// Adjust works on the whole photo, or on the chosen adjustment layer.
const tone = () => (selLayer().type === "tone" ? selLayer() : state.doc);
function curveBox() { const n = 0.722 * Math.min(stage.clientWidth, stage.clientHeight); return { x: (stage.clientWidth - n) / 2, y: (stage.clientHeight - n) / 2, n }; }
function drawCurve() {
  const { x, y, n } = curveBox(), pts = tone().curves[state.channel], ink = { all: "#fff", r: "#ff8d76", g: "#83d692", b: "#8fc4ff" }[state.channel];
  octx.save(); octx.translate(x, y);
  octx.fillStyle = "rgba(23,21,18,.28)"; octx.fillRect(0, 0, n, n);
  octx.strokeStyle = "rgba(255,255,255,.35)"; octx.lineWidth = 0.8; octx.beginPath();
  for (let i = 1; i < 4; i++) { octx.moveTo((n * i) / 4, 0); octx.lineTo((n * i) / 4, n); octx.moveTo(0, (n * i) / 4); octx.lineTo(n, (n * i) / 4); }
  octx.stroke();
  octx.strokeStyle = "rgba(255,255,255,.7)"; octx.lineWidth = 1; octx.strokeRect(0, 0, n, n);
  octx.strokeStyle = "rgba(255,255,255,.6)"; octx.setLineDash([4, 5]); octx.beginPath(); octx.moveTo(0, n); octx.lineTo(n, 0); octx.stroke(); octx.setLineDash([]);
  const lut = S.curveLut(pts);
  octx.strokeStyle = ink; octx.lineWidth = 3; octx.beginPath();
  // The table holds whole numbers; averaging neighbours draws it as a smooth line.
  for (let i = 0; i <= 255; i += 3) { const lo = Math.max(0, i - 4), hi = Math.min(255, i + 4), r = Math.min(i - lo, hi - i); let sum = 0; for (let j = i - r; j <= i + r; j++) sum += lut[j]; octx[i ? "lineTo" : "moveTo"]((i / 255) * n, n - (sum / (2 * r + 1) / 255) * n); }
  octx.stroke();
  pts.forEach(([px, py], i) => dot((px / 255) * n, n - (py / 255) * n, i === state.point ? 8 : 6, i === state.point ? "#fff" : "#171512", "#fff", 2.5));
  octx.restore();
}

/* ---------- Fingers and the mouse ---------- */
const fingers = new Map();
let pinch = null;
const at = (event) => { const box = overlay.getBoundingClientRect(); return { x: event.clientX - box.left, y: event.clientY - box.top }; };
const near = (p, q, r = 22) => Math.hypot(p.x - q.x, p.y - q.y) < r;
const perPixel = () => Math.hypot(toScreen().a, toScreen().b);      // screen pixels for one pixel of the original
function cropHit(p) {
  const { x, y, w, h } = cropBox();
  for (const [part, cx, cy] of [["nw", x, y], ["ne", x + w, y], ["sw", x, y + h], ["se", x + w, y + h]]) if (near(p, { x: cx, y: cy }, 26)) return part;
  if (!state.doc.crop?.ratio) { const inX = p.x > x && p.x < x + w, inY = p.y > y && p.y < y + h; if (inX && Math.abs(p.y - y) < 14) return "n"; if (inX && Math.abs(p.y - y - h) < 14) return "s"; if (inY && Math.abs(p.x - x) < 14) return "w"; if (inY && Math.abs(p.x - x - w) < 14) return "e"; }
  return p.x > x && p.x < x + w && p.y > y && p.y < y + h ? "move" : "";
}
function moveCrop(p) {
  const { part, from, crop: start } = state.drag, { rect } = state, min = 0.05;
  const dx = (p.x - from.x) / rect.w, dy = (p.y - from.y) / rect.h;
  let { x, y, w, h } = start;
  if (part === "move") { x = Math.min(1 - w, Math.max(0, x + dx)); y = Math.min(1 - h, Math.max(0, y + dy)); }
  else {
    let x1 = x, y1 = y, x2 = x + w, y2 = y + h;
    if (part.includes("w")) x1 = Math.min(x2 - min, Math.max(0, x1 + dx)); if (part.includes("e")) x2 = Math.max(x1 + min, Math.min(1, x2 + dx));
    if (part.includes("n")) y1 = Math.min(y2 - min, Math.max(0, y1 + dy)); if (part.includes("s")) y2 = Math.max(y1 + min, Math.min(1, y2 + dy));
    if (start.ratio) {
      // Keep the shape: the width decides, the height follows, and both stay inside the picture.
      const turned = S.turnedSize(state.W, state.H, state.doc), k = turned.w / start.ratio / turned.h;
      w = Math.min(x2 - x1, (part.includes("n") ? y2 : 1 - y1) / k); h = w * k;
      if (part.includes("w")) x1 = x2 - w; if (part.includes("n")) y1 = y2 - h;
      x2 = x1 + w; y2 = y1 + h;
    }
    x = x1; y = y1; w = x2 - x1; h = y2 - y1;
  }
  state.doc.crop = { x, y, w, h, ratio: start.ratio || 0 };
  if (state.tool === "crop") state.doc.out = null;
  sizeChip(); syncSize(); overlayDraw();
}
function itemAt(p) { for (let i = layers().length - 1; i >= 0; i--) { const layer = layers()[i]; if (FLOAT[layer.type] && layer.visible && inPoly(p, boxOf(layer).corners)) return layer; } return null; }
// Moving, turning and resizing a text, picture, shape or signature.
function grabItem(p) {
  const now = selLayer();
  if (FLOAT[now.type] && now.visible) {
    const box = boxOf(now);
    if (near(p, box.knob)) { state.drag = { item: now, how: "turn", centre: box.centre, start: Math.atan2(p.y - box.centre.y, p.x - box.centre.x), was: now.rot || 0 }; return true; }
    if (box.corners.some((corner) => near(p, corner, 18))) { state.drag = { item: now, how: "size", centre: box.centre, start: Math.max(4, Math.hypot(p.x - box.centre.x, p.y - box.centre.y)), was: { ...now } }; return true; }
  }
  const hit = FLOAT[now.type] && now.visible && inPoly(p, boxOf(now).corners) ? now : itemAt(p);
  if (!hit) return false;
  const changed = hit.id !== state.sel;
  state.sel = hit.id;
  const s = toSource(p);
  state.drag = { item: hit, how: "move", dx: hit.x - s[0], dy: hit.y - s[1], from: p };
  if (changed) { drawPanel(); drawStack(); }
  return true;
}
function moveItem(p) {
  const d = state.drag, item = d.item;
  if (!d.kept) { if (d.how === "move" && near(p, d.from, 4)) return; d.kept = true; remember(); }
  if (d.how === "move") { const s = toSource(p); item.x = s[0] + d.dx; item.y = s[1] + d.dy; }
  else if (d.how === "turn") {
    const m = toScreen(), hand = Math.sign(m.a * m.d - m.b * m.c) || 1;
    let turn = d.was + hand * (Math.atan2(p.y - d.centre.y, p.x - d.centre.x) - d.start);
    // Close to upright (or to a quarter turn) it snaps.
    const up = upright().rot, quarter = Math.PI / 2, off = (turn - up) - Math.round((turn - up) / quarter) * quarter;
    if (Math.abs(off) < 0.06) turn -= off;
    item.rot = turn;
  } else {
    const k = Math.max(0.05, Math.hypot(p.x - d.centre.x, p.y - d.centre.y) / d.start);
    if (item.type === "text") { item.size = Math.min(1, Math.max(0.01, d.was.size * k)); syncSlider("textSize"); }
    else if (item.type === "shape" && !["line", "arrow", "star"].includes(item.shape)) {
      const s = toSource(p), c = Math.cos(-(item.rot || 0)), n = Math.sin(-(item.rot || 0)), x = s[0] - item.x, y = s[1] - item.y;
      item.w = Math.max(4, Math.abs(x * c - y * n) * 2); item.h = Math.max(4, Math.abs(x * n + y * c) * 2);
    } else { item.w = Math.max(6, d.was.w * k); item.h = item.shape === "line" || item.shape === "arrow" ? d.was.h : Math.max(6, d.was.h * k); }
  }
  render();
}
function curveAt(p) { const { x, y, n } = curveBox(); return [((p.x - x) / n) * 255, 255 - ((p.y - y) / n) * 255]; }
// A stroke of a brush: it is added to its list at once, and grows while the finger moves.
function startStroke(kind, list, stroke, p) { state.live = { kind, list, stroke }; list.push(stroke); stroke.points = [toSource(p)]; render(); }
function down(event) {
  if (!state.src) return;
  const p = at(event);
  fingers.set(event.pointerId, p);
  try { overlay.setPointerCapture(event.pointerId); } catch { /* the finger is already up */ }
  if (fingers.size === 2) { startPinch(); return; }
  if (fingers.size > 2 || state.drag || state.live) return;
  const tool = state.tool, { rect } = state;
  if ((state.compare || tool === "backg") && Math.abs(p.x - rect.x - rect.w * state.split) < 26) { state.drag = { split: true }; return; }
  if (framing()) { const part = cropHit(p); if (part) { remember(); state.drag = { part, from: p, crop: { ...(state.doc.crop || { x: 0, y: 0, w: 1, h: 1 }) } }; } return; }
  if (tool === "adjust" && state.adjTab === "curves") {
    const [x, y] = curveAt(p), pts = tone().curves[state.channel], close = 22 / (curveBox().n / 255);
    if (x < -20 || x > 275 || y < -20 || y > 275) return;
    remember();
    const now = tone().curves[state.channel];
    let index = pts.findIndex(([px, py]) => Math.hypot(px - x, py - y) < close);
    if (index < 0) { const spot = [Math.round(Math.min(254, Math.max(1, x))), Math.round(Math.min(255, Math.max(0, y)))]; now.push(spot); now.sort((a, b) => a[0] - b[0]); index = now.indexOf(spot); }
    state.point = index; state.drag = { curve: index }; syncCurve(); render();
    return;
  }
  if (tool === "select") return selectDown(p);
  if (tool === "retouch") return retouchDown(p);
  if (tool === "words") return wordsDown(p);
  if (tool === "draw") {
    let layer = selLayer();
    if (layer.type !== "paint" && state.brush === "erase") layer = layers().findLast((item) => item.type === "paint") || null;
    if (!layer || (layer.type !== "paint" && state.brush === "erase")) { hint(T("psNothingErase")); return; }
    remember();
    if (layer.type !== "paint") layer = addLayer({ type: "paint", nameKey: "lyDraw", strokes: [] }); else layer = layers().find((item) => item.id === layer.id);
    state.sel = layer.id;
    const r = Math.max(0.5, (state.brushSize * unit()) / 2);
    state.aim = { ...p, r: r * perPixel(), down: true };
    startStroke("paint", layer.strokes, { u: uid(), kind: state.brush, color: state.brushColor, opacity: state.brushOpacity / 100, r }, p);
    return;
  }
  if (tool === "mask") {
    remember();
    const r = (state.maskSize * state.W) / 600;
    state.aim = { ...p, r: r * perPixel(), down: true };
    startStroke("mask", selLayer().mask.ops, { u: uid(), op: "brush", mode: state.maskMode, r, hard: 0.7 }, p);
    return;
  }
  if (["home", "text", "shape", "layers", "sign", "picture"].includes(tool) && grabItem(p)) { overlayDraw(); return; }
  if (tool === "home" && selLayer().type !== "photo") { state.sel = "L1"; drawStack(); overlayDraw(); }
  if (state.zoom.k > 1) state.drag = { pan: true, from: p, was: { ...state.zoom } };
}
function move(event) {
  const p = at(event);
  if (!fingers.has(event.pointerId)) { if (state.tool === "retouch" && state.aim && !state.aim.down) { Object.assign(state.aim, p); overlayDraw(); } return; }
  fingers.set(event.pointerId, p);
  if (pinch) { movePinch(); return; }
  const d = state.drag;
  if (d?.split) { state.split = Math.min(1, Math.max(0, (p.x - state.rect.x) / state.rect.w)); overlayDraw(); }
  else if (d?.part) moveCrop(p);
  else if (d?.item) moveItem(p);
  else if (d?.pan) { state.zoom.x = d.was.x + p.x - d.from.x; state.zoom.y = d.was.y + p.y - d.from.y; render(); }
  else if (d?.curve !== undefined) {
    const [x, y] = curveAt(p), pts = tone().curves[state.channel], i = d.curve;
    const lo = i ? pts[i - 1][0] + 2 : 0, hi = i < pts.length - 1 ? pts[i + 1][0] - 2 : 255;
    pts[i] = [Math.round(Math.min(hi, Math.max(lo, x))), Math.round(Math.min(255, Math.max(0, y)))];
    d.off = x < -24 || x > 279 || y < -24 || y > 279;
    syncCurve(); render();
  } else if (state.live) {
    if (state.aim) Object.assign(state.aim, p);
    const s = toSource(p), live = state.live;
    if (live.kind === "area") { if (live.op.op === "lasso") live.op.points.push(s); else live.op.box = [live.from[0], live.from[1], s[0] - live.from[0], s[1] - live.from[1]]; overlayDraw(); return; }
    const pts = live.stroke.points, last = pts.at(-1);
    if (Math.hypot(s[0] - last[0], s[1] - last[1]) * perPixel() > (live.stroke.kind === "spray" ? 6 : 1.5)) { pts.push(s); if (live.kind === "retouch" && live.stroke.kind === "heal") overlayDraw(); else render(); } else overlayDraw();
  }
}
function up(event) {
  fingers.delete(event.pointerId);
  if (pinch) { if (fingers.size < 2) pinch = null; return; }
  const d = state.drag, live = state.live;
  state.drag = null; state.live = null;
  if (state.aim) state.aim.down = false;
  if (d?.curve !== undefined && d.off && tone().curves[state.channel].length > 2) removePoint();
  if (d?.part) { if (state.tool === "form") measure(); drawPanel(); }
  // A tap (not a drag) on a text, an added photo or a shape opens its own tools.
  const own = { text: "text", image: "picture", shape: "shape" }[d?.item?.type];
  if (d?.item && !d.kept && state.tool === "home" && own) { openTool(own); return; }
  if (d?.item && !d.kept && state.tool === "picture") { drawPanel(); if (d.item.type !== "image" && own) openTool(own); return; }
  if (live?.kind === "area") finishArea(live.op);
  if (live?.kind === "paint" || live?.kind === "mask") { drawStack(); if (state.tool === "select") drawPanel(); }
  if (d || live) render();
}
function startPinch() {
  // Two fingers zoom: a stroke that the first finger began is taken back.
  if (state.live) { if (state.live.kind !== "area") { state.doc = state.past.pop(); buttons(); } state.live = null; }
  if (state.drag?.kept || state.drag?.part) { state.doc = state.past.pop(); buttons(); }
  state.drag = null; if (state.aim) state.aim.down = false;
  if (framing()) return;
  const [a, b] = [...fingers.values()];
  pinch = { long: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, was: { ...state.zoom } };
}
function zoomTo(k, x, y, was, fx = x, fy = y) {
  const next = Math.min(8, Math.max(1, k)), cx = stage.clientWidth / 2, cy = stage.clientHeight / 2, f = next / was.k;
  state.zoom = next <= 1.001 ? { k: 1, x: 0, y: 0 } : { k: next, x: x - cx - (fx - cx - was.x) * f, y: y - cy - (fy - cy - was.y) * f };
  render();
}
function movePinch() { const [a, b] = [...fingers.values()]; if (b) zoomTo(pinch.was.k * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.long), (a.x + b.x) / 2, (a.y + b.y) / 2, pinch.was, pinch.x, pinch.y); }
overlay.addEventListener("pointerdown", down);
overlay.addEventListener("pointermove", move);
overlay.addEventListener("pointerup", up);
overlay.addEventListener("pointercancel", up);
overlay.addEventListener("wheel", (event) => { if (framing()) return; event.preventDefault(); const p = at(event); zoomTo(state.zoom.k * Math.exp(-event.deltaY / 400), p.x, p.y, { ...state.zoom }); }, { passive: false });
overlay.addEventListener("dblclick", (event) => { if (framing() || ["draw", "retouch", "select", "mask"].includes(state.tool)) return; const p = at(event); if (!itemAt(p)) zoomTo(state.zoom.k > 1 ? 1 : 2.5, p.x, p.y, { ...state.zoom }); });

/* ---------- Finding the person ---------- */
let finding = null;
// The small model is fetched once (about 25 MB) and kept on the phone; the photo itself is only read here.
async function findPerson() {
  if (state.store.person) return true;
  const opened = state.opened;
  finding ||= (async () => {
    try {
      hint(T("psLoadingModel", { percent: 0 }), 0);
      const matte = await window.SetBGetMatting.cutOut(state.src, (percent) => hint(T("psLoadingModel", { percent }), 0), () => hint(T("psFinding"), 0));
      if (opened === state.opened) state.store.person = matte;
      hint("");
      return opened === state.opened;
    } catch (error) { console.error("Photo studio could not find the person:", error); hint(T("psCutFail"), 5000); return false; }
    finally { finding = null; }
  })();
  return finding;
}

/* ---------- Select ---------- */
async function selectKind(kind) {
  if (kind !== "all" && !(await findPerson())) return;
  if (state.tool !== "select") return;
  remember();
  const feather = state.doc.select?.feather ?? 2;
  state.doc.select = { ...newMask(kind === "all" ? "all" : "person", kind), feather };
  if (kind === "back") state.doc.select.ops.push({ u: uid(), op: "invert" });
  drawPanel(); render();
}
function selectDown(p) {
  if (state.selTool === "tap") { if (!finding) selectKind("person"); return; }
  const s = toSource(p);
  if (state.selTool === "wand") {
    remember();
    state.doc.select ||= { ...newMask("none"), feather: 1 };
    const now = compose(state.doc, sideScale(900), "thumb"), data = now.getContext("2d").getImageData(0, 0, now.width, now.height), k = now.width / state.W;
    const hit = B.wand(data.data, now.width, now.height, s[0] * k, s[1] * k, state.tolerance);
    const sheet = canvasOf(now.width, now.height), c = sheet.getContext("2d"), out = c.createImageData(now.width, now.height);
    for (let i = 0; i < hit.length; i++) out.data[i * 4 + 3] = hit[i];
    c.putImageData(out, 0, 0);
    const u = uid(); state.store[`W${u}`] = sheet;
    state.doc.select.ops.push({ u, op: "stored", store: `W${u}`, mode: state.selMode }); state.doc.select.kind = "";
    drawPanel(); render();
    return;
  }
  if (state.selTool === "brush") {
    remember();
    state.doc.select ||= { ...newMask("none"), feather: 1 };
    state.doc.select.kind = "";
    const r = (state.selSize * state.W) / 600;
    state.aim = { ...p, r: r * perPixel(), down: true };
    startStroke("mask", state.doc.select.ops, { u: uid(), op: "brush", mode: state.selMode, r, hard: 0.95 }, p);
    return;
  }
  state.live = { kind: "area", from: s, op: state.selTool === "lasso" ? { u: uid(), op: "lasso", mode: state.selMode, points: [s] } : { u: uid(), op: "shape", shape: state.selShape, mode: state.selMode, box: [s[0], s[1], 0, 0] } };
}
function finishArea(op) {
  if (op.op === "lasso" ? op.points.length < 4 : Math.abs(op.box[2] * op.box[3]) < 16) return;
  if (op.box) { const [x, y, w, h] = op.box; op.box = [Math.min(x, x + w), Math.min(y, y + h), Math.abs(w), Math.abs(h)]; }
  remember();
  state.doc.select ||= { ...newMask("none"), feather: 1 };
  state.doc.select.ops.push(op); state.doc.select.kind = "";
  drawPanel();
}

/* ---------- Background ---------- */
const cutLayer = () => (selLayer().type === "cutout" ? selLayer() : layers().findLast((layer) => layer.type === "cutout"));
const backLayer = (d = state.doc) => d.layers.find((layer) => layer.role === "back");
async function setBack(fill) {
  if (!cutLayer() && !(await findPerson())) return;
  if (state.tool !== "backg") return;
  remember(); applyBack(state.doc, fill);
  state.sel = cutLayer().id;
  drawPanel(); render();
}
// The person on their own layer, the new background right under them, and the photo itself hidden (never deleted).
function applyBack(d, fill) {
  let cut = d.layers.findLast((layer) => layer.type === "cutout");
  if (!cut) { cut = { visible: true, opacity: 1, blend: "normal", type: "cutout", nameKey: "lyPerson", num: 1, mask: { ...newMask("person", "person"), feather: 1 }, id: S.nextLayerId(d) }; d.layers.splice(1, 0, cut); }
  d.layers[0].visible = false; cut.visible = true;
  const old = backLayer(d);
  if (fill === "clear") { if (old) d.layers = d.layers.filter((layer) => layer !== old); return; }
  if (old) { old.fill = fill; old.visible = true; }
  else d.layers.splice(1, 0, { visible: true, opacity: 1, blend: "normal", type: "fill", nameKey: "lyFill", role: "back", num: 1, fill, id: S.nextLayerId(d) });
}

/* ---------- Retouch ---------- */
function retouchDown(p) {
  const r = (state.retouchSize * state.W) / 720;
  state.aim = { ...p, r: r * perPixel(), down: true };
  const s = toSource(p);
  if (state.retouch === "clone" && !state.from) { state.from = s; state.offset = null; state.aim.down = false; hint(T("psClonePaint")); overlayDraw(); return; }
  remember();
  if (state.retouch === "clone") state.offset ||= [state.from[0] - s[0], state.from[1] - s[1]];
  startStroke("retouch", state.doc.retouch, { u: uid(), kind: state.retouch, r, hard: state.hard / 100, dx: state.retouch === "clone" ? state.offset[0] : 0, dy: state.retouch === "clone" ? state.offset[1] : 0 }, p);
}

/* ---------- Text, pictures, shapes ---------- */
// Where a new thing goes: the middle of what is shown, or lower down for text.
function spot(down = 0.5) { const s = toSource({ x: state.rect.x + state.rect.w / 2, y: state.rect.y + state.rect.h * down }); return { x: s[0], y: s[1] }; }
const shownWidth = () => { const d = state.doc, size = S.outputSize(state.W, state.H, d); return { w: size.w / S.straightenZoom(size.w, size.h, d.straighten), h: size.h }; };
function addText() {
  const layer = addLayer({ type: "text", nameKey: "lyText", text: T("psSample"), font: "Anek Latin", bold: true, size: (shownWidth().w * 0.111) / state.W, color: state.textColor, align: "center", spacing: 0, outline: 0, outlineColor: "#171512", ...spot(0.8644), ...upright() });
  const wide = textSize(layer).w, room = shownWidth().w * 0.9;
  if (wide > room) layer.size *= room / wide;
}
function addPicture(store) { const p = state.store[store], size = shownWidth(), k = Math.min((size.w * 0.6) / p.width, (size.h * 0.6) / p.height); addLayer({ type: "image", nameKey: "lyPicture", store, w: p.width * k, h: p.height * k, ...spot(), ...upright() }); }
function addShape(shape) { const w = shownWidth().w * 0.45, flat = shape === "line" || shape === "arrow"; addLayer({ type: "shape", nameKey: "lyShape", shape, solid: false, color: state.brushColor, thick: 12, w, h: flat ? Math.max(8, state.W * 0.02) : shape === "box" || shape === "round" ? w * 0.7 : w, ...spot(), ...upright() }); }
async function readPicture(file) {
  const { image, url } = await loadImage(file), k = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = canvasOf(image.naturalWidth * k, image.naturalHeight * k), c = canvas.getContext("2d");
  c.imageSmoothingQuality = "high"; c.drawImage(image, 0, 0, canvas.width, canvas.height); URL.revokeObjectURL(url);
  const key = `P${uid()}`; state.store[key] = canvas;
  return key;
}
$("#psAddFile").addEventListener("change", async (event) => {
  const file = event.target.files[0], use = state.pick;
  event.target.value = "";
  if (!file) return;
  try { const key = await readPicture(file); if (use === "back") await setBack({ photo: key }); else if (use === "replace") { edit(() => { const layer = selLayer(), p = state.store[key]; layer.store = key; layer.h = (layer.w * p.height) / p.width; }); } else { remember(); addPicture(key); goHome(); openTool("picture"); } }
  catch (error) { console.error("Photo studio could not open the picture:", error); hint(T("chooseImageHint")); }
});
const pickFile = (use) => { state.pick = use; $("#psAddFile").click(); };

/* ---------- Words: read the words on the photo, then write others in their place, in the photo's own look ---------- */
// The picture as it stands (turned and mirrored, not cropped) is read; what is found is kept in the original's pixels.
const wordsGeo = () => { const { rotate, flipH, flipV } = state.doc; return { rotate, flipH, flipV, straighten: 0, crop: null }; };
const wordsKey = () => JSON.stringify([state.opened, state.words.lang, wordsGeo()]);
const LANGS = [["eng", "English"], ["hin", "हिन्दी"], ["ben", "বাংলা"]];
const wordsLang = () => (state.words.lang ||= { hi: "hin", bn: "ben" }[document.documentElement.lang] || "eng");
async function readWords() {
  const w = state.words;
  wordsLang();
  const key = wordsKey();
  if (w.busy || w.key === key) return;
  Object.assign(w, { busy: true, found: null, pick: null });
  drawPanel(); overlayDraw();
  const here = () => state.tool === "words" && key === wordsKey();
  let reader = null;
  try {
    if (here()) hint(T("psWordsLoading"), 0);
    const geo = wordsGeo(), size = S.turnedSize(state.W, state.H, geo), sheet = canvasOf(size.w, size.h), c = sheet.getContext("2d", { willReadFrequently: true });
    S.drawTransformed(c, state.src, state.W, state.H, geo, sheet.width, sheet.height);
    const pixels = c.getImageData(0, 0, sheet.width, sheet.height);
    reader = await window.SetBGetReader.open(w.lang, { onProgress: (n) => { if (here()) hint(T("psWordsReading", { percent: n }), 0); } });
    const read = await reader.recognize(sheet);
    if (key !== wordsKey()) return;
    w.found = B.wordUnits(read, sheet.width, sheet.height);
    fontsOf(w.found, pixels.data, sheet.width, sheet.height);
    for (const unit of [...w.found.lines, ...w.found.words]) {
      unit.ink = B.inkOf(pixels.data, sheet.width, sheet.height, unit.boxes[0]);
      // From the turned picture back to the original.
      const back = (x, y) => { const s = S.toSource(x, y, state.W, state.H, geo, sheet.width, sheet.height); return [s.x, s.y]; };
      unit.boxes = unit.boxes.map(([x0, y0, x1, y1]) => { const a = back(x0, y0), b = back(x1, y1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; });
      unit.quad = unit.quad.map(([x, y]) => back(x, y));
    }
    w.key = key;
    if (here()) hint(T(w.found.lines.length ? "psWordsFound" : "psWordsNone", { n: w.found.lines.length }), 5000);
  } catch (error) { console.error("Photo studio could not read the words:", error); if (here()) hint(T("psWordsFail"), 6000); }
  finally {
    reader?.close();
    w.busy = false;
    if (state.tool === "words") { drawPanel(); overlayDraw(); if (state.src && key !== wordsKey()) readWords(); }
  }
}
const inBox = ([x, y], [x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const middle = (quad) => [(quad[0][0] + quad[2][0]) / 2, (quad[0][1] + quad[2][1]) / 2];
const coverOf = (layer) => state.doc.retouch.find((stroke) => stroke.u === layer.words?.cover);
// What can still be tapped: words that were changed already are layers now, not found words.
function openUnits() {
  const covers = state.doc.retouch.filter((stroke) => stroke.kind === "patch");
  const taken = (unit) => covers.some(({ points }) => points.some((p, i) => i % 2 === 0 && unit.boxes.some((box) => inBox([(p[0] + points[i + 1][0]) / 2, (p[1] + points[i + 1][1]) / 2], box) || inBox(middle(unit.quad), [...p, ...points[i + 1]]))));
  return (state.words.found?.[state.words.mode] || []).filter((unit) => !taken(unit));
}
const wordLayers = () => layers().filter((layer) => layer.words && layer.visible);
const pickedLayer = () => layers().find((layer) => layer.id === state.words.pick?.layer);
function quadPath(points) { octx.beginPath(); points.forEach((p, i) => (i ? octx.lineTo(p.x, p.y) : octx.moveTo(p.x, p.y))); octx.closePath(); }
function drawWords() {
  const m = toScreen(), { pick } = state.words;
  octx.save(); octx.strokeStyle = "#2264a6"; octx.lineJoin = "round";
  const show = (points, on) => { quadPath(points); if (on) { octx.fillStyle = "rgba(34,100,166,.14)"; octx.fill(); octx.setLineDash([]); octx.lineWidth = 2; } else { octx.setLineDash([4, 3]); octx.lineWidth = 1.2; } octx.stroke(); };
  // A little air around the letters, so the line does not run through them.
  const air = 3 / perPixel(), roomy = ([p, q, r, t]) => { const n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, h = Math.hypot(t[0] - p[0], t[1] - p[1]) || 1, u = [(q[0] - p[0]) / n * air, (q[1] - p[1]) / n * air], v = [(t[0] - p[0]) / h * air, (t[1] - p[1]) / h * air]; return [[p, -1, -1], [q, 1, -1], [r, 1, 1], [t, -1, 1]].map(([c, i, j]) => [c[0] + i * u[0] + j * v[0], c[1] + i * u[1] + j * v[1]]); };
  for (const unit of openUnits()) show(roomy(unit.quad).map(([x, y]) => through(m, x, y)), pick?.unit === unit);
  for (const layer of wordLayers()) show(boxOf(layer).corners, pick?.layer === layer.id);
  octx.restore();
}
function wordsDown(p) {
  const w = state.words;
  if (!w.found) return;
  const layer = wordLayers().findLast((item) => inPoly(p, boxOf(item).corners));
  const m = toScreen(), gap = (unit) => { const pts = unit.quad.map(([x, y]) => through(m, x, y)), c = { x: (pts[0].x + pts[2].x) / 2, y: (pts[0].y + pts[2].y) / 2 }; return inPoly(p, pts) ? 0 : Math.hypot(Math.max(0, Math.abs(p.x - c.x) - Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) / 2), p.y - c.y); };
  const unit = layer ? null : openUnits().map((item) => [gap(item), item]).filter(([far]) => far < 16).sort((a, b) => a[0] - b[0])[0]?.[1];
  if (!layer && !unit) { if (state.zoom.k > 1) state.drag = { pan: true, from: p, was: { ...state.zoom } }; return; }
  w.pick = layer ? { layer: layer.id } : { unit };
  if (layer) state.sel = layer.id;
  w.tab = "blend"; hint(""); drawPanel(); overlayDraw();
}
// How the found words were written: the size, the spacing and the font whose own width comes nearest.
const WORD_FONTS = ["Noto Sans", "Georgia", "Courier New"];
// Which font is most like the writing: each word is drawn in every font, stretched to the same size, and laid over the photo.
function fontsOf(found, data, width, height) {
  if (state.words.lang !== "eng") return;
  const sheet = canvasOf(4, 4), c = sheet.getContext("2d", { willReadFrequently: true });
  const scored = found.words.filter((unit) => unit.text.length > 1).slice(0, 400).map((unit) => {
    const [a, b, , d] = unit.quad, rows = 32, cols = Math.max(8, Math.min(320, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(1, Math.hypot(d[0] - a[0], d[1] - a[1]))) * rows)));
    const seen = B.inkGrid(data, width, height, unit.quad, cols, rows);
    return { unit, scores: WORD_FONTS.map((font) => {
      c.font = fontOf({ font }, 64);
      const m = c.measureText(unit.text), w = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight), h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
      if (w < 1 || h < 1) return 0;
      sheet.width = w; sheet.height = h;
      c.fillStyle = "#fff"; c.fillRect(0, 0, w, h); c.fillStyle = "#000"; c.font = fontOf({ font }, 64); c.fillText(unit.text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
      return B.alike(seen, B.inkGrid(c.getImageData(0, 0, w, h).data, w, h, [[0, 0], [w, 0], [w, h], [0, h]], cols, rows));
    }) };
  });
  for (const unit of [...found.lines, ...found.words]) {
    const mine = scored.filter((one) => one.unit === unit || unit.boxes.some((box) => inBox(middle(one.unit.quad), box)));
    // Longer words say more.
    const sum = WORD_FONTS.map((_, i) => mine.reduce((total, one) => total + one.scores[i] * one.unit.text.length, 0));
    if (Math.max(...sum) > 0) unit.font = WORD_FONTS[sum.indexOf(Math.max(...sum))];
  }
}
function lookOf(unit) {
  const [a, b, , d] = unit.quad, long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tall = Math.hypot(d[0] - a[0], d[1] - a[1]) || 1;
  const u = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], v = [(d[0] - a[0]) / tall, (d[1] - a[1]) / tall];
  const fonts = { hin: ["Noto Sans Devanagari"], ben: ["Noto Sans Bengali"] }[state.words.lang] || (unit.font ? [unit.font] : WORD_FONTS);
  const looks = fonts.map((font) => {
    if (SPACING) probe.letterSpacing = "0px";
    probe.font = fontOf({ font }, 100);
    // Every word says how large the writing is (its own letters are measured); the middle answer is taken.
    const mid = (list) => list.sort((x, y) => x - y)[list.length >> 1];
    const seen = unit.parts.map((part) => { const m = probe.measureText(part.text); return { ...part, up: m.actualBoundingBoxAscent, all: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || 100 }; });
    const px = mid(seen.map((part) => (part.high / part.all) * 100)), up = mid(seen.map((part) => part.down + (part.up * px) / 100));
    return { font, px, up, wide: (probe.measureText(unit.text).width * px) / 100 };
  });
  const best = looks.sort((x, y) => Math.abs(Math.log(x.wide / long)) - Math.abs(Math.log(y.wide / long)))[0];
  const spacing = Math.max(-8, Math.min(15, Math.round(((long - best.wide) / Math.max(1, unit.text.length) / best.px) * 100)));
  // Where the first letter stands, which way the words run (u) and which way is down (v).
  return { ...best, spacing, start: [a[0] + v[0] * best.up, a[1] + v[1] * best.up], u, v };
}
// Longer, larger or bolder words keep their first letter in place, wherever they stand now.
function keepStart(layer, change) {
  const r = layer.rot || 0, f = layer.mirror ? -1 : 1, u = [f * Math.cos(r), f * Math.sin(r)], v = [-Math.sin(r), Math.cos(r)];
  const was = textSize(layer), start = [0, 1].map((i) => [layer.x, layer.y][i] - (u[i] * was.w) / 2 + v[i] * was.px * 0.325);
  change();
  const now = textSize(layer);
  [layer.x, layer.y] = [0, 1].map((i) => start[i] + (u[i] * now.w) / 2 - v[i] * now.px * 0.325);
}
function writeWords(text) {
  let layer = pickedLayer();
  if (!layer) {
    const { unit } = state.words.pick, look = lookOf(unit), cover = uid(), pad = look.px * 0.1;
    state.doc.retouch.push({ u: cover, kind: "patch", r: 1, points: unit.boxes.flatMap(([x0, y0, x1, y1]) => [[x0 - pad, y0 - pad], [x1 + pad, y1 + pad]]) });
    const mirror = look.u[0] * look.v[1] - look.u[1] * look.v[0] < 0;
    layer = addLayer({ type: "text", nameKey: "lyText", text, font: look.font, bold: false, size: look.px / state.W, color: unit.ink, align: "left", spacing: look.spacing, outline: 0, outlineColor: "#171512", opacity: 0.92, x: look.start[0], y: look.start[1], rot: Math.atan2(-look.v[0], look.v[1]), mirror, words: { cover, ink: unit.ink } });
    const { w, px } = textSize(layer);
    layer.x += (look.u[0] * w) / 2 - look.v[0] * px * 0.325; layer.y += (look.u[1] * w) / 2 - look.v[1] * px * 0.325;
    state.words.pick = { layer: layer.id };
  }
  keepStart(layer, () => { layer.text = text; });
}

/* ---------- Sliders: one look, one way of working ---------- */
const pct = (v) => `${v}%`, plainNumber = (v) => `${v}`;
const SLIDES = {
  adjust: { label: () => T(ADJ_NAME(adjKey())), min: () => (["sharpen", "vignette"].includes(adjKey()) ? 0 : -100), max: 100, get: () => tone().adjust[adjKey()] || 0, set: (v) => { tone().adjust[adjKey()] = v; }, show: (v) => (["sharpen", "vignette"].includes(adjKey()) ? `${v}` : signed(v)) },
  feather: { label: () => T("psSoftEdge"), min: 0, max: 40, get: () => state.doc.select?.feather ?? 2, set: (v) => { if (state.doc.select) state.doc.select.feather = v; }, show: (v) => `${v} px` },
  selSize: { label: () => T("psSizeShort"), min: 2, max: 100, soft: true, get: () => state.selSize, set: (v) => { state.selSize = v; }, show: plainNumber },
  tolerance: { label: () => T("psTolerance"), min: 1, max: 100, soft: true, get: () => state.tolerance, set: (v) => { state.tolerance = v; }, show: plainNumber },
  retouchSize: { label: () => T("psSizeShort"), min: 2, max: 100, soft: true, get: () => state.retouchSize, set: (v) => { state.retouchSize = v; }, show: plainNumber },
  hard: { label: () => T("psHardness"), min: 0, max: 100, soft: true, get: () => state.hard, set: (v) => { state.hard = v; }, show: pct },
  strength: { label: () => T("psStrength"), min: 0, max: 100, get: () => state.doc.filter.strength, set: (v) => { state.doc.filter.strength = v; }, show: pct },
  textSize: { label: () => T("psSizeShort"), min: 8, max: 200, get: () => Math.round((selLayer().size || 0.1) * 360), set: (v) => { selLayer().size = v / 360; }, show: plainNumber },
  spacing: { label: () => T("psSpacing"), min: -10, max: 60, get: () => selLayer().spacing || 0, set: (v) => { selLayer().spacing = v; }, show: signed },
  outline: { label: () => T("psOutline"), min: 0, max: 60, get: () => selLayer().outline || 0, set: (v) => { selLayer().outline = v; }, show: plainNumber },
  brushSize: { label: () => T("psSizeShort"), min: 1, max: 100, soft: true, get: () => state.brushSize, set: (v) => { state.brushSize = v; }, show: plainNumber },
  brushOpacity: { label: () => T("psOpacity"), min: 5, max: 100, soft: true, get: () => state.brushOpacity, set: (v) => { state.brushOpacity = v; }, show: pct },
  fx: { label: () => T("psAmount"), min: 0, max: 100, get: () => state.doc.fx[state.fxKey] || 0, set: (v) => { state.doc.fx[state.fxKey] = v; }, show: pct },
  blur: { label: () => T("psBlur"), min: 5, max: 100, get: () => backLayer()?.fill.blur || 40, set: (v) => { const back = backLayer(); if (back?.fill.blur) back.fill.blur = v; }, show: pct },
  maskSize: { label: () => T("psSizeShort"), min: 2, max: 100, soft: true, get: () => state.maskSize, set: (v) => { state.maskSize = v; }, show: plainNumber },
  maskFeather: { label: () => T("psSoftEdge"), min: 0, max: 40, get: () => selLayer().mask?.feather || 0, set: (v) => { if (selLayer().mask) selLayer().mask.feather = v; }, show: (v) => `${v} px` },
  thick: { label: () => T("psThickness"), min: 1, max: 60, get: () => selLayer().thick || 12, set: (v) => { selLayer().thick = v; }, show: plainNumber },
  pic: { label: () => T(state.picKey === "opacity" ? "psOpacity" : ADJ_NAME(state.picKey)), min: () => (state.picKey === "opacity" ? 0 : -100), max: 100, get: () => (state.picKey === "opacity" ? Math.round(selLayer().opacity * 100) : selLayer().adjust?.[state.picKey] || 0), set: (v) => { const layer = selLayer(); if (state.picKey === "opacity") layer.opacity = v / 100; else layer.adjust = { ...(layer.adjust || {}), [state.picKey]: v }; }, show: (v) => (state.picKey === "opacity" ? `${v}%` : signed(v)) },
  blendIn: { label: () => T("psBlendPaper"), min: 0, max: 100, get: () => Math.round((1 - (selLayer().opacity ?? 1)) * 250), set: (v) => { selLayer().opacity = 1 - v / 250; }, show: pct },
  wordSize: { label: () => T("psSizeShort"), min: 2, max: 200, get: () => Math.max(2, Math.round((selLayer().size || 0.1) * 1000)), set: (v) => { const layer = selLayer(); keepStart(layer, () => { layer.size = v / 1000; }); }, show: plainNumber },
  opacity: { label: () => T("psOpacity"), min: 0, max: 100, get: () => Math.round(selLayer().opacity * 100), set: (v) => { selLayer().opacity = v / 100; }, show: pct },
};
const val = (x) => (typeof x === "function" ? x() : x);
const fillOf = (v, lo, hi) => { const p = ((v - lo) / (hi - lo)) * 100, z = lo < 0 ? (-lo / (hi - lo)) * 100 : 0; return [Math.min(p, z), Math.max(p, z)]; };
function slider(key) {
  const s = SLIDES[key], lo = val(s.min), v = s.get(), [a, z] = fillOf(v, lo, s.max);
  return `<label class="sd"><span class="l"><span>${esc(s.label())}</span><b>${s.show(v)}</b></span><input type="range" min="${lo}" max="${s.max}" value="${v}" data-slide="${key}" style="--a:${a}%;--z:${z}%"></label>`;
}
function syncSlider(key) { const input = panel.querySelector(`[data-slide="${key}"]`); if (input) { input.value = SLIDES[key].get(); paintSlider(input); } }
function paintSlider(input) { const s = SLIDES[input.dataset.slide], v = Number(input.value), [a, z] = fillOf(v, val(s.min), s.max); input.style.setProperty("--a", `${a}%`); input.style.setProperty("--z", `${z}%`); input.parentElement.querySelector("b").textContent = s.show(v); }
panel.addEventListener("input", (event) => {
  const key = event.target.dataset?.slide;
  if (!key) return;
  const s = SLIDES[key];
  if (!s.soft && !event.target.dataset.dirty) { event.target.dataset.dirty = "1"; remember(); }
  s.set(Number(event.target.value)); paintSlider(event.target);
  if (s.soft) { if (state.aim && state.tool === "retouch") { state.aim.r = ((state.retouchSize * state.W) / 720) * perPixel(); overlayDraw(); } } else render();
});
panel.addEventListener("change", (event) => { if (event.target.dataset?.slide) { delete event.target.dataset.dirty; if (state.tool === "effects" || state.tool === "adjust") drawPanel(); } });

/* ---------- The parts of a panel ---------- */
const tile = (act, value, label, inner, on) => `<button type="button" class="ti" data-act="${act}" data-v="${value}" aria-pressed="${!!on}"><i>${inner}</i>${esc(label)}</button>`;
const picture = (act, value, label, thumb, on) => `<button type="button" class="tb2" data-act="${act}" data-v="${value}" aria-pressed="${!!on}"><i>${thumb}</i>${esc(label)}</button>`;
const thumb = (key, w = 120, h = 136) => `<canvas width="${w}" height="${h}" data-thumb="${key}"></canvas>`;
const sub = (act, value, label, name, on, more = true) => `<button type="button" class="su" data-act="${act}" data-v="${value}" aria-pressed="${!!on}">${icon(name, 19)}${esc(label)}${on && more ? icon("sliders-horizontal", 16) : ""}</button>`;
const tabs = (act, list, now) => `<div class="tabs" role="tablist">${list.map(([key, label]) => `<button type="button" role="tab" data-act="${act}" data-v="${key}" aria-selected="${key === now}">${esc(label)}</button>`).join("")}</div>`;
const row = (inner, cls = "", style = "") => `<div class="rw ${cls}" data-row="${cls || "r"}"${style ? ` style="${style}"` : ""}>${inner}</div>`;
const swatches = (act, now) => `${COLORS.map((c) => `<button type="button" class="co" data-act="${act}" data-v="${c}" aria-label="${esc(T("psColor"))} ${c}" aria-pressed="${c === now}" style="--c:${c}"></button>`).join("")}<label class="co" aria-label="${esc(T("psOwnColour"))}" title="${esc(T("psOwnColour"))}"${COLORS.includes(now) ? "" : ` aria-pressed="true" style="--c:${now}"`}>${icon("palette", 19)}<input type="color" data-pick="${act}" value="${COLORS.includes(now) ? "#888888" : now}"></label>`;
const size = (w, h) => `<label class="fd"><span data-size-label>${esc(T("psWidth"))}</span><input id="${w}" type="text" inputmode="decimal" autocomplete="off" aria-label="${esc(T("psWidth"))}"></label>`.concat("\u0000", `<label class="fd"><span>${esc(T("psHeight"))}</span><input id="${h}" type="text" inputmode="decimal" autocomplete="off" aria-label="${esc(T("psHeight"))}"></label>`).split("\u0000");
const unitButton = () => `<button type="button" class="fd" data-act="unit" aria-label="${esc(T("psUnit"))}" style="flex:none;font-weight:600">${state.unit} ${icon("chevron-down", 16)}</button>`;

const TOOLS = [["crop", "psCrop", "crop", "green"], ["adjust", "psAdjust", "sliders-horizontal", "amber"], ["select", "psSelect", "lasso-select", "blue"], ["retouch", "psRetouch", "bandage", "red"], ["filters", "psFilters", "blend", "purple"], ["text", "psText", "type", "blue"], ["words", "psWords", "scan-text", "blue"], ["draw", "psDraw", "brush", "red"], ["backg", "psBackground", "paint-bucket", "green"], ["effects", "psEffects", "sparkles", "purple"], ["add", "psAdd", "image-plus", "amber"], ["form", "psFormSize", "id-card", "green"]];
const MORE = { picture: ["psPictureTool", "amber"], layers: ["psLayers", "blue"], mask: ["psMask", "blue"], shape: ["psShapeTool", "amber"], sign: ["psSignature", "amber"], fill: ["lyFill", "amber"] };
const RATIOS = [["free", "shapeFree", 0], ["original", "flt_none", -2], ["11", "1 : 1", 1], ["34", "3 : 4", 3 / 4], ["45", "4 : 5", 4 / 5], ["169", "16 : 9", 16 / 9], ["custom", "shapeCustom", -1]];
const ADJ = { light: [["exposure", "sun"], ["contrast", "contrast"], ["highlights", "sun-medium"], ["shadows", "moon"], ["whites", "circle-dot"], ["blacks", "circle-dashed"]], colour: [["saturation", "droplet"], ["vibrance", "droplets"], ["warmth", "thermometer"], ["tint", "palette"]], detail: [["sharpen", "triangle"], ["clarity", "focus"], ["vignette", "aperture"]] };
const ADJ_NAME = (key) => `ps${key[0].toUpperCase()}${key.slice(1)}`;
const adjKey = () => state.adjKey[state.adjTab] || "exposure";
const RETOUCH = [["heal", "psHeal", "bandage"], ["clone", "psClone", "stamp"], ["smooth", "psSmooth", "smile"], ["lighten", "psLighten", "sun"], ["darken", "psDarken", "moon"], ["blur", "psBlur", "droplet"]];
const FX = [["vignette", "psVignette", "aperture"], ["back", "psBlurBack", "focus"], ["sharp", "psSharpen", "triangle"], ["grain", "psGrain", "spray-can"], ["glow", "psGlow", "sun"], ["pixel", "psPixelate", "scan-face"]];
const BRUSHES = [["pen", "psPen", "pencil"], ["brush", "psBrush", "brush"], ["marker", "psMarker", "highlighter"], ["spray", "psSpray", "spray-can"], ["erase", "psEraser", "eraser"]];
const PICTURE = [["opacity", "psOpacity", "blend"], ["exposure", "psExposure", "sun"], ["contrast", "psContrast", "contrast"], ["saturation", "psSaturation", "droplet"], ["warmth", "psWarmth", "thermometer"]];
const SHAPES = [["box", "shBox", "rectangle"], ["round", "shRound", "square"], ["oval", "shOval", "circle"], ["line", "shLine", "slash"], ["arrow", "shArrow", "arrow-up-right"], ["star", "shStar", "star"]];

const turnedRatio = () => { const t = S.turnedSize(state.W, state.H, state.doc); return t.w / t.h; };
function ratioNow() {
  const r = state.doc.crop?.ratio || 0;
  if (!state.doc.crop || !r) return state.custom ? "custom" : "free";
  if (state.custom) return "custom";
  if (Math.abs(r - turnedRatio()) < 0.004 && state.doc.crop.original) return "original";
  return RATIOS.find(([, , v]) => v > 0 && Math.abs(v - r) < 0.004)?.[0] || "custom";
}
function ratioBox(r) {
  if (r === 0) return icon("maximize", 21); if (r === -1) return icon("ratio", 21);
  const v = r === -2 ? turnedRatio() : r, h = v < 1 ? 26 : 26 / v;
  return `<em style="width:${Math.max(8, h * v)}px;height:${Math.max(8, h)}px"></em>`;
}
// The ruler: 2.5 degrees to a line, a longer line every 15 degrees, the red pointer in the middle.
function rulerTicks() {
  const turn = state.doc.straighten / 2.5;
  let out = "";
  for (let i = -18; i <= 18; i++) { const x = 110 + (i + 0) * 6 + (-turn * 6); if (x < 2 || x > 218) continue; out += `<path d="M${x.toFixed(2)} ${i % 6 ? 9 : 5}V17" opacity="${Math.max(0, 1 - Math.abs(x - 110) / 144).toFixed(2)}"/>`; }
  return `<g stroke="#5e584e" stroke-width="1.3">${out}</g><path d="M110 1V19" stroke="#bd3a20" stroke-width="2.6" stroke-linecap="round"/>`;
}
const degrees = (v) => `${v < 0 ? "−" : ""}${Math.abs(v)}°`;

const PANELS = {
  home: () => "",
  crop: () => {
    const now = ratioNow(), [w, h] = size("psOutW", "psOutH");
    return `${row(RATIOS.map(([key, label, r]) => tile("ratio", key, /^[a-z]/i.test(label) ? T(label) : label, ratioBox(r), key === now)).join(""))}
      <div class="ru"><button type="button" class="b" data-act="turn" aria-label="${esc(T("psRotateL"))}">${icon("rotate-ccw", 21)}</button><div class="dial" id="psDial"><span id="psDegrees">${degrees(state.doc.straighten)}</span><svg class="r" viewBox="0 0 220 20" aria-hidden="true">${rulerTicks()}</svg><input id="psStraighten" type="range" min="-45" max="45" step="0.5" value="${state.doc.straighten}" aria-label="${esc(T("psStraighten"))}"></div><button type="button" class="b" data-act="mirror" aria-label="${esc(T("psMirror"))}">${icon("flip-horizontal-2", 21)}</button></div>
      <div class="ln px" style="padding-bottom:10px">${w}<button type="button" class="b" data-act="lock" aria-pressed="${state.lock}" aria-label="${esc(T("psLock"))}" style="width:32px">${icon(state.lock ? "lock" : "lock-open", 18)}</button>${h}${unitButton()}</div>`;
  },
  adjust: () => {
    const head = tabs("adjTab", [["light", T("psLight")], ["colour", T("psColour")], ["detail", T("psDetail")], ["curves", T("psCurves")]], state.adjTab);
    if (state.adjTab === "curves") {
      const p = tone().curves[state.channel][state.point];
      return `${head}<div class="ln px" style="padding-bottom:12px"><div class="sg" style="flex:1"><button type="button" data-act="channel" data-v="all" aria-pressed="${state.channel === "all"}">${esc(T("psAll"))}</button>${[["r", "psRed", "#bd3a20"], ["g", "psGreen", "#2c7a3a"], ["b", "psBlueCh", "#2264a6"]].map(([key, name, c]) => `<button type="button" data-act="channel" data-v="${key}" aria-label="${esc(T(name))}" aria-pressed="${state.channel === key}"><i style="background:${c}"></i></button>`).join("")}</div><span style="font-variant-numeric:tabular-nums" id="psInOut">${inOut(p)}</span><button type="button" class="b" data-act="point" id="psPointDelete" aria-label="${esc(T("psRemovePoint"))}">${icon("trash-2", 20)}</button></div>`;
    }
    const key = adjKey();
    return `${head}${row(`${state.adjTab === "light" ? tile("auto", "", T("psAuto"), icon("wand-sparkles", 21)) : ""}${ADJ[state.adjTab].map(([name, pic]) => { const v = tone().adjust[name] || 0; return tile("adj", name, T(ADJ_NAME(name)), v && name !== key ? `<b>${signed(v)}</b>` : icon(pic, 21), name === key); }).join("")}`)}<div style="padding-bottom:4px">${slider("adjust")}</div>`;
  },
  select: () => {
    const kind = state.doc.select?.kind, tool = state.selTool, modes = `${tile("selMode", "add", T("psAddTo"), icon("plus", 21), state.selMode === "add")}${tile("selMode", "erase", T("psTakeAway"), icon("minus", 21), state.selMode === "erase")}`;
    const beside = (key) => `<div style="flex:1;min-width:120px;align-self:center;margin-right:-16px">${slider(key)}</div>`;
    const top = tool === "tap" ? row(`${picture("selKind", "person", T("lyPerson"), thumb("sel:person"), kind === "person")}${picture("selKind", "back", T("psBackground"), thumb("sel:back"), kind === "back")}${picture("selKind", "all", T("psEverything"), thumb("sel:all"), kind === "all")}${beside("feather")}`, "pad")
      : row(`${modes}${tool === "shape" ? `${tile("selShape", "rect", T("shBox"), icon("rectangle", 21), state.selShape === "rect")}${tile("selShape", "oval", T("shOval"), icon("circle", 21), state.selShape === "oval")}` : ""}${beside(tool === "brush" ? "selSize" : tool === "wand" ? "tolerance" : "feather")}`);
    return `${state.opts ? top : ""}${row([["tap", "psTap", "user-round"], ["brush", "psBrush", "brush"], ["lasso", "psLasso", "lasso-select"], ["shape", "psShapeTool", "square-dashed"], ["wand", "psWand", "wand-sparkles"]].map(([key, label, pic]) => sub("selTool", key, T(label), pic, key === tool)).join(""), "ss", "padding-bottom:8px")}`;
  },
  retouch: () => `${state.opts ? `<div class="du">${slider("retouchSize")}${slider("hard")}</div>` : ""}${row(RETOUCH.map(([key, label, pic]) => sub("retouch", key, T(label), pic, key === state.retouch)).join(""), "ss", "padding-bottom:8px")}`,
  filters: () => `${tabs("fltTab", [["all", T("psAll")], ["portrait", T("psPortrait")], ["film", T("psFilm")], ["bw", T("psBw")]], state.fltTab)}${row(S.FILTERS.filter((f) => f.id === "none" || state.fltTab === "all" || f.group === state.fltTab).map((f) => picture("filter", f.id, T(`flt_${f.id}`), thumb(`flt:${f.id}`), f.id === state.doc.filter.id)).join(""), "pad")}<div style="padding-bottom:4px">${slider("strength")}</div>`,
  text: () => {
    const item = selLayer();
    if (item.type !== "text") return `<p class="note px" style="padding-bottom:10px">${esc(T("psTextHint"))}</p>`;
    const next = { left: "center", center: "right", right: "left" }[item.align];
    const mid = { font: () => row(FONTS.map(([font, name, sample, css]) => tile("font", font, /^font/.test(name) ? T(name) : name, `<span style='font:${css} "${font}",${font === "Georgia" ? "serif" : "sans-serif"}'>${sample}</span>`, font === item.font)).join("")), size: () => slider("textSize"), colour: () => row(swatches("textColor", item.color), "pad", "gap:12px;padding-bottom:4px"), spacing: () => slider("spacing"), outline: () => `${slider("outline")}${row(swatches("outColor", item.outlineColor), "pad", "gap:12px;padding-bottom:4px")}` }[state.textTab]();
    return `<div class="ln px"><label class="fd"><input id="psTextInput" type="text" maxlength="120" autocomplete="off" value="${esc(item.text)}" style="text-align:left" aria-label="${esc(T("psWords"))}"></label><button type="button" class="b ${item.bold ? "on" : ""}" data-act="bold" aria-pressed="${item.bold}" aria-label="${esc(T("psBold"))}">${icon("bold", 20)}</button><button type="button" class="b" data-act="align" data-v="${next}" aria-label="${esc(T({ left: "alLeft", center: "alCentre", right: "alRight" }[item.align]))}">${icon(`align-${item.align}`, 20)}</button></div>${mid}${row([["font", "psFont", "type"], ["size", "psSizeShort", "a-large-small"], ["colour", "psColor", "palette"], ...(SPACING ? [["spacing", "psSpacing", "move-horizontal"]] : []), ["outline", "psOutline", "pen-tool"]].map(([key, label, pic]) => sub("textTab", key, T(label), pic, key === state.textTab, false)).join(""), "ss", "padding-bottom:8px")}`;
  },
  words: () => {
    const w = state.words, layer = pickedLayer(), langs = `<div class="px" style="padding-top:12px"><div class="sg">${LANGS.map(([key, name]) => `<button type="button" data-act="wordsLang" data-v="${key}" aria-pressed="${key === wordsLang()}"${w.busy ? " disabled" : ""}>${name}</button>`).join("")}</div></div>`;
    if (!w.pick || (w.pick.layer && !layer)) return `${langs}${w.found?.lines.length ? tabs("wordsMode", [["lines", T("psLines")], ["words", T("psSingleWords")]], w.mode) : ""}<p class="note px" style="padding-bottom:10px">${esc(T(w.found?.lines.length ? "psWordsTap" : w.found ? "psWordsNone" : "psWordsLocal"))}</p>`;
    const input = `<div class="ln px" style="padding-top:12px"><label class="fd"><span>${esc(T("psWords"))}</span><input id="psWordsInput" type="text" maxlength="160" autocomplete="off" value="${esc(layer ? layer.text : w.pick.unit.text)}" style="text-align:left"></label></div>`;
    if (!layer) return `${input}${tabs("wordsMode", [["lines", T("psLines")], ["words", T("psSingleWords")]], w.mode)}<p class="note px" style="padding-bottom:10px">${esc(T("psWordsType"))}</p>`;
    const now = FONTS.find(([font]) => font === layer.font), part = { blend: () => slider("blendIn"), size: () => slider("wordSize"), font: () => row(FONTS.map(([font, name, sample, css]) => tile("wordsFont", font, /^font/.test(name) ? T(name) : name, `<span style='font:${css} "${font}",${font === "Georgia" ? "serif" : "sans-serif"}'>${sample}</span>`, font === layer.font)).join("")), colour: () => row(swatches("wordsColor", layer.color), "pad", "gap:12px;padding-bottom:4px") }[w.tab]();
    return `${input}${row([tile("wordsTab", "font", T("psLooksLike"), `<b style='font-family:"${now?.[0] || layer.font}",sans-serif'>${now?.[2] || "Aa"}</b>`, w.tab === "font"), tile("wordsTab", "size", T("psSizeShort"), icon("a-large-small", 21), w.tab === "size"), tile("wordsTab", "colour", T("psColor"), `<em style="width:22px;height:22px;border-radius:50%;background:${layer.color};display:block;border:2px solid #fff;box-shadow:0 0 0 1px var(--rule)"></em>`, w.tab === "colour"), tile("wordsInk", "", T("psFromPhoto"), icon("scan-text", 21), layer.color === layer.words.ink), tile("wordsBold", "", T("psBold"), icon("bold", 21), layer.bold), tile("wordsBack", "", T("psPutBack"), icon("rotate-ccw", 21))].join(""), "", "padding-top:12px")}<div style="padding-bottom:4px">${part}</div>`;
  },
  draw: () => `${state.opts ? `<div class="du">${slider("brushSize")}${slider("brushOpacity")}</div>${row(swatches("brushColor", state.brushColor), "pad", "gap:12px;padding-bottom:4px")}` : ""}${row(BRUSHES.map(([key, label, pic]) => sub("brush", key, T(label), pic, key === state.brush)).join(""), "ss", "padding-bottom:8px")}`,
  backg: () => {
    const back = backLayer(), hidden = !layers()[0].visible && cutLayer(), now = !hidden ? "" : !back ? "clear" : back.fill.color || (back.fill.photo ? "photo" : "blur");
    const head = tabs("backTab", [["colour", T("psColour")], ["photo", T("psPhotoTab")], ["blur", T("psBlur")]], state.backTab);
    if (state.backTab === "photo") return `${head}${row(`${picture("backFile", "", T("psChoosePhoto"), `<span class="fill">${icon("image-plus", 24)}</span>`)}${Object.keys(state.store).filter((key) => key[0] === "P").map((key, i) => picture("backPhoto", key, `${T("lyPhoto")} ${i + 1}`, thumb(`store:${key}`), back?.fill.photo === key)).join("")}`, "pad", "padding-bottom:12px")}`;
    if (state.backTab === "blur") return `${head}<div style="padding-bottom:4px">${slider("blur")}</div>`;
    const own = now && now !== "clear" && now[0] === "#" && !BACKS.some(([c]) => c === now);
    return `${head}${row(`${BACKS.map(([c, label]) => picture("back", c, T(label), thumb(`bg:${c}`), c === now)).join("")}<label class="tb2" aria-pressed="${!!own}"><i><span class="fill"${own ? ` style="background:${now}"` : ""}>${icon("palette", 24)}</span></i>${esc(T("shapeCustom"))}<input type="color" data-pick="back" value="${own ? now : "#f4d9c6"}" aria-label="${esc(T("psOwnColour"))}"></label>`, "pad", "padding-bottom:12px")}`;
  },
  effects: () => `${row(FX.map(([key, label, pic]) => { const v = state.doc.fx[key] || 0; return tile("fx", key, T(label), v && key !== state.fxKey ? `<b>${v}</b>` : icon(pic, 21), key === state.fxKey); }).join(""))}<div style="padding-bottom:4px">${slider("fx")}</div>`,
  add: () => row([["photo", "lyPhoto", "image"], ["shape", "psShapeTool", "shapes"], ["sign", "psSignature", "pen-tool"], ["text", "psText", "type"], ["fill", "lyFill", "paint-bucket"]].map(([key, label, pic]) => tile("add", key, T(label), icon(pic, 21))).join(""), "", "padding-bottom:14px"),
  picture: () => {
    const item = selLayer();
    if (item.type !== "image") return `<p class="note px" style="padding-bottom:10px">${esc(T("psPictureHint"))}</p>`;
    const now = state.picKey, value = (key) => item.adjust?.[key] || 0;
    const tiles = PICTURE.map(([key, label, pic]) => tile("picKey", key, T(label), key !== "opacity" && value(key) && key !== now ? `<b>${signed(value(key))}</b>` : icon(pic, 21), key === now)).join("");
    return `${row(`${tile("picReplace", "", T("psReplace"), icon("refresh-cw", 21))}${tile("picTurn", "", T("psTurn"), icon("rotate-cw", 21))}${tile("picMirror", "", T("psMirror"), icon("flip-horizontal-2", 21))}${tile("picErase", "", T("psErasePart"), icon("eraser", 21))}${tiles}`)}<div style="padding-bottom:4px">${slider("pic")}</div>`;
  },
  shape: () => { const item = selLayer(); if (item.type !== "shape") return ""; return `${row(SHAPES.map(([key, label, pic]) => tile("shape", key, T(label), icon(pic, 21), key === item.shape)).join(""))}<div class="ln" style="padding-right:16px"><div style="flex:1">${slider("thick")}</div><div class="sg" style="height:44px"><button type="button" data-act="solid" data-v="" aria-pressed="${!item.solid}">${esc(T("psLineOnly"))}</button><button type="button" data-act="solid" data-v="1" aria-pressed="${!!item.solid}">${esc(T("psFilled"))}</button></div></div>${row(swatches("shapeColor", item.color), "pad", "gap:12px;padding-bottom:12px")}`; },
  sign: () => `<div class="px"><canvas class="sign" id="psPad" role="img" aria-label="${esc(T("psSignHere"))}"></canvas></div><div class="ln px" style="padding-bottom:10px;gap:12px">${["#171512", "#2264a6", "#bd3a20"].map((c) => `<button type="button" class="co" data-act="padColor" data-v="${c}" aria-label="${esc(T("psColor"))} ${c}" aria-pressed="${c === state.padColor}" style="--c:${c}"></button>`).join("")}<span class="note" style="flex:1">${esc(T("psSignHere"))}</span><button type="button" class="b" data-act="padClear" aria-label="${esc(T("psClearDraw"))}">${icon("trash-2", 20)}</button></div>`,
  fill: () => { const item = selLayer(); return item.type === "fill" && item.fill.color ? `${row(swatches("fillColor", item.fill.color), "pad", "gap:12px")}<div style="padding-bottom:4px">${slider("opacity")}</div>` : ""; },
  form: () => {
    const own = state.form === FORMS.length, f = formNow(), light = state.formLight;
    const ok = (good) => `<i class="${good ? "" : "no"}" style="${good ? "color:var(--green)" : ""}">${icon(good ? "check" : "focus", 19)}</i>`;
    const fits = state.formKb && state.formFits;
    return `<div class="px"><button type="button" class="pk2" id="psFormPick" data-act="formPick" style="text-align:left"><div><b>${esc(own ? T("presetCustom") : T(FORMS[state.form][0]))}</b><span>${esc(T("fmNote", { w: f.w, h: f.h, min: f.min, max: f.max }))}</span></div>${icon("chevron-down", 20)}</button></div>
      ${own ? `<div class="ln px">${[["psFormW", "psWidth", f.w, "px"], ["psFormH", "psHeight", f.h, "px"], ["psFormMax", "psMax", f.max, "KB"]].map(([id, label, v, u]) => `<label class="fd"><span>${esc(T(label))}</span><input id="${id}" type="text" inputmode="numeric" value="${v}" aria-label="${esc(T(label))}"><span>${u}</span></label>`).join("")}</div>` : ""}
      <div class="px" style="padding-bottom:8px"><div class="ck">${ok(true)}${esc(T("psSizeShort"))}<span>${f.w} × ${f.h} px</span></div><div class="ck">${ok(fits || !state.formKb)}${esc(T("psFileRow"))}<span id="psFormKb">${state.formKb ? `${state.formKb} KB` : "…"}</span></div>${state.formKb && state.formKb < f.min ? `<p class="note" style="margin:0 0 6px 29px">${esc(T("psUnderMin", { kb: f.min }))}</p>` : ""}<div class="ck">${ok(light !== "dark")}${esc(T("psBackground"))}<span>${esc(T(light === "dark" ? "psDarkBack" : light === "busy" ? "psBusyBack" : "psLight"))}</span></div></div>`;
  },
  layers: () => `<div class="ln px"><button type="button" class="fd" id="psBlendRow" data-act="blend" aria-label="${esc(T("psBlend"))}" style="flex:none;width:130px;justify-content:space-between"><b style="font-weight:600">${esc(T(`bm_${selLayer().blend}`))}</b>${icon("chevron-down", 16)}</button><div style="flex:1;margin:0 -16px">${slider("opacity")}</div></div>
    <div class="las" id="psLayerList" role="list">${[...layers()].reverse().map((layer) => `<div class="la studio-layer ${layer.id === selLayer().id ? "on" : ""}" role="listitem" data-id="${layer.id}" aria-current="${layer.id === selLayer().id}"><button type="button" class="b" data-act="eye" data-v="${layer.id}" aria-pressed="${layer.visible}" aria-label="${esc(T(layer.visible ? "psHide" : "psShow", { name: layerName(layer) }))}"${layer.visible ? "" : ' style="opacity:.45"'}>${icon(layer.visible ? "eye" : "eye-off", 20)}</button><button type="button" class="pick" data-act="pick" data-v="${layer.id}"><span class="th">${layer.type === "text" ? icon("type", 20) : layer.type === "tone" ? icon("sliders-horizontal", 20) : thumb(`ly:${layer.id}`, 72, 80)}</span><span class="nm"><b>${esc(layerName(layer))}</b><span>${esc(layerNote(layer))}</span></span></button><span class="b grip studio-grip" role="img" aria-label="${esc(T("psDrag"))}">${icon("grip-vertical", 20)}</span></div>`).join("")}</div>`,
  mask: () => `<div class="du">${slider("maskSize")}${slider("maskFeather")}</div>${row(`${sub("maskMode", "erase", T("psHidePart"), "eraser", state.maskMode === "erase", false)}${sub("maskMode", "add", T("psBringBack"), "brush", state.maskMode === "add", false)}${sub("maskTurn", "", T("psInvert"), "contrast", false)}${sub("maskDrop", "", T("psRemoveMask"), "trash-2", false)}`, "ss", "padding-bottom:8px")}`,
  export: () => {
    const [w, h] = size("psExpW", "psExpH"), kind = [["image/jpeg", "JPG"], ["image/png", "PNG"], ["image/webp", "WebP"], ["application/pdf", "PDF"]];
    return `<div class="ex px"><i>${thumb("out", 120, 150)}</i><div id="psFacts" aria-live="polite">${facts()}</div></div>
      <div class="px"><div class="sg" id="psFormat" role="group" aria-label="${esc(T("psFormat"))}">${kind.map(([type, name]) => `<button type="button" data-act="type" data-v="${type}" data-type="${type}" aria-pressed="${type === state.type}">${name}</button>`).join("")}</div></div>
      <div class="ln px">${w}${h}${unitButton()}</div>
      <div class="px" style="padding-bottom:8px"><label class="fd"><span>${esc(T("psFileName"))}</span><input id="psName" type="text" autocomplete="off" spellcheck="false" maxlength="80" value="${esc(state.fileName || `${stem(state.file.name)}-edited`)}" style="text-align:left" aria-label="${esc(T("psFileName"))}"><span>.${NAMES[state.type].toLowerCase()}</span></label></div>
      <div class="px"><label class="fd"><span>${esc(T("psKeepUnder"))}</span><input id="psKeep" type="text" inputmode="numeric" autocomplete="off" value="${state.doc.limit?.max || ""}" placeholder="–" aria-label="${esc(T("psKeepUnder"))}"><span>KB</span></label></div>
      <div class="sv"><button type="button" class="mn" id="psRun" data-act="save">${icon("download", 20)}${esc(T(window.SetBGetApp ? "psSaveApp" : "psSaveBtn"))}</button><button type="button" class="b" id="psShare" data-act="share" aria-label="${esc(T("psShare"))}">${icon("share-2", 21)}</button></div>`;
  },
};
const inOut = (p) => `<span class="mu">${esc(T("psIn"))}</span> <b>${p ? p[0] : "–"}</b> &nbsp;<span class="mu">${esc(T("psOut"))}</span> <b>${p ? p[1] : "–"}</b>`;
function syncCurve() { const line = $("#psInOut"); if (line) line.innerHTML = inOut(tone().curves[state.channel][state.point]); }
function removePoint() { const pts = tone().curves[state.channel]; if (state.point > 0 && state.point < pts.length - 1) { pts.splice(state.point, 1); } else if (state.point >= 0) { pts[state.point] = state.point ? [255, 255] : [0, 0]; } state.point = -1; syncCurve(); render(); }

/* ---------- Small pictures ---------- */
// near: closer to the face (the middle of the upper part), as in the mockup. Wide pictures show whole.
function cover(canvas, source, top = 0.16, near = false) { const c = canvas.getContext("2d", { willReadFrequently: true }), k = Math.max(canvas.width / source.width, canvas.height / source.height) * (near && source.height >= source.width ? 1.5 : 1); c.imageSmoothingQuality = "high"; c.clearRect(0, 0, canvas.width, canvas.height); c.drawImage(source, (canvas.width - source.width * k) / 2, (canvas.height - source.height * k) * top, source.width * k, source.height * k); }
const small = (d) => { const s = S.outputSize(state.W, state.H, d), k = 260 / Math.max(s.w, s.h); return frame(d, Math.max(1, s.w * k), Math.max(1, s.h * k), "thumb", { checks: true, side: 400 }); };
function drawThumb(canvas) {
  const [kind, key] = canvas.dataset.thumb.split(/:(.*)/s), d = state.doc;
  if (kind === "flt") {
    const base = small({ ...d, filter: { id: "none", strength: 100 } });
    cover(canvas, base, 0.25, true);
    if (key !== "none") { applyTone(canvas.getContext("2d", { willReadFrequently: true }), canvas.width, canvas.height, S.combine({}, { id: key, strength: 100 }), noCurves()); }
  } else if (kind === "bg") { const next = clone(d); if (state.store.person || cutLayer()) applyBack(next, key === "clear" ? "clear" : { color: key }); cover(canvas, small(next), 0.25, true); }
  else if (kind === "sel") {
    const mask = newMask(key === "all" ? "all" : "person"); if (key === "back") mask.ops.push({ u: -1, op: "invert" });
    cover(canvas, small(key !== "all" && state.store.person ? { ...d, fx: {}, layers: [{ ...photoLayer(), type: "cutout", mask }] } : d), key === "all" ? 0.25 : 0.65, key === "all");
  } else if (kind === "ly") { const layer = d.layers.find((item) => item.id === key); if (layer) cover(canvas, small({ ...d, fx: {}, layers: [{ ...layer, visible: true, opacity: 1, blend: "normal" }] }), layer.type === "cutout" ? 0.65 : 0.25, layer.type === "photo"); }
  else if (kind === "store") cover(canvas, state.store[key]);
  else if (kind === "out") cover(canvas, small(d), 0.5);
}
let thumbRun = 0;
function drawThumbs(host) { const run = ++thumbRun; requestAnimationFrame(() => { for (const canvas of host.querySelectorAll("canvas[data-thumb]")) { if (run !== thumbRun && host === panel) return; try { drawThumb(canvas); } catch (error) { console.error("Photo studio thumbnail:", error); } } }); }

/* ---------- The screen's parts follow the tool ---------- */
function drawPanel() {
  const tool = state.tool, keep = new Map([...panel.querySelectorAll("[data-row],.las")].map((el, i) => [i, [el.scrollLeft, el.scrollTop]])), same = panel.dataset.tool === tool;
  const focus = same && panel.contains(document.activeElement) ? document.activeElement.id : "";
  const html = PANELS[tool]();
  panel.innerHTML = html; panel.hidden = !html; panel.dataset.tool = tool; root.dataset.tool = tool;
  if (same) panel.querySelectorAll("[data-row],.las").forEach((el, i) => { if (keep.has(i)) [el.scrollLeft, el.scrollTop] = keep.get(i); });
  else { panel.scrollTop = 0; panel.querySelector(".rw [aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }
  if (focus && document.getElementById(focus)) document.getElementById(focus).focus();
  rail.hidden = tool !== "home";
  $("#psStack").hidden = tool !== "home"; if (tool === "home") drawStack();
  const bar = $("#psLayerBar"); bar.hidden = tool !== "layers";
  if (tool === "layers") {
    const photo = selLayer().type === "photo", below = S.layerIndex(layers(), selLayer().id) > 0;
    bar.innerHTML = [["layerAdd", "psAdd", "plus", false, "psLayerAdd"], ["layerMask", "psMask", "circle-dashed", false, "psLayerMask"], ["layerCopy", "psDuplicate", "copy", selLayer().type === "tone", "psLayerCopy"], ["layerMerge", "psMerge", "merge", !below, "psLayerMerge"], ["layerDelete", "psDeleteLayer", "trash-2", photo, "psLayerDelete"]].map(([act, label, pic, off, id]) => `<button type="button" id="${id}" data-act="${act}"${off ? " disabled" : ""}${act === "layerDelete" ? ' style="color:var(--red)"' : ""}>${icon(pic, 21)}${esc(T(label))}</button>`).join("");
  }
  const own = tool !== "home" && tool !== "export", [, label, , color] = TOOLS.find(([key]) => key === tool) || [0, ...(MORE[tool] || ["", "", ""]).slice(0, 1), 0, MORE[tool]?.[1]];
  foot.hidden = !own;
  if (own) foot.innerHTML = `<button type="button" class="b" data-act="cancel" id="psCancel" aria-label="${esc(T("cancel"))}">${icon("x")}</button><div class="t"><span>${esc(T(tool === "adjust" && state.adjTab === "curves" ? "psCurves" : label))}<svg viewBox="0 0 100 15" preserveAspectRatio="none" aria-hidden="true" style="color:var(--${color})"><path d="M1 11Q40 7 99 10M6 14Q50 11 88 13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg></span></div><button type="button" class="b ok" data-act="apply" id="psApply" aria-label="${esc(T("psApply"))}">${icon("check")}</button>`;
  for (const [id, key] of [["#psLayersTop", "layers"], ["#psExportTop", "export"]]) { $(id).classList.toggle("on", tool === key); $(id).setAttribute("aria-pressed", String(tool === key)); }
  $("#psCompare").classList.toggle("on", state.compare); $("#psCompare").setAttribute("aria-pressed", String(state.compare));
  const chosen = tool === "select" && state.doc.select;
  $("#psSelBar").hidden = !chosen;
  if (chosen) $("#psSelBar").innerHTML = `<button type="button" id="psCutOut" data-act="cutOut">${icon("scissors", 18)}${esc(T("psCutOutBtn"))}</button><button type="button" data-act="selAdjust">${icon("sliders-horizontal", 18)}${esc(T("psAdjust"))}</button><button type="button" id="psInvert" data-act="selTurn" aria-label="${esc(T("psInvert"))}">${icon("contrast", 18)}</button><button type="button" data-act="selNone" aria-label="${esc(T("psDeselect"))}">${icon("square-dashed", 18)}</button>`;
  overlay.style.cursor = ["draw", "retouch", "mask", "select"].includes(tool) ? "crosshair" : "default";
  if (tool === "crop" || tool === "export") syncSize();
  if (tool === "crop") wireDial();
  if (tool === "sign") wirePad();
  drawThumbs(panel);
}
function drawStack() {
  const list = [...layers()].reverse().slice(0, 4), host = $("#psStack");
  host.innerHTML = `${list.map((layer) => `<button type="button" class="${layer.id === state.sel ? "on" : ""}" data-act="stack" data-v="${layer.id}" aria-label="${esc(layerName(layer))}" aria-pressed="${layer.id === state.sel}"${layer.visible ? "" : ' style="opacity:.45"'}>${layer.type === "text" ? icon("type", 20) : layer.type === "tone" ? icon("sliders-horizontal", 20) : thumb(`ly:${layer.id}`, 84, 84)}</button>`).join("")}<button type="button" data-act="tool" data-v="add" aria-label="${esc(T("psAddLayer"))}">${icon("plus", 20)}</button>`;
  drawThumbs(host);
}
function drawRail() { rail.innerHTML = TOOLS.map(([key, label, pic, color]) => `<button type="button" data-ps-tool="${key}"><span style="color:var(--${color})">${icon(pic, 24)}</span>${esc(T(label))}</button>`).join(""); }

/* ---------- Opening, applying and cancelling a tool ---------- */
function openTool(tool, first) {
  if (state.tool !== "home") commit();
  state.entry = { doc: clone(state.doc), past: state.past.length, sel: state.sel };
  state.tool = tool; state.opts = true; state.aim = null; state.point = -1; state.custom = false;
  if (tool !== "adjust" && tool !== "backg") state.compare = false;
  if (framing()) state.zoom = { k: 1, x: 0, y: 0 };
  if (first) { remember(); first(); }
  START[tool]?.();
  buttons(); drawPanel(); hint(""); render();
  AFTER[tool]?.();
}
const START = {
  text: () => { if (selLayer().type !== "text") { place(); remember(); addText(); } },
  shape: () => { if (selLayer().type !== "shape") { place(); remember(); addShape("box"); } },
  picture: () => { if (selLayer().type !== "image") { const last = layers().findLast((layer) => layer.type === "image"); if (last) state.sel = last.id; } },
  fill: () => { remember(); addLayer({ type: "fill", nameKey: "lyFill", fill: { color: "#e0a12b" } }); },
  sign: () => { state.pad = []; },
  words: () => { state.words.pick = null; },
  mask: () => { const layer = selLayer(); if (!layer.mask) { remember(); selLayer().mask = state.doc.select ? { ...clone(state.doc.select), kind: "" } : newMask("all"); } },
  form: () => { const i = FORMS.findIndex(([, w, h, , max]) => state.doc.out?.w === w && state.doc.out?.h === h && state.doc.limit?.max === max); if (i >= 0) state.form = i; remember(); useForm(); },
  effects: () => { state.fxKey = FX.find(([key]) => state.doc.fx[key])?.[0] || "vignette"; },
  filters: () => { state.fltTab = "all"; },
  backg: () => { state.compare = false; state.split = 0.5; const fill = backLayer()?.fill; state.backTab = fill?.blur ? "blur" : fill?.photo ? "photo" : "colour"; },
  export: () => { state.made = null; },
};
const AFTER = {
  // If the model is already on the phone, the person is found without asking; otherwise the first tap fetches it.
  select: () => { if (!state.doc.select) ready().then((yes) => { if (yes && state.tool === "select" && !state.doc.select && state.selTool === "tap") selectKind("person"); else if (state.tool === "select" && !state.store.person) hint(T("psSelectHint"), 5000); }); },
  backg: () => { if (!cutLayer() && !state.store.person) ready().then(async (yes) => { if (yes && state.tool === "backg" && (await findPerson())) drawPanel(); else if (state.tool === "backg" && !state.store.person) hint(T("psBackHint"), 5000); }); },
  retouch: () => { state.from = state.offset = null; hint(T(state.retouch === "clone" ? "psCloneFrom" : "psHealHint")); },
  words: () => readWords(),
  form: () => measure(),
  export: () => measure(),
  mask: () => hint(T("psMaskHint")),
};
async function ready() { if (state.store.person) return true; try { return !!(await caches.match("/tools/lib/bg/modnet.onnx", { ignoreSearch: true })); } catch { return false; } }
// Everything done inside a tool becomes one step of Undo.
function commit() {
  if (state.tool === "sign" && state.pad.length) { remember(); addSignature(); }
  // Words that were emptied are gone from the photo: the paper stays, the empty text does not.
  if (state.tool === "words") { state.doc.layers = layers().filter((layer) => !layer.words || String(layer.text).trim()); state.sel = "L1"; state.words.pick = null; }
  if (state.tool === "text" && selLayer().type === "text" && !String(selLayer().text).trim()) removeLayer();
  const { entry } = state;
  if (entry && state.past.length > entry.past) { state.past.length = entry.past; if (JSON.stringify(entry.doc) !== JSON.stringify(state.doc)) { state.past.push(entry.doc); } }
  state.entry = null; state.live = state.drag = null;
}
function goHome() { commit(); state.tool = "home"; state.aim = null; state.custom = false; buttons(); drawPanel(); render(); }
function cancel() {
  const { entry } = state;
  if (entry) { state.doc = entry.doc; state.past.length = Math.min(state.past.length, entry.past); state.future = []; state.sel = entry.sel; state.entry = null; }
  state.pad = []; goHome();
}

/* ---------- What the buttons do ---------- */
// A list in a sheet: the blend, the unit and the form size are chosen this way (the same look as the app's other pickers).
function openList(title, rows, current, choose) {
  const sheet = make("dialog", { className: "edit-sheet" });
  sheet.setAttribute("aria-label", title);
  const list = rows.map(([text, key, note]) => {
    const item = make("button", { type: "button", className: "edit-row" }, [make("strong", { textContent: text }), ...(note ? [make("span", { textContent: note })] : [])]);
    if (key === current) item.setAttribute("aria-current", "true");
    item.addEventListener("click", () => { sheet.close(); choose(key); });
    return item;
  });
  const back = make("button", { type: "button", className: "tool-chip", textContent: T("cancel") });
  back.addEventListener("click", () => sheet.close());
  sheet.append(make("h2", { textContent: title }), ...list, back);
  sheet.addEventListener("close", () => sheet.remove());
  sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close(); });
  document.body.append(sheet);
  sheet.showModal();
}
const edit = (change) => { remember(); change(); drawPanel(); render(); };
const turned = (change) => edit(() => { change(); const ratio = state.doc.crop?.ratio; state.doc.crop = ratio ? { ...S.cropForRatio(state.W, state.H, state.doc, ratio), ratio } : null; });
function setRatio(ratio, original = false) { state.doc.crop = ratio ? { ...S.cropForRatio(state.W, state.H, state.doc, ratio), ratio, original } : null; state.doc.out = null; }
const formNow = () => (state.form < FORMS.length ? (([, w, h, min, max]) => ({ w, h, min, max }))(FORMS[state.form]) : (state.ownForm ||= { w: 300, h: 400, min: 5, max: 50 }));
function useForm() { const f = formNow(); setRatio(f.w / f.h); state.doc.out = { w: f.w, h: f.h }; state.doc.limit = { min: f.min, max: f.max }; if (state.type !== "image/jpeg") state.type = "image/jpeg"; }
const ACT = {
  tool: (v) => openTool(v),
  stack: (v) => { const again = state.sel === v, layer = layers().find((item) => item.id === v); state.sel = v; if (again && layer.type === "text") openTool("text"); else if (again && layer.type === "shape") openTool("shape"); else if (again && layer.type === "image") openTool("picture"); else if (again) openTool("layers"); else { drawStack(); overlayDraw(); } },
  cancel, apply: goHome,
  ratio: (key) => { const r = RATIOS.find(([k]) => k === key)[2]; if (r === -1) { state.custom = true; state.lock = false; if (!state.doc.crop) setRatio(turnedRatio()); drawPanel(); $("#psOutW").focus(); $("#psOutW").select(); return; } state.custom = false; state.lock = true; edit(() => setRatio(r === -2 ? turnedRatio() : r, r === -2)); },
  turn: () => turned(() => { state.doc.rotate = (state.doc.rotate + 3) % 4; state.doc.out = null; if (state.doc.crop?.ratio) state.doc.crop.ratio = 1 / state.doc.crop.ratio; }),
  mirror: () => edit(() => { state.doc.flipH = !state.doc.flipH; if (state.doc.crop) state.doc.crop.x = 1 - state.doc.crop.x - state.doc.crop.w; }),
  lock: () => { state.lock = !state.lock; drawPanel(); },
  unit: () => openList(T("psUnit"), [["px", "px", T("unPx")], ["cm", "cm", T("unDpi", { dpi: DPI })], ["mm", "mm", T("unDpi", { dpi: DPI })], ["in", "in", T("unDpi", { dpi: DPI })]], state.unit, (key) => { state.unit = key; drawPanel(); if (state.tool === "export") measure(); }),
  adjTab: (v) => { state.adjTab = v; state.point = -1; drawPanel(); render(); },
  adj: (v) => { state.adjKey[state.adjTab] = v; drawPanel(); },
  auto: () => edit(autoTone),
  channel: (v) => { state.channel = v; state.point = -1; drawPanel(); overlayDraw(); },
  point: () => { if (state.point < 0) { if (S.isIdentityCurve(tone().curves[state.channel])) return; edit(() => { tone().curves[state.channel] = straight(); }); return; } remember(); removePoint(); drawPanel(); },
  selTool: (v) => { if (v === state.selTool) state.opts = !state.opts; else { state.selTool = v; state.opts = true; } drawPanel(); render(); if (v !== "tap" && state.opts && !state.doc.select) hint(T({ brush: "psSelBrushHint", lasso: "psSelLassoHint", shape: "psSelShapeHint", wand: "psSelWandHint" }[v])); },
  selMode: (v) => { state.selMode = v; drawPanel(); },
  selShape: (v) => { state.selShape = v; drawPanel(); },
  selKind: (v) => selectKind(v),
  selTurn: () => edit(() => { const { select } = state.doc; select.kind = { person: "back", back: "person" }[select.kind] || ""; select.ops.push({ u: uid(), op: "invert" }); }),
  selNone: () => edit(() => { state.doc.select = null; }),
  // The chosen part on its own layer, then straight to what goes behind it.
  cutOut: () => { const mask = clone(state.doc.select); goHome(); openTool("backg", () => { state.doc.select = null; addLayer({ type: "cutout", nameKey: mask.kind === "person" ? "lyPerson" : "lyPart", mask }); }); hint(T("psCutDone")); },
  selAdjust: () => { const mask = clone(state.doc.select); goHome(); state.adjTab = state.adjTab === "curves" ? "light" : state.adjTab; openTool("adjust", () => { state.doc.select = null; addLayer({ type: "tone", nameKey: "lyTone", mask, adjust: { ...S.DEFAULT_ADJUST }, curves: noCurves() }); }); },
  back: (v) => setBack(v === "clear" ? "clear" : { color: v }),
  backTab: (v) => { state.backTab = v; drawPanel(); render(); if (v === "blur" && !backLayer()?.fill.blur) setBack({ blur: 40 }); },
  backFile: () => pickFile("back"),
  backPhoto: (v) => setBack({ photo: v }),
  retouch: (v) => { if (v === state.retouch && v !== "clone") state.opts = !state.opts; else { state.retouch = v; state.opts = true; } state.from = state.offset = null; state.aim = null; drawPanel(); render(); if (v === "clone") hint(T("psCloneFrom")); },
  fltTab: (v) => { state.fltTab = v; drawPanel(); render(); },
  filter: (v) => edit(() => { const same = state.doc.filter.id === v; state.doc.filter = { id: v, strength: same ? state.doc.filter.strength : 100 }; }),
  fx: async (v) => { const again = v === state.fxKey; state.fxKey = v; if (v === "back" && !(await findPerson())) { drawPanel(); return; } if (!state.doc.fx[v] || (again && !state.doc.fx[v])) edit(() => { state.doc.fx[v] = 50; }); else drawPanel(); },
  wordsLang: (v) => { state.words.lang = v; state.words.pick = null; drawPanel(); readWords(); },
  wordsMode: (v) => { state.words.mode = v; state.words.pick = null; drawPanel(); overlayDraw(); },
  wordsTab: (v) => { state.words.tab = state.words.tab === v ? "blend" : v; drawPanel(); },
  wordsFont: async (v) => { const layer = pickedLayer(); try { await document.fonts.load(`700 16px "${v}"`, layer.text || "A"); } catch { /* the page's own fallback font is used */ } edit(() => { const now = pickedLayer(); if (now) keepStart(now, () => { now.font = v; }); }); },
  wordsColor: (v) => edit(() => { pickedLayer().color = v; }),
  wordsInk: () => edit(() => { const layer = pickedLayer(); layer.color = layer.words.ink; }),
  wordsBold: () => edit(() => { const layer = pickedLayer(); keepStart(layer, () => { layer.bold = !layer.bold; }); }),
  wordsBack: () => edit(() => { const layer = pickedLayer(); state.doc.retouch = state.doc.retouch.filter((stroke) => stroke !== coverOf(layer)); state.doc.layers = layers().filter((item) => item.id !== layer.id); state.sel = "L1"; state.words.pick = null; }),
  bold: () => edit(() => { selLayer().bold = !selLayer().bold; }),
  align: (v) => edit(() => { selLayer().align = v; }),
  font: async (v) => { try { await document.fonts.load(`700 16px "${v}"`, selLayer().text || "A"); } catch { /* the page's own fallback font is used */ } if (selLayer().type === "text") edit(() => { selLayer().font = v; }); },
  textTab: (v) => { state.textTab = v; drawPanel(); render(); },
  textColor: (v) => edit(() => { selLayer().color = state.textColor = v; }),
  outColor: (v) => edit(() => { selLayer().outlineColor = v; if (!selLayer().outline) selLayer().outline = 18; }),
  shapeColor: (v) => edit(() => { selLayer().color = v; }),
  fillColor: (v) => edit(() => { selLayer().fill = { color: v }; }),
  brushColor: (v) => { state.brushColor = v; drawPanel(); },
  brush: (v) => { if (v === state.brush) state.opts = !state.opts; else { state.brush = v; state.opts = true; } drawPanel(); render(); },
  add: (v) => { if (v === "photo") { pickFile("layer"); return; } goHome(); if (v !== "fill") state.sel = "L1"; openTool(v); },
  shape: (v) => edit(() => { const item = selLayer(), flat = (s) => s === "line" || s === "arrow"; if (flat(v) !== flat(item.shape)) item.h = flat(v) ? Math.max(8, state.W * 0.02) : item.w * 0.7; item.shape = v; }),
  solid: (v) => edit(() => { selLayer().solid = !!v; }),
  padColor: (v) => { state.padColor = v; drawPanel(); },
  padClear: () => { state.pad = []; drawPad(); },
  formPick: () => openList(T("psFormSize"), [...FORMS.map(([name, w, h, min, max], i) => [T(name), i, T("fmNote", { w, h, min, max })]), [T("presetCustom"), FORMS.length, ""]], state.form, (i) => { state.form = i; edit(useForm); measure(); }),
  blend: () => openList(T("psBlend"), S.BLENDS.map(([key]) => [T(`bm_${key}`), key, ""]), selLayer().blend, (key) => edit(() => { selLayer().blend = key; })),
  eye: (v) => edit(() => { const layer = layers().find((item) => item.id === v); layer.visible = !layer.visible; }),
  pick: (v) => { state.sel = v; drawPanel(); render(); },
  layerAdd: () => openTool("add"),
  layerMask: () => openTool("mask"),
  layerCopy: () => edit(() => {
    const index = S.layerIndex(layers(), selLayer().id);
    if (index === 0) { addLayer({ type: "cutout", nameKey: "lyPhoto", mask: layers()[0].mask ? clone(layers()[0].mask) : newMask("all") }, 1); return; }
    const id = S.nextLayerId(state.doc); state.doc.layers = S.layerDuplicate(layers(), index, id);
    const copy = layers().find((layer) => layer.id === id); copy.num = layers().filter((layer) => layer.nameKey === copy.nameKey).length; delete copy.role;
    if (copy.strokes) copy.strokes.forEach((stroke) => { stroke.u = uid(); });
    if (FLOAT[copy.type]) { copy.x += state.W * 0.04; copy.y += state.W * 0.04; }
    state.sel = id;
  }),
  layerMerge: () => edit(mergeDown),
  layerDelete: () => edit(removeLayer),
  maskMode: (v) => { state.maskMode = v; drawPanel(); },
  maskTurn: () => edit(() => { selLayer().mask.ops.push({ u: uid(), op: "invert" }); }),
  maskDrop: () => { if (selLayer().type === "cutout" || selLayer().type === "tone") edit(() => { selLayer().mask = newMask("all"); }); else { remember(); delete selLayer().mask; goHome(); openTool("layers"); } },
  type: (v) => { state.type = v; drawPanel(); measure(); },
  picKey: (v) => { state.picKey = v; drawPanel(); },
  picReplace: () => pickFile("replace"),
  picTurn: () => edit(() => { selLayer().rot = (selLayer().rot || 0) + Math.PI / 2; }),
  picMirror: () => edit(() => { selLayer().mirror = !selLayer().mirror; }),
  picErase: () => openTool("mask"),
  save: () => saveAs(false), share: () => saveAs(true),
};
root.addEventListener("click", (event) => {
  const tool = event.target.closest("[data-ps-tool]");
  if (tool) { const key = tool.dataset.psTool; if (key === state.tool) goHome(); else openTool(key); return; }
  const button = event.target.closest("button[data-act]");
  if (button && !button.disabled) ACT[button.dataset.act]?.(button.dataset.v, button);
});
// A colour of your own.
root.addEventListener("change", (event) => { const act = event.target.dataset?.pick; if (act) ACT[act](event.target.value); });
$("#psUndo").addEventListener("click", undo);
$("#psRedo").addEventListener("click", redo);
$("#psCompare").addEventListener("click", () => { if (state.tool !== "home" && state.tool !== "adjust") goHome(); state.compare = !state.compare; state.split = 0.5; drawPanel(); render(); });

function autoTone() {
  // Stretch the tones so the darkest and lightest parts of the picture use the whole range.
  const tiny = canvasOf(state.W * sideScale(200), state.H * sideScale(200)), c = tiny.getContext("2d", { willReadFrequently: true });
  c.drawImage(state.src, 0, 0, tiny.width, tiny.height);
  const { data } = c.getImageData(0, 0, tiny.width, tiny.height), counts = new Array(256).fill(0), total = data.length / 4;
  for (let i = 0; i < data.length; i += 4) counts[Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])]++;
  let low = 0, high = 255, run = 0;
  for (let i = 0; i < 256; i++) { run += counts[i]; if (run >= total * 0.01) { low = i; break; } }
  run = 0;
  for (let i = 255; i >= 0; i--) { run += counts[i]; if (run >= total * 0.01) { high = i; break; } }
  tone().curves.all = high - low > 20 ? [[low, 0], [high, 255]] : straight();
}
function removeLayer() { const index = S.layerIndex(layers(), selLayer().id); if (index < 1) return; state.doc.layers = S.layerRemove(layers(), index); state.sel = layers()[index - 1].id; }
// Merge: this layer and the one under it become one picture. Two drawings stay a drawing; the photo itself is kept, hidden.
function mergeDown() {
  const index = S.layerIndex(layers(), selLayer().id), top = layers()[index], below = layers()[index - 1];
  if (!below) return;
  if (top.type === "paint" && below.type === "paint" && !top.mask && !below.mask && top.opacity === 1 && below.opacity === 1 && top.blend === "normal") { below.strokes = [...below.strokes, ...top.strokes]; state.doc.layers = S.layerRemove(layers(), index); state.sel = below.id; return; }
  const under = top.type === "tone" ? layers().slice(0, index) : [below];
  const made = compose({ ...state.doc, layers: [...(top.type === "tone" ? under : [{ ...below, visible: true, blend: "normal" }]), { ...top, visible: true }] }, sideScale(2400), "out");
  const key = `M${uid()}`; state.store[key] = made;
  const whole = { type: "image", nameKey: "lyMerged", store: key, x: state.W / 2, y: state.H / 2, w: state.W, h: state.H, rot: 0, blend: top.type === "tone" ? "normal" : below.blend, opacity: 1 };
  for (const layer of under) if (layer.type !== "photo") state.doc.layers = layers().filter((item) => item !== layer); else layer.visible = false;
  const place = layers().findIndex((item) => item.id === top.id);
  state.doc.layers = layers().filter((item) => item.id !== top.id);
  addLayer(whole, place);
}
// Drag a layer by its handle to a new place in the list (the top of the list is the top layer).
panel.addEventListener("pointerdown", (event) => {
  const handle = event.target.closest(".grip"), line = handle?.closest(".la"), layer = line && layers().find((item) => item.id === line.dataset.id);
  if (!layer || layer.type === "photo") return;
  event.preventDefault(); handle.setPointerCapture(event.pointerId); line.classList.add("is-dragging");
  const start = S.layerIndex(layers(), layer.id);
  let target = start;
  const moving = (e) => {
    const others = [...panel.querySelectorAll(".la")].filter((item) => item !== line), above = others.findIndex((item) => { const box = item.getBoundingClientRect(); return e.clientY < box.top + box.height / 2; });
    target = Math.max(1, layers().length - 1 - (above < 0 ? others.length : above));
    line.style.transform = `translateY(${e.clientY - event.clientY}px)`;
  };
  const end = () => {
    for (const [name, fn] of [["pointermove", moving], ["pointerup", end], ["pointercancel", end]]) handle.removeEventListener(name, fn);
    if (target !== start) { remember(); let list = layers(); for (let i = start; i !== target; i += Math.sign(target - start)) list = S.layerMove(list, i, Math.sign(target - start)); state.doc.layers = list; }
    state.sel = layer.id; drawPanel(); render();
  };
  for (const [name, fn] of [["pointermove", moving], ["pointerup", end], ["pointercancel", end]]) handle.addEventListener(name, fn);
});

/* ---------- The ruler, the typed sizes, the words, the signature pad ---------- */
function setStraight(v) {
  v = Math.max(-45, Math.min(45, Math.round(v * 2) / 2)); if (Math.abs(v) < 0.8) v = 0;
  if (v === state.doc.straighten) return;
  state.doc.straighten = v; $("#psDegrees").textContent = degrees(v); $("#psStraighten").value = v; $("#psDial svg").innerHTML = rulerTicks(); render();
}
function wireDial() {
  const dial = $("#psDial"), input = $("#psStraighten");
  let from = null;
  dial.addEventListener("pointerdown", (event) => { remember(); dial.setPointerCapture(event.pointerId); from = { x: event.clientX, was: state.doc.straighten }; });
  dial.addEventListener("pointermove", (event) => { if (from) setStraight(from.was - ((event.clientX - from.x) / dial.clientWidth) * (220 / 6) * 2.5); });
  for (const name of ["pointerup", "pointercancel"]) dial.addEventListener(name, () => { if (from && from.was === state.doc.straighten) { state.past.pop(); buttons(); } from = null; });
  input.addEventListener("input", () => { if (!input.dataset.dirty) { input.dataset.dirty = "1"; remember(); } setStraight(Number(input.value)); });
  input.addEventListener("change", () => { delete input.dataset.dirty; });
}
const PER = { px: 1, in: DPI, cm: DPI / 2.54, mm: DPI / 25.4 };
const toUnit = (px) => (state.unit === "px" ? `${Math.round(px)}` : `${Math.round((px / PER[state.unit]) * 100) / 100}`);
const fromUnit = (text) => { const v = parseFloat(String(text).replace(",", ".")); return v > 0 ? Math.max(8, Math.min(8000, Math.round(v * PER[state.unit]))) : 0; };
function syncSize() { const now = finalSize(); for (const [id, v] of [["#psOutW", now.w], ["#psOutH", now.h], ["#psExpW", now.w], ["#psExpH", now.h]]) { const input = $(id); if (input && input !== document.activeElement) input.value = toUnit(v); } }
panel.addEventListener("input", (event) => {
  const { id } = event.target;
  if (id === "psWordsInput") {
    const first = !pickedLayer();
    if (!event.target.dataset.dirty) { event.target.dataset.dirty = "1"; remember(); }
    const caret = event.target.selectionStart;
    writeWords(event.target.value);
    if (first) { drawPanel(); const input = $("#psWordsInput"); input.dataset.dirty = "1"; input.focus(); input.setSelectionRange(caret, caret); }
    render(); return;
  }
  if (id === "psTextInput") { if (!event.target.dataset.dirty) { event.target.dataset.dirty = "1"; remember(); } selLayer().text = event.target.value; render(); return; }
  if (id === "psName") { state.fileName = event.target.value; return; }
  if (id === "psKeep") { const v = Math.round(Number(event.target.value)); state.doc.limit = v > 0 ? { min: 0, max: v } : null; measure(); return; }
  const wide = { psOutW: ["#psOutH", true], psExpW: ["#psExpH", true], psOutH: ["#psOutW", false], psExpH: ["#psExpW", false] }[id];
  if (!wide) return;
  // Changing one side changes the other, so the shape is kept; with the lock open, both are free and the crop follows.
  const v = fromUnit(event.target.value), shape = S.outputSize(state.W, state.H, state.doc), k = shape.w / shape.h;
  if (!v) return;
  if (id.startsWith("psExp") || state.lock) { const other = Math.max(8, Math.round(wide[1] ? v / k : v * k)); if (!event.target.dataset.dirty) { event.target.dataset.dirty = "1"; remember(); } state.doc.out = wide[1] ? { w: v, h: other } : { w: other, h: v }; $(wide[0]).value = toUnit(other); sizeChip(); if (state.tool === "export") measure(); }
});
panel.addEventListener("change", (event) => {
  const { id } = event.target;
  if (event.target.dataset) delete event.target.dataset.dirty;
  if ((id === "psOutW" || id === "psOutH") && !state.lock) { const w = fromUnit($("#psOutW").value), h = fromUnit($("#psOutH").value); if (w && h) { remember(); setRatio(w / h); state.doc.out = { w, h }; state.custom = true; render(); syncSize(); } }
  if (id === "psFormW" || id === "psFormH" || id === "psFormMax") { const n = (key, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number($(key).value)) || lo)); state.ownForm = { w: n("#psFormW", 16, 4000), h: n("#psFormH", 16, 4000), min: 1, max: n("#psFormMax", 2, 20000) }; edit(useForm); measure(); }
});
panel.addEventListener("keydown", (event) => { if (event.key === "Enter" && event.target.matches("input")) event.target.blur(); });
let padBox = null;
function drawPad() {
  const pad = $("#psPad"); if (!pad) return;
  const k = Math.min(2, devicePixelRatio || 1); pad.width = pad.clientWidth * k; pad.height = pad.clientHeight * k;
  const c = pad.getContext("2d"); c.scale(k, k); c.strokeStyle = state.padColor; c.lineWidth = 3; c.lineCap = c.lineJoin = "round";
  for (const line of state.pad) { c.beginPath(); line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (line.length === 1) c.lineTo(line[0][0] + 0.1, line[0][1]); c.stroke(); }
}
function wirePad() {
  const pad = $("#psPad"), spotOf = (event) => { const box = pad.getBoundingClientRect(); return [event.clientX - box.left - 1.5, event.clientY - box.top - 1.5]; };
  pad.addEventListener("pointerdown", (event) => { pad.setPointerCapture(event.pointerId); padBox = [spotOf(event)]; state.pad.push(padBox); drawPad(); });
  pad.addEventListener("pointermove", (event) => { if (padBox) { padBox.push(spotOf(event)); drawPad(); } });
  for (const name of ["pointerup", "pointercancel"]) pad.addEventListener(name, () => { padBox = null; });
  drawPad();
}
function addSignature() {
  const all = state.pad.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), x = Math.min(...xs) - 2, y = Math.min(...ys) - 2, w = Math.max(8, Math.max(...xs) + 2 - x), h = Math.max(8, Math.max(...ys) + 2 - y);
  const wide = shownWidth().w * 0.5;
  addLayer({ type: "sign", nameKey: "lySign", color: state.padColor, thick: 3 / w, lines: state.pad.map((line) => line.map((p) => [(p[0] - x) / w, (p[1] - y) / h])), w: wide, h: (wide * h) / w, ...spot(0.8), ...upright() });
  state.pad = [];
}

/* ---------- The real file, made before saving so its size can be shown ---------- */
const NAMES = { "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP", "application/pdf": "PDF" };
function facts() {
  const size = finalSize(), made = state.made, limit = state.doc.limit?.max;
  const line = !made || !limit ? "" : made.fits ? `<span class="go" id="psFits">${icon("check", 17)}${esc(T("psFitsUnder", { kb: limit }))}</span>` : `<span class="go no" id="psFits">${esc(made.small ? T("psUnderMin", { kb: state.doc.limit.min }) : T(state.type === "image/png" ? "psPngOver" : "psOver", { kb: limit }))}</span>`;
  return `<b id="psKb">${made ? `${made.kb} KB` : "…"}</b><span class="mu">${size.w} × ${size.h} px, ${NAMES[state.type]}</span>${line || `<span class="go" style="visibility:hidden">${icon("check", 17)}</span>`}`;
}
let measureTimer = 0, measureRun = 0, making = null;
function measure() {
  state.made = null; state.formKb = state.tool === "form" ? 0 : state.formKb;
  const run = ++measureRun;
  clearTimeout(measureTimer);
  if ($("#psFacts")) $("#psFacts").innerHTML = facts();
  measureTimer = setTimeout(async () => {
    try {
      making = makeFile(); const made = await making;
      if (run !== measureRun) return;
      state.made = made;
      if ($("#psFacts")) $("#psFacts").innerHTML = facts();
      if (state.tool === "form") { state.formKb = made.kb; state.formFits = made.fits; state.formLight = made.back; drawPanel(); }
    } catch (error) { if (run === measureRun) { console.error("Photo studio could not make the file:", error); hint(T("imageFailed")); } }
  }, 220);
}
const toBlobAs = (canvas, type, quality) => new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("too large"))), type, quality));
async function makeFile() {
  const { w, h } = finalSize(), limit = state.doc.limit, pdf = state.type === "application/pdf", type = pdf ? "image/jpeg" : state.type;
  const picture = frame(state.doc, w, h, "out"), canvas = canvasOf(w, h), c = canvas.getContext("2d", { willReadFrequently: true });
  if (type !== "image/png") { c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h); }
  c.drawImage(picture, 0, 0);
  const back = backOf(c, w, h), room = pdf ? 2 : 0;
  let blob;
  if (limit && type !== "image/png") blob = (await fitJpeg(canvas, { min: limit.min || 0, max: Math.max(1, limit.max - room), type })).blob;
  else blob = await toBlobAs(canvas, type, 0.92);
  if (!pdf && state.unit !== "px") blob = await withDpi(blob, DPI);
  if (pdf) {
    const { PDFDocument } = await loadPdfLibrary(), file = await PDFDocument.create(), image = await file.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    const k = 72 / DPI * (w < 900 ? 2 : 1), page = file.addPage([w * k, h * k]);
    page.drawImage(image, { x: 0, y: 0, width: w * k, height: h * k });
    blob = new Blob([await file.save()], { type: "application/pdf" });
  }
  return { blob, kb: blob.size > 10240 ? Math.round(blob.size / 1024) : kb(blob.size), fits: !limit || (blob.size <= limit.max * 1024 && blob.size >= (limit.min || 0) * 1024), small: !!limit && blob.size < (limit.min || 0) * 1024, w, h, back, key: `${w}x${h}` };
}
// Is the background of the finished picture light and plain? Read along the top and the upper sides.
function backOf(c, w, h) {
  const { data } = c.getImageData(0, 0, w, h), values = [];
  const take = (x, y) => { const i = (Math.min(h - 1, Math.round(y)) * w + Math.min(w - 1, Math.round(x))) * 4; values.push(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]); };
  for (let i = 0; i <= 30; i++) { take((i / 30) * (w - 1), h * 0.02); take(w * 0.02, (i / 30) * h * 0.4); take(w * 0.98, (i / 30) * h * 0.4); }
  const mean = values.reduce((a, b) => a + b, 0) / values.length, spread = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
  return mean < 140 ? "dark" : spread > 34 ? "busy" : "light";
}
// The name typed on the save screen, without characters that phones and computers do not allow in a file name.
const fileName = () => (state.fileName || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").replace(/\.(jpe?g|png|webp|pdf)$/i, "").trim().slice(0, 80) || `${stem(state.file.name)}-edited`;
const savedHome = () => { goHome(); state.saved = JSON.stringify(state.doc); };
async function saveAs(share) {
  if (state.busy) return;
  state.busy = true;
  try {
    if (!state.made) { clearTimeout(measureTimer); measureRun++; hint(T("psWorking"), 0); state.made = await makeFile(); if ($("#psFacts")) $("#psFacts").innerHTML = facts(); hint(""); }
    const { blob } = state.made, link = $("#psDownload"), ext = NAMES[state.type].toLowerCase();
    link.href = setUrl("photoStudio", blob); link.download = `${fileName()}.${ext}`; link.hidden = false;
    state.saved = JSON.stringify(state.doc);
    // In the app the phone saves or shares the file; on the website the browser downloads it.
    // Once it is saved, the save screen closes and the picture is shown again.
    if (window.SetBGetApp?.keep) { await window.SetBGetApp.keep(link, share); savedHome(); return; }
    if (share) {
      const file = new File([blob], link.download, { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { /* cancelled */ } return; }
    }
    link.click(); savedHome(); hint(T("psSaved"));
  } catch (error) { console.error("Photo studio could not save:", error); hint(T("imageFailed")); }
  finally { state.busy = false; }
}

/* ---------- Opening a picture, and leaving ---------- */
dropTarget($("#psFile").closest("label"), $("#psFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    const scale = Math.min(1, MAX_SOURCE / Math.max(image.naturalWidth, image.naturalHeight)), src = canvasOf(image.naturalWidth * scale, image.naturalHeight * scale);
    const c = src.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(image, 0, 0, src.width, src.height);
    URL.revokeObjectURL(url);
    for (const key of Object.keys(slots)) delete slots[key];
    outlines.clear();
    Object.assign(state, { file, src, W: src.width, H: src.height, doc: fresh(), past: [], future: [], sel: "L1", store: {}, entry: null, tool: "home", compare: false, zoom: { k: 1, x: 0, y: 0 }, made: null, saved: null, fileName: "", opened: uid(), type: file.type === "image/png" ? "image/png" : "image/jpeg" });
    state.saved = JSON.stringify(state.doc);
    $("#psEmpty").hidden = true;
    const info = $("#psInfo");
    info.textContent = `${file.name} · ${image.naturalWidth} × ${image.naturalHeight} px · ${kb(file.size)} KB · ${T("tapToChange")}`; info.hidden = false;
    $("#psDownload").hidden = true;
    root.hidden = false; document.documentElement.classList.add("ps-editing");
    drawRail(); buttons(); drawPanel(); render();
    for (const [font] of FONTS) document.fonts?.load?.(`700 20px "${font}"`, "Aaअঅ").catch(() => {});
    if (scale < 1) hint(T("psScaled", { max: MAX_SOURCE }));
  } catch (error) { console.error("Photo studio could not open the picture:", error); $("#psInfo").textContent = T("chooseImageHint"); $("#psInfo").hidden = false; }
});
const leave = () => { if (window.SetBGetApp && history.length > 1) { history.back(); return; } if (window.SetBGetApp) { location.href = window.SetBGetToolList.url(""); return; } root.hidden = true; state.src = null; document.documentElement.classList.remove("ps-editing"); $("#psEmpty").hidden = false; $("#psInfo").hidden = true; };
$("#psClose").addEventListener("click", () => {
  if (JSON.stringify(state.doc) === state.saved) { leave(); return; }
  openList(T("psLeaveTitle"), [[T("psLeaveSave"), "save", ""], [T("psLeaveGo"), "go", ""]], "", (key) => (key === "save" ? openTool("export") : leave()));
});
addEventListener("keydown", (event) => {
  if (root.hidden || event.target.matches?.("input, textarea") || document.querySelector("dialog[open]")) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
  else if (event.key === "Escape" && state.tool !== "home") cancel();
  else if ((event.key === "Delete" || event.key === "Backspace") && ["home", "layers"].includes(state.tool) && selLayer().type !== "photo") edit(removeLayer);
});
offerSave($("#psDownload"), "photoStudio", () => "photo");
new ResizeObserver(() => { if (state.src) render(); }).observe(stage);
document.addEventListener("setbget:localechange", () => { if (state.src) { drawRail(); drawPanel(); render(); } });
window.SetBGetStudioState = state;   // read by the browser tests
})();
