/* PDF page helpers shared by the PDF tools: run jobs in the background worker, draw page pictures,
   pick page ranges, and place or draw boxes on a page. Everything stays in this browser. */
(() => {
const kit = typeof window === "undefined" ? null : window.SetBGetToolKit;

/* ---------- Page ranges: "1-3, 5, 8-" ---------- */
// Returns 1-based page numbers in the order written, or null if the text is not a valid list.
function parseRanges(text, count) {
  const pages = [];
  const parts = String(text).split(",").map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return null;
  for (const part of parts) {
    const match = part.match(/^(\d+)?\s*(?:(-|–)\s*(\d+)?)?$/);
    if (!match || (!match[1] && !match[3])) return null;
    const from = match[1] ? Number(match[1]) : 1;
    const to = match[2] ? (match[3] ? Number(match[3]) : count) : from;
    if (from < 1 || to < 1 || from > count || to > count) return null;
    const step = from <= to ? 1 : -1;
    for (let page = from; page !== to + step; page += step) pages.push(page);
  }
  return pages;
}
// Groups of `size` pages: [[1,2],[3,4],[5]].
const chunks = (count, size) => Array.from({ length: Math.ceil(count / size) }, (_, index) => Array.from({ length: Math.min(size, count - index * size) }, (__, offset) => index * size + offset + 1));

if (!kit) { module.exports = { parseRanges, chunks }; return; }
const { T, make, loadPdfJs } = kit;

/* ---------- Background PDF jobs ---------- */
let worker = null;
let nextId = 1;
const waiting = new Map();
function pdfWorker() {
  if (worker) return worker;
  worker = new Worker("/tools/workers/pdf.worker.js");
  worker.onmessage = ({ data }) => {
    const job = waiting.get(data.id);
    if (!job) return;
    waiting.delete(data.id);
    if (data.error) job.reject(Object.assign(new Error(data.error.message), { code: data.error.code }));
    else job.resolve(data.result);
  };
  worker.onerror = (event) => {
    event.preventDefault?.();
    for (const job of waiting.values()) job.reject(Object.assign(new Error("worker-failed"), { code: "load" }));
    waiting.clear();
    worker = null;
  };
  return worker;
}
// bytes is copied before it is sent, so the caller's copy stays usable.
function pdfJob(op, bytes, args = {}, transfer = []) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    const copy = bytes ? bytes.slice() : null;
    pdfWorker().postMessage({ id, op, bytes: copy, args }, [...(copy ? [copy.buffer] : []), ...transfer]);
  });
}
// A short message for an error from a PDF job or from pdf.js.
function pdfError(error) {
  const text = `${error?.code || ""} ${error?.name || ""} ${error?.message || ""}`;
  if (/locked|password|encrypt/i.test(text)) return T("pdfErrLocked");
  if (/load|import|fetch|worker-failed/i.test(text)) return T("pdfErrLoad");
  if (/flattenScript/.test(text)) return T("fillFlattenScript");
  if (/notPdf/.test(text)) return T("pdfErrNotPdf");
  if (/pages/.test(text)) return T("pdfErrPages");
  return T("pdfErrUnreadable");
}

/* ---------- Drawing pages with pdf.js ---------- */
async function openPdf(bytes) {
  const library = await loadPdfJs();
  const task = library.getDocument({ data: bytes.slice(), isEvalSupported: false });
  const doc = await task.promise;
  return { doc, count: doc.numPages, close: () => task.destroy().catch(() => {}) };
}
// Draws page `number` (1-based) `width` CSS pixels wide, sharp on high-density screens. extraScale draws it larger.
async function drawPage(doc, number, width, { scale: extraScale = 1, background = "#ffffff" } = {}) {
  const page = await doc.getPage(number);
  const base = page.getViewport({ scale: 1 });
  const ratio = Math.min(window.devicePixelRatio || 1, 2) * extraScale;
  const viewport = page.getViewport({ scale: (width / base.width) * ratio });
  const canvas = make("canvas", { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
  const context = canvas.getContext("2d");
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport }).promise;
  page.cleanup();
  canvas.style.width = `${width}px`;
  return canvas;
}
// Renders a page at a given resolution (dots per inch) for export; returns the canvas.
async function renderAtDpi(doc, number, dpi) {
  const page = await doc.getPage(number);
  const viewport = page.getViewport({ scale: dpi / 72 });
  const canvas = make("canvas", { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport }).promise;
  page.cleanup();
  return canvas;
}

/* A grid of page pictures, drawn only when they scroll into view. cell(index, box) fills each cell's controls.
   Returns { cells, redraw(index) }. */
function pageGrid(container, doc, count, { width = 130, cell = () => {}, rotation = () => 0 } = {}) {
  const cells = [];
  const drawn = new Set();
  const draw = async (index) => {
    drawn.add(index);
    const box = cells[index].querySelector(".page-thumb");
    try {
      const canvas = await drawPage(doc, index + 1, width);
      canvas.style.transform = `rotate(${rotation(index)}deg)`;
      box.replaceChildren(canvas);
    } catch (error) {
      box.textContent = "?";
    }
  };
  const observer = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const index = Number(entry.target.dataset.index);
      observer.unobserve(entry.target);
      if (!drawn.has(index)) draw(index);
    }
  }, { rootMargin: "300px" }) : null;
  container.replaceChildren();
  for (let index = 0; index < count; index++) {
    const thumb = make("div", { className: "page-thumb" });
    thumb.style.minHeight = `${Math.round(width * 1.3)}px`;
    const label = make("span", { className: "page-number", textContent: T("pageN", { n: index + 1 }) });
    const box = make("div", { className: "page-cell" }, [thumb, label]);
    box.dataset.index = index;
    cell(index, box);
    container.append(box);
    cells.push(box);
    if (observer) observer.observe(box); else draw(index);
  }
  return {
    cells,
    turn(index) { const canvas = cells[index]?.querySelector("canvas"); if (canvas) canvas.style.transform = `rotate(${rotation(index)}deg)`; },
    stop() { observer?.disconnect(); },
  };
}

/* ---------- One page with boxes on it ---------- */
/* A stage shows one page; boxes are kept as fractions of the page (u, v, w, h from the top left).
   mode "place": one movable, resizable box (for a signature or text picture, keeps its shape).
   mode "draw": drag to draw any number of boxes (for hiding parts of a page); tap a box to remove it. */
function pageStage(host, { mode = "place", aspect = null, single = false, className = "", boxLabel = "redactBoxAria", onChange = () => {}, onDone = () => {} } = {}) {
  const stage = make("div", { className: `page-stage page-stage-${mode} ${className}`.trim() });
  const layer = make("div", { className: "page-stage-layer" });
  stage.append(layer);
  host.replaceChildren(stage);
  let boxes = [];
  let picture = null;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const point = (event) => {
    const rect = layer.getBoundingClientRect();
    return { u: clamp((event.clientX - rect.left) / rect.width, 0, 1), v: clamp((event.clientY - rect.top) / rect.height, 0, 1), rect };
  };
  function render() {
    layer.querySelectorAll(".page-box").forEach((element) => element.remove());
    boxes.forEach((box, index) => {
      const element = make("div", { className: "page-box", tabIndex: 0 });
      element.style.cssText = `left:${box.u * 100}%;top:${box.v * 100}%;width:${box.w * 100}%;height:${box.h * 100}%`;
      element.dataset.index = index;
      if (mode === "place") {
        if (picture) element.append(make("img", { src: picture, alt: "" }));
        element.append(make("span", { className: "page-box-handle", "aria-hidden": "true" }));
        element.setAttribute("aria-label", T("placeAria"));
      } else {
        element.setAttribute("role", "button");
        element.setAttribute("aria-label", T(boxLabel));
      }
      layer.append(element);
    });
    onChange(boxes.slice());
  }
  // Keyboard: arrows move the box (Shift: faster); + and - resize in place mode; Delete removes in draw mode.
  layer.addEventListener("keydown", (event) => {
    const element = event.target.closest(".page-box");
    if (!element) return;
    const box = boxes[Number(element.dataset.index)];
    const step = event.shiftKey ? 0.05 : 0.01;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[event.key]) {
      event.preventDefault();
      box.u = clamp(box.u + moves[event.key][0], 0, 1 - box.w);
      box.v = clamp(box.v + moves[event.key][1], 0, 1 - box.h);
    } else if (mode === "place" && (event.key === "+" || event.key === "=" || event.key === "-")) {
      resizeTo(box, box.w * (event.key === "-" ? 0.9 : 1.1));
    } else if (mode === "draw" && (event.key === "Delete" || event.key === "Backspace")) {
      boxes.splice(Number(element.dataset.index), 1);
    } else return;
    render();
    onDone(boxes.slice());
    layer.querySelector(`.page-box[data-index="${element.dataset.index}"]`)?.focus();
  });
  function resizeTo(box, width) {
    const rect = layer.getBoundingClientRect();
    const shape = aspect ? (rect.width / rect.height) / aspect : box.h / box.w;
    box.w = clamp(width, 0.03, 1 - box.u);
    box.h = clamp(box.w * shape, 0.01, 1 - box.v);
    if (aspect) box.w = box.h / shape;
  }
  let drag = null;
  layer.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const at = point(event);
    const element = event.target.closest(".page-box");
    if (mode === "place") {
      if (!boxes.length) return;
      const box = boxes[0];
      drag = { kind: event.target.classList.contains("page-box-handle") ? "resize" : "move", start: at, from: { ...box } };
      if (!element) { box.u = clamp(at.u - box.w / 2, 0, 1 - box.w); box.v = clamp(at.v - box.h / 2, 0, 1 - box.h); drag.from = { ...box }; render(); }
    } else {
      if (element) { drag = { kind: "tap", index: Number(element.dataset.index), start: at }; }
      else {
        // single: one box at a time (a crop); drawing again replaces it.
        if (single) boxes = [];
        boxes.push({ u: at.u, v: at.v, w: 0, h: 0 });
        drag = { kind: "draw", index: boxes.length - 1, start: at };
        render();
      }
    }
    layer.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  layer.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const at = point(event);
    if (drag.kind === "move") {
      const box = boxes[0];
      box.u = clamp(drag.from.u + at.u - drag.start.u, 0, 1 - box.w);
      box.v = clamp(drag.from.v + at.v - drag.start.v, 0, 1 - box.h);
    } else if (drag.kind === "resize") {
      resizeTo(boxes[0], drag.from.w + at.u - drag.start.u);
    } else if (drag.kind === "draw") {
      const box = boxes[drag.index];
      box.u = Math.min(drag.start.u, at.u); box.v = Math.min(drag.start.v, at.v);
      box.w = Math.abs(at.u - drag.start.u); box.h = Math.abs(at.v - drag.start.v);
    } else return;
    render();
  });
  const end = (event) => {
    if (!drag) return;
    const at = point(event);
    if (drag.kind === "tap" && Math.hypot(at.u - drag.start.u, at.v - drag.start.v) < 0.01) boxes.splice(drag.index, 1);
    if (drag.kind === "draw") { const box = boxes[drag.index]; if (box.w < 0.01 || box.h < 0.005) boxes.splice(drag.index, 1); }
    drag = null;
    render();
    // After the finger lifts: anything that changes the page layout (like clearing an old result) is safe now.
    onDone(boxes.slice());
  };
  layer.addEventListener("pointerup", end);
  layer.addEventListener("pointercancel", end);
  return {
    // Show a page picture (a canvas from drawPage).
    setPage(canvas) { stage.querySelector("canvas")?.remove(); stage.prepend(canvas); },
    // For place mode: the picture to place, and its width ÷ height.
    setPicture(url, ratio) {
      picture = url;
      aspect = ratio;
      if (!boxes.length) {
        const rect = layer.getBoundingClientRect();
        const w = 0.3;
        const h = rect.height ? (w * rect.width) / ratio / rect.height : 0.1;
        boxes = [{ u: 0.6, v: 0.8, w, h: clamp(h, 0.02, 0.5) }];
        if (boxes[0].v + boxes[0].h > 1) boxes[0].v = 1 - boxes[0].h;
      } else resizeTo(boxes[0], boxes[0].w);
      render();
    },
    setBoxes(list) { boxes = list.map((box) => ({ ...box })); render(); },
    boxes: () => boxes.map((box) => ({ ...box })),
    clear() { boxes = []; render(); onDone([]); },
  };
}

/* ---------- Pictures of text (any script: English, Hindi, Bengali) ---------- */
// Draws text on a transparent canvas, turned by `angle` degrees, and returns { bytes (PNG), width, height, url }.
async function textPicture(text, { size = 48, color = "#111111", font = "Noto Sans", weight = 600, padding = 0.25, angle = 0 } = {}) {
  const family = `"${font}", "Noto Sans Devanagari", "Noto Sans Bengali", sans-serif`;
  await Promise.all([font, "Noto Sans Devanagari", "Noto Sans Bengali"].map((name) => document.fonts?.load?.(`${weight} ${size}px "${name}"`, text)?.catch(() => {})));
  const lines = String(text).split("\n");
  const measure = make("canvas").getContext("2d");
  measure.font = `${weight} ${size}px ${family}`;
  const textWidth = Math.ceil(Math.max(1, ...lines.map((line) => measure.measureText(line).width)) + size * padding * 2);
  const lineHeight = Math.ceil(size * 1.35);
  const textHeight = Math.ceil(lineHeight * lines.length + size * padding);
  const turn = (angle * Math.PI) / 180;
  const width = Math.ceil(Math.abs(textWidth * Math.cos(turn)) + Math.abs(textHeight * Math.sin(turn)));
  const height = Math.ceil(Math.abs(textWidth * Math.sin(turn)) + Math.abs(textHeight * Math.cos(turn)));
  const canvas = make("canvas", { width: Math.max(1, width), height: Math.max(1, height) });
  const context = canvas.getContext("2d");
  context.translate(width / 2, height / 2);
  context.rotate(-turn);
  context.translate(-textWidth / 2, -textHeight / 2);
  context.font = measure.font;
  context.fillStyle = color;
  context.textBaseline = "top";
  lines.forEach((line, index) => context.fillText(line, size * padding, size * padding * 0.5 + index * lineHeight));
  const blob = await kit.toBlob(canvas, "image/png");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height, url: URL.createObjectURL(blob) };
}

// Bytes of a picture file, as PNG (keeps transparency) unless it is already JPG or PNG.
async function pictureBytes(file) {
  if (/^image\/(png|jpeg)$/.test(file.type)) {
    const { image, url } = await kit.loadImage(file);
    URL.revokeObjectURL(url);
    return { bytes: new Uint8Array(await file.arrayBuffer()), width: image.naturalWidth, height: image.naturalHeight };
  }
  const { image, url } = await kit.loadImage(file);
  const canvas = make("canvas", { width: image.naturalWidth, height: image.naturalHeight });
  canvas.getContext("2d").drawImage(image, 0, 0);
  URL.revokeObjectURL(url);
  const blob = await kit.toBlob(canvas, "image/png");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
}

// File name without ".pdf", safe for downloads.
const baseName = (name) => (String(name).replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|]+/g, "-").trim() || "document").slice(0, 80);

/* ---------- Opening a PDF in a tool ---------- */
// Reads the file, asks the worker what is inside, and opens it for drawing. Throws with a code on a bad file.
async function openForTool(file) {
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) throw Object.assign(new Error("not-pdf"), { code: "notPdf" });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const [info, pdf] = await Promise.all([pdfJob("info", bytes), openPdf(bytes)]);
  return { bytes, info, pdf };
}

/* "‹ Page 2 of 9 ›": calls onChange(number) with the 1-based page shown. */
function pageNav(host, count, onChange) {
  let current = 1;
  const back = make("button", { type: "button", className: "tool-chip", textContent: "‹" });
  const next = make("button", { type: "button", className: "tool-chip", textContent: "›" });
  const label = make("span", { className: "page-nav-label" });
  back.setAttribute("aria-label", T("pagePrev"));
  next.setAttribute("aria-label", T("pageNext"));
  const show = () => {
    label.textContent = T("pageOf", { n: current, total: count });
    back.disabled = current <= 1;
    next.disabled = current >= count;
  };
  back.addEventListener("click", () => { if (current > 1) { current--; show(); onChange(current); } });
  next.addEventListener("click", () => { if (current < count) { current++; show(); onChange(current); } });
  host.replaceChildren(back, label, next);
  host.hidden = false;
  show();
  return { get page() { return current; }, set(number) { current = Math.min(count, Math.max(1, number)); show(); onChange(current); }, refresh: show };
}

// Draws page `number` into a stage: as wide as its box allows (at most 760 px), and short enough to fit the window.
async function showOnStage(stage, host, doc, number) {
  const page = await doc.getPage(number);
  const { width: pageWidth, height: pageHeight } = page.getViewport({ scale: 1 });
  const fitHeight = ((window.innerHeight || 800) - 140) * (pageWidth / pageHeight);
  const width = Math.round(Math.min(760, host.clientWidth || 600, Math.max(280, fitHeight)));
  stage.setPage(await drawPage(doc, number, width));
}

window.SetBGetPages = { parseRanges, chunks, pdfJob, pdfError, openPdf, openForTool, drawPage, renderAtDpi, pageGrid, pageStage, pageNav, showOnStage, textPicture, pictureBytes, baseName };
})();
