// Pull the pictures out of a PDF, in this browser.
(() => {
const { T, $, kb, setUrl, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, baseName } = window.SetBGetPages;

const state = { file: null, bytes: null };
const status = (text) => { $("#imgsStatus").textContent = text; };
const say = (text) => { const summary = $("#imgsSummary"); summary.dataset.t = ""; summary.textContent = text; };
dropTarget($("#imgsFile").closest("label"), $("#imgsFile"), async ([file]) => {
  Object.assign(state, { file, bytes: new Uint8Array(await file.arrayBuffer()) });
  $("#imgsEmpty").hidden = true;
  const label = $("#imgsInfo");
  label.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
  label.hidden = false;
  $("#imgsDownload").hidden = true;
  $("#imgsRun").disabled = false;
  status("");
});
$("#imgsRun").addEventListener("click", async () => {
  if (!state.bytes) return;
  const file = state.file;
  $("#imgsRun").disabled = true;
  $("#imgsDownload").hidden = true;
  status(T("pdfBusy"));
  try {
    const result = await pdfJob("extractImages", state.bytes, {});
    if (state.file !== file) return;
    const link = $("#imgsDownload");
    const zip = result.kind === "zip";
    link.href = setUrl("pdf-images", new Blob([result.bytes], { type: zip ? "application/zip" : /\.png$/.test(result.name) ? "image/png" : "image/jpeg" }));
    link.download = zip ? `${baseName(file.name)}-pictures.zip` : `${baseName(file.name)}-${result.name}`;
    link.hidden = false;
    say(T(result.count === 1 ? "imgsFoundOne" : "imgsFound", { n: result.count }));
    status(result.skipped ? T("imgsSkipped", { n: result.skipped }) : "");
  } catch (error) {
    console.error("Pictures could not be taken out:", error);
    status("");
    say(error?.code === "none" ? T("imgsNone") : pdfError(error));
  } finally { $("#imgsRun").disabled = false; }
});
offerSave($("#imgsDownload"), "pdf-images");
})();
