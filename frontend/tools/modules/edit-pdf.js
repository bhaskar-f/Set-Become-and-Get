// Add text, page numbers or a watermark to a PDF. Runs in this browser; each change goes on top of the page.
(() => {
const { T, $, $$, kb, setUrl, clearPreview, showPdfPreview, dropTarget, offerSave, textParam } = window.SetBGetToolKit;
const { pdfJob, pdfError, openForTool, openPdf, pageStage, pageNav, showOnStage, textPicture, pictureBytes, baseName } = window.SetBGetPages;

// Text is drawn at 4 pixels per point, so it stays sharp when printed.
const SHARP = 4;
const state = { file: null, bytes: null, pdf: null, pages: [], nav: null, mode: "text", picture: null, edits: 0 };
const status = (text) => { $("#editStatus").textContent = text; };
let stage = pageStage($("#editStage"), { mode: "place" });
const SHAPE_COLORS = ["#d9480f", "#1a3fa6", "#111111", "#ffe600"];
// Shapes are drawn as boxes with a different stage; text and pictures are placed with the first kind.
function useStage(mode) {
  const kind = mode === "shapes" ? "draw" : "place";
  if (stage.kind === kind) return;
  stage = pageStage($("#editStage"), kind === "draw" ? { mode: "draw", className: "page-stage-shapes", boxLabel: "shapeBoxAria", onChange: () => ready() } : { mode: "place" });
  stage.kind = kind;
  if (state.pdf) state.redraw = showPage(state.nav.page);
}
stage.kind = "place";

function setMode(mode) {
  state.mode = mode;
  $$("[data-edit]").forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.edit === mode)));
  $$(".edit-group").forEach((group) => { group.hidden = group.dataset.group !== mode; });
  useStage(mode === "pages" ? "text" : mode);
  stage.clear();
  $("#editAddText").hidden = true;
  $("#editAddPicture").hidden = true;
  $("#editAddShapes").hidden = mode !== "shapes";
  state.picture = null;
  ready();
}
$$("[data-edit]").forEach((chip) => chip.addEventListener("click", () => setMode(chip.dataset.edit)));
function ready() {
  const open = Boolean(state.pdf);
  $("#editPlace").disabled = !open || !$("#editText").value.trim();
  $("#editAddNumbers").disabled = !open;
  $("#editAddWatermark").disabled = !open || !$("#editWatermark").value.trim();
  $("#editAddShapes").disabled = !open || !stage.boxes().length;
  $("#editAddPages").disabled = !open || ($("#editPagesKind").value === "pdf" && !state.other);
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
  await replaceBytes(result.bytes, message);
}
async function replaceBytes(bytes, message) {
  const file = state.file;
  state.bytes = bytes;
  state.edits += 1;
  state.pdf.close();
  state.pdf = await openPdf(state.bytes);
  const pages = (await pdfJob("info", state.bytes)).pages;
  if (pages.length !== state.pages.length) {
    const wanted = state.pendingPage || state.nav.page;
    state.pages = pages;
    state.nav = pageNav($("#editNav"), pages.length, async (number) => { await showPage(number); if (!$("#editAddText").hidden) placeText(); });
    state.nav.set(Math.min(wanted, pages.length));
  } else await showPage(state.nav.page);
  state.pendingPage = 0;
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

/* ---------- Picture ---------- */
$("#editPictureFile").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file || !state.pdf) return;
  try {
    await state.redraw;
    const picture = await pictureBytes(file);
    const url = URL.createObjectURL(new Blob([picture.bytes], { type: "image/png" }));
    state.picture = { ...picture, url };
    const page = state.pages[state.nav.page - 1];
    const w = Math.min(0.4, picture.width / page.width);
    stage.setBoxes([{ u: 0.3, v: 0.3, w, h: (w * page.width * picture.height) / picture.width / page.height }]);
    stage.setPicture(url, picture.width / picture.height);
    $("#editAddPicture").hidden = false;
    status(T("editDrag"));
  } catch (error) {
    console.error("Edit PDF could not read the picture:", error);
    status(T("pdfErrUnreadable"));
  }
});
$("#editAddPicture").addEventListener("click", () => run($("#editAddPicture"), async () => {
  const [rect] = stage.boxes();
  if (!rect || !state.picture) return;
  await apply([{ page: state.nav.page - 1, image: state.picture.bytes, rect }], T("editPictureDone"));
  stage.clear();
  $("#editAddPicture").hidden = true;
  state.picture = null;
}));

/* ---------- Shapes ---------- */
$("#editAddShapes").addEventListener("click", () => run($("#editAddShapes"), async () => {
  const boxes = stage.boxes();
  if (!boxes.length) return;
  const kind = $("#editShape").value;
  const shapes = boxes.map((rect) => ({ page: state.nav.page - 1, type: kind === "rectfill" ? "rect" : kind, filled: kind === "rectfill", rect, color: $("#editShapeColor").value, width: 2, opacity: kind === "rectfill" ? 0.85 : 1 }));
  status(T("pdfBusy"));
  const file = state.file;
  const result = await pdfJob("drawShapes", state.bytes, { shapes });
  if (state.file !== file) return;
  await replaceBytes(result.bytes, T("editShapesDone"));
  stage.clear();
}));

/* ---------- Add pages ---------- */
$("#editPagesKind").addEventListener("change", () => {
  const other = $("#editPagesKind").value === "pdf";
  $("#editOtherDrop").hidden = !other;
  $("#editBlankOptions").hidden = other;
  ready();
});
$("#editOtherFile").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  state.other = null;
  if (file) {
    try {
      if (!/pdf/i.test(file.type) && !/\.pdf$/i.test(file.name)) throw Object.assign(new Error("not-pdf"), { code: "notPdf" });
      const bytes = new Uint8Array(await file.arrayBuffer());
      const info = await pdfJob("info", bytes);
      state.other = bytes;
      $("#editOtherLabel").textContent = `${file.name} · ${T("pagesCount", { n: info.pages.length })}`;
      $("#editOtherLabel").removeAttribute("data-t");
    } catch (error) {
      console.error("Edit PDF could not read the second PDF:", error);
      status(pdfError(error));
    }
  }
  ready();
});
$("#editAddPages").addEventListener("click", () => run($("#editAddPages"), async () => {
  const current = state.nav.page;
  const where = $("#editPagesWhere").value;
  const after = where === "end" ? state.pages.length - 1 : where === "before" ? current - 2 : current - 1;
  const args = { after };
  if ($("#editPagesKind").value === "pdf") args.other = state.other;
  else {
    const size = $("#editPagesSize").value;
    const here = state.pages[current - 1];
    const dims = size === "a4p" ? [595.28, 841.89] : size === "a4l" ? [841.89, 595.28] : [here.width, here.height];
    args.blank = { count: Math.max(1, Math.min(50, Math.round(Number($("#editPagesCount").value) || 1))), width: dims[0], height: dims[1] };
  }
  status(T("pdfBusy"));
  const file = state.file;
  const result = await pdfJob("insertPages", state.bytes, args);
  if (state.file !== file) return;
  state.pendingPage = after + 2;
  await replaceBytes(result.bytes, result.inserted === 1 ? T("editPagesDoneOne") : T("editPagesDone", { n: result.inserted }));
}));

// ?mode=numbers or ?mode=watermark opens that part.
{
  const mode = textParam("mode", ["text", "numbers", "watermark", "picture", "shapes", "pages"]);
  if (mode) setMode(mode);
}
offerSave($("#editDownload"), "edit");
document.addEventListener("setbget:localechange", () => state.nav?.refresh());
})();
