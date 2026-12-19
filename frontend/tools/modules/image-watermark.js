// Put words on photos as a watermark, in this browser.
(() => {
const { T, $, $$, make, kb, setUrl, toBlob, loadImage, dropTarget, offerSave } = window.SetBGetToolKit;
const { textPicture, pdfJob, baseName } = window.SetBGetPages;

const state = { files: [], layout: "centre", size: 0.45, opacity: 0.4, colour: "#ffffff", busy: false };
const status = (text) => { $("#wmStatus").textContent = text; };
const MAX_SIDE = 4000;

// The words as a picture (any script), and the picture drawn on a canvas as a watermark.
async function wordsPicture() {
  const text = $("#wmWords").value.trim();
  if (!text) return null;
  const picture = await textPicture(text, { size: 120, color: state.colour, weight: 700, padding: 0.15, angle: state.layout === "repeat" ? 30 : 0 });
  const image = make("img");
  await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = picture.url; });
  URL.revokeObjectURL(picture.url);
  return image;
}
function mark(context, width, height, wm) {
  if (!wm) return;
  context.save();
  context.globalAlpha = state.opacity;
  const ratio = wm.height / wm.width;
  if (state.layout === "repeat") {
    const w = Math.max(60, width * state.size * 0.45), h = w * ratio;
    const stepX = w * 1.5, stepY = h * 1.9;
    for (let row = 0, y = -h / 2; y < height + h; row++, y += stepY) for (let x = -w / 2 + (row % 2 ? stepX / 2 : 0); x < width + w; x += stepX) context.drawImage(wm, x, y, w, h);
  } else if (state.layout === "corner") {
    const w = Math.max(60, width * state.size * 0.6), h = w * ratio;
    context.drawImage(wm, width - w - width * 0.03, height - h - width * 0.03, w, h);
  } else {
    let w = width * state.size * 1.1, h = w * ratio;
    if (h > height * 0.8) { h = height * 0.8; w = h / ratio; }
    context.drawImage(wm, (width - w) / 2, (height - h) / 2, w, h);
  }
  context.restore();
}
async function render(file, wm, { preview = false } = {}) {
  const { image, url } = await loadImage(file);
  const limit = preview ? 720 : MAX_SIDE;
  const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = make("canvas", { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  mark(context, canvas.width, canvas.height, wm);
  return canvas;
}
let previewing = 0;
async function showPreview() {
  if (!state.files.length) return;
  const run = ++previewing;
  const wm = await wordsPicture();
  const canvas = await render(state.files[0], wm, { preview: true });
  if (run !== previewing) return;
  const target = $("#wmCanvas");
  target.width = canvas.width;
  target.height = canvas.height;
  target.getContext("2d").drawImage(canvas, 0, 0);
  $("#wmStageHost").hidden = false;
  $("#wmDownload").hidden = true;
}
dropTarget($("#wmFile").closest("label"), $("#wmFile"), async (files) => {
  state.files = files.filter((file) => /^image\/(jpeg|png|webp)$/.test(file.type));
  if (!state.files.length) return;
  $("#wmEmpty").hidden = true;
  const info = $("#wmInfo");
  info.textContent = `${state.files.length === 1 ? state.files[0].name : T("wmCount", { n: state.files.length })} · ${kb(state.files.reduce((sum, file) => sum + file.size, 0))} KB · ${T("tapToChange")}`;
  info.hidden = false;
  $("#wmRun").disabled = false;
  await showPreview();
});
const choose = (attribute, key, parse = (value) => value) => $$(`[${attribute}]`).forEach((chip) => chip.addEventListener("click", () => {
  state[key] = parse(chip.getAttribute(attribute));
  $$(`[${attribute}]`).forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
  showPreview();
}));
choose("data-wm-layout", "layout");
choose("data-wm-size", "size", Number);
choose("data-wm-opacity", "opacity", Number);
choose("data-wm-colour", "colour");
$("#wmWords").addEventListener("input", () => { clearTimeout($("#wmWords").timer); $("#wmWords").timer = setTimeout(showPreview, 250); });

$("#wmRun").addEventListener("click", async () => {
  if (state.busy || !state.files.length) return;
  const wm = await wordsPicture();
  if (!wm) { status(T("wmNeedWords")); return; }
  state.busy = true;
  $("#wmRun").disabled = true;
  const link = $("#wmDownload");
  link.hidden = true;
  try {
    const out = [];
    for (const [index, file] of state.files.entries()) {
      status(T("wmWorking", { n: index + 1, total: state.files.length }));
      await new Promise((resolve) => setTimeout(resolve, 20));
      const png = file.type === "image/png";
      const blob = await toBlob(await render(file, wm), png ? "image/png" : "image/jpeg", 0.92);
      out.push({ name: `${baseName(file.name.replace(/\.[a-z0-9]+$/i, ""))}-watermarked.${png ? "png" : "jpg"}`, blob });
    }
    if (out.length === 1) {
      link.href = setUrl("watermark", out[0].blob);
      link.download = out[0].name;
    } else {
      const zip = await pdfJob("zip", null, { files: await Promise.all(out.map(async (item) => ({ name: item.name, bytes: new Uint8Array(await item.blob.arrayBuffer()) }))) });
      link.href = setUrl("watermark", new Blob([zip.bytes], { type: "application/zip" }));
      link.download = "watermarked-photos.zip";
    }
    link.hidden = false;
    status(T("wmDone", { n: out.length }));
  } catch (error) {
    console.error("Watermark failed:", error);
    status(T("wmFailed"));
  } finally { state.busy = false; $("#wmRun").disabled = false; }
});
offerSave($("#wmDownload"), "watermark", () => "document");
document.addEventListener("setbget:localechange", () => { if (state.files.length) { const info = $("#wmInfo"); info.textContent = `${state.files.length === 1 ? state.files[0].name : T("wmCount", { n: state.files.length })} · ${kb(state.files.reduce((sum, file) => sum + file.size, 0))} KB · ${T("tapToChange")}`; } });
})();
