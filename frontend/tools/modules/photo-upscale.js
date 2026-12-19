// Make a photo bigger with Lanczos resampling and light sharpening, in this browser.
(() => {
const { T, $, $$, make, kb, setUrl, toBlob, loadImage, dropTarget, offerSave } = window.SetBGetToolKit;
const { resize, sharpen } = window.SetBGetResample;

const state = { file: null, canvas: null, scale: 2, sharp: 0.5, busy: false };
const MAX_PIXELS = 24000000;
const status = (text) => { $("#upStatus").textContent = text; };
const say = (text) => { const summary = $("#upSummary"); summary.dataset.t = ""; summary.textContent = text; };
function describe() {
  if (!state.canvas) return;
  const w = state.canvas.width * state.scale, h = state.canvas.height * state.scale;
  const tooBig = w * h > MAX_PIXELS;
  say(tooBig ? T("upTooBig", { w, h }) : T("upPlan", { from: `${state.canvas.width} × ${state.canvas.height}`, to: `${w} × ${h}` }));
  $("#upRun").disabled = tooBig || state.busy;
}
dropTarget($("#upFile").closest("label"), $("#upFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    const canvas = make("canvas", { width: image.naturalWidth, height: image.naturalHeight });
    canvas.getContext("2d").drawImage(image, 0, 0);
    URL.revokeObjectURL(url);
    Object.assign(state, { file, canvas });
    $("#upEmpty").hidden = true;
    const info = $("#upInfo");
    info.textContent = `${file.name} · ${canvas.width} × ${canvas.height} px · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    $("#upDownload").hidden = true;
    status("");
    describe();
  } catch { status(T("chooseImageHint")); }
});
const choose = (attribute, key) => $$(`[${attribute}]`).forEach((chip) => chip.addEventListener("click", () => {
  state[key] = Number(chip.getAttribute(attribute));
  $$(`[${attribute}]`).forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
  $("#upDownload").hidden = true;
  describe();
}));
choose("data-up-scale", "scale");
choose("data-up-sharp", "sharp");
$("#upRun").addEventListener("click", async () => {
  if (state.busy || !state.canvas) return;
  state.busy = true;
  $("#upRun").disabled = true;
  $("#upDownload").hidden = true;
  try {
    const { canvas, scale } = state;
    const w = canvas.width * scale, h = canvas.height * scale;
    const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    const big = await resize(data, canvas.width, canvas.height, w, h, async (done, total) => { status(T("upWorking", { percent: Math.round((done / total) * 100) })); await new Promise((resolve) => setTimeout(resolve, 0)); });
    const out = make("canvas", { width: w, height: h });
    out.getContext("2d").putImageData(new ImageData(sharpen(big, w, h, state.sharp), w, h), 0, 0);
    const png = state.file.type === "image/png";
    const link = $("#upDownload");
    link.href = setUrl("upscale", await toBlob(out, png ? "image/png" : "image/jpeg", 0.95));
    link.download = `${state.file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 60) || "photo"}-${scale}x.${png ? "png" : "jpg"}`;
    link.hidden = false;
    status(T("upDone", { size: `${w} × ${h}` }));
  } catch (error) {
    console.error("Making the photo bigger failed:", error);
    status(T("upFailed"));
  } finally { state.busy = false; describe(); }
});
offerSave($("#upDownload"), "upscale", () => "photo");
document.addEventListener("setbget:localechange", describe);
})();
