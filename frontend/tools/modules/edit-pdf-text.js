// Change the text that is already in a PDF: the old words are taken out of the file and the new ones are
// written with the same font, size, colour and alignment. Runs in this browser (the PDF worker does the editing).
(() => {
const { T, $, $$, make, kb, setUrl, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, openForTool, openPdf, pageNav, showOnStage, renderAtDpi, baseName } = window.SetBGetPages;

const state = { file: null, bytes: null, pdf: null, nav: null, analysis: null, history: [], mode: "paragraph", selected: null, busy: false, edits: 0, scan: null, scanUndo: [], lang: "eng", stopOcr: null };
const status = (text) => { $("#teStatus").textContent = text; };

// A stage that shows the page picture and, above it, one button per piece of text.
const stage = make("div", { className: "page-stage page-stage-text" });
const layer = make("div", { className: "page-stage-layer" });
stage.append(layer);
$("#teStage").replaceChildren(stage);
const stageApi = { setPage(canvas) { stage.querySelector("canvas")?.remove(); stage.prepend(canvas); } };

const blocksOnPage = () => (state.analysis ? state.analysis.pages[state.nav.page - 1].blocks : []);
const shorten = (text) => (text.length > 80 ? `${text.slice(0, 77)}…` : text);

function drawBlocks() {
  layer.replaceChildren();
  if (!state.analysis) return;
  const blocks = blocksOnPage();
  for (const block of blocks) {
    const button = make("button", { type: "button", className: "text-block" });
    button.dataset.id = block.id;
    button.style.cssText = `left:${block.rect.u * 100}%;top:${block.rect.v * 100}%;width:${block.rect.w * 100}%;height:${block.rect.h * 100}%`;
    if (!block.editable) button.classList.add("is-locked");
    if (state.selected && state.selected.id === block.id) button.classList.add("is-selected");
    button.setAttribute("aria-label", T(block.editable ? "teBlockAria" : "teLockedAria", { text: shorten(block.text) }));
    button.addEventListener("click", () => choose(block));
    layer.append(button);
  }
  const editable = blocks.filter((block) => block.editable).length;
  $("#teHow").textContent = T(editable === 0 ? "teCountNone" : editable === 1 ? "teCountOne" : "teCount", { n: editable });
  $("#teHow").dataset.t = "";
}

function choose(block) {
  if (state.busy) return;
  if (!block.editable) {
    status(T(block.reason === "indic" ? "teReasonIndic" : "teReasonFont"));
    return;
  }
  state.selected = block;
  $("#teBox").hidden = false;
  const text = $("#teText");
  text.value = block.text;
  $("#teFontInfo").textContent = state.scan ? T("teScanInfo") : T("teFontInfo", { font: block.font, size: block.size });
  status("");
  drawBlocks();
  text.focus();
  text.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function deselect() {
  state.selected = null;
  $("#teBox").hidden = true;
  drawBlocks();
}

async function showPage(number) {
  await showOnStage(stageApi, $("#teStage"), state.pdf.doc, number);
  drawBlocks();
}
async function analyse() {
  state.analysis = state.scan ? scanAnalysis() : await pdfJob("textBlocks", state.bytes, { mode: state.mode });
}

/* ---------- Scanned PDFs: read first, then change ---------- */
// The pieces of text found by reading, in the shape the editor shows (paragraphs or lines).
function scanAnalysis() {
  const pages = state.scan.pages.map((page, p) => ({
    width: page.width, height: page.height,
    blocks: (state.mode === "line" ? page.lines : page.paragraphs).map((item, i) => ({
      id: `s${p}_${state.mode[0]}${i}`, text: item.text, editable: true, reason: null, lines: item.lines || 1, align: "left", font: "", size: 0,
      rect: { u: item.x0 / page.width, v: item.y0 / page.height, w: (item.x1 - item.x0) / page.width, h: (item.y1 - item.y0) / page.height },
    })),
  }));
  return { pages, editable: pages.reduce((sum, page) => sum + page.blocks.length, 0), indic: 0, locked: 0, refusal: null };
}
// The paper colour around a box and the ink colour inside it, read from the page picture on the screen.
function sampleColours(canvas, rect) {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const x0 = Math.max(0, Math.floor(rect.u * canvas.width)), y0 = Math.max(0, Math.floor(rect.v * canvas.height));
  const x1 = Math.min(canvas.width, Math.ceil((rect.u + rect.w) * canvas.width)), y1 = Math.min(canvas.height, Math.ceil((rect.v + rect.h) * canvas.height));
  const ring = 4;
  const median = (values) => { const sorted = values.slice().sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)] ?? 255; };
  const around = { r: [], g: [], b: [] };
  const take = (x, y, w, h) => {
    if (w <= 0 || h <= 0) return;
    const data = context.getImageData(x, y, w, h).data;
    for (let i = 0; i < data.length; i += 4) { around.r.push(data[i]); around.g.push(data[i + 1]); around.b.push(data[i + 2]); }
  };
  take(x0, Math.max(0, y0 - ring), x1 - x0, Math.min(ring, y0));
  take(x0, y1, x1 - x0, Math.min(ring, canvas.height - y1));
  take(Math.max(0, x0 - ring), y0, Math.min(ring, x0), y1 - y0);
  take(x1, y0, Math.min(ring, canvas.width - x1), y1 - y0);
  const hex = (r, g, b) => `#${[r, g, b].map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
  const bg = hex(median(around.r), median(around.g), median(around.b));
  const inside = context.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data;
  const dark = [];
  for (let i = 0; i < inside.length; i += 4) dark.push({ l: inside[i] * 0.299 + inside[i + 1] * 0.587 + inside[i + 2] * 0.114, r: inside[i], g: inside[i + 1], b: inside[i + 2] });
  dark.sort((a, b) => a.l - b.l);
  const few = dark.slice(0, Math.max(1, Math.floor(dark.length * 0.06)));
  const mean = (key) => few.reduce((sum, item) => sum + item[key], 0) / few.length;
  return { bg, ink: hex(mean("r"), mean("g"), mean("b")) };
}
function offerReading() { $("#teOcr").hidden = false; }
$$("[data-te-lang]").forEach((chip) => chip.addEventListener("click", () => {
  state.lang = chip.dataset.teLang;
  $$("[data-te-lang]").forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
}));
$("#teOcrStop").addEventListener("click", () => state.stopOcr?.());
$("#teOcrRun").addEventListener("click", async () => {
  if (state.busy || !state.pdf) return;
  state.busy = true;
  $("#teOcrRun").disabled = true;
  $("#teOcrStop").hidden = false;
  $$("[data-te-lang]").forEach((chip) => { chip.disabled = true; });
  let stopped = false;
  const stopping = new Promise((resolve) => { state.stopOcr = () => { stopped = true; resolve(); }; });
  const guard = (promise) => Promise.race([promise, stopping.then(() => { throw Object.assign(new Error("stopped"), { code: "stopped" }); })]);
  let reader = null;
  try {
    status(T("ocrLoading"));
    reader = await window.SetBGetReader.open(state.lang, { guard });
    const pages = [];
    for (let n = 1; n <= state.pdf.count; n++) {
      reader.setProgress((percent) => status(T("ocrProgress", { n, total: state.pdf.count, percent })));
      status(T("ocrProgress", { n, total: state.pdf.count, percent: 0 }));
      let canvas = await guard(renderAtDpi(state.pdf.doc, n, 200));
      const shrink = Math.min(1, 3000 / Math.max(canvas.width, canvas.height));
      if (shrink < 1) { const small = make("canvas", { width: Math.round(canvas.width * shrink), height: Math.round(canvas.height * shrink) }); small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height); canvas = small; }
      const found = await reader.recognize(canvas);
      pages.push({ width: canvas.width, height: canvas.height, lines: found.lines, paragraphs: found.paragraphs });
    }
    if (!pages.some((page) => page.lines.length)) { status(T("ocrNoText")); return; }
    state.scan = { pages };
    state.mode = "paragraph";
    $$("[data-te-mode]").forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.teMode === "paragraph")));
    await analyse();
    $("#teOcr").hidden = true;
    $("#teEditor").hidden = false;
    $("#teGroup").hidden = false;
    state.nav = pageNav($("#teNav"), state.pdf.count, async (number) => { deselect(); await showPage(number); });
    await showPage(1);
    status(T("teScanReady"));
  } catch (error) {
    console.error("Reading the scan failed:", error);
    status(T(stopped || error.code === "stopped" ? "ocrStopped" : error.code === "ocrLoad" ? "ocrErrLoad" : "pdfErrUnreadable"));
  } finally {
    await reader?.close();
    state.stopOcr = null;
    state.busy = false;
    $("#teOcrRun").disabled = false;
    $("#teOcrStop").hidden = true;
    $$("[data-te-lang]").forEach((chip) => { chip.disabled = false; });
  }
});

function refuse(reason) {
  $("#teEditor").hidden = true;
  $("#teGroup").hidden = true;
  $("#teOcr").hidden = true;
  if (reason === "scanned" || reason === "notext") offerReading();
  status(T(reason === "scanned" ? "teScanned" : reason === "notext" ? "teNoText" : reason === "indic" ? "teIndic" : "teOther"));
}

function setDownload() {
  const blob = new Blob([state.bytes], { type: "application/pdf" });
  const link = $("#teDownload");
  link.href = setUrl("textedit", blob);
  link.download = `${baseName(state.file.name)}-edited.pdf`;
  link.hidden = state.edits === 0;
}

dropTarget($("#teFile").closest("label"), $("#teFile"), async ([file]) => {
  state.pdf?.close();
  Object.assign(state, { file: null, bytes: null, pdf: null, analysis: null, history: [], selected: null, edits: 0, scan: null, scanUndo: [] });
  $("#teOcr").hidden = true;
  $("#teEditor").hidden = true;
  $("#teGroup").hidden = true;
  $("#teBox").hidden = true;
  $("#teDownload").hidden = true;
  $("#teUndo").disabled = true;
  status(T("pdfOpening"));
  try {
    const { bytes, info, pdf } = await openForTool(file);
    Object.assign(state, { file, bytes, pdf });
    $("#teEmpty").hidden = true;
    const label = $("#teInfo");
    label.textContent = `${file.name} · ${T("pagesCount", { n: info.pages.length })} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    await analyse();
    if (state.analysis.refusal) { refuse(state.analysis.refusal); return; }
    $("#teEditor").hidden = false;
    $("#teGroup").hidden = false;
    state.nav = pageNav($("#teNav"), info.pages.length, async (number) => { deselect(); await showPage(number); });
    await showPage(1);
    status(info.signed ? T("pdfSignedWarn") : "");
  } catch (error) {
    console.error("Edit PDF text could not open the file:", error);
    status(pdfError(error));
  }
});

$$("[data-te-mode]").forEach((chip) => chip.addEventListener("click", async () => {
  if (state.busy || !state.bytes || chip.dataset.teMode === state.mode) return;
  state.mode = chip.dataset.teMode;
  $$("[data-te-mode]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  state.selected = null;
  $("#teBox").hidden = true;
  await analyse();
  drawBlocks();
}));

// Previous / next piece of text on this page (for the keyboard and for small, crowded text).
function step(direction) {
  const list = blocksOnPage().filter((block) => block.editable);
  if (!list.length) return;
  const at = state.selected ? list.findIndex((block) => block.id === state.selected.id) : -1;
  choose(list[(at + direction + list.length) % list.length]);
}
$("#tePrev").addEventListener("click", () => step(-1));
$("#teNext").addEventListener("click", () => step(1));
$("#teCancel").addEventListener("click", deselect);

const FONT_KEYS = { Helvetica: "teFontHelvetica", Times: "teFontTimes", Courier: "teFontCourier", Noto: "teFontNoto" };
async function reload(bytes) {
  state.bytes = bytes;
  state.pdf.close();
  state.pdf = await openPdf(bytes);
  await analyse();
  state.selected = null;
  $("#teBox").hidden = true;
  await showPage(state.nav.page);
  $("#teUndo").disabled = state.history.length === 0;
  setDownload();
}

$("#teApply").addEventListener("click", async () => {
  const block = state.selected;
  if (!block || state.busy) return;
  const text = $("#teText").value;
  if (text === block.text) { status(T("teNothingChanged")); return; }
  const file = state.file;
  state.busy = true;
  $("#teApply").disabled = true;
  status(T("teWorking"));
  try {
    const before = state.bytes;
    let result;
    if (state.scan) {
      const { ink, bg } = sampleColours($("#teStage canvas"), block.rect);
      result = await pdfJob("editScan", before, { edits: [{ page: state.nav.page - 1, rect: block.rect, text, ink, bg, lines: block.lines }] });
      const kept = state.scan.pages[state.nav.page - 1][state.mode === "line" ? "lines" : "paragraphs"][Number(block.id.split("_")[1].slice(1))];
      state.scanUndo.push({ item: kept, text: kept.text });
      kept.text = text.replace(/\s+/g, " ").trim();
    } else result = await pdfJob("editText", before, { edits: [{ page: state.nav.page - 1, id: block.id, text }], mode: state.mode });
    if (state.file !== file) return;
    state.history.push(before);
    state.edits += 1;
    await reload(result.bytes);
    const notes = result.notes || {};
    const lines = [T("teDone")];
    if (notes.missing && notes.missing.length) {
      const names = (notes.fonts && notes.fonts.length ? notes.fonts : ["Helvetica"]).map((family) => T(FONT_KEYS[family] || FONT_KEYS.Helvetica));
      lines.push(T("teSubstitute", { letters: notes.missing.join(" "), font: names.join(" / ") }));
    }
    if (notes.moreLines > 0) lines.push(T("teMoreLines", { n: notes.moreLines }));
    status(lines.join(" "));
    $("#teDownload").scrollIntoView({ behavior: "smooth", block: "nearest" });
  } catch (error) {
    console.error("Edit PDF text failed:", error);
    status(error.code === "rotated" ? T("teScanRotated") : error.code === "glyphs" ? T("teNoGlyph", { letters: error.message }) : error.code === "overflow" ? T("teOverflow") : error.code === "block" ? T("teGone") : pdfError(error));
  } finally {
    state.busy = false;
    $("#teApply").disabled = false;
  }
});

$("#teUndo").addEventListener("click", async () => {
  if (state.busy || !state.history.length) return;
  state.busy = true;
  try {
    state.edits = Math.max(0, state.edits - 1);
    if (state.scan) { const undone = state.scanUndo.pop(); if (undone) undone.item.text = undone.text; }
    await reload(state.history.pop());
    status("");
  } catch (error) {
    console.error("Edit PDF text could not undo:", error);
    status(pdfError(error));
  } finally { state.busy = false; }
});

offerSave($("#teDownload"), "textedit");
document.addEventListener("setbget:localechange", () => { state.nav?.refresh(); if (state.analysis) drawBlocks(); });
})();
