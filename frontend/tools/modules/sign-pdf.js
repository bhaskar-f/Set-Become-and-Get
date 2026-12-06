// Sign a PDF: draw, upload or type a signature and place it on a page. Runs in this browser.
(() => {
const { T, $, $$, kb, make, toBlob, setUrl, loadImage, clearPreview, showPdfPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, openForTool, openPdf, pageStage, pageNav, showOnStage, textPicture, baseName } = window.SetBGetPages;

const state = { file: null, bytes: null, pdf: null, count: 0, source: "draw", ink: "#111111", picture: null, nav: null, signed: 0 };
const status = (text) => { $("#signStatus").textContent = text; };
const stage = pageStage($("#signStage"), { mode: "place" });

/* ---------- The signature picture ---------- */
// Cuts a canvas down to where something is drawn, with a little space around it.
function trim(canvas) {
  const context = canvas.getContext("2d");
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  let top = height, left = width, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > 16) { if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y; }
  }
  if (right < 0) return null;
  const pad = Math.round(Math.max(right - left, bottom - top) * 0.04) + 2;
  left = Math.max(0, left - pad); top = Math.max(0, top - pad);
  right = Math.min(width - 1, right + pad); bottom = Math.min(height - 1, bottom + pad);
  const out = make("canvas", { width: right - left + 1, height: bottom - top + 1 });
  out.getContext("2d").drawImage(canvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}
async function asPicture(canvas) {
  const cut = trim(canvas);
  if (!cut) return null;
  const blob = await toBlob(cut, "image/png");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: cut.width, height: cut.height, url: URL.createObjectURL(blob) };
}

// Drawing pad.
const pad = $("#signPad");
const padContext = pad.getContext("2d");
let drawing = null;
let hasInk = false;
const padPoint = (event) => {
  const rect = pad.getBoundingClientRect();
  return [((event.clientX - rect.left) / rect.width) * pad.width, ((event.clientY - rect.top) / rect.height) * pad.height];
};
pad.addEventListener("pointerdown", (event) => {
  drawing = padPoint(event);
  pad.setPointerCapture(event.pointerId);
  padContext.strokeStyle = state.ink;
  padContext.fillStyle = state.ink;
  padContext.lineWidth = 4;
  padContext.lineCap = "round";
  padContext.lineJoin = "round";
  padContext.beginPath();
  padContext.arc(drawing[0], drawing[1], 2, 0, Math.PI * 2);
  padContext.fill();
  hasInk = true;
  updateUse();
  event.preventDefault();
});
pad.addEventListener("pointermove", (event) => {
  if (!drawing) return;
  const next = padPoint(event);
  padContext.beginPath();
  padContext.moveTo(...drawing);
  padContext.lineTo(...next);
  padContext.stroke();
  drawing = next;
});
["pointerup", "pointercancel"].forEach((name) => pad.addEventListener(name, () => { drawing = null; }));
$("#signClear").addEventListener("click", () => { padContext.clearRect(0, 0, pad.width, pad.height); hasInk = false; updateUse(); });
$$("[data-ink]").forEach((chip) => chip.addEventListener("click", () => {
  state.ink = chip.dataset.ink;
  $$("[data-ink]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  // Recolour what is already drawn.
  padContext.save();
  padContext.globalCompositeOperation = "source-in";
  padContext.fillStyle = state.ink;
  padContext.fillRect(0, 0, pad.width, pad.height);
  padContext.restore();
}));

// Photo of a signature: white paper can be made see-through.
let signImage = null;
dropTarget($("#signImageFile").closest("label"), $("#signImageFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    if (signImage) URL.revokeObjectURL(signImage.url);
    signImage = { image, url };
    const preview = $("#signImagePreview");
    preview.src = url;
    preview.hidden = false;
    $("#signImageEmpty").hidden = true;
    status("");
  } catch {
    status(T("signImageBad"));
  }
  updateUse();
});
function imageCanvas() {
  const { image } = signImage;
  const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = make("canvas", { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  if ($("#signWhite").checked) {
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = pixels.data;
    for (let index = 0; index < data.length; index += 4) {
      const light = 0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2];
      // Paper fades out smoothly between light grey and white; ink stays.
      data[index + 3] = Math.round(data[index + 3] * Math.min(1, Math.max(0, (215 - light) / 60)));
    }
    context.putImageData(pixels, 0, 0);
  }
  return canvas;
}

function updateUse() {
  const ready = state.source === "draw" ? hasInk : state.source === "image" ? Boolean(signImage) : $("#signName").value.trim() !== "";
  $("#signUse").disabled = !(ready && state.pdf);
}
$("#signName").addEventListener("input", updateUse);
$$("[data-sign]").forEach((chip) => chip.addEventListener("click", () => {
  state.source = chip.dataset.sign;
  $$("[data-sign]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  $$(".sign-source").forEach((box) => { box.hidden = box.dataset.source !== state.source; });
  updateUse();
}));

$("#signUse").addEventListener("click", async () => {
  let picture = null;
  if (state.source === "draw") picture = await asPicture(pad);
  else if (state.source === "image") picture = await asPicture(imageCanvas());
  else picture = await textPicture($("#signName").value.trim(), { size: 96, color: state.ink, weight: 500 });
  if (!picture) { status(T("signEmpty")); return; }
  if (state.picture) URL.revokeObjectURL(state.picture.url);
  state.picture = picture;
  stage.setPicture(picture.url, picture.width / picture.height);
  $("#signRun").hidden = false;
  $("#signAllField").hidden = state.count < 2;
  status(T("signDrag"));
  $("#signEditor").scrollIntoView({ behavior: "smooth", block: "nearest" });
});

/* ---------- The PDF ---------- */
async function showPage(number) { await showOnStage(stage, $("#signStage"), state.pdf.doc, number); }

dropTarget($("#signFile").closest("label"), $("#signFile"), async ([file]) => {
  state.pdf?.close();
  Object.assign(state, { file: null, bytes: null, pdf: null, count: 0, signed: 0 });
  $("#signEditor").hidden = true;
  $("#signRun").hidden = true;
  resetResult();
  stage.clear();
  status(T("pdfOpening"));
  try {
    const { bytes, info, pdf } = await openForTool(file);
    Object.assign(state, { file, bytes, pdf, count: info.pages.length });
    $("#signEmpty").hidden = true;
    const label = $("#signInfo");
    label.textContent = `${file.name} · ${T("pagesCount", { n: state.count })} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    $("#signEditor").hidden = false;
    state.nav = pageNav($("#signNav"), state.count, showPage);
    await showPage(1);
    status(info.signed ? T("pdfSignedWarn") : "");
  } catch (error) {
    console.error("Sign PDF could not open the file:", error);
    status(pdfError(error));
  }
  updateUse();
});
function resetResult() {
  const link = $("#signDownload");
  link.hidden = true;
  clearPreview(link);
}

$("#signRun").addEventListener("click", async () => {
  const [rect] = stage.boxes();
  if (!state.bytes || !state.picture || !rect) return;
  const file = state.file;
  const pages = $("#signAll").checked ? Array.from({ length: state.count }, (_, index) => index) : [state.nav.page - 1];
  $("#signRun").disabled = true;
  status(T("pdfBusy"));
  try {
    const result = await pdfJob("stamp", state.bytes, { stamps: pages.map((page) => ({ page, image: state.picture.bytes, rect })) });
    if (state.file !== file) return;
    // Keep working on the signed copy, so more signatures can be added.
    state.bytes = result.bytes;
    state.signed += 1;
    state.pdf.close();
    state.pdf = await openPdf(state.bytes);
    stage.clear();
    await showPage(state.nav.page);
    const blob = new Blob([state.bytes], { type: "application/pdf" });
    const link = $("#signDownload");
    link.href = setUrl("sign", blob);
    link.download = `${baseName(file.name)}-signed.pdf`;
    link.hidden = false;
    showPdfPreview(link, blob);
    link.scrollIntoView({ behavior: "smooth", block: "center" });
    $("#signRun").hidden = true;
    status(T("signDone", { size: kb(blob.size) }));
  } catch (error) {
    console.error("Sign PDF failed:", error);
    status(pdfError(error));
  } finally {
    $("#signRun").disabled = false;
  }
});
offerSave($("#signDownload"), "sign");
document.addEventListener("setbget:localechange", () => state.nav?.refresh());
})();
