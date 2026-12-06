// Crop, turn, flip or make a picture black and white. Runs in this browser.
(() => {
const { T, $, $$, kb, make, toBlob, setUrl, loadImage, clearPreview, showImagePreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { stem } = window.SetBGetImages;
const { pageStage } = window.SetBGetPages;

// turn: 0, 90, 180 or 270 (clockwise); flips apply to the picture after turning.
const state = { file: null, image: null, turn: 0, flipX: false, flipY: false, type: "image/jpeg", crop: null };
const status = (text) => { $("#editorStatus").textContent = text; };
const MAX_SIDE = 8000;
const stage = pageStage($("#editorStage"), {
  mode: "draw", single: true, className: "page-stage-crop", boxLabel: "cropBoxAria",
  onChange(boxes) { state.crop = boxes[0] || null; },
  onDone: () => resetResult(),
});

// Draws the picture with every change except the crop, `scale` times its size.
function draw(scale = 1) {
  const { image, turn, flipX, flipY } = state;
  const iw = image.naturalWidth, ih = image.naturalHeight;
  const sideways = turn === 90 || turn === 270;
  const canvas = make("canvas", { width: Math.max(1, Math.round((sideways ? ih : iw) * scale)), height: Math.max(1, Math.round((sideways ? iw : ih) * scale)) });
  const context = canvas.getContext("2d");
  if (state.type === "image/jpeg") { context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height); }
  context.translate(canvas.width / 2, canvas.height / 2);
  context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  context.rotate((turn * Math.PI) / 180);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, (-iw * scale) / 2, (-ih * scale) / 2, iw * scale, ih * scale);
  if ($("#editorGray").checked) {
    // Pixel by pixel, so it works in every browser (canvas filters do not).
    const context2 = canvas.getContext("2d");
    const pixels = context2.getImageData(0, 0, canvas.width, canvas.height);
    const data = pixels.data;
    for (let index = 0; index < data.length; index += 4) {
      const gray = Math.round(0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2]);
      data[index] = data[index + 1] = data[index + 2] = gray;
    }
    context2.putImageData(pixels, 0, 0);
  }
  return canvas;
}
function showPreview() {
  const host = $("#editorStage");
  const { image, turn } = state;
  const sideways = turn === 90 || turn === 270;
  const w = sideways ? image.naturalHeight : image.naturalWidth;
  const h = sideways ? image.naturalWidth : image.naturalHeight;
  const fit = Math.min(760, host.clientWidth || 600, ((window.innerHeight || 800) - 140) * (w / h));
  const canvas = draw(Math.min(1, fit / w) * Math.min(window.devicePixelRatio || 1, 2));
  canvas.style.width = `${Math.round(Math.min(fit, w))}px`;
  stage.setPage(canvas);
}
function resetResult() {
  const link = $("#editorDownload");
  link.hidden = true;
  clearPreview(link);
  status("");
}
// Turning or flipping changes what the crop frame covers, so it is cleared.
function change(apply) {
  if (!state.image) return;
  apply();
  stage.clear();
  showPreview();
  resetResult();
}
$("#editorLeft").addEventListener("click", () => change(() => { state.turn = (state.turn + 270) % 360; }));
$("#editorRight").addEventListener("click", () => change(() => { state.turn = (state.turn + 90) % 360; }));
$("#editorFlipH").addEventListener("click", () => change(() => { state.flipX = !state.flipX; }));
$("#editorFlipV").addEventListener("click", () => change(() => { state.flipY = !state.flipY; }));
$("#editorGray").addEventListener("change", () => { if (state.image) { showPreview(); resetResult(); } });
$$("[data-editor-type]").forEach((chip) => chip.addEventListener("click", () => {
  state.type = chip.dataset.editorType;
  $$("[data-editor-type]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  if (state.image) showPreview();
  resetResult();
}));

dropTarget($("#editorFile").closest("label"), $("#editorFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    if (Math.max(image.naturalWidth, image.naturalHeight) > MAX_SIDE) { URL.revokeObjectURL(url); status(T("sizerTooLarge", { max: MAX_SIDE })); return; }
    Object.assign(state, { file, image, turn: 0, flipX: false, flipY: false, crop: null });
    $("#editorEmpty").hidden = true;
    const info = $("#editorInfo");
    info.textContent = `${file.name} · ${image.naturalWidth} × ${image.naturalHeight} px · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    ["#editorLeft", "#editorRight", "#editorFlipH", "#editorFlipV", "#editorGray", "#editorRun"].forEach((id) => { $(id).disabled = false; });
    $(`[data-editor-type="${file.type === "image/png" ? "image/png" : "image/jpeg"}"]`).click();
    $("#editorStageBox").hidden = false;
    stage.clear();
    showPreview();
    resetResult();
  } catch {
    status(T("chooseImageHint"));
  }
});

$("#editorRun").addEventListener("click", async () => {
  if (!state.image) return;
  $("#editorRun").disabled = true;
  try {
    let canvas = draw(1);
    const crop = state.crop;
    if (crop && crop.w > 0 && crop.h > 0) {
      const x = Math.round(crop.u * canvas.width), y = Math.round(crop.v * canvas.height);
      const w = Math.max(1, Math.round(crop.w * canvas.width)), h = Math.max(1, Math.round(crop.h * canvas.height));
      const cut = make("canvas", { width: w, height: h });
      cut.getContext("2d").drawImage(canvas, x, y, w, h, 0, 0, w, h);
      canvas = cut;
    }
    const blob = await toBlob(canvas, state.type, 0.92);
    const link = $("#editorDownload");
    link.href = setUrl("editor", blob);
    link.download = `${stem(state.file.name)}-edited.${state.type === "image/png" ? "png" : "jpg"}`;
    link.hidden = false;
    showImagePreview(link, link.href);
    status(T("editorDone", { w: canvas.width, h: canvas.height, size: kb(blob.size) }));
  } catch (error) {
    console.error("Edit image failed:", error);
    status(T("imageFailed"));
  } finally {
    $("#editorRun").disabled = false;
  }
});
offerSave($("#editorDownload"), "editor", () => "photo");
})();
