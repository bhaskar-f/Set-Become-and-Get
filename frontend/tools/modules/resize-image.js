// Resize an image in pixels or centimetres, with an optional KB limit. Runs in this browser.
(() => {
const { T, $, $$, kb, toBlob, setUrl, loadImage, clearPreview, showImagePreview, dropTarget, offerSave, param, textParam } = window.SetBGetToolKit;
const { fitJpeg, withDpi, whiteCanvas, stem } = window.SetBGetImages;

const state = { file: null, image: null, url: null, unit: "px", type: "image/jpeg" };
const status = (text) => { $("#sizerStatus").textContent = text; };
const width = $("#sizerWidth"), height = $("#sizerHeight"), dpi = $("#sizerDpi");
const EXTENSION = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
// Very large canvases fail on phones.
const MAX_SIDE = 8000;

const dpiValue = () => Math.min(1200, Math.max(50, Math.round(Number(dpi.value) || 200)));
const toPx = (value) => (state.unit === "cm" ? (value / 2.54) * dpiValue() : value);
const fromPx = (value) => (state.unit === "cm" ? Math.round(((value * 2.54) / dpiValue()) * 100) / 100 : Math.round(value));
const ratio = () => state.image.naturalWidth / state.image.naturalHeight;

function resetResult() {
  const link = $("#sizerDownload");
  link.hidden = true;
  clearPreview(link);
  status("");
}
function showSizeIn(unit) {
  const w = toPx(Number(width.value) || 0), h = toPx(Number(height.value) || 0);
  state.unit = unit;
  $$("[data-unit]").forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.unit === unit)));
  $("#sizerDpiField").hidden = unit !== "cm";
  if (state.image) { width.value = fromPx(w); height.value = fromPx(h); }
  width.step = height.step = unit === "cm" ? "0.01" : "1";
  resetResult();
}
$$("[data-unit]").forEach((chip) => chip.addEventListener("click", () => showSizeIn(chip.dataset.unit)));
$$("[data-sizer-type]").forEach((chip) => chip.addEventListener("click", () => {
  state.type = chip.dataset.sizerType;
  $$("[data-sizer-type]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  resetResult();
}));
// With "keep the shape", changing one side changes the other.
width.addEventListener("input", () => {
  if (state.image && $("#sizerLock").checked && Number(width.value) > 0) height.value = fromPx(toPx(Number(width.value)) / ratio());
  resetResult();
});
height.addEventListener("input", () => {
  if (state.image && $("#sizerLock").checked && Number(height.value) > 0) width.value = fromPx(toPx(Number(height.value)) * ratio());
  resetResult();
});
[dpi, $("#sizerMax"), $("#sizerLock")].forEach((input) => input.addEventListener("input", resetResult));

dropTarget($("#sizerFile").closest("label"), $("#sizerFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    if (state.url) URL.revokeObjectURL(state.url);
    Object.assign(state, { file, image, url });
    const source = $("#sizerSource");
    source.src = url;
    source.hidden = false;
    $("#sizerEmpty").hidden = true;
    const info = $("#sizerInfo");
    info.textContent = `${image.naturalWidth} × ${image.naturalHeight} px · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    width.value = fromPx(image.naturalWidth);
    height.value = fromPx(image.naturalHeight);
    if (file.type === "image/png" || file.type === "image/webp") $(`[data-sizer-type="${file.type}"]`).click();
    $("#sizerRun").disabled = false;
    resetResult();
  } catch {
    status(T("chooseImageHint"));
  }
});

$("#sizerRun").addEventListener("click", async () => {
  if (!state.image) return;
  const w = Math.round(toPx(Number(width.value)));
  const h = Math.round(toPx(Number(height.value)));
  if (!(w >= 1 && h >= 1)) { status(T("sizerBadSize")); return; }
  if (w > MAX_SIDE || h > MAX_SIDE) { status(T("sizerTooLarge", { max: MAX_SIDE })); return; }
  $("#sizerRun").disabled = true;
  resetResult();
  try {
    const { canvas, context } = whiteCanvas(w, h);
    // PNG and WEBP keep transparency; JPG gets a white background.
    if (state.type !== "image/jpeg") context.clearRect(0, 0, w, h);
    context.imageSmoothingQuality = "high";
    context.drawImage(state.image, 0, 0, w, h);
    const max = Number($("#sizerMax").value) || 0;
    let blob;
    let message = "";
    if (max && state.type !== "image/png") {
      const result = await fitJpeg(canvas, { max, type: state.type });
      blob = result.blob;
      if (result.tooBig) message = T("sizerStillBig", { max });
    } else {
      blob = await toBlob(canvas, state.type, 0.92);
      if (max && blob.size > max * 1024) message = T("sizerPngBig", { max });
    }
    if (state.unit === "cm") blob = await withDpi(blob, dpiValue());
    const link = $("#sizerDownload");
    link.href = setUrl("sizer", blob);
    link.download = `${stem(state.file.name)}-${w}x${h}.${EXTENSION[state.type]}`;
    link.hidden = false;
    showImagePreview(link, link.href);
    status(`${T("sizerDone", { w, h, size: kb(blob.size) })} ${message}`.trim());
  } catch (error) {
    console.error("Resize image failed:", error);
    status(T("imageFailed"));
  } finally {
    $("#sizerRun").disabled = false;
  }
});
// ?unit=cm&w=3.5&h=4.5&dpi=200&max=50
{
  const unit = textParam("unit", ["px", "cm"]);
  const asked = param("dpi", { min: 50, max: 1200 });
  if (asked) dpi.value = Math.round(asked);
  if (unit) showSizeIn(unit);
  const max = param("max", { min: 5, max: 20000 });
  if (max) $("#sizerMax").value = Math.round(max);
}
offerSave($("#sizerDownload"), "sizer", () => "photo");
})();
