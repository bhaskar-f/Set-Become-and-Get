// Add text, page numbers or a watermark to a PDF. Runs in this browser; each change goes on top of the page.
(() => {
const { T, $, $$, kb, setUrl, clearPreview, showPdfPreview, dropTarget, offerSave, textParam } = window.SetBGetToolKit;
const { pdfJob, pdfError, openForTool, openPdf, pageStage, pageNav, showOnStage, textPicture, baseName } = window.SetBGetPages;

// Text is drawn at 4 pixels per point, so it stays sharp when printed.
const SHARP = 4;
const state = { file: null, bytes: null, pdf: null, pages: [], nav: null, mode: "text", picture: null, edits: 0 };
const status = (text) => { $("#editStatus").textContent = text; };
const stage = pageStage($("#editStage"), { mode: "place" });

function setMode(mode) {
  state.mode = mode;
  $$("[data-edit]").forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.edit === mode)));
  $$(".edit-group").forEach((group) => { group.hidden = group.dataset.group !== mode; });
  if (mode !== "text") { stage.clear(); $("#editAddText").hidden = true; }
}
$$("[data-edit]").forEach((chip) => chip.addEventListener("click", () => setMode(chip.dataset.edit)));
function ready() {
  const open = Boolean(state.pdf);
  $("#editPlace").disabled = !open || !$("#editText").value.trim();
  $("#editAddNumbers").disabled = !open;
  $("#editAddWatermark").disabled = !open || !$("#editWatermark").value.trim();
}
["#editText", "#editWatermark"].forEach((id) => $(id).addEventListener("input", ready));
// Changing the text or its look after placing it redraws it where it is.
["#editText", "#editSize", "#editColor"].forEach((id) => $(id).addEventListener("change", () => { if (!$("#editAddText").hidden) placeText(); }));

async function showPage(number) { await showOnStage(stage, $("#editStage"), state.pdf.doc, number); }

dropTarget($("#editFile").closest("label"), $("#editFile"), async ([file]) => {
  state.pdf?.close();
  Object.assign(state, { file: null, bytes: null, pdf: null, pages: [], edits: 0 });
  $("#editEditor").hidden = true;
  $("#editAddText").hidden = true;
  stage.clear();
  resetResult();
  status(T("pdfOpening"));
  try {
    const { bytes, info, pdf } = await openForTool(file);
    Object.assign(state, { file, bytes, pdf, pages: info.pages });
    $("#editEmpty").hidden = true;
    const label = $("#editInfo");
    label.textContent = `${file.name} · ${T("pagesCount", { n: info.pages.length })} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    $("#editEditor").hidden = false;
    state.nav = pageNav($("#editNav"), info.pages.length, async (number) => { await showPage(number); if (!$("#editAddText").hidden) placeText(); });
    await showPage(1);
    status(info.signed ? T("pdfSignedWarn") : "");
  } catch (error) {
    console.error("Edit PDF could not open the file:", error);
    status(pdfError(error));
  }
  ready();
});
function resetResult() {
  const link = $("#editDownload");
  link.hidden = true;
  clearPreview(link);
}

// Put the edited copy in place of the original, redraw, and offer it for download.
async function apply(stamps, message) {
  const file = state.file;
  status(T("pdfBusy"));
  const result = await pdfJob("stamp", state.bytes, { stamps });
  if (state.file !== file) return;
  state.bytes = result.bytes;
  state.edits += 1;
  state.pdf.close();
  state.pdf = await openPdf(state.bytes);
  await showPage(state.nav.page);
  const blob = new Blob([state.bytes], { type: "application/pdf" });
  const link = $("#editDownload");
  link.href = setUrl("edit", blob);
  link.download = `${baseName(file.name)}-edited.pdf`;
  link.hidden = false;
  showPdfPreview(link, blob);
  link.scrollIntoView({ behavior: "smooth", block: "center" });
  status(`${message} ${T("editMore")}`);
}
async function run(button, work) {
  if (!state.bytes) return;
  button.disabled = true;
  try { await work(); } catch (error) {
    console.error("Edit PDF failed:", error);
    status(pdfError(error));
  } finally { button.disabled = false; ready(); }
}

/* ---------- Text anywhere ---------- */
async function placeText() {
  const text = $("#editText").value.trim();
  if (!text || !state.pdf) return;
  const points = Number($("#editSize").value);
  const picture = await textPicture(text, { size: points * SHARP, color: $("#editColor").value, weight: 500, padding: 0.15 });
  if (state.picture) URL.revokeObjectURL(state.picture.url);
  state.picture = picture;
  const page = state.pages[state.nav.page - 1];
  const keep = stage.boxes()[0];
  const w = Math.min(0.95, picture.width / SHARP / page.width);
  const h = (picture.height / SHARP / page.height) * (w / (picture.width / SHARP / page.width));
  stage.setBoxes([{ u: keep ? keep.u : 0.1, v: keep ? keep.v : 0.1, w, h }]);
  stage.setPicture(picture.url, picture.width / picture.height);
  $("#editAddText").hidden = false;
  status(T("editDrag"));
}
$("#editPlace").addEventListener("click", () => placeText());
$("#editAddText").addEventListener("click", () => run($("#editAddText"), async () => {
  const [rect] = stage.boxes();
  if (!rect || !state.picture) return;
  await apply([{ page: state.nav.page - 1, image: state.picture.bytes, rect }], T("editTextDone"));
  stage.clear();
  $("#editAddText").hidden = true;
}));

/* ---------- Page numbers ---------- */
const MARGIN = 24; // points from the edge of the page
$("#editAddNumbers").addEventListener("click", () => run($("#editAddNumbers"), async () => {
  const where = $("#editNumberPlace").value;
  const style = $("#editNumberStyle").value;
  const start = Math.round(Number($("#editNumberStart").value) || 0);
  const total = state.pages.length + start - 1;
  const stamps = [];
  for (const [index, page] of state.pages.entries()) {
    const n = start + index;
    const text = style === "of" ? T("pageOf", { n, total }) : style === "slash" ? `${n} / ${total}` : String(n);
    status(T("editNumbering", { page: index + 1, total: state.pages.length }));
    const picture = await textPicture(text, { size: 10 * SHARP, color: "#222222", weight: 500, padding: 0.1 });
    URL.revokeObjectURL(picture.url);
    const w = picture.width / SHARP / page.width;
    const h = picture.height / SHARP / page.height;
    const u = where === "bc" ? (1 - w) / 2 : 1 - w - MARGIN / page.width;
    const v = where === "tr" ? MARGIN / page.height * 0.6 : 1 - h - MARGIN / page.height * 0.6;
    stamps.push({ page: index, image: picture.bytes, rect: { u, v, w, h } });
  }
  await apply(stamps, T("editNumbersDone"));
}));

/* ---------- Watermark ---------- */
$("#editAddWatermark").addEventListener("click", () => run($("#editAddWatermark"), async () => {
  const text = $("#editWatermark").value.trim();
  if (!text) return;
  const diagonal = $("#editDiagonal").checked;
  const picture = await textPicture(text, { size: 160, color: "#7a7a7a", weight: 700, padding: 0.1, angle: diagonal ? 35 : 0 });
  URL.revokeObjectURL(picture.url);
  const opacity = Number($("#editOpacity").value);
  const stamps = state.pages.map((page, index) => {
    // As wide as most of the page, without running off the top or bottom.
    let w = 0.8;
    let h = (w * page.width * picture.height) / picture.width / page.height;
    if (h > 0.8) { w *= 0.8 / h; h = 0.8; }
    return { page: index, image: picture.bytes, rect: { u: (1 - w) / 2, v: (1 - h) / 2, w, h }, opacity };
  });
  await apply(stamps, T("editWatermarkDone"));
}));

// ?mode=numbers or ?mode=watermark opens that part.
{
  const mode = textParam("mode", ["text", "numbers", "watermark"]);
  if (mode) setMode(mode);
}
offerSave($("#editDownload"), "edit");
document.addEventListener("setbget:localechange", () => state.nav?.refresh());
})();
