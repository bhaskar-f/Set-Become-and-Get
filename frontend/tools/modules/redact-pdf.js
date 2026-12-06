// Hide parts of a PDF. Pages with boxes are redrawn as pictures with the boxes painted in, so the hidden
// text is removed from the file, not just covered. Runs in this browser.
(() => {
const { T, $, kb, toBlob, setUrl, clearPreview, showPdfPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, openForTool, pageStage, pageNav, showOnStage, renderAtDpi, baseName } = window.SetBGetPages;

// Pages with hidden parts are redrawn at this sharpness (dots per inch).
const DPI = 200;
const state = { file: null, bytes: null, pdf: null, count: 0, nav: null, boxes: new Map() };
const status = (text) => { $("#redactStatus").textContent = text; };
let showing = 0;
const stage = pageStage($("#redactStage"), {
  mode: "draw",
  onChange(boxes) {
    if (!showing) return;
    if (boxes.length) state.boxes.set(showing, boxes); else state.boxes.delete(showing);
    summarize();
  },
  onDone() { if (showing) resetResult(); },
});

function summarize() {
  const total = [...state.boxes.values()].reduce((sum, list) => sum + list.length, 0);
  const summary = $("#redactSummary");
  summary.dataset.t = total ? "" : "redactHow";
  summary.textContent = total ? T("redactCount", { n: total, pages: state.boxes.size }) : T("redactHow");
  $("#redactRun").disabled = !total;
  $("#redactClear").disabled = !state.boxes.has(showing);
}
async function showPage(number) {
  showing = 0;
  await showOnStage(stage, $("#redactStage"), state.pdf.doc, number);
  stage.setBoxes(state.boxes.get(number) || []);
  showing = number;
  summarize();
}
function resetResult() {
  const link = $("#redactDownload");
  if (link.hidden) return;
  link.hidden = true;
  clearPreview(link);
  status("");
}

dropTarget($("#redactFile").closest("label"), $("#redactFile"), async ([file]) => {
  state.pdf?.close();
  Object.assign(state, { file: null, bytes: null, pdf: null, count: 0, boxes: new Map() });
  showing = 0;
  $("#redactEditor").hidden = true;
  $("#redactRun").disabled = true;
  resetResult();
  status(T("pdfOpening"));
  try {
    const { bytes, info, pdf } = await openForTool(file);
    Object.assign(state, { file, bytes, pdf, count: info.pages.length });
    $("#redactEmpty").hidden = true;
    const label = $("#redactInfo");
    label.textContent = `${file.name} · ${T("pagesCount", { n: state.count })} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    $("#redactEditor").hidden = false;
    state.nav = pageNav($("#redactNav"), state.count, showPage);
    await showPage(1);
    status(info.signed ? T("pdfSignedWarn") : "");
  } catch (error) {
    console.error("Hide parts could not open the file:", error);
    status(pdfError(error));
  }
});
$("#redactClear").addEventListener("click", () => stage.clear());

$("#redactRun").addEventListener("click", async () => {
  if (!state.bytes || !state.boxes.size) return;
  const file = state.file;
  $("#redactRun").disabled = true;
  resetResult();
  try {
    const pages = [];
    const entries = [...state.boxes.entries()].sort((a, b) => a[0] - b[0]);
    for (const [position, [number, boxes]] of entries.entries()) {
      status(T("redactPage", { page: position + 1, total: entries.length }));
      const canvas = await renderAtDpi(state.pdf.doc, number, DPI);
      const context = canvas.getContext("2d");
      context.fillStyle = "#000000";
      // A little larger than drawn, so no edge of a letter is left showing.
      const grow = 2;
      for (const box of boxes) context.fillRect(box.u * canvas.width - grow, box.v * canvas.height - grow, box.w * canvas.width + grow * 2, box.h * canvas.height + grow * 2);
      const blob = await toBlob(canvas, "image/jpeg", 0.88);
      canvas.width = 0;
      canvas.height = 0;
      pages.push({ index: number - 1, image: new Uint8Array(await blob.arrayBuffer()) });
    }
    status(T("pdfBusy"));
    const result = await pdfJob("replacePages", state.bytes, { pages });
    if (state.file !== file) return;
    const blob = new Blob([result.bytes], { type: "application/pdf" });
    const link = $("#redactDownload");
    link.href = setUrl("redact", blob);
    link.download = `${baseName(file.name)}-hidden.pdf`;
    link.hidden = false;
    showPdfPreview(link, blob);
    link.scrollIntoView({ behavior: "smooth", block: "center" });
    status(T("redactDone", { pages: pages.length, size: kb(blob.size) }));
  } catch (error) {
    console.error("Hide parts failed:", error);
    status(pdfError(error));
  } finally {
    $("#redactRun").disabled = !state.boxes.size;
  }
});
offerSave($("#redactDownload"), "redact");
document.addEventListener("setbget:localechange", () => { state.nav?.refresh(); if (state.pdf) summarize(); });
})();
