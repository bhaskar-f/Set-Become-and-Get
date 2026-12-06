// Reorder, turn or remove PDF pages. Runs in this browser; the text of the PDF is kept.
(() => {
const { T, $, kb, make, setUrl, clearPreview, showPdfPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, openForTool, drawPage, baseName } = window.SetBGetPages;

// pages: the working order, each { index (in the original), rotate (added turn), removed, canvas }
const state = { file: null, bytes: null, pdf: null, pages: [], original: [] };
const status = (text) => { $("#organizeStatus").textContent = text; };
let observer = null;
// Line icons for the buttons under each page (the text font has no rotate arrows).
const ICONS = {
  turnLeft: '<path d="M4 4v6h6"></path><path d="M4.5 10A8 8 0 1 1 6 17"></path>',
  turnRight: '<path d="M20 4v6h-6"></path><path d="M19.5 10A8 8 0 1 0 18 17"></path>',
  earlier: '<path d="M15 5l-7 7 7 7"></path>',
  later: '<path d="M9 5l7 7-7 7"></path>',
  remove: '<path d="M6 6l12 12M18 6L6 18"></path>',
  restore: '<path d="M4 4v6h6"></path><path d="M4.5 10A8 8 0 1 1 6 17"></path>',
};

function resetResult() {
  const link = $("#organizeDownload");
  link.hidden = true;
  clearPreview(link);
  status("");
}
function summarize() {
  const kept = state.pages.filter((page) => !page.removed).length;
  const removed = state.pages.length - kept;
  const summary = $("#organizeSummary");
  summary.dataset.t = "";
  summary.textContent = removed ? T("organizeKeptRemoved", { n: kept, removed }) : T("pagesCount", { n: kept });
  $("#organizeRun").disabled = kept === 0;
  if (!kept) summary.textContent = T("organizeNoneLeft");
}

function cellFor(page, position) {
  const thumb = make("div", { className: "page-thumb" });
  thumb.style.minHeight = "170px";
  if (page.canvas) { page.canvas.style.transform = `rotate(${page.rotate}deg)`; thumb.append(page.canvas); }
  const number = make("span", { className: "page-number", textContent: T("pageN", { n: page.index + 1 }) });
  const name = T("pageN", { n: page.index + 1 });
  const button = (icon, label, action, disabled = false) => {
    const element = make("button", { type: "button", disabled });
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = ICONS[icon];
    element.append(svg);
    element.setAttribute("aria-label", `${T(label)}: ${name}`);
    element.title = T(label);
    element.addEventListener("click", () => { action(); render(); resetResult(); });
    return element;
  };
  const tools = make("div", { className: "page-cell-tools" }, [
    button("turnLeft", "turnLeft", () => { page.rotate -= 90; }, page.removed),
    button("turnRight", "turnRight", () => { page.rotate += 90; }, page.removed),
    button("earlier", "moveEarlier", () => { [state.pages[position - 1], state.pages[position]] = [state.pages[position], state.pages[position - 1]]; }, position === 0),
    button("later", "moveLater", () => { [state.pages[position + 1], state.pages[position]] = [state.pages[position], state.pages[position + 1]]; }, position === state.pages.length - 1),
    button(page.removed ? "restore" : "remove", page.removed ? "restorePage" : "remove", () => { page.removed = !page.removed; }),
  ]);
  const cell = make("div", { className: `page-cell${page.removed ? " is-off" : ""}` }, [thumb, number, tools]);
  cell.dataset.index = page.index;
  if (!page.canvas && observer) observer.observe(cell);
  return cell;
}
function render() {
  const focused = document.activeElement?.closest?.(".page-cell") ? [document.activeElement.closest(".page-cell").dataset.index, document.activeElement.title] : null;
  $("#organizePages").replaceChildren(...state.pages.map(cellFor));
  if (focused) $(`#organizePages .page-cell[data-index="${focused[0]}"] button[title="${focused[1]}"]`)?.focus();
  summarize();
}
async function drawInto(cell) {
  const page = state.pages.find((item) => String(item.index) === cell.dataset.index);
  if (!page || page.canvas) return;
  try {
    page.canvas = await drawPage(state.pdf.doc, page.index + 1, 130);
    page.canvas.style.transform = `rotate(${page.rotate}deg)`;
    const live = $(`#organizePages .page-cell[data-index="${page.index}"] .page-thumb`);
    live?.replaceChildren(page.canvas);
  } catch { /* the page stays blank */ }
}

dropTarget($("#organizeFile").closest("label"), $("#organizeFile"), async ([file]) => {
  state.pdf?.close();
  observer?.disconnect();
  Object.assign(state, { file: null, bytes: null, pdf: null, pages: [], original: [] });
  $("#organizePages").hidden = true;
  ["#organizeRun", "#organizeTurnAll", "#organizeReset"].forEach((id) => { $(id).disabled = true; });
  resetResult();
  status(T("pdfOpening"));
  try {
    const { bytes, info, pdf } = await openForTool(file);
    Object.assign(state, { file, bytes, pdf, original: info.pages.map((page) => page.rotation) });
    state.pages = info.pages.map((_, index) => ({ index, rotate: 0, removed: false, canvas: null }));
    $("#organizeEmpty").hidden = true;
    const label = $("#organizeInfo");
    label.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    observer = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
      entries.filter((entry) => entry.isIntersecting).forEach((entry) => { observer.unobserve(entry.target); drawInto(entry.target); });
    }, { rootMargin: "300px" }) : null;
    $("#organizePages").hidden = false;
    render();
    if (!observer) $$cells().forEach(drawInto);
    $("#organizeTurnAll").disabled = false;
    $("#organizeReset").disabled = false;
    status(info.signed ? T("pdfSignedWarn") : "");
  } catch (error) {
    console.error("Organize PDF could not open the file:", error);
    status(pdfError(error));
  }
});
const $$cells = () => [...document.querySelectorAll("#organizePages .page-cell")];
$("#organizeTurnAll").addEventListener("click", () => { state.pages.forEach((page) => { if (!page.removed) page.rotate += 90; }); render(); resetResult(); });
$("#organizeReset").addEventListener("click", () => {
  state.pages = state.pages.sort((a, b) => a.index - b.index).map((page) => ({ ...page, rotate: 0, removed: false }));
  render();
  resetResult();
});

$("#organizeRun").addEventListener("click", async () => {
  const order = state.pages.filter((page) => !page.removed).map((page) => ({ index: page.index, rotate: ((page.rotate % 360) + 360) % 360 }));
  if (!state.bytes || !order.length) return;
  const file = state.file;
  $("#organizeRun").disabled = true;
  resetResult();
  status(T("pdfBusy"));
  try {
    const result = await pdfJob("organize", state.bytes, { order });
    if (state.file !== file) return;
    const blob = new Blob([result.bytes], { type: "application/pdf" });
    const link = $("#organizeDownload");
    link.href = setUrl("organize", blob);
    link.download = `${baseName(file.name)}-organized.pdf`;
    link.hidden = false;
    showPdfPreview(link, blob);
    status(T("organizeDone", { n: result.pages, size: kb(blob.size) }));
  } catch (error) {
    console.error("Organize PDF failed:", error);
    status(pdfError(error));
  } finally {
    $("#organizeRun").disabled = !state.pages.some((page) => !page.removed);
  }
});
offerSave($("#organizeDownload"), "organize");
document.addEventListener("setbget:localechange", () => { if (state.pages.length) render(); });
})();
