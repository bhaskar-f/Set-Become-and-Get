// Photo and signature resizer. Runs in this browser; the picture is never uploaded.
(() => {
const { T, $, $$, kb, toBlob, debounce, setUrl, loadImage, loadPdfLibrary, loadPdfJs, clearPreview, showImagePreview, showPdfPreview, dropTarget, offerSave, param, textParam, dateParam } = window.SetBGetToolKit;
const { withDpi } = window.SetBGetImages;
// The thumb impression page uses this same tool, opened on thumb impressions.
const onThumbPage = document.body.dataset.tool === "thumb-resize";

const PRESETS = {
  photo: [
    { id: "p-a", tag: "presetCommon", w: 200, h: 230, min: 20, max: 50 },
    { id: "p-b", tag: "presetCommon", w: 413, h: 531, min: 20, max: 50 },
    { id: "p-c", tag: "presetPassport", w: 350, h: 450, min: 20, max: 100 },
  ],
  signature: [
    { id: "s-a", tag: "presetCommon", w: 140, h: 60, min: 10, max: 20 },
    { id: "s-b", tag: "presetCommon", w: 350, h: 150, min: 10, max: 20 },
    { id: "s-c", tag: "presetLarger", w: 500, h: 200, min: 10, max: 40 },
  ],
  thumb: [
    { id: "t-a", tag: "presetCommon", w: 240, h: 240, min: 20, max: 50 },
    { id: "t-b", tag: "presetCommon", w: 200, h: 230, min: 10, max: 20 },
  ],
};
const resize = { kind: onThumbPage ? "thumb" : "photo", fit: "fill", image: null, posX: 0.5, posY: 0.5 };
const presetSelect = $("#resizePreset");
const fields = { w: $("#resizeWidth"), h: $("#resizeHeight"), min: $("#resizeMin"), max: $("#resizeMax") };
const presetLabel = (preset) => `${T(preset.tag)}: ${preset.w} × ${preset.h} px, ${preset.min}–${preset.max} KB`;

function fillPresets(keepSelection = false) {
  const selected = presetSelect.value;
  presetSelect.replaceChildren(
    ...PRESETS[resize.kind].map((preset) => new Option(presetLabel(preset), preset.id)),
    new Option(T("presetCustom"), "custom"),
  );
  if (keepSelection && selected) presetSelect.value = selected;
  else applyPreset(PRESETS[resize.kind][0]);
}
function kindText() {
  $("#resizeChoose").textContent = T(`choose_${resize.kind}`);
  if (!$("#resizeWaiting").hidden && !resize.image) $("#resizeWaiting").textContent = T(`wait_${resize.kind}`);
}
function applyPreset(preset) {
  fields.w.value = preset.w;
  fields.h.value = preset.h;
  fields.min.value = preset.min;
  fields.max.value = preset.max;
}
function rule() {
  const value = (input, fallback) => Math.max(1, Math.round(Number(input.value) || fallback));
  const w = Math.min(4000, value(fields.w, 200));
  const h = Math.min(4000, value(fields.h, 230));
  const min = value(fields.min, 1);
  const max = Math.max(min, value(fields.max, 50));
  return { w, h, min, max };
}

// Where the photo sits inside a frame of width fw and height fh. "fill" crops the overflow, "fit" keeps the
// whole picture with white edges, "stretch" forces the exact shape. Zoom and drag apply to the first two.
function placement(fw, fh) {
  const image = resize.image;
  const zoom = Number($("#resizeZoom").value) / 100;
  if (resize.fit === "stretch") return { x: 0, y: 0, w: fw, h: fh };
  const scale = (resize.fit === "fit" ? Math.min : Math.max)(fw / image.naturalWidth, fh / image.naturalHeight) * zoom;
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  return { x: (fw - w) * resize.posX, y: (fh - h) * resize.posY, w, h };
}
function layoutCrop() {
  if (!resize.image) return;
  const r = rule();
  const frame = $("#resizeFrame");
  frame.style.aspectRatio = `${r.w} / ${r.h}`;
  const rect = frame.getBoundingClientRect();
  if (!rect.width) return;
  const box = placement(rect.width, rect.height);
  const img = $("#resizeCropImg");
  img.style.width = `${box.w}px`;
  img.style.height = `${box.h}px`;
  img.style.transform = `translate(${box.x}px, ${box.y}px)`;
}
function nudge(dxPixels, dyPixels) {
  const rect = $("#resizeFrame").getBoundingClientRect();
  const box = placement(rect.width, rect.height);
  const spareX = rect.width - box.w;
  const spareY = rect.height - box.h;
  if (spareX) resize.posX = Math.min(1, Math.max(0, resize.posX + dxPixels / spareX));
  if (spareY) resize.posY = Math.min(1, Math.max(0, resize.posY + dyPixels / spareY));
  layoutCrop();
  rerun();
}
async function runResize() {
  if (!resize.image) return;
  layoutCrop();
  const r = rule();
  const image = resize.image;
  const canvas = document.createElement("canvas");
  canvas.width = r.w;
  canvas.height = r.h;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, r.w, r.h);
  const box = placement(r.w, r.h);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, box.x, box.y, box.w, box.h);

  let best = await toBlob(canvas, "image/jpeg", 0.95);
  if (best.size > r.max * 1024) {
    let low = 0.05, high = 0.95;
    best = await toBlob(canvas, "image/jpeg", low);
    for (let step = 0; step < 9; step++) {
      const middle = (low + high) / 2;
      const blob = await toBlob(canvas, "image/jpeg", middle);
      if (blob.size <= r.max * 1024) { best = blob; low = middle; } else high = middle;
    }
  }
  if (best.size < r.min * 1024) {
    const sharpest = await toBlob(canvas, "image/jpeg", 1);
    if (sharpest.size <= r.max * 1024) best = sharpest;
  }
  best = await withDpi(best, Number($("#resizeDpi").value) || 0);
  const size = kb(best.size);
  const fits = size >= r.min && size <= r.max;
  const url = setUrl("resize", best);
  $("#resizeKb").textContent = size;
  $("#resizeDims").textContent = `${r.w} × ${r.h} px · JPG${$("#resizeDpi").value ? ` · ${$("#resizeDpi").value} DPI` : ""}`;
  const scaleMax = Math.max(r.max * 1.6, size * 1.1);
  $("#resizeBand").style.cssText = `left:${(r.min / scaleMax) * 100}%;width:${((r.max - r.min) / scaleMax) * 100}%`;
  $("#resizeNeedle").style.left = `${Math.min(100, (size / scaleMax) * 100)}%`;
  $("#resizeVerdict").textContent = fits
    ? T("verdictFits", { min: r.min, max: r.max })
    : size > r.max
      ? T("verdictBig", { max: r.max })
      : T("verdictSmall", { min: r.min });
  const download = $("#resizeDownload");
  download.href = url;
  showImagePreview(download, url);
  download.download = `setbget-${resize.kind}-${r.w}x${r.h}.jpg`;
  download.textContent = T(`download_${resize.kind}`);
  const stamp = $("#resizeStamp");
  stamp.hidden = !fits;
  if (fits) { stamp.style.animation = "none"; void stamp.offsetWidth; stamp.style.animation = ""; }
  $("#resizeWaiting").hidden = true;
  const wasHidden = $("#resizeOutput").hidden;
  $("#resizeOutput").hidden = false;
  if (wasHidden) layoutCrop();
}
const rerun = debounce(runResize);

{
  const frame = $("#resizeFrame");
  let last = null;
  frame.addEventListener("pointerdown", (event) => {
    if (!resize.image) return;
    last = { x: event.clientX, y: event.clientY, id: event.pointerId };
    frame.setPointerCapture(event.pointerId);
    frame.classList.add("is-dragging");
  });
  frame.addEventListener("pointermove", (event) => {
    if (!last || event.pointerId !== last.id) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    last.x = event.clientX;
    last.y = event.clientY;
    nudge(dx, dy);
  });
  const end = () => { last = null; frame.classList.remove("is-dragging"); };
  frame.addEventListener("pointerup", end);
  frame.addEventListener("pointercancel", end);
  frame.addEventListener("keydown", (event) => {
    const step = event.shiftKey ? 24 : 8;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (!moves[event.key]) return;
    event.preventDefault();
    nudge(...moves[event.key]);
  });
  window.addEventListener("resize", debounce(layoutCrop, 100));
}

$$("[data-kind]").forEach((chip) => chip.addEventListener("click", () => {
  resize.kind = chip.dataset.kind;
  $$("[data-kind]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  kindText();
  fillPresets();
  runResize();
}));
presetSelect.addEventListener("change", () => {
  const preset = PRESETS[resize.kind].find((item) => item.id === presetSelect.value);
  if (preset) applyPreset(preset);
  runResize();
});
Object.values(fields).forEach((input) => input.addEventListener("input", () => { presetSelect.value = "custom"; rerun(); }));
$$("[data-fit]").forEach((chip) => chip.addEventListener("click", () => {
  resize.fit = chip.dataset.fit;
  $$("[data-fit]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  $("#resizeZoom").value = 100;
  $("#resizeZoom").disabled = resize.fit === "stretch";
  resize.posX = 0.5;
  resize.posY = 0.5;
  runResize();
}));
$("#resizeZoom").addEventListener("input", () => { layoutCrop(); rerun(); });
$("#resizeDpi").addEventListener("change", () => runResize());
dropTarget($("#resizeDrop"), $("#resizeFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    if (resize.sourceUrl) URL.revokeObjectURL(resize.sourceUrl);
    resize.sourceUrl = url;
    resize.image = image;
    const source = $("#resizeSource");
    source.src = url;
    source.alt = "";
    source.hidden = false;
    $("#resizeEmpty").hidden = true;
    const info = $("#resizeSourceInfo");
    info.textContent = `${image.naturalWidth} × ${image.naturalHeight} px · ${Math.round(file.size / 1024)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    $("#resizeZoom").value = 100;
    resize.posX = 0.5;
    resize.posY = 0.5;
    $("#resizeCropImg").src = url;
    await runResize();
  } catch (error) {
    $("#resizeWaiting").hidden = false;
    $("#resizeWaiting").textContent = T("chooseImageHint");
  }
});
// Settings from a job page link, e.g. ?kind=signature&w=140&h=60&min=10&max=20
{
  const kind = textParam("kind", ["photo", "signature", "thumb"]);
  if (kind) {
    resize.kind = kind;
    $$("[data-kind]").forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.kind === kind)));
  }
  $$("[data-kind]").forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.kind === resize.kind)));
  fillPresets();
  const dpi = param("dpi", { min: 50, max: 1200 });
  if ([100, 200, 300].includes(dpi)) $("#resizeDpi").value = String(dpi);
  const asked = { w: param("w", { min: 20, max: 4000 }), h: param("h", { min: 20, max: 4000 }), min: param("min", { min: 1, max: 5000 }), max: param("max", { min: 1, max: 5000 }) };
  if (Object.values(asked).some((value) => value !== null)) {
    for (const [name, value] of Object.entries(asked)) if (value !== null) fields[name].value = Math.round(value);
    const same = (preset) => preset.w === Number(fields.w.value) && preset.h === Number(fields.h.value) && preset.min === Number(fields.min.value) && preset.max === Number(fields.max.value);
    presetSelect.value = PRESETS[resize.kind].find(same)?.id || "custom";
  }
}
kindText();
offerSave($("#resizeDownload"), "resize", () => resize.kind);

// Refresh text made by this script when the language changes.
document.addEventListener("setbget:localechange", () => {
  fillPresets(true);
  kindText();
  if (resize.image) runResize();
});
})();
