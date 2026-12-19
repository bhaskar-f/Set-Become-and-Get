// Word viewer and Word to PDF: a .docx drawn as pages, and saved as a PDF. Runs in this browser.
(() => {
const { T, $, kb, toBlob, setUrl, clearPreview, showPdfPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { officeJob, officeError, stem } = window.SetBGetOffice;
const { layoutDocument, paintPage } = window.SetBGetDocPages;
const { pdfJob, pdfError } = window.SetBGetPages;

const state = { file: null, doc: null };
const status = (text) => { $("#wvStatus").textContent = text; };
const VIEW_DPI = 110;
const PDF_DPI = 150;

function resetResult() {
  const link = $("#wvDownload");
  link.hidden = true;
  clearPreview(link);
}
// Pages are drawn when they come near the screen, so a long file does not hold every page in memory.
const watcher = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    watcher.unobserve(entry.target);
    const canvas = entry.target;
    paintPage(canvas, state.doc, Number(canvas.dataset.page), VIEW_DPI);
  }
}, { rootMargin: "800px 0px" }) : null;
function showPages() {
  const { doc } = state;
  const holder = $("#wvPages");
  holder.replaceChildren(...doc.pages.map((_, index) => {
    const canvas = document.createElement("canvas");
    canvas.className = "doc-page";
    canvas.dataset.page = String(index);
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", T("wvPageLabel", { n: index + 1 }));
    canvas.width = 10;
    canvas.height = Math.round(10 * doc.height / doc.width);
    return canvas;
  }));
  for (const canvas of holder.children) {
    if (watcher) watcher.observe(canvas); else paintPage(canvas, doc, Number(canvas.dataset.page), VIEW_DPI);
  }
}
function describe() {
  const { doc } = state;
  const summary = $("#wvSummary");
  summary.dataset.t = "";
  summary.textContent = T("wvPages", { n: doc.pages.length });
  status(doc.truncated ? T("wvCut", { max: doc.pages.length }) : "");
}

dropTarget($("#wvFile").closest("label"), $("#wvFile"), async ([file]) => {
  state.file = file;
  state.doc = null;
  $("#wvRun").disabled = true;
  $("#wvPages").replaceChildren();
  resetResult();
  if (/\.doc$/i.test(file.name)) { status(T("officeOldDoc")); return; }
  status(T("officeOpening"));
  try {
    const model = await officeJob("docModel", new Uint8Array(await file.arrayBuffer()));
    const doc = await layoutDocument(model);
    if (state.file !== file) return;
    state.doc = doc;
    $("#wvEmpty").hidden = true;
    const info = $("#wvInfo");
    info.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    $("#wvRun").disabled = false;
    describe();
    showPages();
  } catch (error) {
    console.error("Word viewer could not open the file:", error);
    status(error?.code === "tooLong" ? T("wvTooLong") : officeError(error));
  }
});

$("#wvRun").addEventListener("click", async () => {
  const { doc, file } = state;
  if (!doc) return;
  $("#wvRun").disabled = true;
  resetResult();
  status(T("wvDrawing"));
  try {
    const pages = [];
    const scratch = document.createElement("canvas");
    for (let index = 0; index < doc.pages.length; index++) {
      paintPage(scratch, doc, index, PDF_DPI);
      pages.push({ image: new Uint8Array(await (await toBlob(scratch, "image/jpeg", 0.85)).arrayBuffer()), width: doc.width, height: doc.height });
    }
    scratch.width = 0;
    scratch.height = 0;
    status(T("pdfBusy"));
    const result = await pdfJob("imagesToPdf", null, { pages });
    if (state.file !== file) return;
    const blob = new Blob([result.bytes], { type: "application/pdf" });
    const link = $("#wvDownload");
    link.href = setUrl("wordPdf", blob);
    link.download = `${stem(file.name)}.pdf`;
    link.hidden = false;
    showPdfPreview(link, blob);
    status(`${T("wvDone", { n: result.pages, size: kb(blob.size) })}${doc.truncated ? ` ${T("wvCut", { max: doc.pages.length })}` : ""}`);
  } catch (error) {
    console.error("Word to PDF failed:", error);
    status(pdfError(error));
  } finally {
    $("#wvRun").disabled = false;
  }
});
offerSave($("#wvDownload"), "wordPdf");
document.addEventListener("setbget:localechange", () => { if (state.doc) describe(); });
})();
