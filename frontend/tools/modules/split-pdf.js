// Split a PDF: keep chosen pages, or make one file per page or per few pages. Runs in this browser.
(() => {
const { T, $, $$, kb, make, setUrl, clearPreview, showPdfPreview, dropTarget, offerSave, textParam } = window.SetBGetToolKit;
const { parseRanges, chunks, pdfJob, pdfError, openForTool, pageGrid, baseName } = window.SetBGetPages;

const state = { file: null, bytes: null, count: 0, pdf: null, grid: null, mode: "pick", chosen: new Set() };
const status = (text) => { $("#splitStatus").textContent = text; };

function groups() {
  if (state.mode === "each") return chunks(state.count, 1);
  if (state.mode === "every") {
    const size = Math.round(Number($("#splitSize").value));
    return size >= 1 ? chunks(state.count, Math.min(size, state.count)) : null;
  }
  const pages = [...state.chosen].sort((a, b) => a - b);
  return pages.length ? [pages] : null;
}
// The range box and the page pictures show the same choice.
const rangeText = (pages) => {
  const parts = [];
  for (let index = 0; index < pages.length; index++) {
    let end = index;
    while (end + 1 < pages.length && pages[end + 1] === pages[end] + 1) end++;
    parts.push(end > index ? `${pages[index]}-${pages[end]}` : `${pages[index]}`);
    index = end;
  }
  return parts.join(", ");
};
function syncCells() {
  state.grid?.cells.forEach((cell, index) => {
    const on = state.mode !== "pick" || state.chosen.has(index + 1);
    cell.classList.toggle("is-off", !on);
    const box = cell.querySelector("input");
    if (box) { box.checked = state.chosen.has(index + 1); box.hidden = state.mode !== "pick"; }
  });
}
function summarize() {
  resetResult();
  const list = state.count ? groups() : null;
  const summary = $("#splitSummary");
  if (!state.count) return;
  summary.dataset.t = "";
  if (!list) summary.textContent = T(state.mode === "pick" ? "splitChooseSome" : "splitBadSize");
  else if (list.length === 1) summary.textContent = T("splitOneFile", { n: list[0].length });
  else summary.textContent = T("splitManyFiles", { n: list.length });
  $("#splitRun").disabled = !list;
  syncCells();
}
function resetResult() {
  const link = $("#splitDownload");
  link.hidden = true;
  clearPreview(link);
  status("");
}

$$("[data-split]").forEach((chip) => chip.addEventListener("click", () => {
  state.mode = chip.dataset.split;
  $$("[data-split]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  $("#splitPickField").hidden = state.mode !== "pick";
  $("#splitEveryField").hidden = state.mode !== "every";
  summarize();
}));
$("#splitRange").addEventListener("input", () => {
  const pages = parseRanges($("#splitRange").value, state.count);
  $("#splitRange").setAttribute("aria-invalid", String(!pages && $("#splitRange").value.trim() !== ""));
  state.chosen = new Set(pages || []);
  summarize();
});
$("#splitSize").addEventListener("input", summarize);

dropTarget($("#splitFile").closest("label"), $("#splitFile"), async ([file]) => {
  state.pdf?.close();
  state.grid?.stop();
  Object.assign(state, { file: null, bytes: null, count: 0, pdf: null, grid: null, chosen: new Set() });
  $("#splitPages").hidden = true;
  $("#splitRun").disabled = true;
  resetResult();
  status(T("pdfOpening"));
  try {
    const { bytes, info, pdf } = await openForTool(file);
    Object.assign(state, { file, bytes, pdf, count: info.pages.length });
    $("#splitEmpty").hidden = true;
    const label = $("#splitInfo");
    label.textContent = `${file.name} · ${T("pagesCount", { n: state.count })} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    state.grid = pageGrid($("#splitPages"), pdf.doc, state.count, {
      cell(index, cell) {
        const box = make("input", { type: "checkbox", className: "page-pick" });
        box.setAttribute("aria-label", T("pageN", { n: index + 1 }));
        box.addEventListener("change", () => toggle(index + 1, box.checked));
        cell.querySelector(".page-thumb").addEventListener("click", () => { if (state.mode === "pick") toggle(index + 1, !state.chosen.has(index + 1)); });
        cell.prepend(box);
      },
    });
    $("#splitPages").hidden = false;
    status("");
    summarize();
  } catch (error) {
    console.error("Split PDF could not open the file:", error);
    status(pdfError(error));
  }
});
function toggle(page, on) {
  if (on) state.chosen.add(page); else state.chosen.delete(page);
  $("#splitRange").value = rangeText([...state.chosen].sort((a, b) => a - b));
  $("#splitRange").removeAttribute("aria-invalid");
  summarize();
}

$("#splitRun").addEventListener("click", async () => {
  const list = groups();
  if (!state.bytes || !list) return;
  const file = state.file;
  $("#splitRun").disabled = true;
  resetResult();
  status(T("pdfBusy"));
  try {
    const name = baseName(file.name);
    const result = await pdfJob("split", state.bytes, { groups: list.map((group) => group.map((page) => page - 1)), baseName: name });
    if (state.file !== file) return;
    const link = $("#splitDownload");
    const zip = result.kind === "zip";
    const blob = new Blob([result.bytes], { type: zip ? "application/zip" : "application/pdf" });
    link.href = setUrl("split", blob);
    link.download = zip ? `${name}-split.zip` : `${name}-pages.pdf`;
    link.dataset.t = zip ? "downloadZip" : "downloadPdf";
    link.textContent = T(link.dataset.t);
    link.hidden = false;
    if (!zip) showPdfPreview(link, blob);
    status(zip ? T("splitDoneZip", { n: result.files, size: kb(blob.size) }) : T("splitDonePdf", { n: result.pages, size: kb(blob.size) }));
  } catch (error) {
    console.error("Split PDF failed:", error);
    status(pdfError(error));
  } finally {
    $("#splitRun").disabled = !groups();
  }
});
// ?mode=each opens with "every page separately" chosen.
{
  const mode = textParam("mode", ["pick", "each", "every"]);
  if (mode) $(`[data-split="${mode}"]`).click();
}
offerSave($("#splitDownload"), "split");
document.addEventListener("setbget:localechange", () => { if (state.count) summarize(); });
})();
