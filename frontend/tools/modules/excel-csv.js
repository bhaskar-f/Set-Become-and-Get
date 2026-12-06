// Excel to CSV and CSV to Excel. Runs in this browser; nothing is uploaded.
(() => {
const { T, $, kb, setUrl, clearPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { openTable, officeJob, officeError, sheetPicker, renderTable, stem } = window.SetBGetOffice;

const state = { file: null, kind: null, sheets: [], sheet: 0 };
const status = (text) => { $("#csvStatus").textContent = text; };
const summary = $("#csvSummary");

function resetResult() {
  const link = $("#csvDownload");
  link.hidden = true;
  clearPreview(link);
  status("");
}
function describe() {
  const sheet = state.sheets[state.sheet];
  summary.dataset.t = "";
  summary.textContent = T(state.kind === "csv" ? "csvToExcel" : "excelToCsv", { n: sheet.rows.length, count: sheet.rows.length.toLocaleString("en-IN"), cols: sheet.columns });
  renderTable($("#csvPreview"), sheet.rows, { header: false, limit: 20 });
  $("#csvPreview").hidden = false;
  resetResult();
}

dropTarget($("#csvFile").closest("label"), $("#csvFile"), async ([file]) => {
  state.file = file;
  $("#csvRun").disabled = true;
  resetResult();
  status(T("officeOpening"));
  try {
    const { kind, sheets } = await openTable(file);
    if (state.file !== file) return;
    Object.assign(state, { kind, sheets, sheet: 0 });
    $("#csvEmpty").hidden = true;
    const info = $("#csvInfo");
    info.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    // A CSV has one table, which becomes one Excel sheet; an Excel file is converted one sheet at a time.
    sheetPicker($("#csvSheet"), $("#csvSheetField"), kind === "csv" ? [] : sheets, (index) => { state.sheet = index; describe(); });
    const run = $("#csvRun");
    run.dataset.t = kind === "csv" ? "csvMakeExcel" : "csvMakeCsv";
    run.textContent = T(run.dataset.t);
    run.disabled = false;
    describe();
  } catch (error) {
    console.error("Excel and CSV could not open the file:", error);
    $("#csvPreview").hidden = true;
    status(officeError(error));
  }
});

$("#csvRun").addEventListener("click", async () => {
  const sheet = state.sheets[state.sheet];
  if (!sheet) return;
  const file = state.file;
  $("#csvRun").disabled = true;
  resetResult();
  try {
    const name = stem(file.name);
    let blob, filename;
    if (state.kind === "csv") {
      const { bytes } = await officeJob("toXlsx", null, { sheets: [{ name: name.slice(0, 31), rows: sheet.rows }] });
      blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      filename = `${name}.xlsx`;
    } else {
      const { bytes } = await officeJob("toCsv", null, { rows: sheet.rows });
      blob = new Blob([bytes], { type: "text/csv;charset=utf-8" });
      filename = state.sheets.length > 1 ? `${name}-${stem(sheet.name)}.csv` : `${name}.csv`;
    }
    if (state.file !== file) return;
    const link = $("#csvDownload");
    link.href = setUrl("csv", blob);
    link.download = filename;
    link.hidden = false;
    status(T("csvDone", { name: filename, size: kb(blob.size) }));
  } catch (error) {
    console.error("Excel and CSV failed:", error);
    status(officeError(error));
  } finally {
    $("#csvRun").disabled = false;
  }
});
offerSave($("#csvDownload"), "csv");
document.addEventListener("setbget:localechange", () => { if (state.sheets.length) describe(); });
})();
