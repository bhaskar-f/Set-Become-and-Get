// Change cells of an Excel or CSV file and save it again. Runs in this browser; nothing is uploaded.
(() => {
const { T, $, kb, setUrl, clearPreview, dropTarget, offerSave, make } = window.SetBGetToolKit;
const { openTable, officeJob, officeError, sheetPicker, stem } = window.SetBGetOffice;

const PAGE = 300;
const state = { file: null, bytes: null, kind: null, sheets: [], sheet: 0, edits: [], extra: {}, limit: PAGE, selected: null };
const status = (text) => { $("#xeStatus").textContent = text; };
const summary = $("#xeSummary");
const say = (text) => { summary.dataset.t = ""; summary.textContent = text; };
const columnName = (index) => { let name = ""; for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name; return name; };

// The value of a cell now: the last change to it, else what the file had.
function valueAt(sheet, row, col) {
  for (let at = state.edits.length - 1; at >= 0; at--) {
    const edit = state.edits[at];
    if (edit.sheet === sheet && edit.row === row && edit.col === col) return { value: edit.value, edited: true };
  }
  return { value: state.sheets[sheet].rows[row]?.[col] ?? "", edited: false };
}
const rowCount = () => Math.max(state.sheets[state.sheet].rows.length, state.extra[state.sheet] || 0);
const colCount = () => Math.max(1, state.sheets[state.sheet].columns, ...state.edits.filter((edit) => edit.sheet === state.sheet).map((edit) => edit.col + 1));

function draw() {
  const sheet = state.sheets[state.sheet];
  if (!sheet) return;
  const rows = Math.min(rowCount(), state.limit);
  const cols = colCount();
  const head = make("tr", {}, [make("th", { textContent: "" }), ...Array.from({ length: cols }, (_, c) => make("th", { textContent: columnName(c) }))]);
  const body = make("tbody");
  for (let r = 0; r < rows; r++) {
    const tr = make("tr", {}, [make("td", { className: "office-row-number", textContent: String(r + 1) })]);
    for (let c = 0; c < cols; c++) {
      const { value, edited } = valueAt(state.sheet, r, c);
      const td = make("td", { textContent: value, tabIndex: 0, className: `xe-cell${edited ? " is-edited" : ""}${state.selected && state.selected.r === r && state.selected.c === c ? " is-selected" : ""}` });
      td.dataset.r = r; td.dataset.c = c;
      td.setAttribute("aria-label", `${columnName(c)}${r + 1}: ${value}`);
      tr.append(td);
    }
    body.append(tr);
  }
  const table = make("table", { className: "office-table" }, [make("thead", {}, [head]), body]);
  const wrap = $("#xeGrid");
  const keep = [wrap.scrollLeft, wrap.scrollTop];
  wrap.replaceChildren(table);
  [wrap.scrollLeft, wrap.scrollTop] = keep;
  wrap.hidden = false;
  $("#xeMore").hidden = rows >= rowCount();
  const changed = state.edits.length;
  say(T("xeRows", { n: rowCount().toLocaleString("en-IN"), cols }) + (changed ? ` ${T("xeChanged", { n: changed })}` : ""));
  $("#xeUndo").disabled = !changed;
  $("#xeSave").disabled = !changed;
}

function select(r, c, focus = true) {
  state.selected = { r, c };
  $("#xeBar").hidden = false;
  $("#xeRef").textContent = `${columnName(c)}${r + 1}`;
  $("#xeValue").value = valueAt(state.sheet, r, c).value;
  draw();
  if (focus) $("#xeValue").focus();
}
$("#xeGrid").addEventListener("click", (event) => {
  const cell = event.target.closest(".xe-cell");
  if (cell) select(Number(cell.dataset.r), Number(cell.dataset.c));
});
$("#xeGrid").addEventListener("keydown", (event) => {
  const cell = event.target.closest(".xe-cell");
  if (!cell) return;
  const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
  const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
  if (event.key === "Enter") { event.preventDefault(); select(r, c); return; }
  if (!move) return;
  event.preventDefault();
  const nr = Math.max(0, Math.min(rowCount() - 1, Math.min(state.limit - 1, r + move[0]))), nc = Math.max(0, Math.min(colCount() - 1, c + move[1]));
  state.selected = { r: nr, c: nc };
  draw();
  $("#xeGrid").querySelector(`.xe-cell[data-r="${nr}"][data-c="${nc}"]`)?.focus();
});

function setValue(value) {
  if (!state.selected) return;
  const { r, c } = state.selected;
  const before = valueAt(state.sheet, r, c).value;
  if (value === before) return;
  state.edits.push({ sheet: state.sheet, row: r, col: c, value, before });
  resetResult();
  select(r, c, false);
  $("#xeGrid").querySelector(`.xe-cell[data-r="${r}"][data-c="${c}"]`)?.focus();
}
$("#xeSet").addEventListener("click", () => setValue($("#xeValue").value));
$("#xeValue").addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); setValue($("#xeValue").value); } });
$("#xeClear").addEventListener("click", () => { $("#xeValue").value = ""; setValue(""); });
$("#xeUndo").addEventListener("click", () => { state.edits.pop(); resetResult(); if (state.selected) select(state.selected.r, state.selected.c, false); else draw(); });
$("#xeMore").addEventListener("click", () => { state.limit += PAGE; draw(); });
$("#xeAddRow").addEventListener("click", () => {
  const next = rowCount();
  state.extra[state.sheet] = next + 1;
  state.limit = Math.max(state.limit, next + 1);
  select(next, 0);
  $("#xeGrid").scrollTop = $("#xeGrid").scrollHeight;
});

function resetResult() {
  const link = $("#xeDownload");
  link.hidden = true;
  clearPreview(link);
}

dropTarget($("#xeFile").closest("label"), $("#xeFile"), async ([file]) => {
  state.file = file;
  resetResult();
  status("");
  say(T("officeOpening"));
  try {
    const { kind, sheets } = await openTable(file);
    if (state.file !== file) return;
    state.bytes = new Uint8Array(await file.arrayBuffer());
    Object.assign(state, { kind, sheets, sheet: 0, edits: [], extra: {}, limit: PAGE, selected: null });
    $("#xeEmpty").hidden = true;
    const info = $("#xeInfo");
    info.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    $("#xeBar").hidden = true;
    $("#xeAddRow").disabled = false;
    sheetPicker($("#xeSheet"), $("#xeSheetField"), sheets, (index) => { state.sheet = index; state.limit = PAGE; state.selected = null; $("#xeBar").hidden = true; draw(); });
    draw();
  } catch (error) {
    console.error("Excel editor could not open the file:", error);
    $("#xeGrid").hidden = true;
    say(officeError(error));
  }
});

$("#xeSave").addEventListener("click", async () => {
  if (!state.edits.length) return;
  const file = state.file;
  $("#xeSave").disabled = true;
  status(T("pdfBusy"));
  try {
    let bytes, type, extension;
    if (state.kind === "csv") {
      const rows = state.sheets[0].rows.map((row) => row.slice());
      for (let r = 0; r < rowCount(); r++) rows[r] = rows[r] || [];
      for (const edit of state.edits) { rows[edit.row] = rows[edit.row] || []; while (rows[edit.row].length < edit.col) rows[edit.row].push(""); rows[edit.row][edit.col] = edit.value; }
      for (const row of rows) for (let c = 0; c < row.length; c++) if (row[c] === undefined) row[c] = "";
      bytes = (await officeJob("toCsv", null, { rows })).bytes;
      type = "text/csv;charset=utf-8";
      extension = "csv";
    } else if (state.kind === "ods") {
      // A Google Sheets / LibreOffice file is saved as an Excel file, which Google Sheets opens too.
      const sheets = state.sheets.map((sheet, index) => {
        const rows = sheet.rows.map((row) => row.slice());
        for (const edit of state.edits.filter((item) => item.sheet === index)) { rows[edit.row] = rows[edit.row] || []; while (rows[edit.row].length < edit.col) rows[edit.row].push(""); rows[edit.row][edit.col] = edit.value; }
        for (let r = 0; r < rows.length; r++) { rows[r] = rows[r] || []; for (let c = 0; c < rows[r].length; c++) if (rows[r][c] === undefined) rows[r][c] = ""; }
        return { name: sheet.name, rows };
      });
      bytes = (await officeJob("toXlsx", null, { sheets })).bytes;
      type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      extension = "xlsx";
    } else {
      bytes = (await officeJob("editXlsx", state.bytes, { edits: state.edits.map(({ sheet, row, col, value }) => ({ sheet, row, col, value })) })).bytes;
      type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      extension = "xlsx";
    }
    if (state.file !== file) return;
    const blob = new Blob([bytes], { type });
    const link = $("#xeDownload");
    link.href = setUrl("sheetedit", blob);
    link.download = `${stem(file.name)}-edited.${extension}`;
    link.hidden = false;
    link.scrollIntoView({ behavior: "smooth", block: "center" });
    status(T("xeSaved", { n: state.edits.length, size: kb(blob.size) }));
  } catch (error) {
    console.error("Excel editor could not save:", error);
    status(officeError(error));
  } finally { $("#xeSave").disabled = !state.edits.length; }
});

offerSave($("#xeDownload"), "sheetedit");
document.addEventListener("setbget:localechange", () => { if (state.sheets.length) draw(); });
})();
