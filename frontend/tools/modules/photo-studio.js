// Photo studio: crop and turn, tone and colour with curves, filters, layers (text, drawings, a cut-out person), saved at a size you
// choose. Runs in this browser; nothing is uploaded. The picture is never changed: the edits are a list that is drawn again on
// every change, so Undo and Redo are exact and the saved picture is made from the original, not from a screenshot.
(() => {
const { T, $, $$, kb, make, setUrl, loadImage, showImagePreview, clearPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const S = window.SetBGetStudio;
const { stem, fitJpeg } = window.SetBGetImages;

const MAX_SOURCE = 3200;     // longer sides are made smaller, so a phone does not run out of memory
const PREVIEW_SIDE = 1400;
const HISTORY = 40;
const COLORS = ["#171512", "#ffffff", "#bd3a20", "#2264a6"];
const view = $("#psView"), overlay = $("#psOverlay");
const ctx = view.getContext("2d"), octx = overlay.getContext("2d");

const photoLayer = () => ({ id: "L1", type: "photo", nameKey: "lyPhoto", visible: true, opacity: 1, blend: "normal", look: "photo" });
const fresh = () => ({ rotate: 0, flipH: false, flipV: false, straighten: 0, crop: null, adjust: { ...S.DEFAULT_ADJUST }, curve: [[0, 0], [255, 255]], filter: { id: "none", strength: 100 }, layers: [photoLayer()], n: 1 });
const state = { file: null, src: null, W: 0, H: 0, doc: fresh(), tool: "crop", past: [], future: [], textColor: COLORS[0], brushColor: COLORS[0], brush: "paint", cutBrush: "erase", sel: "L1", mattes: {}, drag: null, stroke: null, cache: null, adjTab: "light", out: { w: 0, h: 0 }, type: "image/jpeg", busy: false };
// A list in a sheet: the shape, the font and the blend are chosen this way (the same look as the app's other pickers).
function openList(title, rows, current, choose) {
  const sheet = make("dialog", { className: "edit-sheet" });
  sheet.setAttribute("aria-label", title);
  const list = rows.map(([text, key, note]) => {
    const row = make("button", { type: "button", className: "edit-row" }, [make("strong", { textContent: text }), ...(note ? [make("span", { textContent: note })] : [])]);
    if (key === current) row.setAttribute("aria-current", "true");
    row.addEventListener("click", () => { sheet.close(); choose(key); });
    return row;
  });
  const cancel = make("button", { type: "button", className: "tool-chip", textContent: T("cancel") });
  cancel.addEventListener("click", () => sheet.close());
  sheet.append(make("h2", { textContent: title }), ...list, cancel);
  sheet.addEventListener("close", () => sheet.remove());
  sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close(); });
  document.body.append(sheet);
  sheet.showModal();
}
// How a slider's number is written beside it, as in the mockup: +0.3, +12, −20, 2 px, 70%.
const signed = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`;
const OUT = { exposure: (v) => signed(Math.round(v / 5) / 10), contrast: signed, highlights: signed, shadows: signed, saturation: signed, warmth: signed, vignette: (v) => `${v}`, sharpen: (v) => `${v}` };
// The shape lock belongs to the crop (so it is part of Undo): reading it gives 0 when the frame is free.
Object.defineProperty(state, "ratio", { get() { return state.doc.crop?.ratio || 0; }, set(value) { if (state.doc.crop) state.doc.crop.ratio = value; } });
const status = (text, note = "") => { const line = $("#psStatus"); line.dataset.t = ""; line.textContent = text || T("psReady"); $("#psStatusNote").textContent = note; };
const clone = (doc) => JSON.parse(JSON.stringify(doc));
const layers = () => state.doc.layers;
const selLayer = () => layers().find((layer) => layer.id === state.sel) || layers()[0];
const selText = () => (selLayer().type === "text" ? selLayer() : null);
// Layers are named by a word and a number ("Drawing 2"), so the name follows the language.
const layerName = (layer) => `${T(layer.nameKey)}${layer.num > 1 ? ` ${layer.num}` : ""}`;
function addLayer(layer) {
  const same = layers().filter((item) => item.nameKey === layer.nameKey).length;
  const made = { visible: true, opacity: 1, blend: "normal", ...layer, id: S.nextLayerId(state.doc), num: same + 1 };
  layers().push(made);
  state.sel = made.id;
  return made;
}

/* ---------- History: the edits are a list, so Undo is exact ---------- */
function remember() { state.past.push(clone(state.doc)); if (state.past.length > HISTORY) state.past.shift(); state.future = []; buttons(); resetResult(); }
// A slider or text box changes many times in one go: remember the picture once, before the first change.
function rememberFirst(input) {
  input.addEventListener("input", () => { if (!input.dataset.dirty) { input.dataset.dirty = "1"; remember(); } }, true);
  input.addEventListener("change", () => { delete input.dataset.dirty; });
}
function buttons() { $("#psUndo").disabled = !state.past.length; $("#psRedo").disabled = !state.future.length; }
function undo() { if (!state.past.length) return; state.future.push(clone(state.doc)); state.doc = state.past.pop(); afterJump(); }
function redo() { if (!state.future.length) return; state.past.push(clone(state.doc)); state.doc = state.future.pop(); afterJump(); }
function afterJump() { if (!layers().some((layer) => layer.id === state.sel)) state.sel = "L1"; state.cache = null; syncControls(); render(); buttons(); resetResult(); }
function resetResult() { const link = $("#psDownload"); if (!link.hidden) { link.hidden = true; clearPreview(link); } status(""); }

/* ---------- Drawing the picture ---------- */
const sourceScale = (side = PREVIEW_SIDE) => Math.min(1, side / Math.max(state.W, state.H));
// The picture with its tone and colour changes, at a given scale (cached while only other things change).
function adjusted(scale) {
  const adjust = S.combine(state.doc.adjust, state.doc.filter);
  const key = JSON.stringify([scale, adjust, state.doc.curve]);
  if (state.cache && state.cache.key === key) return state.cache.canvas;
  const w = Math.max(1, Math.round(state.W * scale)), h = Math.max(1, Math.round(state.H * scale));
  const canvas = make("canvas", { width: w, height: h });
  const c = canvas.getContext("2d", { willReadFrequently: true });
  c.imageSmoothingQuality = "high";
  c.drawImage(state.src, 0, 0, w, h);
  const curve = S.isIdentityCurve(state.doc.curve) ? null : S.curveLut(state.doc.curve);
  if (!S.isNeutral(adjust) || curve) {
    const data = c.getImageData(0, 0, w, h);
    S.applyAdjust(data.data, w, h, adjust, curve);
    S.sharpen(data.data, w, h, adjust.sharpen);
    c.putImageData(data, 0, 0);
  }
  state.cache = { key, canvas };
  return canvas;
}
function textFont(item, scale) { return `${item.bold ? "700" : "500"} ${Math.max(6, item.size * state.W * scale)}px "${item.font}", "Noto Sans", sans-serif`; }
function drawText(c, item, scale) {
  c.font = textFont(item, scale);
  c.fillStyle = item.color;
  c.textAlign = item.align;
  c.textBaseline = "middle";
  const lines = String(item.text).split("\n");
  const step = item.size * state.W * scale * 1.25;
  lines.forEach((line, i) => c.fillText(line, item.x * scale, item.y * scale + (i - (lines.length - 1) / 2) * step));
}
function paintStroke(c, stroke, scale) {
  const pts = stroke.points;
  c.save();
  c.globalAlpha = stroke.opacity;
  c.globalCompositeOperation = stroke.kind === "erase" ? "destination-out" : "source-over";
  c.strokeStyle = stroke.color; c.fillStyle = stroke.color;
  c.lineCap = "round"; c.lineJoin = "round";
  c.lineWidth = Math.max(1, stroke.size * scale);
  if (pts.length === 1) { c.beginPath(); c.arc(pts[0][0] * scale, pts[0][1] * scale, c.lineWidth / 2, 0, Math.PI * 2); c.fill(); }
  else { c.beginPath(); c.moveTo(pts[0][0] * scale, pts[0][1] * scale); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0] * scale, pts[i][1] * scale); c.stroke(); }
  c.restore();
}
// The model's result at this size, with the layer's soft edge, turned over when it is inverted.
function drawMatte(c, matte, w, h, spec, scale) {
  const sheet = make("canvas", { width: w, height: h });
  const t = sheet.getContext("2d");
  t.imageSmoothingQuality = "high";
  if (spec.feather > 0 && "filter" in t) t.filter = `blur(${Math.max(0.5, spec.feather * scale * (state.W / 600))}px)`;
  t.drawImage(matte, 0, 0, w, h);
  t.filter = "none";
  if (spec.invert) { const flipped = make("canvas", { width: w, height: h }); const f = flipped.getContext("2d"); f.fillStyle = "#000"; f.fillRect(0, 0, w, h); f.globalCompositeOperation = "destination-out"; f.drawImage(sheet, 0, 0); c.drawImage(flipped, 0, 0); }
  else c.drawImage(sheet, 0, 0);
}
// The soft mask of a cut-out layer: the model's result, then the person's own touch-ups (bring back / remove).
function maskFor(layer, w, h, scale) {
  const mask = make("canvas", { width: w, height: h });
  const c = mask.getContext("2d");
  const matte = state.mattes[layer.matte];
  if (matte) drawMatte(c, matte, w, h, layer, scale);
  for (const stroke of layer.strokes || []) paintStroke(c, { ...stroke, color: "#000", opacity: 1, kind: stroke.kind === "keep" ? "paint" : "erase" }, scale);
  return mask;
}
// One layer as a sheet the size of the picture, or nothing when it shows nothing.
function sheetFor(layer, scale, base) {
  const w = base.width, h = base.height;
  if (layer.type === "photo") {
    if (layer.look === "clear") return null;
    if (layer.look === "photo") return base;
    const sheet = make("canvas", { width: w, height: h });
    const c = sheet.getContext("2d"); c.fillStyle = layer.look; c.fillRect(0, 0, w, h);
    return sheet;
  }
  const sheet = make("canvas", { width: w, height: h });
  const c = sheet.getContext("2d");
  if (layer.type === "cutout") { c.drawImage(base, 0, 0); c.globalCompositeOperation = "destination-in"; c.drawImage(maskFor(layer, w, h, scale), 0, 0); }
  else if (layer.type === "text") drawText(c, layer, scale);
  else if (layer.type === "paint") for (const stroke of layer.strokes) paintStroke(c, stroke, scale);
  return sheet;
}
// Every visible layer, bottom to top, with its opacity and blend.
function compose(scale) {
  const base = adjusted(scale);
  const canvas = make("canvas", { width: base.width, height: base.height });
  const c = canvas.getContext("2d");
  for (const layer of layers()) {
    if (!layer.visible) continue;
    const sheet = sheetFor(layer, scale, base);
    if (!sheet) continue;
    c.globalAlpha = layer.opacity;
    c.globalCompositeOperation = S.blendOp(layer.blend);
    c.drawImage(sheet, 0, 0);
  }
  c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
  return canvas;
}
// The frame the finished picture is drawn at on screen.
function displaySize() {
  const full = state.tool === "crop" ? S.turnedSize(state.W, state.H, state.doc) : S.outputSize(state.W, state.H, state.doc);
  const stage = $("#psStage");
  const room = Math.max(240, Math.min(900, stage.clientWidth - 8));
  // In the full-screen editor the picture uses the room the stage has; on the website it leaves room for the controls below.
  const fullScreen = getComputedStyle($("#psStudio")).position === "fixed";
  const tall = fullScreen ? Math.max(120, stage.clientHeight - 24) : Math.max(200, Math.min(520, Math.round(innerHeight * 0.3)));
  const scale = Math.min(room / full.w, tall / full.h, 1.6);
  return { w: Math.max(40, Math.round(full.w * scale)), h: Math.max(40, Math.round(full.h * scale)) };
}
let queued = 0;
function render() { cancelAnimationFrame(queued); queued = requestAnimationFrame(draw); }
function draw() {
  if (!state.src) return;
  const size = displaySize();
  view.width = overlay.width = size.w; view.height = overlay.height = size.h;
  const comp = compose(sourceScale());
  const doc = state.tool === "crop" ? { ...state.doc, crop: null } : state.doc;
  ctx.clearRect(0, 0, size.w, size.h);
  drawChecks(ctx, size.w, size.h);
  S.drawTransformed(ctx, comp, comp.width, comp.height, doc, size.w, size.h);
  overlayDraw();
  const out = S.outputSize(state.W, state.H, state.doc);
  const hit = SHAPES.find(([, , ratio]) => Math.abs(ratio - state.ratio) < 0.001);
  const shape = hit ? ({ 34: "3 : 4", 45: "4 : 5", 43: "4 : 3", 169: "16 : 9", square: "1 : 1" }[hit[0]] || "") : "";
  $("#psSize").textContent = `${shape ? `${shape} · ` : ""}${out.w} × ${out.h} px`;
}
// Transparent parts show as a light chequerboard, so they can be told from white.
function drawChecks(c, w, h) {
  c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h);
  const bottom = layers()[0];
  if (!bottom.visible || bottom.look === "clear") {
    c.fillStyle = "#e4e0d6";
    for (let y = 0; y < h; y += 12) for (let x = (y / 12) % 2 ? 12 : 0; x < w; x += 24) c.fillRect(x, y, 12, 12);
  }
}
function overlayDraw() {
  octx.clearRect(0, 0, overlay.width, overlay.height);
  if (state.tool === "crop") {
    const c = state.doc.crop || { x: 0, y: 0, w: 1, h: 1 };
    const x = c.x * overlay.width, y = c.y * overlay.height, w = c.w * overlay.width, h = c.h * overlay.height;
    octx.fillStyle = "rgba(0,0,0,0.5)";
    octx.beginPath(); octx.rect(0, 0, overlay.width, overlay.height); octx.rect(x, y, w, h); octx.fill("evenodd");
    octx.strokeStyle = "#fff"; octx.lineWidth = 2; octx.strokeRect(x, y, w, h);
    octx.strokeStyle = "rgba(255,255,255,0.45)"; octx.lineWidth = 1;
    for (let i = 1; i < 3; i++) { octx.beginPath(); octx.moveTo(x + (w * i) / 3, y); octx.lineTo(x + (w * i) / 3, y + h); octx.moveTo(x, y + (h * i) / 3); octx.lineTo(x + w, y + (h * i) / 3); octx.stroke(); }
    octx.fillStyle = "#fff";
    for (const [hx, hy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { octx.beginPath(); octx.arc(hx, hy, 9, 0, Math.PI * 2); octx.fill(); octx.strokeStyle = "#111"; octx.lineWidth = 2; octx.stroke(); }
  } else if (state.tool === "cut" && state.pending) {
    octx.drawImage(antsRing(), 0, 0);
  } else if (state.tool === "text" && selText()) {
    const box = textBox(selText());
    if (box) { octx.strokeStyle = "#2f7fd0"; octx.lineWidth = 2; octx.setLineDash([6, 4]); octx.strokeRect(box.x, box.y, box.w, box.h); octx.setLineDash([]); }
  }
}

/* ---------- Where a touch lands ---------- */
function displayPoint(event) {
  const box = overlay.getBoundingClientRect();
  return { x: ((event.clientX - box.left) * overlay.width) / box.width, y: ((event.clientY - box.top) * overlay.height) / box.height };
}
const toSource = (p) => S.toSource(p.x, p.y, state.W, state.H, state.doc, overlay.width, overlay.height);
// Where a point of the original shows on screen (the inverse of toSource, found from three known corners).
function fromSource(x, y) {
  const a = S.toSource(0, 0, state.W, state.H, state.doc, overlay.width, overlay.height);
  const bx = S.toSource(overlay.width, 0, state.W, state.H, state.doc, overlay.width, overlay.height);
  const by = S.toSource(0, overlay.height, state.W, state.H, state.doc, overlay.width, overlay.height);
  const ux = [(bx.x - a.x) / overlay.width, (bx.y - a.y) / overlay.width], uy = [(by.x - a.x) / overlay.height, (by.y - a.y) / overlay.height];
  const det = ux[0] * uy[1] - ux[1] * uy[0] || 1;
  const dx = x - a.x, dy = y - a.y;
  return { x: (dx * uy[1] - dy * uy[0]) / det, y: (dy * ux[0] - dx * ux[1]) / det };
}
function textBox(item) {
  const probe = make("canvas").getContext("2d");
  probe.font = textFont(item, 1);
  const lines = String(item.text).split("\n");
  const wide = Math.max(...lines.map((line) => probe.measureText(line).width), 10);
  const total = item.size * state.W * 1.25 * lines.length;
  const left = item.align === "left" ? item.x : item.align === "right" ? item.x - wide : item.x - wide / 2;
  const p1 = fromSource(left, item.y - total / 2), p2 = fromSource(left + wide, item.y + total / 2);
  return { x: Math.min(p1.x, p2.x) - 6, y: Math.min(p1.y, p2.y) - 6, w: Math.abs(p2.x - p1.x) + 12, h: Math.abs(p2.y - p1.y) + 12 };
}

/* ---------- Pointer: crop frame, text, drawing, touching up a cut-out ---------- */
const HANDLE = 22;
function cropHit(p) {
  const c = state.doc.crop || { x: 0, y: 0, w: 1, h: 1 };
  const x = c.x * overlay.width, y = c.y * overlay.height, w = c.w * overlay.width, h = c.h * overlay.height;
  const near = (a, b) => Math.hypot(a.x - b[0], a.y - b[1]) < HANDLE;
  if (near(p, [x, y])) return "nw"; if (near(p, [x + w, y])) return "ne"; if (near(p, [x, y + h])) return "sw"; if (near(p, [x + w, y + h])) return "se";
  if (p.x > x && p.x < x + w && p.y > y && p.y < y + h) return "move";
  return "";
}
function moveCrop(p) {
  const d = state.drag, start = d.crop;
  const dx = (p.x - d.from.x) / overlay.width, dy = (p.y - d.from.y) / overlay.height;
  let { x, y, w, h } = start;
  const min = 0.05;
  if (d.part === "move") { x = Math.min(1 - w, Math.max(0, x + dx)); y = Math.min(1 - h, Math.max(0, y + dy)); }
  else {
    let x1 = x, y1 = y, x2 = x + w, y2 = y + h;
    if (d.part.includes("w")) x1 = Math.min(x2 - min, Math.max(0, x + dx)); else x2 = Math.max(x1 + min, Math.min(1, x + w + dx));
    if (d.part.includes("n")) y1 = Math.min(y2 - min, Math.max(0, y + dy)); else y2 = Math.max(y1 + min, Math.min(1, y + h + dy));
    w = x2 - x1; h = y2 - y1; x = x1; y = y1;
    if (state.ratio) {
      // Keep the shape: the width decides, the height follows.
      const turned = S.turnedSize(state.W, state.H, state.doc);
      const nh = (w * turned.w) / state.ratio / turned.h;
      if (d.part.includes("n")) y = y2 - nh; h = nh;
      if (y < 0) { y = 0; h = y2; w = (h * turned.h * state.ratio) / turned.w; if (d.part.includes("w")) x = x2 - w; }
      if (y + h > 1) { h = 1 - y; w = (h * turned.h * state.ratio) / turned.w; if (d.part.includes("w")) x = x2 - w; }
    }
  }
  state.doc.crop = { x, y, w, h, ratio: start.ratio || 0 };
  overlayDraw();
}
function textAt(p) {
  const list = layers();
  for (let i = list.length - 1; i >= 0; i--) {
    const layer = list[i];
    if (layer.type !== "text" || !layer.visible) continue;
    const b = textBox(layer);
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return layer;
  }
  return null;
}
const cutLayer = () => (selLayer().type === "cutout" ? selLayer() : layers().find((layer) => layer.type === "cutout"));
// Subject is found first and shown outlined; "Cut out" then puts it on its own layer.
const cutTarget = () => state.pending || cutLayer();
function antsRing() {
  const sel = state.pending;
  const w = overlay.width, h = overlay.height;
  const mask = make("canvas", { width: w, height: h });
  drawMatte(mask.getContext("2d"), sel.matte, w, h, { feather: 0, invert: sel.invert }, 1);
  // The outline is the mask grown by a pixel or two, minus the mask itself.
  const ring = make("canvas", { width: w, height: h }), r = ring.getContext("2d");
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1.5, -1.5], [1.5, 1.5], [-1.5, 1.5], [1.5, -1.5]]) r.drawImage(mask, dx, dy);
  r.globalCompositeOperation = "destination-out"; r.drawImage(mask, 0, 0);
  r.globalCompositeOperation = "source-in";
  const shift = (Date.now() / 60) % 12;
  for (let i = -h; i < w + h; i += 12) { r.fillStyle = "#ffffff"; r.beginPath(); r.moveTo(i + shift, 0); r.lineTo(i + shift + 6, 0); r.lineTo(i + shift + 6 - h, h); r.lineTo(i + shift - h, h); r.fill(); r.fillStyle = "#171512"; r.beginPath(); r.moveTo(i + shift + 6, 0); r.lineTo(i + shift + 12, 0); r.lineTo(i + shift + 12 - h, h); r.lineTo(i + shift + 6 - h, h); r.fill(); }
  return ring;
}
let antsTimer = 0;
function startAnts() { clearInterval(antsTimer); antsTimer = setInterval(() => { if (state.pending && state.tool === "cut") overlayDraw(); else clearInterval(antsTimer); }, 120); }
function startStroke(layer, kind, color, size, opacity, p) {
  const s = toSource(p);
  state.stroke = { layer, data: { kind, color, size: size * (state.W / 600), opacity, points: [[s.x, s.y]] } };
  layer.strokes.push(state.stroke.data);
  render();
}
overlay.addEventListener("pointerdown", (event) => {
  if (!state.src) return;
  const p = displayPoint(event);
  overlay.setPointerCapture(event.pointerId);
  if (state.tool === "crop") {
    const part = cropHit(p);
    if (part) { remember(); state.drag = { part, from: p, crop: { ...(state.doc.crop || { x: 0, y: 0, w: 1, h: 1 }) } }; }
  } else if (state.tool === "text") {
    const hit = textAt(p);
    if (hit) { state.sel = hit.id; syncText(); syncLayers(); remember(); const s = toSource(p); state.drag = { text: hit, dx: hit.x - s.x, dy: hit.y - s.y }; }
    overlayDraw();
  } else if (state.tool === "draw") {
    remember();
    let layer = selLayer();
    if (layer.type !== "paint") { layer = addLayer({ type: "paint", nameKey: "lyDraw", strokes: [] }); syncLayers(); }
    startStroke(layer, state.brush, state.brushColor, Number($("#psBrushSize").value), Number($("#psOpacity").value) / 100, p);
  } else if (state.tool === "cut") {
    const layer = cutLayer();
    if (!layer) return;
    remember();
    state.sel = layer.id;
    startStroke(layer, state.cutBrush, "#000", Number($("#psCutSize").value), 1, p);
  }
});
overlay.addEventListener("pointermove", (event) => {
  const p = displayPoint(event);
  if (state.drag?.part) moveCrop(p);
  else if (state.drag?.text) { const s = toSource(p); state.drag.text.x = s.x + state.drag.dx; state.drag.text.y = s.y + state.drag.dy; render(); }
  else if (state.stroke) { const s = toSource(p); const pts = state.stroke.data.points; const last = pts.at(-1); if (Math.hypot(s.x - last[0], s.y - last[1]) > 1) { pts.push([s.x, s.y]); render(); } }
});
function release() {
  if (state.drag?.part) { state.drag = null; syncRatioFields(); render(); } else state.drag = null;
  state.stroke = null;
}
overlay.addEventListener("pointerup", release);
overlay.addEventListener("pointercancel", release);

/* ---------- Tools ---------- */
const BOXES = { crop: "#psCropBox", adjust: "#psAdjustBox", filters: "#psFiltersBox", text: "#psTextBox", draw: "#psDrawBox", cut: "#psCutBox", layers: "#psLayersBox", export: "#psExportBox" };
function setTool(tool) {
  state.tool = tool;
  if (tool !== "cut") clearInterval(antsTimer); else if (state.pending) startAnts();
  $("#psStudio").dataset.tool = tool;
  $$("[data-ps-tool]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.psTool === tool)));
  for (const [key, selector] of Object.entries(BOXES)) $(selector).hidden = key !== tool;
  overlay.style.pointerEvents = ["crop", "text", "draw", "cut"].includes(tool) ? "auto" : "none";
  overlay.style.cursor = tool === "draw" || tool === "cut" ? "crosshair" : "default";
  if (tool === "adjust") drawCurve();
  if (tool === "export") syncExport();
  if (tool === "layers") syncLayers();
  if (tool === "text") syncText();
  render();
}
$$("[data-ps-tool]").forEach((button) => button.addEventListener("click", () => setTool(button.dataset.psTool)));
$("#psUndo").addEventListener("click", undo);
$("#psRedo").addEventListener("click", redo);

// Crop and turn
const turn = (change) => { remember(); change(); state.doc.crop = null; state.ratio = 0; syncShapes(); render(); };
$("#psRotR").addEventListener("click", () => turn(() => { state.doc.rotate = (state.doc.rotate + 1) % 4; }));
$("#psFlipH").addEventListener("click", () => turn(() => { state.doc.flipH = !state.doc.flipH; }));
$("#psCropReset").addEventListener("click", () => { remember(); Object.assign(state.doc, { rotate: 0, flipH: false, flipV: false, straighten: 0, crop: null }); state.ratio = 0; syncControls(); render(); });
rememberFirst($("#psStraighten"));
$("#psStraighten").addEventListener("input", (event) => { state.doc.straighten = Number(event.target.value); $("#psStraightenOut").textContent = `${event.target.value}°`; render(); });
const SHAPES = [["free", "shapeFree", 0], ["square", "shapeSquare", 1], ["34", "shape34", 0.75], ["45", "shape45", 0.8], ["43", "shape43", 1.3333], ["169", "shape169", 1.7778]];
function shapeLabel() {
  const hit = SHAPES.find(([, , ratio]) => Math.abs(ratio - state.ratio) < 0.001);
  $("#psShapeValue").textContent = hit ? T(hit[1]) : state.ratio ? T("shapeCustom") : T("shapeFree");
}
function setRatio(ratio) { remember(); state.doc.crop = ratio ? { ...S.cropForRatio(state.W, state.H, state.doc, ratio), ratio } : null; state.out.auto = ""; syncRatioFields(); shapeLabel(); render(); }
$("#psShapeRow").addEventListener("click", () => openList(T("psShape"), [...SHAPES.map(([key, label]) => [T(label), key, ""]), [T("shapeCustomRow"), "custom", ""]], (SHAPES.find(([, , r]) => Math.abs(r - state.ratio) < 0.001) || ["custom"])[0], (key) => {
  if (key === "custom") { $("#psOutW").focus(); return; }
  setRatio(SHAPES.find(([k]) => k === key)[2]);
}));
const syncShapes = shapeLabel;
// Typing a width and a height makes the picture exactly that shape and size.
function typedSize(ids) {
  const w = Number($(ids.w).value), h = Number($(ids.h).value);
  if (!(w > 0 && h > 0)) return;
  const out = S.outputSize(state.W, state.H, state.doc);
  if (Math.abs(w / h - out.w / out.h) > 0.01) setRatio(w / h);
  const now = S.outputSize(state.W, state.H, state.doc);
  state.out.w = w; state.out.h = h; state.out.auto = `${now.w}x${now.h}`;
  for (const [id, value] of [["#psOutW", w], ["#psOutH", h], ["#psExpW", w], ["#psExpH", h]]) $(id).value = value;
}
for (const pair of [{ w: "#psOutW", h: "#psOutH" }, { w: "#psExpW", h: "#psExpH" }]) for (const id of [pair.w, pair.h]) $(id).addEventListener("change", () => typedSize(pair));
function syncRatioFields() {
  const out = S.outputSize(state.W, state.H, state.doc);
  for (const [id, value] of [["#psOutW", out.w], ["#psOutH", out.h], ["#psExpW", out.w], ["#psExpH", out.h]]) $(id).value = value;
  state.out.w = out.w; state.out.h = out.h;
}

// Adjust
const adjustInputs = () => $$("[data-adj]");
adjustInputs().forEach((input) => {
  rememberFirst(input);
  input.addEventListener("input", () => { state.doc.adjust[input.dataset.adj] = Number(input.value); writeOut(input); render(); });
});
function writeOut(input) { const out = $(`[data-out-for="${input.dataset.adj}"]`); if (out) out.textContent = (OUT[input.dataset.adj] || String)(Number(input.value)); }
// Auto: stretch the tones so the darkest and lightest parts of the picture use the whole range.
$("#psAuto").addEventListener("click", () => {
  const side = Math.min(1, 200 / Math.max(state.W, state.H));
  const tiny = make("canvas", { width: Math.max(1, Math.round(state.W * side)), height: Math.max(1, Math.round(state.H * side)) });
  tiny.getContext("2d").drawImage(state.src, 0, 0, tiny.width, tiny.height);
  const data = tiny.getContext("2d").getImageData(0, 0, tiny.width, tiny.height).data;
  const counts = new Array(256).fill(0);
  for (let i = 0; i < data.length; i += 4) counts[Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])]++;
  const total = data.length / 4;
  let low = 0, high = 255, run = 0;
  for (let i = 0; i < 256; i++) { run += counts[i]; if (run >= total * 0.01) { low = i; break; } }
  run = 0;
  for (let i = 255; i >= 0; i--) { run += counts[i]; if (run >= total * 0.01) { high = i; break; } }
  remember();
  state.doc.curve = high - low > 20 ? [[low, 0], [high, 255]] : [[0, 0], [255, 255]];
  syncControls(); render();
});
$("#psAdjTabs").addEventListener("click", (event) => {
  const tab = event.target.closest("[data-adj-tab]");
  if (!tab) return;
  state.adjTab = tab.dataset.adjTab;
  $$("[data-adj-tab]").forEach((item) => item.setAttribute("aria-pressed", String(item === tab)));
  $$("[data-adj-pane]").forEach((pane) => { pane.hidden = pane.dataset.adjPane !== state.adjTab; });
  if (state.adjTab === "curves") drawCurve();
});
$("#psAdjReset").addEventListener("click", () => { remember(); state.doc.adjust = { ...S.DEFAULT_ADJUST }; state.doc.curve = [[0, 0], [255, 255]]; syncControls(); render(); });
// The tone curve: tap to add a point, drag to move, drag off the box to remove.
const curveCanvas = $("#psCurve");
function drawCurve() {
  const c = curveCanvas.getContext("2d"), n = curveCanvas.width;
  c.clearRect(0, 0, n, n);
  c.fillStyle = "#fffdf8"; c.fillRect(0, 0, n, n);
  c.strokeStyle = "#d6cdbb"; c.lineWidth = 1;
  for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo((n * i) / 4, 0); c.lineTo((n * i) / 4, n); c.moveTo(0, (n * i) / 4); c.lineTo(n, (n * i) / 4); c.stroke(); }
  const lut = S.curveLut(state.doc.curve);
  c.strokeStyle = "#171512"; c.lineWidth = 2.5; c.beginPath();
  for (let x = 0; x < 256; x++) { const px = (x / 255) * n, py = n - (lut[x] / 255) * n; if (x) c.lineTo(px, py); else c.moveTo(px, py); }
  c.stroke();
  for (const [x, y] of state.doc.curve) { c.beginPath(); c.arc((x / 255) * n, n - (y / 255) * n, 8, 0, Math.PI * 2); c.fillStyle = "#fff"; c.fill(); c.stroke(); }
}
const curvePoint = (event) => { const box = curveCanvas.getBoundingClientRect(); return [((event.clientX - box.left) / box.width) * 255, 255 - ((event.clientY - box.top) / box.height) * 255]; };
curveCanvas.style.touchAction = "none";
curveCanvas.addEventListener("pointerdown", (event) => {
  curveCanvas.setPointerCapture(event.pointerId);
  const [x, y] = curvePoint(event);
  const pts = state.doc.curve;
  let index = pts.findIndex(([px, py]) => Math.hypot(px - x, py - y) < 22);
  remember();
  if (index < 0) { pts.push([Math.round(x), Math.round(y)]); pts.sort((a, b) => a[0] - b[0]); index = pts.findIndex(([px]) => px === Math.round(x)); }
  state.dragPoint = index;
  drawCurve(); render();
});
curveCanvas.addEventListener("pointermove", (event) => {
  if (state.dragPoint === undefined || state.dragPoint < 0) return;
  const [x, y] = curvePoint(event);
  const pts = state.doc.curve, at = state.dragPoint;
  const lo = at > 0 ? pts[at - 1][0] + 2 : 0, hi = at < pts.length - 1 ? pts[at + 1][0] - 2 : 255;
  pts[at] = [Math.round(Math.min(hi, Math.max(lo, x))), Math.round(Math.min(255, Math.max(0, y)))];
  state.offBox = x < -12 || x > 267 || y < -12 || y > 267;
  drawCurve(); render();
});
function endCurve() {
  const at = state.dragPoint;
  if (at !== undefined && at >= 0 && state.offBox && state.doc.curve.length > 2) { state.doc.curve.splice(at, 1); drawCurve(); render(); }
  state.dragPoint = undefined; state.offBox = false;
}
curveCanvas.addEventListener("pointerup", endCurve);
curveCanvas.addEventListener("pointercancel", endCurve);

// Filters
function buildFilters() {
  const list = $("#psFilterList");
  list.replaceChildren(...S.FILTERS.map((filter) => {
    const button = make("button", { type: "button", className: "studio-filter" });
    button.dataset.filter = filter.id;
    button.append(make("canvas", { width: 72, height: 72 }), make("span", { textContent: T(`flt_${filter.id}`) }));
    button.addEventListener("click", () => { remember(); state.doc.filter = { id: filter.id, strength: Number($("#psStrength").value) }; syncControls(); render(); });
    return button;
  }));
}
function paintFilterThumbs() {
  const scale = Math.min(1, 96 / Math.max(state.W, state.H));
  const tiny = make("canvas", { width: Math.max(1, Math.round(state.W * scale)), height: Math.max(1, Math.round(state.H * scale)) });
  tiny.getContext("2d").drawImage(state.src, 0, 0, tiny.width, tiny.height);
  $$(".studio-filter").forEach((button) => {
    const c = button.querySelector("canvas").getContext("2d", { willReadFrequently: true });
    const side = Math.min(tiny.width, tiny.height);
    c.drawImage(tiny, (tiny.width - side) / 2, (tiny.height - side) / 2, side, side, 0, 0, 72, 72);
    const id = button.dataset.filter;
    if (id !== "none") { const data = c.getImageData(0, 0, 72, 72); S.applyAdjust(data.data, 72, 72, S.combine({}, { id, strength: 100 })); c.putImageData(data, 0, 0); }
  });
}
rememberFirst($("#psStrength"));
$("#psStrength").addEventListener("input", (event) => { state.doc.filter.strength = Number(event.target.value); $("#psStrengthOut").textContent = `${event.target.value}%`; render(); });

// Text
function colorDots(host, pick, current) {
  host.replaceChildren(...COLORS.map((color) => {
    const dot = make("button", { type: "button", className: "studio-dot" });
    dot.setAttribute("aria-label", color); dot.setAttribute("aria-pressed", String(color === current())); dot.style.setProperty("--dot", color);
    dot.addEventListener("click", () => { pick(color); host.querySelectorAll(".studio-dot").forEach((d) => d.setAttribute("aria-pressed", String(d === dot))); });
    return dot;
  }));
}
function syncText() {
  const item = selText();
  $("#psTextTools").hidden = !item;
  if (!item) return;
  $("#psTextInput").value = item.text; $("#psFont").value = item.font; $("#psFontValue").textContent = $("#psFont").selectedOptions[0]?.textContent || item.font; $("#psTextSizeOut").textContent = Math.round(item.size * 300);
  $$("#psAlign [data-align]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.align === item.align)));
  $$("#psTextColors .studio-dot").forEach((d) => d.setAttribute("aria-pressed", String(d.getAttribute("aria-label") === item.color)));
}
$("#psAddText").addEventListener("click", () => {
  remember();
  const middle = toSource({ x: overlay.width / 2, y: overlay.height / 2 });
  addLayer({ type: "text", nameKey: "lyText", text: T("psSample"), font: "Noto Sans", size: 0.08, color: state.textColor, align: "center", bold: true, x: middle.x, y: middle.y });
  syncText(); syncLayers(); render();
  $("#psTextInput").focus();
});
function editText(change) { const item = selText(); if (!item) return; change(item); render(); }
rememberFirst($("#psTextInput"));
$("#psTextInput").addEventListener("input", (event) => editText((item) => { item.text = event.target.value || " "; }));
$("#psFont").addEventListener("change", async (event) => { remember(); const font = event.target.value; try { await document.fonts.load(`16px "${font}"`, selText()?.text || "A"); } catch { /* the page's own fallback font is used */ } editText((item) => { item.font = font; }); });
// Size is shown as a number you step up and down (as in the mockup); 24 is the usual size for a name on a photo.
function stepText(by) { const item = selText(); if (!item) return; remember(); item.size = Math.min(0.3, Math.max(0.02, Math.round(item.size * 300 + by) / 300)); $("#psTextSizeOut").textContent = Math.round(item.size * 300); render(); }
$("#psTextSmaller").addEventListener("click", () => stepText(-2));
$("#psTextBigger").addEventListener("click", () => stepText(2));
$("#psFontRow").addEventListener("click", () => openList(T("psFont"), [...$("#psFont").options].map((o) => [o.textContent, o.value, ""]), $("#psFont").value, async (font) => { $("#psFont").value = font; $("#psFont").dispatchEvent(new Event("change")); }));
$("#psAlign").addEventListener("click", (event) => { const b = event.target.closest("[data-align]"); if (!b) return; remember(); editText((item) => { item.align = b.dataset.align; }); syncText(); });
$("#psTextDelete").addEventListener("click", () => deleteLayer());

// Draw
$("#psBrushSize").addEventListener("input", (event) => { $("#psBrushSizeOut").textContent = event.target.value; });
$("#psOpacity").addEventListener("input", (event) => { $("#psOpacityOut").textContent = `${event.target.value}%`; });
$("#psCutSize").addEventListener("input", (event) => { $("#psCutSizeOut").textContent = event.target.value; });
$("#psBrushKind").addEventListener("click", (event) => { const b = event.target.closest("[data-brush]"); if (!b) return; state.brush = b.dataset.brush; $$("#psBrushKind [data-brush]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); });
$("#psClearDraw").addEventListener("click", () => { const layer = selLayer(); if (layer.type !== "paint" || !layer.strokes.length) return; remember(); layer.strokes = []; render(); });

/* ---------- Cut out: find the person, then choose what is behind them ---------- */
const cutStatus = (text) => { const note = $("#psCutStatus"); note.dataset.t = ""; note.textContent = text; };
$("#psFind").addEventListener("click", async () => {
  if (state.busy || !state.src) return;
  state.busy = true; $("#psFind").disabled = true;
  try {
    cutStatus(T("psLoadingModel", { percent: 0 }));
    const matte = await window.SetBGetMatting.cutOut(state.src, (percent) => cutStatus(T("psLoadingModel", { percent })), () => cutStatus(T("psFinding")));
    state.pending = { matte, invert: false, feather: Number($("#psFeather").value) };
    $("#psCutOut").disabled = false;
    cutStatus(T("psSelectedDone"));
    startAnts(); overlayDraw();
  } catch (error) {
    console.error("Photo studio could not cut the person out:", error);
    cutStatus(T("psCutFail"));
  } finally { state.busy = false; $("#psFind").disabled = false; }
});
$("#psCutOut").addEventListener("click", () => {
  const sel = state.pending;
  if (!sel) return;
  remember();
  const layer = addLayer({ type: "cutout", nameKey: "lyPerson", matte: `M${state.doc.n}`, strokes: [], feather: sel.feather, invert: sel.invert });
  state.mattes[layer.matte] = sel.matte;
  state.pending = null;
  $("#psCutOut").disabled = true;
  cutStatus(T("psCutDone"));
  syncControls(); render();
});
$("#psInvert").addEventListener("click", () => {
  if (state.pending) { state.pending.invert = !state.pending.invert; overlayDraw(); return; }
  const layer = cutLayer();
  if (layer) { remember(); layer.invert = !layer.invert; render(); }
});
rememberFirst($("#psFeather"));
$("#psFeather").addEventListener("input", (event) => {
  const value = Number(event.target.value);
  $("#psFeatherOut").textContent = `${value} px`;
  if (state.pending) { state.pending.feather = value; return; }
  const layer = cutLayer();
  if (layer) { layer.feather = value; render(); }
});
$("#psLook").addEventListener("click", (event) => { const b = event.target.closest("[data-look]"); if (!b) return; remember(); layers()[0].look = b.dataset.look; layers()[0].visible = true; syncControls(); render(); });
$("#psLookColor").addEventListener("change", (event) => { remember(); layers()[0].look = event.target.value; layers()[0].visible = true; syncControls(); render(); });
$("#psCutBrush").addEventListener("click", (event) => { const b = event.target.closest("[data-cut]"); if (!b) return; state.cutBrush = b.dataset.cut; $$("#psCutBrush [data-cut]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); });
function syncCut() {
  const own = cutLayer();
  if (own && !state.pending) { $("#psFeather").value = own.feather ?? 0; $("#psFeatherOut").textContent = `${own.feather ?? 0} px`; }
  const has = layers().some((layer) => layer.type === "cutout");
  $("#psCutTools").hidden = !has;
  const look = layers()[0].look;
  $$("#psLook [data-look]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.look === look)));
  if (/^#/.test(look)) $("#psLookColor").value = look;
}

/* ---------- Layers ---------- */
const ICON = { photo: "M3 17l5-4 4 3 3-2 6 4M3 4h18v16H3z", cutout: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM5 21c0-4 3-7 7-7s7 3 7 7", text: "M5 6V4h14v2M12 4v16M9 20h6", paint: "M4 20l1-4L16 5l3 3L8 19z" };
const INK = { photo: "purple", cutout: "green", text: "blue", paint: "amber" };
const GRIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"></path></svg>';
function syncLayers() {
  const list = $("#psLayerList");
  const rows = [...layers()].reverse().map((layer) => {
    const row = make("div", { className: "studio-layer" });
    row.dataset.id = layer.id;
    row.setAttribute("role", "listitem");
    row.setAttribute("aria-current", String(layer.id === state.sel));
    const eye = make("button", { type: "button", className: "studio-eye" });
    eye.setAttribute("aria-pressed", String(layer.visible));
    eye.setAttribute("aria-label", T(layer.visible ? "psHide" : "psShow", { name: layerName(layer) }));
    eye.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
    eye.addEventListener("click", () => { remember(); layer.visible = !layer.visible; syncLayers(); render(); });
    const thumb = make("span", { className: `studio-thumb ps-${INK[layer.type]}` });
    thumb.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[layer.type]}"></path></svg>`;
    const pick = make("button", { type: "button", className: "studio-pick" });
    pick.append(thumb, make("span", { className: "studio-name" }, [make("b", { textContent: layerName(layer) }), make("small", { textContent: `${Math.round(layer.opacity * 100)}%` })]));
    pick.addEventListener("click", () => { state.sel = layer.id; syncLayers(); syncText(); render(); });
    row.append(eye, pick);
    // Every row has the handle; the picture's is dimmed, because it always stays at the bottom.
    const grip = make("span", { className: `studio-grip${layer.type === "photo" ? " is-still" : ""}` });
    grip.setAttribute("aria-label", T("psDrag"));
    grip.innerHTML = GRIP;
    if (layer.type !== "photo") grip.addEventListener("pointerdown", (event) => dragLayer(event, layer, row));
    row.append(grip);
    return row;
  });
  list.replaceChildren(...rows);
  const layer = selLayer();
  $("#psLayerOpacity").value = Math.round(layer.opacity * 100);
  $("#psLayerOpacityOut").textContent = `${Math.round(layer.opacity * 100)}%`;
  $("#psBlendValue").textContent = T(`bm_${layer.blend}`);
  const isPhoto = layer.type === "photo";
  $("#psLayerCopy").disabled = isPhoto;
  // Merge puts this drawing into the drawing just below it.
  const below = layers()[S.layerIndex(layers(), layer.id) - 1];
  $("#psLayerMerge").disabled = !(layer.type === "paint" && below && below.type === "paint");
  $("#psLayerDelete").disabled = isPhoto;
}
// Drag a layer by its handle to a new place in the list (the top of the list is the top layer).
function dragLayer(event, layer, row) {
  event.preventDefault();
  const handle = event.currentTarget;
  handle.setPointerCapture(event.pointerId);
  const rows = () => [...$$("#psLayerList .studio-layer")];
  row.classList.add("is-dragging");
  const startIndex = S.layerIndex(layers(), layer.id);
  let target = startIndex;
  const move = (e) => {
    const list = rows();
    const above = list.filter((item) => item !== row).findIndex((item) => e.clientY < item.getBoundingClientRect().top + item.getBoundingClientRect().height / 2);
    const place = above < 0 ? list.length - 1 : above;           // position among the others, from the top
    target = Math.max(1, layers().length - 1 - place);
    row.style.transform = `translateY(${e.clientY - event.clientY}px)`;
  };
  const end = () => {
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", end);
    handle.removeEventListener("pointercancel", end);
    row.classList.remove("is-dragging"); row.style.transform = "";
    if (target !== startIndex) { remember(); let list = layers(); for (let i = startIndex; i !== target; i += Math.sign(target - startIndex)) list = S.layerMove(list, i, Math.sign(target - startIndex)); state.doc.layers = list; }
    syncLayers(); render();
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
}
rememberFirst($("#psLayerOpacity"));
$("#psLayerOpacity").addEventListener("input", (event) => { selLayer().opacity = Number(event.target.value) / 100; $("#psLayerOpacityOut").textContent = `${event.target.value}%`; const small = $(".studio-layer[aria-current='true'] small"); if (small) small.textContent = `${event.target.value}%`; render(); });
$("#psBlendRow").addEventListener("click", () => openList(T("psBlend"), S.BLENDS.map(([key]) => [T(`bm_${key}`), key, ""]), selLayer().blend, (key) => { remember(); selLayer().blend = key; syncLayers(); render(); }));
$("#psLayerMerge").addEventListener("click", () => {
  const index = S.layerIndex(layers(), state.sel), layer = layers()[index], below = layers()[index - 1];
  if (!(layer && layer.type === "paint" && below && below.type === "paint")) return;
  remember();
  below.strokes = [...below.strokes, ...layer.strokes];
  state.doc.layers = S.layerRemove(layers(), index);
  state.sel = below.id;
  syncLayers(); render();
});
$("#psLayerAdd").addEventListener("click", () => { remember(); addLayer({ type: "paint", nameKey: "lyDraw", strokes: [] }); syncLayers(); render(); });
$("#psLayerCopy").addEventListener("click", () => {
  const index = S.layerIndex(layers(), state.sel);
  if (index < 1) return;
  remember();
  const id = S.nextLayerId(state.doc);
  state.doc.layers = S.layerDuplicate(layers(), index, id);
  const copy = layers().find((layer) => layer.id === id);
  copy.num = layers().filter((layer) => layer.nameKey === copy.nameKey).length;
  state.sel = id; syncLayers(); syncText(); render();
});
function deleteLayer() {
  const index = S.layerIndex(layers(), state.sel);
  if (index < 1) return;
  remember();
  state.doc.layers = S.layerRemove(layers(), index);
  state.sel = layers()[Math.min(index, layers().length - 1)].id;
  syncLayers(); syncText(); syncCut(); render();
}
$("#psLayerDelete").addEventListener("click", deleteLayer);

/* ---------- The controls follow the edits ---------- */
function syncControls() {
  adjustInputs().forEach((input) => { input.value = state.doc.adjust[input.dataset.adj] ?? 0; });
  $("#psStraighten").value = state.doc.straighten;
  $("#psStrength").value = state.doc.filter.strength;
  $$(".studio-filter").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.filter === state.doc.filter.id)));
  adjustInputs().forEach(writeOut);
  $("#psStraightenOut").textContent = `${state.doc.straighten}°`; $("#psStrengthOut").textContent = `${state.doc.filter.strength}%`;
  syncShapes(); syncRatioFields(); syncText(); syncLayers(); syncCut(); drawCurve();
}

/* ---------- Open and save ---------- */
function syncExport() {
  const out = S.outputSize(state.W, state.H, state.doc);
  if (!state.out.w || state.out.auto !== `${out.w}x${out.h}`) { for (const [id, value] of [["#psOutW", out.w], ["#psOutH", out.h], ["#psExpW", out.w], ["#psExpH", out.h]]) $(id).value = value; state.out.w = out.w; state.out.h = out.h; state.out.auto = `${out.w}x${out.h}`; }
}
// Changing one side changes the other while you type, so the shape of the picture is kept; typing both changes the shape (see typedSize).
for (const [wid, hid] of [["#psOutW", "#psOutH"], ["#psExpW", "#psExpH"]]) {
  $(wid).addEventListener("input", () => { const out = S.outputSize(state.W, state.H, state.doc); const w = Number($(wid).value); if (w > 0) $(hid).value = state.out.h = Math.max(1, Math.round((w * out.h) / out.w)); state.out.w = w; });
  $(hid).addEventListener("input", () => { const out = S.outputSize(state.W, state.H, state.doc); const h = Number($(hid).value); if (h > 0) $(wid).value = state.out.w = Math.max(1, Math.round((h * out.w) / out.h)); state.out.h = h; });
}
$("#psFormat").addEventListener("click", (event) => { const b = event.target.closest("[data-type]"); if (!b) return; state.type = b.dataset.type; $$("#psFormat [data-type]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); resetResult(); });

dropTarget($("#psFile").closest("label"), $("#psFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    const scale = Math.min(1, MAX_SOURCE / Math.max(image.naturalWidth, image.naturalHeight));
    const src = make("canvas", { width: Math.max(1, Math.round(image.naturalWidth * scale)), height: Math.max(1, Math.round(image.naturalHeight * scale)) });
    const c = src.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(image, 0, 0, src.width, src.height);
    URL.revokeObjectURL(url);
    Object.assign(state, { file, src, W: src.width, H: src.height, doc: fresh(), past: [], future: [], sel: "L1", mattes: {}, pending: null, cache: null, out: { w: 0, h: 0 }, type: file.type === "image/png" ? "image/png" : "image/jpeg" });
    $$("#psFormat [data-type]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === state.type)));
    $("#psEmpty").hidden = true;
    const info = $("#psInfo");
    info.textContent = `${file.name} · ${image.naturalWidth} × ${image.naturalHeight} px · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    $("#psStudio").hidden = false;
    document.documentElement.classList.add("ps-editing");
    if (window.SetBGetApp) { const run = $("#psRun"); run.dataset.t = "psSaveApp"; run.textContent = T("psSaveApp"); }
    buildFilters(); paintFilterThumbs(); colorDots($("#psTextColors"), (color) => { state.textColor = color; editText((item) => { item.color = color; }); }, () => state.textColor);
    colorDots($("#psBrushColors"), (color) => { state.brushColor = color; }, () => state.brushColor);
    syncControls(); buttons(); resetResult();
    setTool("crop");
    status(scale < 1 ? T("psScaled", { max: MAX_SOURCE }) : "");
  } catch (error) {
    console.error("Photo studio could not open the picture:", error);
    status(T("chooseImageHint"));
  }
});
const toBlobAs = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
async function exportPicture() {
  if (!state.src || state.busy) return null;
  state.busy = true; $("#psRun").disabled = true; status(T("psWorking"));
  try {
    await new Promise((resolve) => setTimeout(resolve, 30));
    const comp = compose(1);
    const out = S.outputSize(state.W, state.H, state.doc);
    const w = Math.max(16, Math.min(8000, Number($("#psExpW").value) || out.w)), h = Math.max(16, Math.min(8000, Number($("#psExpH").value) || out.h));
    const keep = Number($("#psKeep").value);
    // A size limit needs a format that can be squeezed: a PNG becomes a JPG.
    if (keep > 0 && state.type === "image/png") { state.type = "image/jpeg"; $$("#psFormat [data-type]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === state.type))); }
    const canvas = make("canvas", { width: w, height: h });
    const c = canvas.getContext("2d");
    c.imageSmoothingQuality = "high";
    if (state.type !== "image/png") { c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h); }
    S.drawTransformed(c, comp, comp.width, comp.height, state.doc, w, h);
    let blob, title = "";
    if (keep > 0) {
      const result = await fitJpeg(canvas, { max: keep, type: state.type });
      blob = result.blob; title = T(result.fits ? "psFitTitle" : "psTooBigTitle", { size: kb(blob.size), kb: keep });
    } else { blob = await toBlobAs(canvas, state.type, 0.92); title = T("psSizeTitle", { size: kb(blob.size) }); }
    const ext = state.type === "image/png" ? "png" : state.type === "image/webp" ? "webp" : "jpg";
    const link = $("#psDownload");
    link.href = setUrl("photoStudio", blob);
    link.download = `${stem(state.file.name)}-edited.${ext}`;
    link.hidden = false;
    showImagePreview(link, link.href);
    status(title, `${w} × ${h} px · ${ext.toUpperCase()}`);
    return link;
  } catch (error) {
    console.error("Photo studio could not save:", error);
    status(T("imageFailed"));
    return null;
  } finally { state.busy = false; $("#psRun").disabled = false; }
}
// In the app, Save and Share hand the finished file to the phone (Downloads, or the share sheet); on the website the Download link appears.
$("#psRun").addEventListener("click", async () => { const link = await exportPicture(); if (link && window.SetBGetApp?.keep) window.SetBGetApp.keep(link, false); });
$("#psShare").addEventListener("click", async () => {
  const link = await exportPicture();
  if (!link) return;
  if (window.SetBGetApp?.keep) { window.SetBGetApp.keep(link, true); return; }
  const blob = window.SetBGetToolKit.resultBlob("photoStudio");
  const file = new File([blob], link.download, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { /* cancelled */ } }
});
// The editor's own top bar.
$("#psClose").addEventListener("click", () => { if (history.length > 1) history.back(); else location.href = window.SetBGetToolList.url(""); });
$("#psExportTop").addEventListener("click", () => setTool("export"));
offerSave($("#psDownload"), "photoStudio", () => "photo");
addEventListener("resize", () => { if (state.src) render(); });
document.addEventListener("setbget:localechange", () => { $$(".studio-filter").forEach((button) => { button.querySelector("span").textContent = T(`flt_${button.dataset.filter}`); }); if (state.src) syncLayers(); });
window.SetBGetStudioState = state;   // read by the browser tests
})();
