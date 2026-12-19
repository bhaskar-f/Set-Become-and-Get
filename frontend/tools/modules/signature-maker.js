// Draw a signature and save it as a trimmed picture, in this browser.
(() => {
const { T, $, $$, make, setUrl, toBlob, offerSave } = window.SetBGetToolKit;

const state = { strokes: [], ink: "#111111", pen: 5, drawing: null };
const pad = $("#sgPad");
const context = pad.getContext("2d");
const status = () => {};
function redraw() {
  context.clearRect(0, 0, pad.width, pad.height);
  context.lineCap = context.lineJoin = "round";
  for (const stroke of state.strokes) {
    context.strokeStyle = context.fillStyle = stroke.ink;
    context.lineWidth = stroke.pen * 2;
    if (stroke.points.length === 1) { context.beginPath(); context.arc(stroke.points[0].x, stroke.points[0].y, stroke.pen, 0, Math.PI * 2); context.fill(); continue; }
    context.beginPath();
    context.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length - 1; i++) {
      const mid = { x: (stroke.points[i].x + stroke.points[i + 1].x) / 2, y: (stroke.points[i].y + stroke.points[i + 1].y) / 2 };
      context.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, mid.x, mid.y);
    }
    const last = stroke.points[stroke.points.length - 1];
    context.lineTo(last.x, last.y);
    context.stroke();
  }
}
const at = (event) => { const box = pad.getBoundingClientRect(); return { x: ((event.clientX - box.left) / box.width) * pad.width, y: ((event.clientY - box.top) / box.height) * pad.height }; };
pad.addEventListener("pointerdown", (event) => {
  pad.setPointerCapture(event.pointerId);
  state.drawing = { ink: state.ink, pen: state.pen, points: [at(event)] };
  state.strokes.push(state.drawing);
  redraw();
  event.preventDefault();
});
pad.addEventListener("pointermove", (event) => { if (!state.drawing) return; state.drawing.points.push(at(event)); redraw(); });
const end = () => { if (!state.drawing) return; state.drawing = null; changed(); };
pad.addEventListener("pointerup", end);
pad.addEventListener("pointercancel", end);

let timer = null;
function changed() {
  const has = state.strokes.length > 0;
  $("#sgUndo").disabled = $("#sgClear").disabled = !has;
  clearTimeout(timer);
  timer = setTimeout(save, 150);
}
// The ink with a small margin, as a picture on clear or white ground.
function trimmed(ground) {
  const data = context.getImageData(0, 0, pad.width, pad.height).data;
  let minX = pad.width, minY = pad.height, maxX = -1, maxY = -1;
  for (let y = 0; y < pad.height; y++) for (let x = 0; x < pad.width; x++) if (data[(y * pad.width + x) * 4 + 3] > 8) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  if (maxX < 0) return null;
  const margin = 16;
  const w = maxX - minX + 1 + margin * 2, h = maxY - minY + 1 + margin * 2;
  const out = make("canvas", { width: w, height: h });
  const ctx = out.getContext("2d");
  if (ground) { ctx.fillStyle = ground; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(pad, minX - margin, minY - margin, w, h, 0, 0, w, h);
  return out;
}
async function save() {
  const clear = trimmed(null);
  for (const id of ["#sgPng", "#sgJpg", "#sgResize"]) $(id).hidden = !clear;
  if (!clear) return;
  $("#sgPng").href = setUrl("sig-png", await toBlob(clear, "image/png"));
  $("#sgPng").download = "signature.png";
  $("#sgJpg").href = setUrl("sig-jpg", await toBlob(trimmed("#ffffff"), "image/jpeg", 0.95));
  $("#sgJpg").download = "signature.jpg";
}
$("#sgUndo").addEventListener("click", () => { state.strokes.pop(); redraw(); changed(); });
$("#sgClear").addEventListener("click", () => { state.strokes = []; redraw(); changed(); });
$$("[data-sg-ink]").forEach((chip) => chip.addEventListener("click", () => { state.ink = chip.dataset.sgInk; $$("[data-sg-ink]").forEach((other) => other.setAttribute("aria-pressed", String(other === chip))); }));
$$("[data-sg-pen]").forEach((chip) => chip.addEventListener("click", () => { state.pen = Number(chip.dataset.sgPen); $$("[data-sg-pen]").forEach((other) => other.setAttribute("aria-pressed", String(other === chip))); }));
offerSave($("#sgPng"), "sig-png", () => "signature");
void status; void T;
})();
