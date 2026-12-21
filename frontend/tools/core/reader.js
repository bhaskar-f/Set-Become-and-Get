/* The scan reader (tesseract.js, from this site only) shared by "Read text from scans" and "Edit PDF text".
   open(lang, { onProgress, guard }) gives { recognize(canvas) → { text, words, lines, paragraphs }, close() }.
   Boxes are in pixels of the canvas, y downwards. */
(() => {
const { make } = window.SetBGetToolKit;

let loading = null;
function load() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = make("script", { src: "/tools/lib/ocr/tesseract.min.js" });
      script.onload = () => resolve(window.Tesseract);
      script.onerror = () => { loading = null; reject(Object.assign(new Error("load"), { code: "ocrLoad" })); };
      document.head.append(script);
    });
  }
  return loading;
}
const box = (item) => ({ x0: item.bbox.x0, y0: item.bbox.y0, x1: item.bbox.x1, y1: item.bbox.y1 });
function shape(data) {
  const blocks = data.blocks || [];
  const paragraphs = blocks.flatMap((block) => block.paragraphs);
  const lines = paragraphs.flatMap((paragraph) => paragraph.lines);
  const words = lines.flatMap((line) => line.words).filter((word) => word.text && word.text.trim() && word.confidence >= 20).map((word) => ({ text: word.text.trim(), ...box(word) }));
  return {
    text: (data.text || "").trim(),
    words,
    lines: lines.filter((line) => line.text && line.text.trim()).map((line) => ({ text: line.text.replace(/\s+/g, " ").trim(), ...box(line) })),
    paragraphs: paragraphs.filter((paragraph) => paragraph.text && paragraph.text.trim()).map((paragraph) => ({ text: paragraph.lines.map((line) => line.text.trim()).filter(Boolean).join(" ").replace(/\s+/g, " "), lines: paragraph.lines.length, ...box(paragraph) })),
  };
}
async function open(lang, { onProgress = () => {}, guard = (promise) => promise } = {}) {
  const Tesseract = await guard(load());
  let progress = onProgress;
  // createWorker never settles when a language file is missing; it only tells errorHandler. The files are gzipped but
  // not named .gz (the reader looks at the bytes): Android unpacks and renames .gz files when an app is built.
  const worker = await guard(new Promise((resolve, reject) => {
    Tesseract.createWorker(lang, 1, {
      workerPath: "/tools/lib/ocr/worker.min.js", corePath: "/tools/lib/ocr", langPath: "/tools/lib/ocr/lang", gzip: false, workerBlobURL: false,
      logger: (message) => { if (message.status === "recognizing text") progress(Math.round(message.progress * 100)); },
      errorHandler: (error) => { console.error("The scan reader failed:", error); reject(Object.assign(new Error("load"), { code: "ocrLoad" })); },
    }).then(resolve, reject);
  }));
  return {
    setProgress(fn) { progress = fn; },
    async recognize(canvas) { const { data } = await guard(worker.recognize(canvas, {}, { text: true, blocks: true })); return shape(data); },
    async close() { try { await worker.terminate(); } catch { /* already gone */ } },
  };
}
window.SetBGetReader = { open };
})();
