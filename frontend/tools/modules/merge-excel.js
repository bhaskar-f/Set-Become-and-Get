// Join several Excel or CSV files into one Excel file. Runs in this browser; nothing is uploaded.
(() => {
const { T, $, $$, make, kb, setUrl, clearPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { openTable, officeJob, officeError } = window.SetBGetOffice;

const state = { items: [], mode: "stack" };
const status = (text) => { $("#mxStatus").textContent = text; };

function resetResult() { const link = $("#mxDownload"); link.hidden = true; clearPreview(link); }
function draw() {
  $("#mxList").replaceChildren(...state.items.map((item, index) => {
    const move = (by) => { const to = index + by; if (to < 0 || to >= state.items.length) return; state.items.splice(to, 0, state.items.splice(index, 1)[0]); resetResult(); draw(); };
    const button = (label, aria, onClick, disabled) => { const element = make("button", { type: "button", className: "tool-chip", textContent: label, disabled }); element.setAttribute("aria-label", aria); element.addEventListener("click", onClick); return element; };
    const rows = item.sheets.reduce((sum, sheet) => sum + sheet.rows.length, 0);
    return make("li", { className: "mx-file" }, [
      make("span", { className: "mx-name", textContent: `${item.name} · ${T("xeRowsShort", { n: rows.toLocaleString("en-IN") })} · ${kb(item.size)} KB` }),
      button("↑", T("mxUp"), () => move(-1), index === 0),
      button("↓", T("mxDown"), () => move(1), index === state.items.length - 1),
      button("×", T("mxRemove"), () => { state.items.splice(index, 1); resetResult(); draw(); }, false),
    ]);
  }));
  $("#mxRun").disabled = state.items.length < 2;
  $("#mxHeaderRow").hidden = $("#mxSourceRow").hidden = state.mode !== "stack";
}
dropTarget($("#mxFile").closest("label"), $("#mxFile"), async (files) => {
  resetResult();
  status(T("officeOpening"));
  try {
    for (const file of files) {
      const { sheets } = await openTable(file);
      state.items.push({ name: file.name, size: file.size, sheets });
    }
    status("");
    draw();
  } catch (error) {
    console.error("Merge Excel could not open a file:", error);
    status(officeError(error));
  }
});
$$("[data-mx-mode]").forEach((chip) => chip.addEventListener("click", () => {
  state.mode = chip.dataset.mxMode;
  $$("[data-mx-mode]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  resetResult();
  draw();
}));
$("#mxRun").addEventListener("click", async () => {
  $("#mxRun").disabled = true;
  resetResult();
  status(T("pdfBusy"));
  try {
    const files = state.items.map((item) => ({ name: item.name, sheets: item.sheets.map((sheet) => ({ name: sheet.name, rows: sheet.rows })) }));
    const result = await officeJob("mergeTables", null, { files, mode: state.mode, header: $("#mxHeader").checked, sourceColumn: $("#mxSource").checked });
    const blob = new Blob([result.bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const link = $("#mxDownload");
    link.href = setUrl("mergexl", blob);
    link.download = "merged.xlsx";
    link.hidden = false;
    link.scrollIntoView({ behavior: "smooth", block: "center" });
    status(state.mode === "stack" ? T("mxDoneRows", { n: result.rows.toLocaleString("en-IN"), size: kb(blob.size) }) : T("mxDoneSheets", { n: result.sheets, size: kb(blob.size) }));
  } catch (error) {
    console.error("Merge Excel failed:", error);
    status(officeError(error));
  } finally { $("#mxRun").disabled = state.items.length < 2; }
});
offerSave($("#mxDownload"), "mergexl");
document.addEventListener("setbget:localechange", () => draw());
draw();
})();
