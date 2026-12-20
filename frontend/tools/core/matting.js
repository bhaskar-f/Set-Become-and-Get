/* Finding the person in a photo: a small portrait model (MODNet) runs in this browser with onnxruntime-web. Shared by Photo background
   and the Photo studio. The photo is never sent anywhere; the model files come from this site and the browser keeps them. */
(() => {
const { make } = window.SetBGetToolKit;
const BASE = "/tools/lib/bg/";

/* ---------- Loading the runtime and the model (once per visit; the browser keeps the files) ---------- */
let runtime = null;
function loadRuntime() {
  if (!runtime) {
    runtime = new Promise((resolve, reject) => {
      const script = make("script", { src: `${BASE}ort.wasm.min.js` });
      script.onload = () => {
        const ort = window.ort;
        ort.env.wasm.wasmPaths = BASE;
        ort.env.wasm.numThreads = 1; // threads need a cross-origin isolated page
        resolve(ort);
      };
      script.onerror = () => { runtime = null; reject(new Error("load")); };
      document.head.append(script);
    });
  }
  return runtime;
}
let session = null;
async function loadSession(onProgress) {
  if (session) return session;
  const ort = await loadRuntime();
  const response = await fetch(`${BASE}modnet.onnx`);
  if (!response.ok) throw new Error("load");
  const total = Number(response.headers.get("content-length")) || 25888640;
  const reader = response.body.getReader();
  const parts = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    received += value.length;
    onProgress(Math.min(99, Math.round((received / total) * 100)));
  }
  const bytes = new Uint8Array(received);
  let at = 0;
  for (const part of parts) { bytes.set(part, at); at += part.length; }
  session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  return session;
}

/* ---------- Finding the person: a soft mask, 0 (background) to 255 (person), as a canvas the size of the photo ---------- */
async function cutOut(canvas, onProgress, onThinking) {
  const ort = await loadRuntime();
  const net = await loadSession(onProgress);
  onThinking();
  // The model reads pictures whose sides are multiples of 32, with the short side about 512 pixels.
  const scale = 512 / Math.min(canvas.width, canvas.height);
  const w = Math.max(32, Math.round((canvas.width * scale) / 32) * 32), h = Math.max(32, Math.round((canvas.height * scale) / 32) * 32);
  const small = make("canvas", { width: w, height: h });
  small.getContext("2d").drawImage(canvas, 0, 0, w, h);
  const pixels = small.getContext("2d").getImageData(0, 0, w, h).data;
  const input = new Float32Array(3 * w * h);
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) input[c * w * h + i] = (pixels[i * 4 + c] / 255 - 0.5) / 0.5;
  const output = await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, h, w]) });
  const alpha = output[net.outputNames[0]].data;
  const mask = make("canvas", { width: w, height: h });
  const image = mask.getContext("2d").createImageData(w, h);
  // The faint haze either side of the person is cleared, so a plain background comes out exactly plain.
  for (let i = 0; i < w * h; i++) {
    image.data[i * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, (alpha[i] - 0.08) / 0.84)));
    image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = 0;
  }
  mask.getContext("2d").putImageData(image, 0, 0);
  // Scaled up to the photo with smoothing, so the edge follows the person and not the small picture's pixels.
  const full = make("canvas", { width: canvas.width, height: canvas.height });
  const context = full.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(mask, 0, 0, canvas.width, canvas.height);
  return full;
}

window.SetBGetMatting = { cutOut };
})();
