// Repair a damaged PDF, in this browser.
(() => {
const { T, $, kb, setUrl, clearPreview, showPdfPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, baseName } = window.SetBGetPages;

const state = { file: null, bytes: null };
const status = (text) => { $("#repStatus").textContent = text; };
const say = (text) => { const summary = $("#repSummary"); summary.dataset.t = ""; summary.textContent = text; };
dropTarget($("#repFile").closest("label"), $("#repFile"), async ([file]) => {
  Object.assign(state, { file, bytes: new Uint8Array(await file.arrayBuffer()) });
  $("#repEmpty").hidden = true;
  const label = $("#repInfo");
  label.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
  label.hidden = false;
  const link = $("#repDownload");
  link.hidden = true;
  clearPreview(link);
  $("#repRun").disabled = false;
  status("");
});
$("#repRun").addEventListener("click", async () => {
  if (!state.bytes) return;
  const file = state.file;
  $("#repRun").disabled = true;
  status(T("pdfBusy"));
  try {
    const result = await pdfJob("repairPdf", state.bytes);
    if (state.file !== file) return;
    const blob = new Blob([result.bytes], { type: "application/pdf" });
    const link = $("#repDownload");
    link.href = setUrl("repair", blob);
    link.download = `${baseName(file.name)}-repaired.pdf`;
    link.hidden = false;
    showPdfPreview(link, blob);
    say(T(result.mode === "rebuilt" ? "repRebuilt" : "repClean", { n: result.pages }));
    status("");
  } catch (error) {
    console.error("Repair failed:", error);
    status("");
    say(T(error?.code === "locked" ? "repLocked" : error?.code === "packed" ? "repPacked" : "repFailed"));
  } finally { $("#repRun").disabled = false; }
});
offerSave($("#repDownload"), "repair");
})();
