// File tools. Every file is processed in the browser and never uploaded.
// The PDF library (/tools/pdf.js) loads only when someone makes a PDF.
(() => {
const T = (key, values) => (window.SetBGetPageI18n ? window.SetBGetPageI18n.t(key, values) : key);
let pdfLibrary = null;
function loadPdfLibrary() {
  if (window.SetBGetPDF) return Promise.resolve(window.SetBGetPDF);
  if (!pdfLibrary) {
    pdfLibrary = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/tools/pdf.js";
      script.onload = () => resolve(window.SetBGetPDF);
      script.onerror = () => { pdfLibrary = null; reject(new Error("pdf-library-load-failed")); };
      document.head.append(script);
    });
  }
  return pdfLibrary;
}

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const kb = (bytes) => Math.round(bytes / 102.4) / 10;
const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
const urls = new Map();
function setUrl(key, blob) {
  if (urls.has(key)) URL.revokeObjectURL(urls.get(key));
  const url = URL.createObjectURL(blob);
  urls.set(key, url);
  return url;
}
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ image, url });
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This file could not be opened as an image.")); };
    image.src = url;
  });
}
function debounce(fn, wait = 180) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
}

/* ---------- Preview of the finished file ---------- */
const PREVIEW_PAGES = 6;
const previewRuns = new Map();
function previewBox(link) {
  const id = `${link.id}Preview`;
  let box = document.getElementById(id);
  if (!box) {
    box = Object.assign(document.createElement("div"), { id, className: "tool-preview" });
    link.before(box);
  }
  previewRuns.set(id, (previewRuns.get(id) || 0) + 1);
  return box;
}
function clearPreview(link) {
  const box = previewBox(link);
  box.replaceChildren();
  box.hidden = true;
}
// Full size opens inside the page: a PDF link opened in a new tab is downloaded by many browsers.
const VIEWER_PAGES = 40;
function openViewer(fill) {
  const viewer = Object.assign(document.createElement("dialog"), { className: "file-viewer" });
  viewer.setAttribute("aria-label", T("preview"));
  const bar = Object.assign(document.createElement("div"), { className: "file-viewer-bar" });
  const close = Object.assign(document.createElement("button"), { type: "button", className: "tool-chip", textContent: T("closeViewer") });
  bar.append(Object.assign(document.createElement("span"), { textContent: T("zoomHint") }), close);
  const body = Object.assign(document.createElement("div"), { className: "file-viewer-body" });
  viewer.append(bar, body);
  close.addEventListener("click", () => viewer.close());
  body.addEventListener("click", (event) => { if (event.target.matches("img, canvas")) event.target.classList.toggle("is-zoomed"); });
  viewer.addEventListener("close", () => viewer.remove());
  document.body.append(viewer);
  viewer.showModal();
  fill(body, () => viewer.open);
}
async function drawPdfPages(blob, container, limit, width, wanted) {
  try {
    const library = await loadPdfJs();
    const task = library.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false });
    const source = await task.promise;
    for (let number = 1; number <= Math.min(source.numPages, limit) && wanted(); number++) {
      const page = await source.getPage(number);
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      const canvas = Object.assign(document.createElement("canvas"), { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      if (wanted()) container.append(canvas);
    }
    if (source.numPages > limit && wanted())
      container.append(Object.assign(document.createElement("p"), { textContent: T("morePages", { n: source.numPages - limit }) }));
    await task.destroy();
  } catch (error) {
    console.error("PDF preview failed:", error);
  }
}
const fullImage = (url) => Object.assign(document.createElement("img"), { src: url, alt: T("preview") });
function previewParts(box, showFull) {
  const title = Object.assign(document.createElement("span"), { className: "tool-result-label", textContent: T("preview") });
  const pages = Object.assign(document.createElement("div"), { className: "tool-preview-pages" });
  const open = Object.assign(document.createElement("button"), { type: "button", className: "tool-preview-open", textContent: T("openFull") });
  open.addEventListener("click", showFull);
  box.replaceChildren(title, pages, open);
  box.hidden = false;
  return pages;
}
function showImagePreview(link, url) {
  previewParts(previewBox(link), () => openViewer((body) => body.append(fullImage(url)))).append(fullImage(url));
}
// Pages are drawn on canvases because many phone browsers cannot show a PDF inside a page.
function showPdfPreview(link, blob) {
  const box = previewBox(link);
  const run = previewRuns.get(box.id);
  const pages = previewParts(box, () => openViewer((body, open) => drawPdfPages(blob, body, VIEWER_PAGES, 1600, open)));
  drawPdfPages(blob, pages, PREVIEW_PAGES, 900, () => previewRuns.get(box.id) === run);
}

/* ---------- Tabs ---------- */
const tabs = $$("[data-tab]");
function showTab(id, focus = false) {
  if (!tabs.some((tab) => tab.dataset.tab === id)) id = "resize";
  tabs.forEach((tab) => {
    const on = tab.dataset.tab === id;
    tab.setAttribute("aria-selected", String(on));
    tab.tabIndex = on ? 0 : -1;
    if (on && focus) tab.focus();
  });
  $$("[data-panel]").forEach((panel) => { panel.hidden = panel.dataset.panel !== id; });
}
tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => { showTab(tab.dataset.tab); history.replaceState(null, "", `#${tab.dataset.tab}`); });
  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    showTab(next.dataset.tab, true);
    history.replaceState(null, "", `#${next.dataset.tab}`);
  });
});
window.addEventListener("hashchange", () => showTab(location.hash.slice(1)));
showTab(location.hash.slice(1));

function dropTarget(label, input, onFiles) {
  ["dragenter", "dragover"].forEach((name) => label.addEventListener(name, (event) => { event.preventDefault(); label.classList.add("is-dragging"); }));
  ["dragleave", "drop"].forEach((name) => label.addEventListener(name, () => label.classList.remove("is-dragging")));
  label.addEventListener("drop", (event) => { event.preventDefault(); if (event.dataTransfer?.files?.length) onFiles([...event.dataTransfer.files]); });
  input.addEventListener("change", () => { if (input.files.length) onFiles([...input.files]); input.value = ""; });
}

/* ---------- Photo and signature ---------- */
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
};
const resize = { kind: "photo", fit: "fill", image: null, posX: 0.5, posY: 0.5 };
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
  const size = kb(best.size);
  const fits = size >= r.min && size <= r.max;
  const url = setUrl("resize", best);
  $("#resizeKb").textContent = size;
  $("#resizeDims").textContent = `${r.w} × ${r.h} px · JPG`;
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
fillPresets();
kindText();

/* ---------- Make one PDF ---------- */
let pdfItems = [];
function renderPdfList() {
  const list = $("#pdfList");
  list.replaceChildren(...pdfItems.map((file, index) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = file.name;
    const meta = document.createElement("small");
    meta.textContent = `${file.type === "application/pdf" ? T("kindPdf") : T("kindImage")} · ${Math.max(1, Math.round(file.size / 1024))} KB`;
    const text = document.createElement("span");
    text.className = "tool-list-text";
    text.append(name, meta);
    const buttons = [["↑", "moveUp", -1], ["↓", "moveDown", 1], ["✕", "remove", 0]].map(([label, aria, move]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("aria-label", `${T(aria)}: ${file.name}`);
      button.disabled = (move === -1 && index === 0) || (move === 1 && index === pdfItems.length - 1);
      button.addEventListener("click", () => {
        if (move === 0) pdfItems.splice(index, 1);
        else [pdfItems[index], pdfItems[index + move]] = [pdfItems[index + move], pdfItems[index]];
        renderPdfList();
      });
      return button;
    });
    item.append(text, ...buttons);
    return item;
  }));
  $("#pdfEmpty").hidden = pdfItems.length > 0;
  $("#pdfMake").disabled = pdfItems.length === 0;
  $("#pdfDownload").hidden = true;
  clearPreview($("#pdfDownload"));
  $("#pdfStatus").textContent = "";
}
async function imageToPngBytes(file) {
  const { image, url } = await loadImage(file);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d").drawImage(image, 0, 0);
  URL.revokeObjectURL(url);
  return new Uint8Array(await (await toBlob(canvas, "image/png")).arrayBuffer());
}
$("#pdfMake").addEventListener("click", async () => {
  const status = $("#pdfStatus");
  const button = $("#pdfMake");
  button.disabled = true;
  status.textContent = T("pdfWorking");
  try {
    const { PDFDocument } = await loadPdfLibrary();
    const output = await PDFDocument.create();
    for (const file of pdfItems) {
      if (file.type === "application/pdf") {
        const source = await PDFDocument.load(await file.arrayBuffer());
        const pages = await output.copyPages(source, source.getPageIndices());
        pages.forEach((page) => output.addPage(page));
      } else {
        const bytes = file.type === "image/jpeg" ? new Uint8Array(await file.arrayBuffer()) : await imageToPngBytes(file);
        const image = file.type === "image/jpeg" ? await output.embedJpg(bytes) : await output.embedPng(bytes);
        const page = output.addPage([595.28, 841.89]);
        const margin = 28;
        const fit = Math.min((595.28 - margin * 2) / image.width, (841.89 - margin * 2) / image.height, 1);
        const w = image.width * fit;
        const h = image.height * fit;
        page.drawImage(image, { x: (595.28 - w) / 2, y: (841.89 - h) / 2, width: w, height: h });
      }
    }
    const blob = new Blob([await output.save()], { type: "application/pdf" });
    const link = $("#pdfDownload");
    link.href = setUrl("pdf", blob);
    link.hidden = false;
    showPdfPreview(link, blob);
    status.textContent = T("pdfDone", { n: output.getPageCount(), kb: kb(blob.size) });
  } catch (error) {
    status.textContent = /encrypt/i.test(error.message)
      ? T("pdfLocked")
      : /load-failed/.test(error.message)
        ? T("pdfLoadFailed")
        : T("pdfFailed");
  } finally {
    button.disabled = pdfItems.length === 0;
  }
});
dropTarget($("#pdfFiles").closest("label"), $("#pdfFiles"), (files) => {
  pdfItems = pdfItems.concat(files.filter((file) => /^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.type)));
  renderPdfList();
});

/* ---------- Convert images ---------- */
const convert = { image: null, name: "image", format: "image/jpeg" };
async function runConvert() {
  if (!convert.image) return;
  const { image } = convert;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (convert.format === "image/jpeg") { context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height); }
  context.drawImage(image, 0, 0);
  const quality = Number($("#convertQuality").value) / 100;
  const blob = await toBlob(canvas, convert.format, quality);
  if (!blob || (convert.format === "image/webp" && blob.type !== "image/webp")) {
    $("#convertInfo").textContent = T("noWebp");
    $("#convertDownload").hidden = true;
    clearPreview($("#convertDownload"));
    return;
  }
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[convert.format];
  const link = $("#convertDownload");
  link.href = setUrl("convert", blob);
  link.download = `${convert.name}.${extension}`;
  link.textContent = T("downloadExt", { ext: extension.toUpperCase() });
  link.hidden = false;
  showImagePreview(link, link.href);
  const info = $("#convertInfo");
  delete info.dataset.t;
  info.textContent = `${image.naturalWidth} × ${image.naturalHeight} px · ${kb(blob.size)} KB`;
}
const rerunConvert = debounce(runConvert);
$$("[data-format]").forEach((chip) => chip.addEventListener("click", () => {
  convert.format = chip.dataset.format;
  $$("[data-format]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  $("#convertQualityField").hidden = convert.format === "image/png";
  runConvert();
}));
$("#convertQuality").addEventListener("input", () => { $("#convertQualityValue").textContent = $("#convertQuality").value; rerunConvert(); });
dropTarget($("#convertFile").closest("label"), $("#convertFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    if (convert.sourceUrl) URL.revokeObjectURL(convert.sourceUrl);
    convert.sourceUrl = url;
    convert.image = image;
    convert.name = file.name.replace(/\.[^.]+$/, "") || "image";
    const source = $("#convertSource");
    source.src = url;
    source.alt = "";
    source.hidden = false;
    $("#convertEmpty").hidden = true;
    await runConvert();
  } catch (error) {
    $("#convertInfo").textContent = T("chooseImageHint");
  }
});

/* ---------- Compress PDF ---------- */
let pdfJs = null;
async function loadPdfJs() {
  if (!pdfJs) {
    pdfJs = import("/tools/pdfjs/pdf.min.mjs").then((library) => {
      library.GlobalWorkerOptions.workerSrc = "/tools/pdfjs/pdf.worker.min.mjs";
      return library;
    }).catch((error) => { pdfJs = null; throw error; });
  }
  return pdfJs;
}
const LEVELS = { light: { scale: 1.6, quality: 0.78 }, balanced: { scale: 1.25, quality: 0.62 }, strong: { scale: 1, quality: 0.45 } };
const compress = { file: null, level: "balanced" };
async function compressOnce(library, PDFDocument, bytes, scale, quality, onPage) {
  const task = library.getDocument({ data: bytes.slice(0), isEvalSupported: false });
  const source = await task.promise;
  const output = await PDFDocument.create();
  for (let number = 1; number <= source.numPages; number++) {
    onPage(number, source.numPages);
    const page = await source.getPage(number);
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;
    const jpeg = await output.embedJpg(new Uint8Array(await (await toBlob(canvas, "image/jpeg", quality)).arrayBuffer()));
    output.addPage([size.width, size.height]).drawImage(jpeg, { x: 0, y: 0, width: size.width, height: size.height });
    page.cleanup();
  }
  await task.destroy();
  return new Blob([await output.save()], { type: "application/pdf" });
}
$$("[data-level]").forEach((chip) => chip.addEventListener("click", () => {
  compress.level = chip.dataset.level;
  $$("[data-level]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
}));
dropTarget($("#compressFile").closest("label"), $("#compressFile"), ([file]) => {
  if (file.type !== "application/pdf") { $("#compressStatus").textContent = T("compressNotPdf"); return; }
  compress.file = file;
  $("#compressEmpty").hidden = true;
  const info = $("#compressSourceInfo");
  info.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
  info.hidden = false;
  $("#compressRun").disabled = false;
  resetCompressResult();
});
function showCompressed(blob, file, message) {
  const link = $("#compressDownload");
  link.href = setUrl("compress", blob);
  link.download = `${file.name.replace(/\.pdf$/i, "")}-compressed.pdf`;
  link.hidden = false;
  showPdfPreview(link, blob);
  const stamp = $("#compressStamp");
  stamp.hidden = false;
  stamp.style.animation = "none";
  void stamp.offsetWidth;
  stamp.style.animation = "";
  $("#compressStatus").textContent = message;
}
function resetCompressResult() {
  $("#compressDownload").hidden = true;
  clearPreview($("#compressDownload"));
  $("#compressStamp").hidden = true;
  $("#compressAsk").hidden = true;
  $("#compressStatus").textContent = "";
}
// Every signed PDF records which bytes its signature covers. Saving it again in any form breaks that.
const isSigned = (bytes) => new TextDecoder("latin1").decode(bytes).includes("/ByteRange");
async function compressWork(work) {
  const file = compress.file;
  if (!file) return;
  const button = $("#compressRun");
  button.disabled = true;
  resetCompressResult();
  $("#compressStatus").textContent = T("compressLoading");
  try {
    await work(file, new Uint8Array(await file.arrayBuffer()), () => compress.file === file);
  } catch (error) {
    console.error("Compress PDF failed:", error);
    $("#compressStatus").textContent = /password|encrypt/i.test(`${error?.name} ${error?.message}`) ? T("compressLocked") : T("compressFailed");
  } finally {
    button.disabled = !compress.file;
  }
}
// Step 1: keep the pages as they are. If that cannot reach the target, ask before doing anything harsher.
$("#compressRun").addEventListener("click", () => compressWork(async (file, bytes, current) => {
  const status = $("#compressStatus");
  const target = Number($("#compressTarget").value) || 0;
  const before = kb(file.size);
  if (isSigned(bytes)) { status.textContent = T("compressSigned"); return; }
  if (target && file.size <= target * 1024) { status.textContent = T("compressFits", { before, target }); return; }
  const { PDFDocument } = await loadPdfLibrary();
  const document_ = await PDFDocument.load(bytes.slice(0), { updateMetadata: false });
  const gentle = new Blob([await document_.save({ useObjectStreams: true, updateFieldAppearances: false })], { type: "application/pdf" });
  if (!current()) return;
  if (target && gentle.size < file.size && gentle.size <= target * 1024) {
    showCompressed(gentle, file, T("compressKept", { before, after: kb(gentle.size) }));
    return;
  }
  status.textContent = "";
  $("#compressAsk").hidden = false;
  $("#compressGo").focus();
}));
$("#compressCancel").addEventListener("click", () => {
  $("#compressAsk").hidden = true;
  $("#compressStatus").textContent = T("compressUnchanged");
});
// Step 2, only after the warning is accepted: redraw every page as a picture.
$("#compressGo").addEventListener("click", () => compressWork(async (file, bytes, current) => {
  const status = $("#compressStatus");
  const target = Number($("#compressTarget").value) || 0;
  const [library, { PDFDocument }] = await Promise.all([loadPdfJs(), loadPdfLibrary()]);
  let { scale, quality } = LEVELS[compress.level];
  let blob = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    blob = await compressOnce(library, PDFDocument, bytes, scale, quality, (page, total) => {
      status.textContent = T(attempt ? "compressTrying" : "compressPage", { page, total });
    });
    if (!target || blob.size <= target * 1024) break;
    scale = Math.max(0.7, scale * 0.8);
    quality = Math.max(0.3, quality - 0.12);
  }
  if (!current()) return;
  const before = kb(file.size);
  const after = kb(blob.size);
  if (blob.size >= file.size) { status.textContent = T("compressAlready", { before }); return; }
  showCompressed(blob, file, T("compressResult", { before, after, pct: Math.round((1 - blob.size / file.size) * 100) }) + (target && after > target ? T("compressStill", { target }) : ""));
}));

/* ---------- Age on cut-off date ---------- */
function ageOn(birth, cutoff) {
  let years = cutoff.getFullYear() - birth.getFullYear();
  let months = cutoff.getMonth() - birth.getMonth();
  let days = cutoff.getDate() - birth.getDate();
  if (days < 0) {
    months -= 1;
    days += new Date(cutoff.getFullYear(), cutoff.getMonth(), 0).getDate();
  }
  if (months < 0) { years -= 1; months += 12; }
  return { years, months, days };
}
$("#ageForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const birth = new Date(`${$("#ageDob").value}T00:00:00`);
  const cutoff = new Date(`${$("#ageCutoff").value}T00:00:00`);
  if (Number.isNaN(birth.getTime()) || Number.isNaN(cutoff.getTime())) return;
  const stamp = $("#ageStamp");
  $("#ageEmpty").hidden = true;
  $("#ageOutput").hidden = false;
  if (birth > cutoff) {
    $("#ageYears").textContent = "0";
    $("#ageDetail").textContent = T("ageAfter");
    stamp.hidden = true;
    return;
  }
  const age = ageOn(birth, cutoff);
  const localeTag = { en: "en-GB", hi: "hi-IN", bn: "bn-IN" }[window.SetBGetPageI18n?.locale] || "en-GB";
  const dateText = cutoff.toLocaleDateString(localeTag, { day: "numeric", month: "long", year: "numeric" });
  $("#ageYears").textContent = age.years;
  $("#ageDetail").textContent = T("ageDetail", { y: age.years, m: age.months, d: age.days, date: dateText });
  const min = $("#ageMin").value === "" ? null : Number($("#ageMin").value);
  const max = $("#ageMax").value === "" ? null : Number($("#ageMax").value);
  if (min === null && max === null) { stamp.hidden = true; return; }
  const tooYoung = min !== null && age.years < min;
  const tooOld = max !== null && age.years > max;
  stamp.textContent = tooYoung || tooOld ? T("outside") : T("within");
  stamp.classList.toggle("is-ink", !(tooYoung || tooOld));
  stamp.hidden = false;
  stamp.style.animation = "none";
  void stamp.offsetWidth;
  stamp.style.animation = "";
});

// Refresh text made by this script when the language changes.
document.addEventListener("setbget:localechange", () => {
  fillPresets(true);
  kindText();
  if (resize.image) runResize();
  if (pdfItems.length) renderPdfList();
  if (convert.image) runConvert();
  if (!$("#ageOutput").hidden) $("#ageForm").requestSubmit();
});
})();
