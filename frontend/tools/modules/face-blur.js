// Find faces in a photo (on this device) and hide them with pixels, blur or a box.
(() => {
const { T, $, $$, make, kb, setUrl, toBlob, loadImage, dropTarget, offerSave } = window.SetBGetToolKit;
const { pageStage } = window.SetBGetPages;

const state = { file: null, full: null, boxes: [], effect: "pixel", png: false };
const MAX_SIDE = 4000, PREVIEW = 1100, PAD = 0.22;
const status = (text) => { $("#fbStatus").textContent = text; };
const say = (text) => { const summary = $("#fbSummary"); summary.dataset.t = ""; summary.textContent = text; };

let finder = null;
function loadFinder() {
  if (window.tracking?.ViolaJones?.classifiers?.face) return Promise.resolve();
  if (!finder) {
    const add = (src) => new Promise((resolve, reject) => { const script = make("script", { src }); script.onload = resolve; script.onerror = () => reject(new Error("load")); document.head.append(script); });
    finder = add("/tools/lib/face/tracking-min.js").then(() => add("/tools/lib/face/face-min.js")).catch((error) => { finder = null; throw error; });
  }
  return finder;
}
// Faces as boxes (0-1 of the picture), a little bigger than the detector's square so hair line and chin are covered.
async function findFaces(canvas) {
  await loadFinder();
  const scale = Math.min(1, 900 / Math.max(canvas.width, canvas.height));
  const small = make("canvas", { width: Math.round(canvas.width * scale), height: Math.round(canvas.height * scale) });
  small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
  const pixels = small.getContext("2d").getImageData(0, 0, small.width, small.height).data;
  const found = window.tracking.ViolaJones.detect(pixels, small.width, small.height, 1.0, 1.25, 1.5, 0.1, window.tracking.ViolaJones.classifiers.face);
  const clamp = (value) => Math.min(1, Math.max(0, value));
  return found.map((rect) => {
    const u = clamp((rect.x - rect.width * PAD) / small.width), v = clamp((rect.y - rect.height * PAD) / small.height);
    return { u, v, w: clamp((rect.x + rect.width * (1 + PAD)) / small.width) - u, h: clamp((rect.y + rect.height * (1 + PAD)) / small.height) - v };
  });
}

const stage = pageStage($("#fbStage"), {
  mode: "draw", boxLabel: "fbBoxAria",
  onChange(boxes) { state.boxes = boxes; $("#fbRun").disabled = !state.full || !boxes.length; if (state.full) say(boxes.length ? T(boxes.length === 1 ? "fbCountOne" : "fbCount", { n: boxes.length }) : T("fbNone")); },
  onDone() { const link = $("#fbDownload"); link.hidden = true; },
});
dropTarget($("#fbFile").closest("label"), $("#fbFile"), async ([file]) => {
  status(T("fbFinding"));
  $("#fbDownload").hidden = true;
  try {
    const { image, url } = await loadImage(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const full = make("canvas", { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
    full.getContext("2d").drawImage(image, 0, 0, full.width, full.height);
    URL.revokeObjectURL(url);
    Object.assign(state, { file, full, png: file.type === "image/png" });
    $("#fbEmpty").hidden = true;
    const info = $("#fbInfo");
    info.textContent = `${file.name} · ${full.width} × ${full.height} px · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    const view = Math.min(1, PREVIEW / Math.max(full.width, full.height));
    const preview = make("canvas", { width: Math.round(full.width * view), height: Math.round(full.height * view) });
    preview.getContext("2d").drawImage(full, 0, 0, preview.width, preview.height);
    preview.style.width = "100%";
    stage.setPage(preview);
    $("#fbEditor").hidden = false;
    stage.setBoxes(await findFaces(full));
    status("");
  } catch (error) {
    console.error("Faces could not be looked for:", error);
    status(T("fbFailed"));
  }
});
$$("[data-fb-effect]").forEach((chip) => chip.addEventListener("click", () => {
  state.effect = chip.dataset.fbEffect;
  $$("[data-fb-effect]").forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
  $("#fbDownload").hidden = true;
}));

function hide(canvas, box, effect) {
  const context = canvas.getContext("2d");
  const x = Math.round(box.u * canvas.width), y = Math.round(box.v * canvas.height), w = Math.max(2, Math.round(box.w * canvas.width)), h = Math.max(2, Math.round(box.h * canvas.height));
  if (effect === "cover") { context.fillStyle = "#000"; context.fillRect(x, y, w, h); return; }
  if (effect === "blur" && "filter" in context) {
    const copy = make("canvas", { width: canvas.width, height: canvas.height });
    copy.getContext("2d").drawImage(canvas, 0, 0);
    context.save();
    context.beginPath(); context.rect(x, y, w, h); context.clip();
    context.filter = `blur(${Math.max(6, Math.round(Math.min(w, h) / 6))}px)`;
    context.drawImage(copy, 0, 0);
    context.restore();
    return;
  }
  const block = Math.max(6, Math.round(Math.min(w, h) / 9));
  const tiny = make("canvas", { width: Math.max(1, Math.round(w / block)), height: Math.max(1, Math.round(h / block)) });
  tiny.getContext("2d").drawImage(canvas, x, y, w, h, 0, 0, tiny.width, tiny.height);
  context.save();
  context.imageSmoothingEnabled = false;
  context.drawImage(tiny, 0, 0, tiny.width, tiny.height, x, y, w, h);
  context.restore();
}
$("#fbRun").addEventListener("click", async () => {
  if (!state.full || !state.boxes.length) return;
  const out = make("canvas", { width: state.full.width, height: state.full.height });
  out.getContext("2d").drawImage(state.full, 0, 0);
  for (const box of state.boxes) hide(out, box, state.effect);
  const link = $("#fbDownload");
  link.href = setUrl("faces", await toBlob(out, state.png ? "image/png" : "image/jpeg", 0.93));
  link.download = `${state.file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 60) || "photo"}-faces-hidden.${state.png ? "png" : "jpg"}`;
  link.hidden = false;
  status(T("fbDone", { n: state.boxes.length }));
});
offerSave($("#fbDownload"), "faces", () => "photo");
})();
