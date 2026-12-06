// Excel or CSV to a printable PDF: columns fitted to the page, the header row on every page. Runs in this browser.
(() => {
const { T, $, $$, kb, toBlob, setUrl, clearPreview, showPdfPreview, dropTarget, offerSave, textParam } = window.SetBGetToolKit;
const { openTable, officeError, sheetPicker, tablePages, stem } = window.SetBGetOffice;
const { pdfJob, pdfError } = window.SetBGetPages;

// Very long sheets make very many pages; past this the person is asked to split the sheet first.
const MAX_ROWS = 20000;
const state = { file: null, sheets: [], sheet: 0, landscape: false };
const status = (text) => { $("#sheetPdfStatus").textContent = text; };
const summary = $("#sheetPdfSummary");

function resetResult() {
  const link = $("#sheetPdfDownload");
  link.hidden = true;
  clearPreview(link);
  status("");
}
function describe() {
  const sheet = state.sheets[state.sheet];
  summary.dataset.t = "";
  summary.textContent = T("viewerRows", { n: sheet.rows.length, count: sheet.rows.length.toLocaleString("en-IN"), cols: sheet.columns });
  $("#sheetPdfRun").disabled = !sheet.rows.length;
  resetResult();
}
function orient(landscape) {
  state.landscape = landscape;
  $$("[data-orient]").forEach((chip) => chip.setAttribute("aria-pressed", String((chip.dataset.orient === "landscape") === landscape)));
  resetResult();
}
$$("[data-orient]").forEach((chip) => chip.addEventListener("click", () => orient(chip.dataset.orient === "landscape")));
$("#sheetPdfHeader").addEventListener("change", resetResult);

dropTarget($("#sheetPdfFile").closest("label"), $("#sheetPdfFile"), async ([file]) => {
  state.file = file;
  $("#sheetPdfRun").disabled = true;
  resetResult();
  status(T("officeOpening"));
  try {
    const { sheets } = await openTable(file);
    if (state.file !== file) return;
    Object.assign(state, { sheets, sheet: 0 });
    $("#sheetPdfEmpty").hidden = true;
    const info = $("#sheetPdfInfo");
    info.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    sheetPicker($("#sheetPdfSheet"), $("#sheetPdfSheetField"), sheets, (index) => { state.sheet = index; describe(); });
    // Many columns read better sideways.
    orient(sheets[0].columns > 7);
    describe();
  } catch (error) {
    console.error("Excel to PDF could not open the file:", error);
    status(officeError(error));
  }
});

$("#sheetPdfRun").addEventListener("click", async () => {
  const sheet = state.sheets[state.sheet];
  if (!sheet?.rows.length) return;
  if (sheet.rows.length > MAX_ROWS) { status(T("sheetPdfTooLong", { max: MAX_ROWS.toLocaleString("en-IN") })); return; }
  const file = state.file;
  $("#sheetPdfRun").disabled = true;
  resetResult();
  status(T("sheetPdfDrawing"));
  try {
    const { pages, pageW, pageH, fontSize } = await tablePages(sheet.rows, { landscape: state.landscape, header: $("#sheetPdfHeader").checked, title: state.sheets.length > 1 ? sheet.name : stem(file.name) });
    const images = [];
    for (const canvas of pages) {
      images.push({ image: new Uint8Array(await (await toBlob(canvas, "image/jpeg", 0.85)).arrayBuffer()), width: pageW, height: pageH });
      canvas.width = 0;
      canvas.height = 0;
    }
    status(T("pdfBusy"));
    const result = await pdfJob("imagesToPdf", null, { pages: images });
    if (state.file !== file) return;
    const blob = new Blob([result.bytes], { type: "application/pdf" });
    const link = $("#sheetPdfDownload");
    link.href = setUrl("sheetPdf", blob);
    link.download = `${stem(file.name)}.pdf`;
    link.hidden = false;
    showPdfPreview(link, blob);
    status(`${T("sheetPdfDone", { n: result.pages, size: kb(blob.size) })}${fontSize < 7 ? ` ${T("sheetPdfSmall")}` : ""}`);
  } catch (error) {
    console.error("Excel to PDF failed:", error);
    status(error?.code && /notExcel|oldXls|notTable|unreadable/.test(error.code) ? officeError(error) : pdfError(error));
  } finally {
    $("#sheetPdfRun").disabled = false;
  }
});
// ?orient=landscape
{
  const asked = textParam("orient", ["portrait", "landscape"]);
  if (asked) orient(asked === "landscape");
}
offerSave($("#sheetPdfDownload"), "sheetPdf");
document.addEventListener("setbget:localechange", () => { if (state.sheets.length) describe(); });
})();
