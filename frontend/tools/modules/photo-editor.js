// Photo editor: brightness, contrast and colour; text; drawing; blurring or covering parts. Runs in this browser.
(() => {
const { T, $, $$, kb, make, toBlob, setUrl, loadImage, clearPreview, showImagePreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { stem } = window.SetBGetImages;

// Large pictures are made smaller to edit, so undo can keep a few copies without filling a phone's memory.
const MAX_SIDE = 2800;
const UNDO_DEPTH = 6;
const view = $("#peCanvas");
const overlay = $("#peOverlay");
const context = view.getContext("2d", { willReadFrequently: true });
const state = { file: null, mode: "adjust", color: "#111111", size: 2, hide: "blur", type: "image/jpeg", undo: [], redo: [], base: null, stroke: null, drag: null };
const status = (text) => { $("#peStatus").textContent = text; };
const snapshot = () => context.getImageData(0, 0, view.width, view.height);

function resetResult() {
  const link = $("#peDownload");
  link.hidden = true;
  clearPreview(link);
  status("");
}
function syncButtons() {
  $("#peUndo").disabled = !state.undo.length;
  $("#peRedo").disabled = !state.redo.length;
}
// Remember the picture before a change, so Undo can bring it back.
function remember() {
  state.undo.push(snapshot());
  if (state.undo.length > UNDO_DEPTH) state.undo.shift();
  state.redo = [];
  syncButtons();
  resetResult();
}
function restore(from, to) {
  if (!from.length) return;
  to.push(snapshot());
  context.putImageData(from.pop(), 0, 0);
  state.base = snapshot();
  syncButtons();
  resetResult();
}
$("#peUndo").addEventListener("click", () => restore(state.undo, state.redo));
$("#peRedo").addEventListener("click", () => restore(state.redo, state.undo));

/* ---------- Adjust ---------- */
function adjusted(source, brightness, contrast, saturation) {
  const out = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height);
  const data = out.data;
  const factor = (259 * (contrast * 2.55 + 255)) / (255 * (259 - contrast * 2.55));
  const add = brightness * 2.55;
  const mix = 1 + saturation / 100;
  for (let index = 0; index < data.length; index += 4) {
    let r = data[index], g = data[index + 1], b = data[index + 2];
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    r = gray + (r - gray) * mix; g = gray + (g - gray) * mix; b = gray + (b - gray) * mix;
    data[index] = factor * (r + add - 128) + 128;
    data[index + 1] = factor * (g + add - 128) + 128;
    data[index + 2] = factor * (b + add - 128) + 128;
  }
  return out;
}
const sliders = ["#peBright", "#peContrast", "#peSat"];
const values = () => sliders.map((id) => Number($(id).value));
const untouched = () => values().every((value) => value === 0);
function preview() {
  if (!state.base) return;
  context.putImageData(untouched() ? state.base : adjusted(state.base, ...values()), 0, 0);
}
function resetSliders() { sliders.forEach((id) => { $(id).value = "0"; }); }
sliders.forEach((id) => $(id).addEventListener("input", preview));
$("#peApply").addEventListener("click", () => {
  if (!state.base || untouched()) return;
  const result = context.getImageData(0, 0, view.width, view.height);
  context.putImageData(state.base, 0, 0);
  remember();
  context.putImageData(result, 0, 0);
  state.base = snapshot();
  resetSliders();
});

/* ---------- Modes ---------- */
const hints = { adjust: "peAdjustHint", text: "peTextHint", draw: "peDrawHint", hide: "peHideHint" };
function setMode(mode) {
  // Leaving Adjust without applying drops the preview.
  if (state.mode === "adjust" && mode !== "adjust" && state.base) { context.putImageData(state.base, 0, 0); resetSliders(); }
  state.mode = mode;
  $$("[data-pe-mode]").forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.peMode === mode)));
  $("#peAdjustBox").hidden = mode !== "adjust";
  $("#peTextBox").hidden = mode !== "text";
  $("#peInkBox").hidden = mode !== "text" && mode !== "draw";
  $("#peHideBox").hidden = mode !== "hide";
  const hint = $("#peHint");
  hint.dataset.t = hints[mode];
  hint.textContent = T(hints[mode]);
  overlay.style.cursor = mode === "adjust" ? "default" : "crosshair";
  overlay.style.pointerEvents = mode === "adjust" ? "none" : "auto";
}
$$("[data-pe-mode]").forEach((chip) => chip.addEventListener("click", () => setMode(chip.dataset.peMode)));
$$("[data-pe-color]").forEach((chip) => chip.addEventListener("click", () => {
  state.color = chip.dataset.peColor;
  $$("[data-pe-color]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
}));
$$("[data-pe-size]").forEach((chip) => chip.addEventListener("click", () => {
  state.size = Number(chip.dataset.peSize);
  $$("[data-pe-size]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
}));
$$("[data-pe-hide]").forEach((chip) => chip.addEventListener("click", () => {
  state.hide = chip.dataset.peHide;
  $$("[data-pe-hide]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
}));
$$("[data-pe-type]").forEach((chip) => chip.addEventListener("click", () => {
  state.type = chip.dataset.peType;
  $$("[data-pe-type]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  resetResult();
}));

/* ---------- Pointer: draw, place text, choose a part to hide ---------- */
const point = (event) => {
  const box = view.getBoundingClientRect();
  return { x: ((event.clientX - box.left) * view.width) / box.width, y: ((event.clientY - box.top) * view.height) / box.height };
};
const inkWidth = () => (view.width * [0.003, 0.008, 0.016][state.size - 1]);
const textSize = () => (view.width * [0.03, 0.05, 0.09][state.size - 1]);
function pixelate(x, y, w, h) {
  x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y));
  w = Math.min(view.width - x, Math.ceil(w)); h = Math.min(view.height - y, Math.ceil(h));
  if (w < 2 || h < 2) return;
  const block = Math.max(6, Math.round(Math.min(w, h) / 6));
  const source = context.getImageData(x, y, w, h);
  const out = context.createImageData(w, h);
  for (let by = 0; by < h; by += block) for (let bx = 0; bx < w; bx += block) {
    let r = 0, g = 0, b = 0, count = 0;
    const ex = Math.min(w, bx + block), ey = Math.min(h, by + block);
    for (let yy = by; yy < ey; yy++) for (let xx = bx; xx < ex; xx++) { const i = (yy * w + xx) * 4; r += source.data[i]; g += source.data[i + 1]; b += source.data[i + 2]; count++; }
    for (let yy = by; yy < ey; yy++) for (let xx = bx; xx < ex; xx++) { const i = (yy * w + xx) * 4; out.data[i] = r / count; out.data[i + 1] = g / count; out.data[i + 2] = b / count; out.data[i + 3] = 255; }
  }
  context.putImageData(out, x, y);
}
function placeText(at) {
  const text = $("#peTextInput").value.trim();
  if (!text) { status(T("peTypeFirst")); $("#peTextInput").focus(); return; }
  remember();
  context.font = `700 ${textSize()}px "Noto Sans", "Noto Sans Devanagari", "Noto Sans Bengali", sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineJoin = "round";
  context.lineWidth = textSize() / 7;
  // A thin outline in the opposite tone keeps the text readable on any picture.
  context.strokeStyle = state.color === "#ffffff" || state.color === "#facc15" ? "rgba(0,0,0,.55)" : "rgba(255,255,255,.7)";
  context.strokeText(text, at.x, at.y);
  context.fillStyle = state.color;
  context.fillText(text, at.x, at.y);
  state.base = snapshot();
}
overlay.addEventListener("pointerdown", (event) => {
  if (!state.base || state.mode === "adjust") return;
  event.preventDefault();
  overlay.setPointerCapture(event.pointerId);
  const at = point(event);
  if (state.mode === "text") { placeText(at); return; }
  if (state.mode === "draw") {
    remember();
    state.stroke = at;
    context.fillStyle = state.color;
    context.beginPath();
    context.arc(at.x, at.y, inkWidth() / 2, 0, Math.PI * 2);
    context.fill();
  } else state.drag = { from: at, to: at };
});
overlay.addEventListener("pointermove", (event) => {
  if (state.stroke) {
    const at = point(event);
    context.strokeStyle = state.color;
    context.lineWidth = inkWidth();
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(state.stroke.x, state.stroke.y);
    context.lineTo(at.x, at.y);
    context.stroke();
    state.stroke = at;
  } else if (state.drag) {
    state.drag.to = point(event);
    const { from, to } = state.drag;
    const o = overlay.getContext("2d");
    o.clearRect(0, 0, overlay.width, overlay.height);
    o.strokeStyle = "#d62828";
    o.lineWidth = Math.max(2, view.width / 300);
    o.setLineDash([10, 6]);
    o.strokeRect(Math.min(from.x, to.x), Math.min(from.y, to.y), Math.abs(to.x - from.x), Math.abs(to.y - from.y));
  }
});
function finishPointer() {
  if (state.stroke) { state.stroke = null; state.base = snapshot(); }
  if (state.drag) {
    const { from, to } = state.drag;
    state.drag = null;
    overlay.getContext("2d").clearRect(0, 0, overlay.width, overlay.height);
    const x = Math.min(from.x, to.x), y = Math.min(from.y, to.y), w = Math.abs(to.x - from.x), h = Math.abs(to.y - from.y);
    if (w > 4 && h > 4) {
      remember();
      if (state.hide === "cover") { context.fillStyle = "#111111"; context.fillRect(x, y, w, h); } else pixelate(x, y, w, h);
      state.base = snapshot();
    }
  }
}
overlay.addEventListener("pointerup", finishPointer);
overlay.addEventListener("pointercancel", finishPointer);

/* ---------- Open and save ---------- */
dropTarget($("#peFile").closest("label"), $("#peFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    view.width = overlay.width = Math.max(1, Math.round(image.naturalWidth * scale));
    view.height = overlay.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.clearRect(0, 0, view.width, view.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, view.width, view.height);
    URL.revokeObjectURL(url);
    Object.assign(state, { file, undo: [], redo: [], base: snapshot(), stroke: null, drag: null });
    resetSliders();
    $("#peEmpty").hidden = true;
    const info = $("#peInfo");
    info.textContent = `${file.name} · ${image.naturalWidth} × ${image.naturalHeight} px · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    $$("[data-pe-mode], #peBright, #peContrast, #peSat, #peApply, #peRun").forEach((node) => { node.disabled = false; });
    $(`[data-pe-type="${file.type === "image/png" ? "image/png" : "image/jpeg"}"]`).click();
    $("#peStageBox").hidden = false;
    setMode("adjust");
    syncButtons();
    resetResult();
    if (scale < 1) status(T("peScaled", { max: MAX_SIDE }));
  } catch {
    status(T("chooseImageHint"));
  }
});
$("#peRun").addEventListener("click", async () => {
  if (!state.base) return;
  $("#peRun").disabled = true;
  try {
    // Saving takes what is on screen, so an adjustment that was not applied yet is included.
    const out = make("canvas", { width: view.width, height: view.height });
    const target = out.getContext("2d");
    if (state.type === "image/jpeg") { target.fillStyle = "#ffffff"; target.fillRect(0, 0, out.width, out.height); }
    target.drawImage(view, 0, 0);
    const blob = await toBlob(out, state.type, 0.92);
    const link = $("#peDownload");
    link.href = setUrl("photoEditor", blob);
    link.download = `${stem(state.file.name)}-edited.${state.type === "image/png" ? "png" : "jpg"}`;
    link.hidden = false;
    showImagePreview(link, link.href);
    status(T("editorDone", { w: out.width, h: out.height, size: kb(blob.size) }));
  } catch (error) {
    console.error("Photo editor failed:", error);
    status(T("imageFailed"));
  } finally {
    $("#peRun").disabled = false;
  }
});
offerSave($("#peDownload"), "photoEditor", () => "photo");
document.addEventListener("setbget:localechange", () => { $("#peHint").textContent = T(hints[state.mode]); });
})();
