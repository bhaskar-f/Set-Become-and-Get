// Scan paper pages from photos: set the four corners, straighten, clean, and save as one PDF. Runs in this browser.
(() => {
const { T, $, $$, make, kb, toBlob, loadImage, setUrl, clearPreview, showPdfPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError } = window.SetBGetPages;

const state = { pages: [], at: 0, look: "clean", busy: false };
const status = (text) => { $("#scStatus").textContent = text; };
const say = (text) => { const summary = $("#scSummary"); summary.dataset.t = ""; summary.textContent = text; };
const PREVIEW = 760;
const OUT_W = 1240; // A4 at about 150 dpi
const OUT_H = 1754;

/* ---------- Maths: a picture of a four-cornered sheet becomes a flat rectangle ---------- */
// Solves for the 3×3 matrix that maps the rectangle's corners (0,0) (w,0) (w,h) (0,h) onto the four points.
function homography(w, h, quad) {
  const from = [[0, 0], [w, 0], [w, h], [0, h]];
  const rows = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i], [u, v] = quad[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let r = col + 1; r < 8; r++) if (Math.abs(rows[r][col]) > Math.abs(rows[pivot][col])) pivot = r;
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const factor = rows[r][col] / rows[col][col];
      for (let c = col; c < 9; c++) rows[r][c] -= factor * rows[col][c];
    }
  }
  return [...rows.map((row, i) => row[8] / row[i]), 1];
}
function warp(source, quad, width, height) {
  const sctx = source.getContext("2d");
  const sdata = sctx.getImageData(0, 0, source.width, source.height);
  const out = make("canvas", { width, height });
  const octx = out.getContext("2d");
  const image = octx.createImageData(width, height);
  const m = homography(width, height, quad);
  const sw = source.width, sh = source.height;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = m[6] * x + m[7] * y + 1;
      const u = (m[0] * x + m[1] * y + m[2]) / d, v = (m[3] * x + m[4] * y + m[5]) / d;
      const x0 = Math.floor(u), y0 = Math.floor(v);
      const o = (y * width + x) * 4;
      if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) { image.data[o] = image.data[o + 1] = image.data[o + 2] = 255; image.data[o + 3] = 255; continue; }
      const fx = u - x0, fy = v - y0;
      for (let c = 0; c < 3; c++) {
        const p = (yy, xx) => sdata.data[(yy * sw + xx) * 4 + c];
        image.data[o + c] = (p(y0, x0) * (1 - fx) + p(y0, x0 + 1) * fx) * (1 - fy) + (p(y0 + 1, x0) * (1 - fx) + p(y0 + 1, x0 + 1) * fx) * fy;
      }
      image.data[o + 3] = 255;
    }
  }
  octx.putImageData(image, 0, 0);
  return out;
}
// "Clean": greyscale with the paper made white (divide by a blurred copy), then stretch. "bw": the same, then black or white.
function finish(canvas, look) {
  if (look === "color") return canvas;
  const { width, height } = canvas;
  const ctx = canvas.getContext("2d");
  const image = ctx.getImageData(0, 0, width, height);
  const grey = new Float32Array(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * image.data[i * 4] + 0.587 * image.data[i * 4 + 1] + 0.114 * image.data[i * 4 + 2];
  // Local paper brightness: a box average (summed-area table) over about 1/16 of the width.
  const sum = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) { let row = 0; for (let x = 0; x < width; x++) { row += grey[y * width + x]; sum[(y + 1) * (width + 1) + x + 1] = sum[y * (width + 1) + x + 1] + row; } }
  const r = Math.max(8, Math.round(width / 32));
  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - r), y2 = Math.min(height, y + r + 1);
    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - r), x2 = Math.min(width, x + r + 1);
      const mean = (sum[y2 * (width + 1) + x2] - sum[y1 * (width + 1) + x2] - sum[y2 * (width + 1) + x1] + sum[y1 * (width + 1) + x1]) / ((x2 - x1) * (y2 - y1));
      let value = Math.min(255, (grey[y * width + x] / Math.max(mean, 1)) * 235);
      value = look === "bw" ? (value < 190 ? 0 : 255) : Math.max(0, Math.min(255, (value - 60) * (255 / 175)));
      const o = (y * width + x) * 4;
      image.data[o] = image.data[o + 1] = image.data[o + 2] = value;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/* ---------- Pages and corners ---------- */
const clamp = (value) => Math.min(1, Math.max(0, value));
// A page from a picture: shrunk, and its corners guessed from a small copy (the default inset if no sheet is found).
function addCanvas(source) {
  const scale = Math.min(1, 2400 / Math.max(source.width, source.height));
  const canvas = make("canvas", { width: Math.round(source.width * scale), height: Math.round(source.height * scale) });
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  const small = Math.min(1, 300 / Math.max(canvas.width, canvas.height));
  const probe = make("canvas", { width: Math.max(1, Math.round(canvas.width * small)), height: Math.max(1, Math.round(canvas.height * small)) });
  probe.getContext("2d").drawImage(canvas, 0, 0, probe.width, probe.height);
  const found = window.SetBGetCorners.detectCorners(probe.getContext("2d").getImageData(0, 0, probe.width, probe.height).data, probe.width, probe.height);
  state.pages.push({ canvas, auto: !!found, corners: found || [[0.05, 0.05], [0.95, 0.05], [0.95, 0.95], [0.05, 0.95]] });
}
async function addFile(file) {
  const { image, url } = await loadImage(file);
  const source = make("canvas", { width: image.naturalWidth, height: image.naturalHeight });
  source.getContext("2d").drawImage(image, 0, 0);
  URL.revokeObjectURL(url);
  addCanvas(source);
}
function show() {
  const page = state.pages[state.at];
  $("#scStageHost").hidden = !page;
  $("#scPageLabel").textContent = page ? T("pageOf", { n: state.at + 1, total: state.pages.length }) : "";
  $("#scPrev").disabled = state.at <= 0;
  $("#scNext").disabled = state.at >= state.pages.length - 1;
  $("#scRemove").disabled = !page;
  $("#scMake").disabled = !page;
  if (!page) return;
  const canvas = $("#scCanvas");
  const ratio = page.canvas.height / page.canvas.width;
  canvas.width = PREVIEW;
  canvas.height = Math.round(PREVIEW * ratio);
  canvas.getContext("2d").drawImage(page.canvas, 0, 0, canvas.width, canvas.height);
  const stage = $("#scStage");
  stage.style.aspectRatio = `${canvas.width} / ${canvas.height}`;
  stage.querySelectorAll(".sc-handle").forEach((element) => element.remove());
  page.corners.forEach((corner, index) => {
    const handle = make("button", { type: "button", className: "sc-handle" });
    handle.setAttribute("aria-label", T("scCorner", { n: index + 1 }));
    handle.dataset.index = index;
    stage.append(handle);
  });
  place();
}
function place() {
  const page = state.pages[state.at];
  if (!page) return;
  const stage = $("#scStage");
  page.corners.forEach(([u, v], index) => { const handle = stage.querySelector(`.sc-handle[data-index="${index}"]`); if (handle) { handle.style.left = `${u * 100}%`; handle.style.top = `${v * 100}%`; } });
  const polygon = $("#scQuad polygon");
  $("#scQuad").setAttribute("viewBox", "0 0 100 100");
  $("#scQuad").setAttribute("preserveAspectRatio", "none");
  polygon.setAttribute("points", page.corners.map(([u, v]) => `${u * 100},${v * 100}`).join(" "));
}
let drag = null;
$("#scStage").addEventListener("pointerdown", (event) => {
  const handle = event.target.closest(".sc-handle");
  if (!handle) return;
  drag = Number(handle.dataset.index);
  handle.setPointerCapture(event.pointerId);
  event.preventDefault();
});
$("#scStage").addEventListener("pointermove", (event) => {
  if (drag === null) return;
  const rect = $("#scStage").getBoundingClientRect();
  state.pages[state.at].corners[drag] = [clamp((event.clientX - rect.left) / rect.width), clamp((event.clientY - rect.top) / rect.height)];
  place();
});
const endDrag = () => { drag = null; };
$("#scStage").addEventListener("pointerup", endDrag);
$("#scStage").addEventListener("pointercancel", endDrag);
// Arrow keys move a focused corner.
$("#scStage").addEventListener("keydown", (event) => {
  const handle = event.target.closest(".sc-handle");
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!handle || !move) return;
  event.preventDefault();
  const corner = state.pages[state.at].corners[Number(handle.dataset.index)];
  const step = event.shiftKey ? 0.05 : 0.005;
  corner[0] = clamp(corner[0] + move[0] * step); corner[1] = clamp(corner[1] + move[1] * step);
  place();
});

dropTarget($("#scFile").closest("label"), $("#scFile"), async (files) => {
  status(T("pdfOpening"));
  try {
    for (const file of files) await addFile(file);
    state.at = Math.max(0, state.pages.length - files.length);
    status("");
    say(T("scReady", { n: state.pages.length }));
    show();
    status(state.pages[state.at]?.auto ? T("scAuto") : "");
  } catch (error) {
    console.error("Scanner could not open a photo:", error);
    status(T("scBadImage"));
  }
});

/* ---------- Taking pages with the camera ---------- */
let stream = null;
function stopCamera() {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  $("#scVideo").srcObject = null;
  $("#scLive").hidden = true;
}
$("#scCamera").addEventListener("click", async () => {
  if (stream) return;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } }, audio: false });
    $("#scVideo").srcObject = stream;
    await $("#scVideo").play();
    $("#scLive").hidden = false;
    $("#scLive").scrollIntoView({ block: "center" });
  } catch {
    stopCamera();
    status(T("scCamDenied"));
  }
});
$("#scShot").addEventListener("click", () => {
  const video = $("#scVideo");
  if (!video.videoWidth) return;
  const frame = make("canvas", { width: video.videoWidth, height: video.videoHeight });
  frame.getContext("2d").drawImage(video, 0, 0);
  addCanvas(frame);
  state.at = state.pages.length - 1;
  $("#scShotCount").textContent = T("scShots", { n: state.pages.length });
  show();
});
$("#scCamDone").addEventListener("click", () => { stopCamera(); say(T("scReady", { n: state.pages.length })); status(state.pages[state.at]?.auto ? T("scAuto") : ""); });
window.addEventListener("pagehide", stopCamera);
$("#scPrev").addEventListener("click", () => { state.at--; show(); });
$("#scNext").addEventListener("click", () => { state.at++; show(); });
$("#scRemove").addEventListener("click", () => { state.pages.splice(state.at, 1); state.at = Math.max(0, Math.min(state.at, state.pages.length - 1)); show(); });
$$("[data-sc-look]").forEach((chip) => chip.addEventListener("click", () => { state.look = chip.dataset.scLook; $$("[data-sc-look]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip))); }));

$("#scMake").addEventListener("click", async () => {
  if (state.busy || !state.pages.length) return;
  state.busy = true;
  $("#scMake").disabled = true;
  const link = $("#scDownload");
  link.hidden = true;
  clearPreview(link);
  try {
    const out = [];
    for (const [index, page] of state.pages.entries()) {
      status(T("scWorking", { page: index + 1, total: state.pages.length }));
      await new Promise((resolve) => setTimeout(resolve, 20));
      const { width: sw, height: sh } = page.canvas;
      const quad = page.corners.map(([u, v]) => [u * sw, v * sh]);
      // Landscape sheets stay landscape: the longer pair of sides decides.
      const len = (a, b) => Math.hypot(quad[a][0] - quad[b][0], quad[a][1] - quad[b][1]);
      const wide = (len(0, 1) + len(3, 2)) > (len(0, 3) + len(1, 2));
      const flat = finish(warp(page.canvas, quad, wide ? OUT_H : OUT_W, wide ? OUT_W : OUT_H), state.look);
      const blob = await toBlob(flat, "image/jpeg", 0.8);
      out.push({ image: new Uint8Array(await blob.arrayBuffer()), width: wide ? 841.89 : 595.28, height: wide ? 595.28 : 841.89 });
    }
    const result = await pdfJob("imagesToPdf", null, { pages: out });
    const blob = new Blob([result.bytes], { type: "application/pdf" });
    link.href = setUrl("scan", blob);
    link.download = "scan.pdf";
    link.hidden = false;
    showPdfPreview(link, blob);
    link.scrollIntoView({ behavior: "smooth", block: "center" });
    status(T("scDone", { n: out.length, size: kb(blob.size) }));
  } catch (error) {
    console.error("Scanner failed:", error);
    status(pdfError(error));
  } finally { state.busy = false; $("#scMake").disabled = !state.pages.length; }
});
offerSave($("#scDownload"), "scan");
document.addEventListener("setbget:localechange", () => { if (state.pages.length) show(); });
})();
