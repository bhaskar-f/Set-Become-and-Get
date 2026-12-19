// Change the text that is already in a PDF: the old words are taken out of the file and the new ones are
// written with the same font, size, colour and alignment. Runs in this browser (the PDF worker does the editing).
(() => {
const { T, $, $$, make, kb, setUrl, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, openForTool, openPdf, pageNav, showOnStage, baseName } = window.SetBGetPages;

const state = { file: null, bytes: null, pdf: null, nav: null, analysis: null, history: [], mode: "paragraph", selected: null, busy: false, edits: 0 };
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
  $("#teFontInfo").textContent = T("teFontInfo", { font: block.font, size: block.size });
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
  state.analysis = await pdfJob("textBlocks", state.bytes, { mode: state.mode });
}

function refuse(reason) {
  $("#teEditor").hidden = true;
  $("#teGroup").hidden = true;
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
  Object.assign(state, { file: null, bytes: null, pdf: null, analysis: null, history: [], selected: null, edits: 0 });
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
    const result = await pdfJob("editText", before, { edits: [{ page: state.nav.page - 1, id: block.id, text }], mode: state.mode });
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
    status(error.code === "glyphs" ? T("teNoGlyph", { letters: error.message }) : error.code === "overflow" ? T("teOverflow") : error.code === "block" ? T("teGone") : pdfError(error));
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
