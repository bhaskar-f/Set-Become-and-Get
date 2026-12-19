// Crop PDF pages to a box, in this browser.
(() => {
const { T, $, $$, kb, setUrl, clearPreview, showPdfPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, openForTool, pageStage, pageNav, showOnStage, baseName } = window.SetBGetPages;

const state = { file: null, bytes: null, pdf: null, count: 0, nav: null, rect: null, scope: "all", page: 1 };
const status = (text) => { $("#cropStatus").textContent = text; };
let showing = 0;
const stage = pageStage($("#cropStage"), {
  mode: "draw", single: true, boxLabel: "cropBoxAria",
  onChange(boxes) { if (!showing) return; state.rect = boxes[0] || null; $("#cropRun").disabled = !state.rect; $("#cropClear").disabled = !state.rect; },
  onDone() { resetResult(); },
});
function resetResult() {
  const link = $("#cropDownload");
  if (link.hidden) return;
  link.hidden = true;
  clearPreview(link);
  status("");
}
async function showPage(number) {
  showing = 0;
  state.page = number;
  await showOnStage(stage, $("#cropStage"), state.pdf.doc, number);
  stage.setBoxes(state.rect ? [state.rect] : []);
  showing = number;
}
dropTarget($("#cropFile").closest("label"), $("#cropFile"), async ([file]) => {
  state.pdf?.close();
  Object.assign(state, { file: null, bytes: null, pdf: null, count: 0, rect: null });
  showing = 0;
  $("#cropEditor").hidden = true;
  $("#cropRun").disabled = true;
  resetResult();
  status(T("pdfOpening"));
  try {
    const { bytes, info, pdf } = await openForTool(file);
    Object.assign(state, { file, bytes, pdf, count: info.pages.length });
    $("#cropEmpty").hidden = true;
    const label = $("#cropInfo");
    label.textContent = `${file.name} · ${T("pagesCount", { n: state.count })} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    $("#cropEditor").hidden = false;
    state.nav = pageNav($("#cropNav"), state.count, showPage);
    await showPage(1);
    status(info.signed ? T("pdfSignedWarn") : "");
  } catch (error) {
    console.error("Crop could not open the file:", error);
    status(pdfError(error));
  }
});
$$("[data-crop-scope]").forEach((chip) => chip.addEventListener("click", () => {
  state.scope = chip.dataset.cropScope;
  $$("[data-crop-scope]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  resetResult();
}));
$("#cropClear").addEventListener("click", () => { state.rect = null; stage.clear(); });
$("#cropRun").addEventListener("click", async () => {
  if (!state.bytes || !state.rect) return;
  const file = state.file;
  $("#cropRun").disabled = true;
  resetResult();
  status(T("pdfBusy"));
  try {
    const result = await pdfJob("cropPdf", state.bytes, { rect: state.rect, pages: state.scope === "one" ? [state.page - 1] : "all" });
    if (state.file !== file) return;
    const blob = new Blob([result.bytes], { type: "application/pdf" });
    const link = $("#cropDownload");
    link.href = setUrl("crop", blob);
    link.download = `${baseName(file.name)}-cropped.pdf`;
    link.hidden = false;
    showPdfPreview(link, blob);
    link.scrollIntoView({ behavior: "smooth", block: "center" });
    status(T("cropDone", { n: result.pages, size: kb(blob.size) }));
  } catch (error) {
    console.error("Crop failed:", error);
    status(error?.code === "small" ? T("cropSmall") : pdfError(error));
  } finally { $("#cropRun").disabled = !state.rect; }
});
offerSave($("#cropDownload"), "crop");
document.addEventListener("setbget:localechange", () => state.nav?.refresh());
})();
