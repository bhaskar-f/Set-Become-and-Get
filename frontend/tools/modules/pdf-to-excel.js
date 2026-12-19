// Tables in a PDF into an Excel file, in this browser.
(() => {
const { T, $, kb, setUrl, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfError, openPdf, baseName } = window.SetBGetPages;
const { officeJob, renderTable } = window.SetBGetOffice;
const { rows, looksLikeTable } = window.SetBGetPdfText;

const state = { file: null, bytes: null };
const status = (text) => { $("#p2xStatus").textContent = text; };
const say = (text) => { const summary = $("#p2xSummary"); summary.dataset.t = ""; summary.textContent = text; };
dropTarget($("#p2xFile").closest("label"), $("#p2xFile"), async ([file]) => {
  Object.assign(state, { file, bytes: new Uint8Array(await file.arrayBuffer()) });
  $("#p2xEmpty").hidden = true;
  const label = $("#p2xInfo");
  label.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
  label.hidden = false;
  $("#p2xDownload").hidden = true;
  $("#p2xPreview").hidden = true;
  $("#p2xRun").disabled = false;
  status("");
});
$("#p2xRun").addEventListener("click", async () => {
  if (!state.bytes) return;
  const file = state.file;
  $("#p2xRun").disabled = true;
  $("#p2xDownload").hidden = true;
  $("#p2xPreview").hidden = true;
  let pdf = null;
  try {
    pdf = await openPdf(state.bytes);
    const sheets = [];
    let anyText = false;
    for (let n = 1; n <= pdf.count; n++) {
      status(T("p2wPage", { n, total: pdf.count }));
      const page = await pdf.doc.getPage(n);
      const items = (await page.getTextContent()).items;
      page.cleanup();
      if (items.some((item) => item.str && item.str.trim())) anyText = true;
      const table = rows(items);
      if (looksLikeTable(table)) sheets.push({ name: `Page ${n}`, rows: table });
    }
    if (!anyText) { status(""); say(T("p2wNoText")); return; }
    if (!sheets.length) { status(""); say(T("p2xNoTable")); return; }
    const { bytes } = await officeJob("toXlsx", null, { sheets });
    if (state.file !== file) return;
    const link = $("#p2xDownload");
    link.href = setUrl("p2x", new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    link.download = `${baseName(file.name)}.xlsx`;
    link.hidden = false;
    renderTable($("#p2xPreview"), sheets[0].rows, { header: false, limit: 12 });
    $("#p2xPreview").hidden = false;
    say(T("p2xDone", { sheets: sheets.length, rows: sheets.reduce((sum, sheet) => sum + sheet.rows.length, 0) }));
    status("");
  } catch (error) {
    console.error("PDF to Excel failed:", error);
    status("");
    say(pdfError(error));
  } finally { pdf?.close(); $("#p2xRun").disabled = false; }
});
offerSave($("#p2xDownload"), "p2x", () => "document");
})();
