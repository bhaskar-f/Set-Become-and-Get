// Put a plain colour behind the person in a photo. The person is cut out by a small portrait model (MODNet) running
// in this browser with onnxruntime-web; the photo is never sent anywhere.
(() => {
const { T, $, $$, make, setUrl, loadImage, dropTarget, offerSave } = window.SetBGetToolKit;

const MAX_SIDE = 2400; // output size limit, pixels
const state = { image: null, mask: null, colour: "#ffffff", brush: "erase", busy: false, name: "photo" };
const status = (text) => { $("#bgStatus").textContent = text; };
const say = (text) => { const summary = $("#bgSummary"); summary.dataset.t = ""; summary.textContent = text; };

const { cutOut } = window.SetBGetMatting;

/* ---------- Putting the person on a colour ---------- */
function composite(target = $("#bgCanvas")) {
  const { image, mask, colour } = state;
  target.width = image.width;
  target.height = image.height;
  const context = target.getContext("2d");
  context.clearRect(0, 0, target.width, target.height);
  if (colour !== "clear") { context.fillStyle = colour; context.fillRect(0, 0, target.width, target.height); }
  const person = make("canvas", { width: image.width, height: image.height });
  const pc = person.getContext("2d");
  pc.drawImage(image, 0, 0);
  pc.globalCompositeOperation = "destination-in";
  pc.drawImage(mask, 0, 0);
  context.drawImage(person, 0, 0);
}
function refreshDownload() {
  const clear = state.colour === "clear";
  const canvas = make("canvas");
  composite(canvas);
  canvas.toBlob((blob) => {
    const link = $("#bgDownload");
    link.href = setUrl("background", blob);
    link.download = `${state.name}-${clear ? "transparent" : "background"}.${clear ? "png" : "jpg"}`;
    link.hidden = false;
  }, clear ? "image/png" : "image/jpeg", 0.93);
}

/* ---------- Touching up the edges with a brush ---------- */
let painting = false, last = null, saveTimer = null;
function paint(event) {
  const canvas = $("#bgCanvas");
  const box = canvas.getBoundingClientRect();
  const x = ((event.clientX - box.left) / box.width) * canvas.width, y = ((event.clientY - box.top) / box.height) * canvas.height;
  const radius = Math.max(8, canvas.width * 0.025);
  const context = state.mask.getContext("2d");
  context.globalCompositeOperation = state.brush === "keep" ? "source-over" : "destination-out";
  context.strokeStyle = context.fillStyle = "#000";
  context.lineWidth = radius * 2;
  context.lineCap = "round";
  context.beginPath();
  if (last) { context.moveTo(last.x, last.y); context.lineTo(x, y); context.stroke(); }
  else { context.arc(x, y, radius, 0, Math.PI * 2); context.fill(); }
  last = { x, y };
  composite();
}
$("#bgCanvas").addEventListener("pointerdown", (event) => { if (!state.mask) return; painting = true; last = null; event.currentTarget.setPointerCapture(event.pointerId); paint(event); });
$("#bgCanvas").addEventListener("pointermove", (event) => { if (painting) paint(event); });
["pointerup", "pointercancel"].forEach((name) => $("#bgCanvas").addEventListener(name, () => { if (!painting) return; painting = false; last = null; clearTimeout(saveTimer); saveTimer = setTimeout(refreshDownload, 200); }));

/* ---------- The page ---------- */
dropTarget($("#bgFile").closest("label"), $("#bgFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = make("canvas", { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    Object.assign(state, { image: canvas, mask: null, name: file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 60) || "photo" });
    $("#bgDownload").hidden = true;
    $("#bgBrush").hidden = true;
    $("#bgStageHost").hidden = false;
    $("#bgCanvas").width = canvas.width;
    $("#bgCanvas").height = canvas.height;
    $("#bgCanvas").getContext("2d").drawImage(canvas, 0, 0);
    $("#bgRun").disabled = false;
    say(file.name);
    status("");
  } catch {
    say(T("bgFailed"));
  }
});
$("#bgRun").addEventListener("click", async () => {
  if (state.busy || !state.image) return;
  state.busy = true;
  $("#bgRun").disabled = true;
  try {
    status(T("bgFetching", { percent: 0 }));
    const mask = await cutOut(state.image, (percent) => status(T("bgFetching", { percent })), () => status(T("bgThinking")));
    // Lets the message paint before the model blocks the page.
    state.mask = mask;
    composite();
    $("#bgBrush").hidden = false;
    refreshDownload();
    say(T("bgDone"));
    status("");
  } catch {
    status("");
    say(T("bgFailed"));
  } finally {
    state.busy = false;
    $("#bgRun").disabled = false;
  }
});
$$("[data-bg-colour]").forEach((chip) => chip.addEventListener("click", () => {
  state.colour = chip.dataset.bgColour;
  $$("[data-bg-colour]").forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
  if (state.mask) { composite(); refreshDownload(); }
}));
$$("[data-bg-brush]").forEach((chip) => chip.addEventListener("click", () => {
  state.brush = chip.dataset.bgBrush;
  $$("[data-bg-brush]").forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
}));
offerSave($("#bgDownload"), "background", () => "image");
})();
