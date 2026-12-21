// Open an Excel or CSV file and search its rows. Runs in this browser; nothing is uploaded.
(() => {
const { T, $, kb, debounce, dropTarget } = window.SetBGetToolKit;
const { openTable, officeError, sheetPicker, renderTable } = window.SetBGetOffice;

const PAGE = 500;
const state = { file: null, sheets: [], sheet: 0, limit: PAGE };
const summary = $("#viewerSummary");
const say = (text) => { summary.dataset.t = ""; summary.textContent = text; };

// Rows that contain the search words (all of them, in any column, ignoring case), with their row numbers.
function matches() {
  const rows = state.sheets[state.sheet]?.rows || [];
  const header = $("#viewerHeader").checked;
  const words = $("#viewerSearch").value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const out = [], numbers = [];
  if (header && rows.length) { out.push(rows[0]); numbers.push(1); }
  rows.forEach((row, index) => {
    if (header && index === 0) return;
    if (words.length) {
      const text = row.join(" ").toLocaleLowerCase();
      if (!words.every((word) => text.includes(word))) return;
    }
    out.push(row);
    numbers.push(index + 1);
  });
  return { out, numbers, header, searching: words.length > 0 };
}
function show() {
  const sheet = state.sheets[state.sheet];
  if (!sheet) return;
  const { out, numbers, header, searching } = matches();
  const found = out.length - (header && out.length ? 1 : 0);
  const { shown } = renderTable($("#viewerTable"), out, { header, limit: state.limit + (header ? 1 : 0), numbers });
  $("#viewerTable").hidden = false;
  const visible = Math.max(0, shown - (header ? 1 : 0));
  $("#viewerMore").hidden = visible >= found;
  if (searching) say(found ? T("viewerFound", { n: found, count: found.toLocaleString("en-IN") }) : T("viewerNone"));
  else say(T("viewerRows", { n: found, count: found.toLocaleString("en-IN"), cols: sheet.columns }));
  if (visible < found) summary.textContent += ` ${T("viewerShowing", { count: visible.toLocaleString("en-IN") })}`;
}
const rerun = debounce(() => { state.limit = PAGE; show(); }, 150);
$("#viewerSearch").addEventListener("input", rerun);
$("#viewerHeader").addEventListener("change", () => { state.limit = PAGE; show(); });
$("#viewerMore").addEventListener("click", () => { state.limit += PAGE; show(); });

dropTarget($("#viewerFile").closest("label"), $("#viewerFile"), async ([file]) => {
  state.file = file;
  say(T("officeOpening"));
  try {
    const { sheets } = await openTable(file);
    if (state.file !== file) return;
    Object.assign(state, { sheets, sheet: 0, limit: PAGE });
    $("#viewerEmpty").hidden = true;
    const info = $("#viewerInfo");
    info.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    sheetPicker($("#viewerSheet"), $("#viewerSheetField"), sheets, (index) => { state.sheet = index; state.limit = PAGE; show(); });
    $("#viewerSearch").disabled = false;
    show();
    // Not on a touch screen: the keyboard would cover the sheet that was just opened.
    if (matchMedia("(pointer: fine)").matches) $("#viewerSearch").focus();
  } catch (error) {
    console.error("Excel viewer could not open the file:", error);
    $("#viewerTable").hidden = true;
    $("#viewerMore").hidden = true;
    say(officeError(error));
  }
});
// ?q=12345 fills the search box (a job page can pass a roll number pattern; the file still comes from you).
{
  const query = new URLSearchParams(location.search).get("q");
  if (query) $("#viewerSearch").value = query.slice(0, 100);
}
document.addEventListener("setbget:localechange", () => { if (state.sheets.length) show(); });
})();
