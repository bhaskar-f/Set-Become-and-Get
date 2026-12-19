// Make and read QR codes in this browser (qrcode and jsQR, loaded from this site only on this page).
(() => {
const { T, $, $$, make, setUrl, loadImage, dropTarget } = window.SetBGetToolKit;

let library = null;
function loadLibrary() {
  if (window.SetBGetQr) return Promise.resolve(window.SetBGetQr);
  if (!library) {
    library = new Promise((resolve, reject) => {
      const script = make("script", { src: "/tools/lib/qr.js" });
      script.onload = () => resolve(window.SetBGetQr);
      script.onerror = () => { library = null; reject(new Error("load")); };
      document.head.append(script);
    });
  }
  return library;
}

/* ---------- Mode ---------- */
$$("[data-qr-mode]").forEach((chip) => chip.addEventListener("click", () => {
  const read = chip.dataset.qrMode === "read";
  $$("[data-qr-mode]").forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
  $("#qrMakePane").hidden = read;
  $("#qrReadPane").hidden = !read;
  if (!read) stopCamera();
}));

/* ---------- Make ---------- */
let timer = null;
async function makeCode() {
  const text = $("#qrText").value.trim();
  const canvas = $("#qrCanvas");
  const png = $("#qrPng"), svg = $("#qrSvg");
  if (!text) { canvas.hidden = png.hidden = svg.hidden = true; $("#qrMakeStatus").textContent = ""; return; }
  try {
    const { QRCode } = await loadLibrary();
    const options = { errorCorrectionLevel: $("#qrLevel").value, margin: 4, width: 640 };
    await QRCode.toCanvas(canvas, text, options);
    canvas.hidden = false;
    $("#qrMakeStatus").textContent = "";
    png.href = setUrl("qr-png", await new Promise((resolve) => canvas.toBlob(resolve, "image/png")));
    png.download = "qr-code.png";
    png.hidden = false;
    svg.href = setUrl("qr-svg", new Blob([await QRCode.toString(text, { ...options, type: "svg" })], { type: "image/svg+xml" }));
    svg.download = "qr-code.svg";
    svg.hidden = false;
  } catch (error) {
    canvas.hidden = png.hidden = svg.hidden = true;
    $("#qrMakeStatus").textContent = T(/too big|too long|Data too/i.test(String(error?.message)) ? "qrTooLong" : "qrFailed");
  }
}
$("#qrText").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(makeCode, 250); });
$("#qrLevel").addEventListener("change", makeCode);

/* ---------- Read ---------- */
function show(text) {
  const box = $("#qrResult");
  if (!text) { box.hidden = true; $("#qrCopy").hidden = true; $("#qrOpen").hidden = true; return; }
  box.value = text;
  box.hidden = false;
  $("#qrCopy").hidden = false;
  const link = $("#qrOpen");
  const safe = /^https?:\/\//i.test(text);
  link.hidden = !safe;
  if (safe) link.href = text;
  $("#qrReadStatus").textContent = T("qrFound");
}
async function decode(canvas) {
  const { jsQR } = await loadLibrary();
  const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data.data, data.width, data.height, { inversionAttempts: "attemptBoth" });
}
dropTarget($("#qrFile").closest("label"), $("#qrFile"), async ([file]) => {
  show("");
  $("#qrReadStatus").textContent = "";
  try {
    const { image, url } = await loadImage(file);
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = make("canvas", { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    const code = await decode(canvas);
    if (code?.data) show(code.data); else $("#qrReadStatus").textContent = T("qrNone");
  } catch {
    $("#qrReadStatus").textContent = T("qrFailed");
  }
});
let stream = null, looking = 0;
function stopCamera() {
  cancelAnimationFrame(looking);
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  $("#qrVideo").srcObject = null;
  $("#qrLive").hidden = true;
}
$("#qrCamera").addEventListener("click", async () => {
  if (stream) return;
  show("");
  try {
    await loadLibrary();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    const video = $("#qrVideo");
    video.srcObject = stream;
    await video.play();
    $("#qrLive").hidden = false;
    $("#qrReadStatus").textContent = T("qrLooking");
    const frame = make("canvas");
    const look = async () => {
      if (!stream) return;
      if (video.videoWidth) {
        const scale = Math.min(1, 800 / video.videoWidth);
        frame.width = Math.round(video.videoWidth * scale);
        frame.height = Math.round(video.videoHeight * scale);
        frame.getContext("2d", { willReadFrequently: true }).drawImage(video, 0, 0, frame.width, frame.height);
        const code = await decode(frame);
        if (code?.data) { stopCamera(); show(code.data); return; }
      }
      looking = requestAnimationFrame(look);
    };
    look();
  } catch {
    stopCamera();
    $("#qrReadStatus").textContent = T("scCamDenied");
  }
});
$("#qrStop").addEventListener("click", () => { stopCamera(); $("#qrReadStatus").textContent = ""; });
$("#qrCopy").addEventListener("click", async () => {
  const button = $("#qrCopy");
  try { await navigator.clipboard.writeText($("#qrResult").value); } catch { $("#qrResult").select(); document.execCommand("copy"); }
  button.textContent = T("ocrCopied");
  setTimeout(() => { button.textContent = T("ocrCopy"); }, 1500);
});
window.addEventListener("pagehide", stopCamera);
})();
