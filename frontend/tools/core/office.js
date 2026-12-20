/* Word and Excel helpers shared by the office tools: run jobs in the background worker, show a table that
   can be searched, and draw a table onto printable pages. Everything stays in this browser. */
(() => {
const kit = window.SetBGetToolKit;
const { T, make } = kit;

/* ---------- Background jobs ---------- */
let worker = null;
let nextId = 1;
const waiting = new Map();
function officeWorker() {
  if (worker) return worker;
  worker = new Worker("/tools/workers/office.worker.js");
  worker.onmessage = ({ data }) => {
    const job = waiting.get(data.id);
    if (!job) return;
    waiting.delete(data.id);
    if (data.error) job.reject(Object.assign(new Error(data.error.message), { code: data.error.code }));
    else job.resolve(data.result);
  };
  worker.onerror = (event) => {
    event.preventDefault?.();
    for (const job of waiting.values()) job.reject(Object.assign(new Error("worker-failed"), { code: "load" }));
    waiting.clear();
    worker = null;
  };
  return worker;
}
function officeJob(op, bytes, args = {}) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    const copy = bytes ? bytes.slice() : null;
    officeWorker().postMessage({ id, op, bytes: copy, args }, copy ? [copy.buffer] : []);
  });
}
function officeError(error) {
  const code = error?.code || "";
  if (code === "notWord") return T("officeNotWord");
  if (code === "notExcel") return T("officeNotExcel");
  if (code === "load") return T("pdfErrLoad");
  if (code === "oldXls") return T("officeOldXls");
  if (code === "notTable") return T("officeNotTable");
  return T("officeUnreadable");
}
// What kind of table file this is: "xlsx", "ods" (Google Sheets, LibreOffice), "csv", or null (old .xls cannot be read here).
function tableKind(file) {
  if (/\.xlsx$/i.test(file.name) || file.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") return "xlsx";
  if (/\.ods$/i.test(file.name) || file.type === "application/vnd.oasis.opendocument.spreadsheet") return "ods";
  if (/\.(csv|tsv|txt)$/i.test(file.name) || /^text\/(csv|plain|tab-separated-values)$/.test(file.type)) return "csv";
  return null;
}
// Reads an Excel or CSV file into sheets of rows. Old .xls and .doc files get their own message.
async function openTable(file) {
  const kind = tableKind(file);
  if (!kind) throw Object.assign(new Error("not-table"), { code: /\.xls$/i.test(file.name) ? "oldXls" : "notTable" });
  return { kind, ...(await officeJob("table", new Uint8Array(await file.arrayBuffer()), { kind })) };
}
// A sheet picker: fills the select with sheet names and shows it only when there is more than one sheet.
function sheetPicker(select, field, sheets, onPick) {
  select.replaceChildren(...sheets.map((sheet, index) => new Option(`${sheet.name} (${sheet.rows.length})`, String(index))));
  field.hidden = sheets.length < 2;
  select.onchange = () => onPick(Number(select.value));
}
const stem = (name) => (String(name).replace(/\.[a-z0-9]+$/i, "").replace(/[\\/:*?"<>|]+/g, "-").trim() || "table").slice(0, 80);

/* ---------- A table on the page ---------- */
// Shows rows as an HTML table (text only, never HTML from the file), at most `limit` rows at a time.
function renderTable(container, rows, { header = true, limit = 500, numbers = [] } = {}) {
  const columns = Math.max(0, ...rows.map((row) => row.length));
  const table = make("table", { className: "office-table" });
  const body = make("tbody");
  const shown = rows.slice(0, limit);
  if (header && shown.length) {
    const head = make("thead");
    head.append(make("tr", {}, [make("th", { textContent: "#" }), ...Array.from({ length: columns }, (_, c) => make("th", { textContent: shown[0][c] ?? "" }))]));
    table.append(head);
  }
  (header ? shown.slice(1) : shown).forEach((row, index) => {
    const number = numbers[index + (header ? 1 : 0)] ?? index + (header ? 2 : 1);
    body.append(make("tr", {}, [make("td", { className: "office-row-number", textContent: String(number) }), ...Array.from({ length: columns }, (_, c) => make("td", { textContent: row[c] ?? "" }))]));
  });
  table.append(body);
  container.replaceChildren(table);
  return { shown: shown.length, total: rows.length };
}

/* ---------- A table drawn on printable pages ---------- */
// Draws rows onto A4 pages (portrait or landscape) with the header row repeated, columns sized to their
// text and shrunk to fit the page width. Returns canvases, one per page, at `dpi`.
async function tablePages(rows, { landscape = false, dpi = 150, header = true, title = "" } = {}) {
  const family = '"Noto Sans", "Noto Sans Devanagari", "Noto Sans Bengali", sans-serif';
  const sample = rows.slice(0, 200).flat().join(" ");
  await Promise.all(["Noto Sans", "Noto Sans Devanagari", "Noto Sans Bengali"].map((name) => document.fonts?.load?.(`400 12px "${name}"`, sample || "a")?.catch(() => {})));
  const scale = dpi / 72;
  const [pageW, pageH] = landscape ? [842, 595] : [595, 842];
  const margin = 28;
  const usable = pageW - margin * 2;
  const columns = Math.max(1, ...rows.map((row) => row.length));
  const measure = make("canvas").getContext("2d");
  // Natural width of each column at 9 pt, capped so one long cell cannot take the page.
  measure.font = `400 9px ${family}`;
  const natural = Array.from({ length: columns }, (_, c) => Math.min(220, Math.max(18, ...rows.slice(0, 1000).map((row) => measure.measureText(String(row[c] ?? "")).width + 8))));
  const total = natural.reduce((sum, width) => sum + width, 0);
  // Shrink the font with the columns, but not below 5 pt; very wide tables wrap text in cells instead.
  const fit = Math.min(1, usable / total);
  const size = Math.max(5, 9 * fit);
  // Columns keep their share and together fill the page width.
  const widths = natural.map((width) => (width * usable) / total);
  const lineHeight = size * 1.3;
  const font = (weight) => `${weight} ${size}px ${family}`;
  // Cell text broken into lines that fit its column.
  const linesOf = (text, width, weight) => {
    measure.font = font(weight);
    const out = [];
    for (const part of String(text ?? "").split("\n")) {
      let line = "";
      for (const word of part.split(/(\s+)/)) {
        const next = line + word;
        if (measure.measureText(next).width <= width - 6 || !line) line = next;
        else { out.push(line.trimEnd()); line = word.trimStart(); }
        // A single word wider than the column is cut by characters.
        while (measure.measureText(line).width > width - 6 && line.length > 1) {
          let cut = line.length - 1;
          while (cut > 1 && measure.measureText(line.slice(0, cut)).width > width - 6) cut--;
          out.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      }
      out.push(line);
    }
    return out.slice(0, 6);
  };
  const headRow = header ? rows[0] || [] : null;
  const bodyRows = header ? rows.slice(1) : rows;
  const pages = [];
  let canvas, context, y;
  const startPage = () => {
    canvas = make("canvas", { width: Math.round(pageW * scale), height: Math.round(pageH * scale) });
    context = canvas.getContext("2d");
    context.scale(scale, scale);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, pageW, pageH);
    context.textBaseline = "top";
    y = margin;
    if (title) {
      context.fillStyle = "#555555";
      context.font = `400 8px ${family}`;
      context.fillText(`${title} · ${pages.length + 1}`, margin, margin - 16);
    }
    if (headRow) drawRow(headRow, true);
  };
  const drawRow = (row, bold) => {
    const cells = widths.map((width, c) => linesOf(row[c], width, bold ? 700 : 400));
    const height = Math.max(1, ...cells.map((lines) => lines.length)) * lineHeight + 4;
    if (bold) { context.fillStyle = "#eeeeee"; context.fillRect(margin, y, usable, height); }
    let x = margin;
    context.strokeStyle = "#999999";
    context.lineWidth = 0.4;
    cells.forEach((lines, c) => {
      context.strokeRect(x, y, widths[c], height);
      context.fillStyle = "#111111";
      context.font = font(bold ? 700 : 400);
      lines.forEach((line, index) => context.fillText(line, x + 3, y + 2 + index * lineHeight));
      x += widths[c];
    });
    y += height;
    return height;
  };
  startPage();
  for (const row of bodyRows) {
    const cells = widths.map((width, c) => linesOf(row[c], width, 400));
    const height = Math.max(1, ...cells.map((lines) => lines.length)) * lineHeight + 4;
    if (y + height > pageH - margin) { pages.push(canvas); startPage(); }
    drawRow(row, false);
  }
  pages.push(canvas);
  return { pages, pageW, pageH, fontSize: Math.round(size * 10) / 10 };
}

window.SetBGetOffice = { officeJob, officeError, tableKind, openTable, sheetPicker, stem, renderTable, tablePages };
})();
