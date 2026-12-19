// Read the text in scanned PDFs and photos (tesseract.js, on this device) and make a searchable PDF.
(() => {
const { T, $, $$, make, kb, setUrl, loadImage, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, openPdf, renderAtDpi, baseName } = window.SetBGetPages;

const MAX_PAGES = 30;
const LONG_SIDE = 3000; // pixels; bigger pictures are shrunk before reading
const state = { files: [], lang: "eng", running: false, stop: null };
const status = (text) => { $("#ocStatus").textContent = text; };
const say = (text) => { const summary = $("#ocSummary"); summary.dataset.t = ""; summary.textContent = text; };

let readerLoading = null;
function loadReader() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!readerLoading) {
    readerLoading = new Promise((resolve, reject) => {
      const script = make("script", { src: "/tools/lib/ocr/tesseract.min.js" });
      script.onload = () => resolve(window.Tesseract);
      script.onerror = () => { readerLoading = null; reject(Object.assign(new Error("load"), { code: "ocrLoad" })); };
      document.head.append(script);
    });
  }
  return readerLoading;
}

const isPdf = (file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);
// A picture shrunk so its long side is at most LONG_SIDE.
function fit(canvas) {
  const scale = Math.min(1, LONG_SIDE / Math.max(canvas.width, canvas.height));
  if (scale === 1) return canvas;
  const out = make("canvas", { width: Math.round(canvas.width * scale), height: Math.round(canvas.height * scale) });
  out.getContext("2d").drawImage(canvas, 0, 0, out.width, out.height);
  return out;
}
async function photoCanvas(file) {
  const { image, url } = await loadImage(file);
  const canvas = make("canvas", { width: image.naturalWidth, height: image.naturalHeight });
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);
  URL.revokeObjectURL(url);
  return fit(canvas);
}
const jpegBytes = async (canvas) => new Uint8Array(await (await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))).arrayBuffer());
const wordsOf = (data) => (data.blocks || []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)))
  .filter((word) => word.text && word.text.trim() && word.confidence >= 20)
  .map((word) => ({ text: word.text.trim(), x0: word.bbox.x0, y0: word.bbox.y0, x1: word.bbox.x1, y1: word.bbox.y1 }));

function setBusy(busy) {
  state.running = busy;
  $("#ocRun").disabled = busy || !state.files.length;
  $("#ocStop").hidden = !busy;
  $$("[data-oc-lang]").forEach((chip) => { chip.disabled = busy; });
}

async function run() {
  setBusy(true);
  $("#ocOut").hidden = true;
  $("#ocPdf").hidden = true;
  $("#ocTxt").hidden = true;
  let cancelled = false;
  let worker = null;
  let pdf = null;
  const stopped = new Promise((resolve) => { state.stop = () => { cancelled = true; resolve(); }; });
  const guard = (promise) => Promise.race([promise, stopped.then(() => { throw Object.assign(new Error("stopped"), { code: "stopped" }); })]);
  try {
    status(T("ocrLoading"));
    const Tesseract = await guard(loadReader());
    let progress = () => {};
    worker = await guard(Tesseract.createWorker(state.lang, 1, {
      workerPath: "/tools/lib/ocr/worker.min.js", corePath: "/tools/lib/ocr", langPath: "/tools/lib/ocr/lang", workerBlobURL: false,
      logger: (message) => { if (message.status === "recognizing text") progress(Math.round(message.progress * 100)); },
    }));
    const single = state.files.length === 1 && isPdf(state.files[0]);
    let source = null, count = state.files.length;
    if (single) {
      source = new Uint8Array(await state.files[0].arrayBuffer());
      pdf = await openPdf(source);
      count = pdf.count;
      if (count > MAX_PAGES) throw Object.assign(new Error("many"), { code: "ocrMany" });
    }
    const pages = [], texts = [];
    for (let index = 0; index < count; index++) {
      progress = (percent) => status(T("ocrProgress", { n: index + 1, total: count, percent }));
      progress(0);
      const canvas = single ? fit(await guard(renderAtDpi(pdf.doc, index + 1, 200))) : await guard(photoCanvas(state.files[index]));
      const { data } = await guard(worker.recognize(canvas, {}, { text: true, blocks: true }));
      pages.push({ width: canvas.width, height: canvas.height, words: wordsOf(data), jpeg: single ? null : await jpegBytes(canvas) });
      texts.push(data.text.trim());
    }
    const total = pages.reduce((sum, page) => sum + page.words.length, 0);
    if (!total) { status(""); say(T("ocrNoText")); return; }
    $("#ocText").value = texts.filter(Boolean).join("\n\n");
    const name = baseName(state.files[0].name.replace(/\.[a-z0-9]+$/i, ""));
    $("#ocTxt").href = setUrl("ocr-txt", new Blob([$("#ocText").value], { type: "text/plain;charset=utf-8" }));
    $("#ocTxt").download = `${name}-text.txt`;
    $("#ocTxt").hidden = false;
    say(T(count === 1 ? "ocrDoneOne" : "ocrDone", { words: total, pages: count }));
    $("#ocOut").hidden = false;
    status("");
    try {
      const result = await pdfJob("ocrPdf", source, { pages });
      $("#ocPdf").href = setUrl("ocr-pdf", new Blob([result.bytes], { type: "application/pdf" }));
      $("#ocPdf").download = `${name}-searchable.pdf`;
      $("#ocPdf").hidden = false;
    } catch (error) {
      status(pdfError(error));
    }
  } catch (error) {
    status("");
    say(T(cancelled || error.code === "stopped" ? "ocrStopped" : error.code === "ocrMany" ? "ocrTooMany" : error.code === "ocrLoad" ? "ocrErrLoad" : "pdfErrUnreadable", { max: MAX_PAGES }));
  } finally {
    try { await worker?.terminate(); } catch { /* already gone */ }
    pdf?.close();
    state.stop = null;
    setBusy(false);
  }
}

dropTarget($("#ocFile").closest("label"), $("#ocFile"), (files) => {
  const pdfs = files.filter(isPdf), photos = files.filter((file) => /^image\//.test(file.type));
  state.files = pdfs.length ? [pdfs[0]] : photos;
  $("#ocOut").hidden = true;
  if (!state.files.length) { say(T("pdfErrNotPdf")); setBusy(false); return; }
  say(`${state.files.map((file) => file.name).join(", ")} · ${kb(state.files.reduce((sum, file) => sum + file.size, 0))} KB`);
  status("");
  setBusy(false);
});
$$("[data-oc-lang]").forEach((chip) => chip.addEventListener("click", () => {
  state.lang = chip.dataset.ocLang;
  $$("[data-oc-lang]").forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
}));
$("#ocRun").addEventListener("click", run);
$("#ocStop").addEventListener("click", () => state.stop?.());
$("#ocCopy").addEventListener("click", async () => {
  const button = $("#ocCopy");
  try { await navigator.clipboard.writeText($("#ocText").value); } catch { $("#ocText").select(); document.execCommand("copy"); }
  button.textContent = T("ocrCopied");
  setTimeout(() => { button.textContent = T("ocrCopy"); }, 1500);
});
offerSave($("#ocPdf"), "ocr-pdf", () => "document");
})();
