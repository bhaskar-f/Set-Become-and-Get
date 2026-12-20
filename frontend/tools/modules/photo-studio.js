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
const COLORS = ["#111111", "#ffffff", "#d62828", "#1d4ed8", "#15803d", "#facc15", "#7c3aed", "#f97316"];
const view = $("#psView"), overlay = $("#psOverlay");
const ctx = view.getContext("2d"), octx = overlay.getContext("2d");

const photoLayer = () => ({ id: "L1", type: "photo", nameKey: "lyPhoto", visible: true, opacity: 1, blend: "normal", look: "photo" });
const fresh = () => ({ rotate: 0, flipH: false, flipV: false, straighten: 0, crop: null, adjust: { ...S.DEFAULT_ADJUST }, curve: [[0, 0], [255, 255]], filter: { id: "none", strength: 100 }, layers: [photoLayer()], n: 1 });
const state = { file: null, src: null, W: 0, H: 0, doc: fresh(), tool: "crop", past: [], future: [], textColor: COLORS[0], brushColor: COLORS[0], brush: "paint", cutBrush: "erase", sel: "L1", mattes: {}, drag: null, stroke: null, ratio: 0, cache: null, adjTab: "light", out: { w: 0, h: 0 }, type: "image/jpeg", busy: false };
const status = (text) => { $("#psStatus").textContent = text; };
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
// The soft mask of a cut-out layer: the model's result, then the person's own touch-ups (bring back / remove).
function maskFor(layer, w, h, scale) {
  const mask = make("canvas", { width: w, height: h });
  const c = mask.getContext("2d");
  const matte = state.mattes[layer.matte];
  if (matte) { c.imageSmoothingQuality = "high"; c.drawImage(matte, 0, 0, w, h); }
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
  const room = Math.max(240, Math.min(900, $("#psStage").clientWidth - 8));
  const tall = Math.max(200, Math.min(520, Math.round(innerHeight * 0.34)));  // leaves room for the controls below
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
  $("#psSize").textContent = `${out.w} × ${out.h} px`;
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
  state.doc.crop = { x, y, w, h };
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
$("#psRotL").addEventListener("click", () => turn(() => { state.doc.rotate = (state.doc.rotate + 3) % 4; }));
$("#psRotR").addEventListener("click", () => turn(() => { state.doc.rotate = (state.doc.rotate + 1) % 4; }));
$("#psFlipH").addEventListener("click", () => turn(() => { state.doc.flipH = !state.doc.flipH; }));
$("#psFlipV").addEventListener("click", () => turn(() => { state.doc.flipV = !state.doc.flipV; }));
$("#psCropReset").addEventListener("click", () => { remember(); Object.assign(state.doc, { rotate: 0, flipH: false, flipV: false, straighten: 0, crop: null }); state.ratio = 0; syncControls(); render(); });
rememberFirst($("#psStraighten"));
$("#psStraighten").addEventListener("input", (event) => { state.doc.straighten = Number(event.target.value); render(); });
function setRatio(ratio) { remember(); state.ratio = ratio; state.doc.crop = ratio ? S.cropForRatio(state.W, state.H, state.doc, ratio) : null; syncRatioFields(); render(); }
$$("#psShapes [data-ratio]").forEach((button) => button.addEventListener("click", () => { setRatio(Number(button.dataset.ratio)); syncShapes(button); }));
function syncShapes(active) { $$("#psShapes [data-ratio]").forEach((button) => button.setAttribute("aria-pressed", String(active ? button === active : Number(button.dataset.ratio) === state.ratio))); }
// A shape typed as two numbers (3 and 4, or 35 and 45).
const typedRatio = () => { const w = Number($("#psRatioW").value), h = Number($("#psRatioH").value); return w > 0 && h > 0 ? w / h : 0; };
for (const id of ["#psRatioW", "#psRatioH"]) $(id).addEventListener("change", () => { const ratio = typedRatio(); if (ratio) { setRatio(ratio); syncShapes(null); } });
function syncRatioFields() {
  const out = S.outputSize(state.W, state.H, state.doc);
  $("#psOutW").value = state.out.w = out.w; $("#psOutH").value = state.out.h = out.h;
}

// Adjust
const adjustInputs = () => $$("[data-adj]");
adjustInputs().forEach((input) => {
  rememberFirst(input);
  input.addEventListener("input", () => { state.doc.adjust[input.dataset.adj] = Number(input.value); render(); });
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
$("#psStrength").addEventListener("input", (event) => { state.doc.filter.strength = Number(event.target.value); render(); });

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
  $("#psTextInput").value = item.text; $("#psFont").value = item.font; $("#psTextSize").value = Math.round(item.size * 100);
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
rememberFirst($("#psTextSize"));
$("#psTextSize").addEventListener("input", (event) => editText((item) => { item.size = Number(event.target.value) / 100; }));
$("#psAlign").addEventListener("click", (event) => { const b = event.target.closest("[data-align]"); if (!b) return; remember(); editText((item) => { item.align = b.dataset.align; }); syncText(); });
$("#psTextDelete").addEventListener("click", () => deleteLayer());

// Draw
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
    remember();
    const layer = addLayer({ type: "cutout", nameKey: "lyPerson", matte: `M${state.doc.n}`, strokes: [] });
    state.mattes[layer.matte] = matte;
    cutStatus(T("psCutDone"));
    syncControls(); render();
  } catch (error) {
    console.error("Photo studio could not cut the person out:", error);
    cutStatus(T("psCutFail"));
  } finally { state.busy = false; $("#psFind").disabled = false; }
});
$("#psLook").addEventListener("click", (event) => { const b = event.target.closest("[data-look]"); if (!b) return; remember(); layers()[0].look = b.dataset.look; layers()[0].visible = true; syncControls(); render(); });
$("#psLookColor").addEventListener("change", (event) => { remember(); layers()[0].look = event.target.value; layers()[0].visible = true; syncControls(); render(); });
$("#psCutBrush").addEventListener("click", (event) => { const b = event.target.closest("[data-cut]"); if (!b) return; state.cutBrush = b.dataset.cut; $$("#psCutBrush [data-cut]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); });
function syncCut() {
  const has = layers().some((layer) => layer.type === "cutout");
  $("#psCutTools").hidden = !has;
  const look = layers()[0].look;
  $$("#psLook [data-look]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.look === look)));
  if (/^#/.test(look)) $("#psLookColor").value = look;
}

/* ---------- Layers ---------- */
const ICON = { photo: "M3 17l5-4 4 3 3-2 6 4M3 4h18v16H3z", cutout: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM5 21c0-4 3-7 7-7s7 3 7 7", text: "M5 6V4h14v2M12 4v16M9 20h6", paint: "M4 20l1-4L16 5l3 3L8 19z" };
function syncLayers() {
  const list = $("#psLayerList");
  const rows = [...layers()].reverse().map((layer) => {
    const row = make("div", { className: "studio-layer" });
    row.setAttribute("role", "listitem");
    row.setAttribute("aria-current", String(layer.id === state.sel));
    const eye = make("button", { type: "button", className: "studio-eye" });
    eye.setAttribute("aria-pressed", String(layer.visible));
    eye.setAttribute("aria-label", T(layer.visible ? "psHide" : "psShow", { name: layerName(layer) }));
    eye.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
    eye.addEventListener("click", () => { remember(); layer.visible = !layer.visible; syncLayers(); render(); });
    const pick = make("button", { type: "button", className: "studio-pick" });
    pick.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[layer.type]}"></path></svg>`;
    pick.append(make("span", { textContent: layerName(layer) }), make("small", { textContent: `${Math.round(layer.opacity * 100)}%` }));
    pick.addEventListener("click", () => { state.sel = layer.id; syncLayers(); syncText(); render(); });
    row.append(eye, pick);
    return row;
  });
  list.replaceChildren(...rows);
  const layer = selLayer(), index = S.layerIndex(layers(), layer.id);
  $("#psLayerOpacity").value = Math.round(layer.opacity * 100);
  $$("#psBlend [data-blend]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.blend === layer.blend)));
  const isPhoto = layer.type === "photo";
  $("#psLayerUp").disabled = isPhoto || index >= layers().length - 1;
  $("#psLayerDown").disabled = isPhoto || index <= 1;
  $("#psLayerCopy").disabled = isPhoto;
  $("#psLayerDelete").disabled = isPhoto;
}
rememberFirst($("#psLayerOpacity"));
$("#psLayerOpacity").addEventListener("input", (event) => { selLayer().opacity = Number(event.target.value) / 100; const small = $(".studio-layer[aria-current='true'] small"); if (small) small.textContent = `${Math.round(selLayer().opacity * 100)}%`; render(); });
$("#psBlend").addEventListener("click", (event) => { const b = event.target.closest("[data-blend]"); if (!b) return; remember(); selLayer().blend = b.dataset.blend; syncLayers(); render(); });
function moveSelected(delta) { remember(); state.doc.layers = S.layerMove(layers(), S.layerIndex(layers(), state.sel), delta); syncLayers(); render(); }
$("#psLayerUp").addEventListener("click", () => moveSelected(1));
$("#psLayerDown").addEventListener("click", () => moveSelected(-1));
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
  syncShapes(); syncRatioFields(); syncText(); syncLayers(); syncCut(); drawCurve();
}

/* ---------- Open and save ---------- */
function syncExport() {
  const out = S.outputSize(state.W, state.H, state.doc);
  if (!state.out.w || state.out.auto !== `${out.w}x${out.h}`) { $("#psOutW").value = state.out.w = out.w; $("#psOutH").value = state.out.h = out.h; state.out.auto = `${out.w}x${out.h}`; }
}
// Changing one side changes the other, so the shape of the picture is kept.
$("#psOutW").addEventListener("input", () => { const out = S.outputSize(state.W, state.H, state.doc); const w = Number($("#psOutW").value); if (w > 0) $("#psOutH").value = state.out.h = Math.max(1, Math.round((w * out.h) / out.w)); state.out.w = w; });
$("#psOutH").addEventListener("input", () => { const out = S.outputSize(state.W, state.H, state.doc); const h = Number($("#psOutH").value); if (h > 0) $("#psOutW").value = state.out.w = Math.max(1, Math.round((h * out.w) / out.h)); state.out.h = h; });
$("#psFormat").addEventListener("click", (event) => { const b = event.target.closest("[data-type]"); if (!b) return; state.type = b.dataset.type; $$("#psFormat [data-type]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); resetResult(); });

dropTarget($("#psFile").closest("label"), $("#psFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    const scale = Math.min(1, MAX_SOURCE / Math.max(image.naturalWidth, image.naturalHeight));
    const src = make("canvas", { width: Math.max(1, Math.round(image.naturalWidth * scale)), height: Math.max(1, Math.round(image.naturalHeight * scale)) });
    const c = src.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(image, 0, 0, src.width, src.height);
    URL.revokeObjectURL(url);
    Object.assign(state, { file, src, W: src.width, H: src.height, doc: fresh(), past: [], future: [], sel: "L1", mattes: {}, cache: null, ratio: 0, out: { w: 0, h: 0 }, type: file.type === "image/png" ? "image/png" : "image/jpeg" });
    $$("#psFormat [data-type]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === state.type)));
    $("#psEmpty").hidden = true;
    const info = $("#psInfo");
    info.textContent = `${file.name} · ${image.naturalWidth} × ${image.naturalHeight} px · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    $("#psStudio").hidden = false;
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
$("#psRun").addEventListener("click", async () => {
  if (!state.src || state.busy) return;
  state.busy = true; $("#psRun").disabled = true; status(T("psWorking"));
  try {
    await new Promise((resolve) => setTimeout(resolve, 30));
    const comp = compose(1);
    const out = S.outputSize(state.W, state.H, state.doc);
    const w = Math.max(16, Math.min(8000, Number($("#psOutW").value) || out.w)), h = Math.max(16, Math.min(8000, Number($("#psOutH").value) || out.h));
    const keep = Number($("#psKeep").value);
    // A size limit needs a format that can be squeezed: a PNG becomes a JPG.
    if (keep > 0 && state.type === "image/png") { state.type = "image/jpeg"; $$("#psFormat [data-type]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === state.type))); }
    const canvas = make("canvas", { width: w, height: h });
    const c = canvas.getContext("2d");
    c.imageSmoothingQuality = "high";
    if (state.type !== "image/png") { c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h); }
    S.drawTransformed(c, comp, comp.width, comp.height, state.doc, w, h);
    let blob, note = "";
    if (keep > 0) {
      const result = await fitJpeg(canvas, { max: keep, type: state.type });
      blob = result.blob; note = result.fits ? T("psFits", { kb: keep }) : T("psTooBig", { kb: keep });
    } else blob = await toBlobAs(canvas, state.type, 0.92);
    const ext = state.type === "image/png" ? "png" : state.type === "image/webp" ? "webp" : "jpg";
    const link = $("#psDownload");
    link.href = setUrl("photoStudio", blob);
    link.download = `${stem(state.file.name)}-edited.${ext}`;
    link.hidden = false;
    showImagePreview(link, link.href);
    status(`${T("editorDone", { w, h, size: kb(blob.size) })} ${note}`.trim());
  } catch (error) {
    console.error("Photo studio could not save:", error);
    status(T("imageFailed"));
  } finally { state.busy = false; $("#psRun").disabled = false; }
});
offerSave($("#psDownload"), "photoStudio", () => "photo");
addEventListener("resize", () => { if (state.src) render(); });
document.addEventListener("setbget:localechange", () => { $$(".studio-filter").forEach((button) => { button.querySelector("span").textContent = T(`flt_${button.dataset.filter}`); }); if (state.src) syncLayers(); });
window.SetBGetStudioState = state;   // read by the browser tests
})();
