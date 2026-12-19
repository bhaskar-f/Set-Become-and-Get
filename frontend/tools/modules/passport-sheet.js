// Passport photos laid out on a sheet of photo paper or A4, in this browser.
(() => {
const { T, $, $$, make, kb, setUrl, toBlob, loadImage, dropTarget, offerSave } = window.SetBGetToolKit;
const { withDpi } = window.SetBGetImages;
const { pageStage, pdfJob } = window.SetBGetPages;

const DPI = 300, MM = DPI / 25.4;
const state = { image: null, crop: null, guides: true, name: "photo" };
const status = (text) => { $("#psStatus").textContent = text; };
const say = (text) => { const summary = $("#psSummary"); summary.dataset.t = ""; summary.textContent = text; };
const pair = (id) => $(id).value.split("x").map(Number);

// How many photos of w x h mm fit on paper pw x ph mm (the paper may be turned), with 5 mm margins and 2 mm gaps.
function layout(w, h, pw, ph) {
  const margin = 5, gap = 2;
  const grid = (paperW, paperH) => ({ cols: Math.max(0, Math.floor((paperW - 2 * margin + gap) / (w + gap))), rows: Math.max(0, Math.floor((paperH - 2 * margin + gap) / (h + gap))), paperW, paperH });
  const a = grid(pw, ph), b = grid(ph, pw);
  const best = a.cols * a.rows >= b.cols * b.rows ? a : b;
  return { ...best, w, h, margin, gap };
}
const aspect = () => { const [w, h] = pair("#psSizeBox"); return w / h; };

const stage = pageStage($("#psStage"), { mode: "place", boxLabel: "psFrameAria", onChange(boxes) { state.crop = boxes[0] || null; }, onDone() { draw(); } });
function resetFrame() {
  if (!state.image) return;
  const { width, height } = state.image;
  const ratio = aspect();
  // A frame of the photo's shape, as large as fits, placed high on the picture where a face usually is.
  let fw = Math.min(width * 0.8, height * 0.8 * ratio), fh = fw / ratio;
  stage.setPicture(null, ratio);
  stage.setBoxes([{ u: (width - fw) / 2 / width, v: Math.min(0.08, (height - fh) / height), w: fw / width, h: fh / height }]);
  state.crop = stage.boxes()[0];
}
async function draw() {
  if (!state.image || !state.crop) return;
  const [w, h] = pair("#psSizeBox"), [pw, ph] = pair("#psPaperBox");
  const plan = layout(w, h, pw, ph);
  const count = plan.cols * plan.rows;
  if (!count) { say(T("psNoFit")); return; }
  const canvas = make("canvas", { width: Math.round(plan.paperW * MM), height: Math.round(plan.paperH * MM) });
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const cell = { w: Math.round(w * MM), h: Math.round(h * MM), gap: Math.round(plan.gap * MM) };
  const usedW = plan.cols * cell.w + (plan.cols - 1) * cell.gap, usedH = plan.rows * cell.h + (plan.rows - 1) * cell.gap;
  const x0 = Math.round((canvas.width - usedW) / 2), y0 = Math.round((canvas.height - usedH) / 2);
  const { image, crop } = state;
  const sx = crop.u * image.width, sy = crop.v * image.height, sw = crop.w * image.width, sh = crop.h * image.height;
  context.imageSmoothingQuality = "high";
  for (let r = 0; r < plan.rows; r++) for (let c = 0; c < plan.cols; c++) {
    const x = x0 + c * (cell.w + cell.gap), y = y0 + r * (cell.h + cell.gap);
    context.drawImage(image, sx, sy, sw, sh, x, y, cell.w, cell.h);
    if (state.guides) { context.strokeStyle = "#9a9a9a"; context.lineWidth = 1; context.strokeRect(x - 0.5, y - 0.5, cell.w + 1, cell.h + 1); }
  }
  const preview = $("#psPreview");
  preview.width = Math.round(canvas.width / 3); preview.height = Math.round(canvas.height / 3);
  preview.getContext("2d").drawImage(canvas, 0, 0, preview.width, preview.height);
  $("#psPreviewHost").hidden = false;
  say(T("psPlan", { n: count, cols: plan.cols, rows: plan.rows, paper: `${Math.round(plan.paperW)} × ${Math.round(plan.paperH)} mm` }));
  const jpg = await withDpi(await toBlob(canvas, "image/jpeg", 0.95), DPI);
  const link = $("#psJpg");
  link.href = setUrl("sheet-jpg", jpg);
  link.download = `${state.name}-passport-sheet.jpg`;
  link.hidden = false;
  // The same picture on a PDF page of the real paper size (points).
  const pdf = await pdfJob("imagesToPdf", null, { pages: [{ image: new Uint8Array(await jpg.arrayBuffer()), width: (plan.paperW / 25.4) * 72, height: (plan.paperH / 25.4) * 72 }] });
  const pdfLink = $("#psPdf");
  pdfLink.href = setUrl("sheet-pdf", new Blob([pdf.bytes], { type: "application/pdf" }));
  pdfLink.download = `${state.name}-passport-sheet.pdf`;
  pdfLink.hidden = false;
}
dropTarget($("#psFile").closest("label"), $("#psFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    const scale = Math.min(1, 3000 / Math.max(image.naturalWidth, image.naturalHeight));
    const full = make("canvas", { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
    full.getContext("2d").drawImage(image, 0, 0, full.width, full.height);
    URL.revokeObjectURL(url);
    state.image = full;
    state.name = file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 60) || "photo";
    $("#psEmpty").hidden = true;
    const info = $("#psInfo");
    info.textContent = `${file.name} · ${full.width} × ${full.height} px · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    const preview = make("canvas", { width: Math.round(full.width * Math.min(1, 900 / full.width)), height: Math.round(full.height * Math.min(1, 900 / full.width)) });
    preview.getContext("2d").drawImage(full, 0, 0, preview.width, preview.height);
    preview.style.width = "100%";
    stage.setPage(preview);
    $("#psEditor").hidden = false;
    resetFrame();
    await draw();
  } catch (error) {
    console.error("Passport sheet could not open the photo:", error);
    status(T("chooseImageHint"));
  }
});
$("#psSizeBox").addEventListener("change", () => { resetFrame(); draw(); });
$("#psPaperBox").addEventListener("change", draw);
$$("[data-ps-guides]").forEach((chip) => chip.addEventListener("click", () => {
  state.guides = chip.dataset.psGuides === "on";
  $$("[data-ps-guides]").forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
  draw();
}));
offerSave($("#psJpg"), "sheet-jpg", () => "photo");
document.addEventListener("setbget:localechange", () => { if (state.image) draw(); });
})();
