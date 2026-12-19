// See, change or remove a PDF's details (title, author, the program that made it, dates), in this browser.
(() => {
const { T, $, kb, setUrl, clearPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, baseName } = window.SetBGetPages;

const state = { file: null, bytes: null };
const status = (text) => { $("#infoStatus").textContent = text; };
const boxes = { title: "#infoTitleBox", author: "#infoAuthorBox", subject: "#infoSubjectBox", keywords: "#infoKeywordsBox" };
// A PDF date "D:20260105143000+05'30'" shown as 2026-01-05.
const day = (value) => { const m = /D:(\d{4})(\d{2})(\d{2})/.exec(value || ""); return m ? `${m[1]}-${m[2]}-${m[3]}` : ""; };
function fill(info) {
  for (const [key, id] of Object.entries(boxes)) $(id).value = info[key] || "";
  const other = [info.creator && `${T("infoCreator")}: ${info.creator}`, info.producer && `${T("infoProducer")}: ${info.producer}`, day(info.created) && `${T("infoCreated")}: ${day(info.created)}`, day(info.modified) && `${T("infoModified")}: ${day(info.modified)}`, info.xmp && T("infoXmp")].filter(Boolean);
  $("#infoOther").textContent = other.length ? other.join(" · ") : T("infoNoOther");
}
function resetResult() { const link = $("#infoDownload"); link.hidden = true; clearPreview(link); }
dropTarget($("#infoFile").closest("label"), $("#infoFile"), async ([file]) => {
  Object.assign(state, { file: null, bytes: null });
  $("#infoForm").hidden = true;
  resetResult();
  status(T("pdfOpening"));
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = await pdfJob("pdfInfo", bytes);
    Object.assign(state, { file, bytes });
    $("#infoEmpty").hidden = true;
    const label = $("#infoInfo");
    label.textContent = `${file.name} · ${T("pagesCount", { n: info.pages })} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    fill(info);
    $("#infoForm").hidden = false;
    status("");
  } catch (error) {
    console.error("Details could not be read:", error);
    status(pdfError(error));
  }
});
async function run(args, doneKey) {
  if (!state.bytes) return;
  const file = state.file;
  resetResult();
  status(T("pdfBusy"));
  try {
    const result = await pdfJob("setPdfInfo", state.bytes, args);
    if (state.file !== file) return;
    state.bytes = result.bytes;
    fill(result.info);
    const link = $("#infoDownload");
    link.href = setUrl("info", new Blob([result.bytes], { type: "application/pdf" }));
    link.download = `${baseName(file.name)}-details.pdf`;
    link.hidden = false;
    status(T(doneKey));
  } catch (error) {
    console.error("Details could not be saved:", error);
    status(pdfError(error));
  }
}
$("#infoSave").addEventListener("click", () => run({ fields: Object.fromEntries(Object.entries(boxes).map(([key, id]) => [key, $(id).value.trim()])) }, "infoDone"));
$("#infoClear").addEventListener("click", () => run({ clear: true }, "infoCleared"));
offerSave($("#infoDownload"), "info");
document.addEventListener("setbget:localechange", () => { if (state.bytes) pdfJob("pdfInfo", state.bytes).then(fill).catch(() => {}); });
})();
