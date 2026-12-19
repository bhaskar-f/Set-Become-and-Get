// Join photos into one picture, in this browser.
(() => {
const { T, $, $$, make, kb, setUrl, toBlob, loadImage, dropTarget, offerSave } = window.SetBGetToolKit;
const { drawInto } = window.SetBGetImages;

const state = { images: [], layout: "grid", shape: 4 / 3, gap: 12, back: "#ffffff" };
const MAX_PHOTOS = 9, WIDTH = 2000;
const status = (text) => { $("#coStatus").textContent = text; };
function layout(count) {
  if (state.layout === "row") return { cols: count, rows: 1 };
  if (state.layout === "column") return { cols: 1, rows: count };
  const cols = Math.ceil(Math.sqrt(count));
  return { cols, rows: Math.ceil(count / cols) };
}
async function draw() {
  const count = state.images.length;
  if (count < 2) return;
  const { cols, rows } = layout(count);
  const gap = state.gap;
  const cellW = Math.floor((WIDTH - gap * (cols + 1)) / cols), cellH = Math.round(cellW / state.shape);
  const canvas = make("canvas", { width: cellW * cols + gap * (cols + 1), height: cellH * rows + gap * (rows + 1) });
  const context = canvas.getContext("2d");
  context.fillStyle = state.back;
  context.fillRect(0, 0, canvas.width, canvas.height);
  state.images.forEach((image, index) => {
    const col = index % cols, row = Math.floor(index / cols);
    // A last short row is centred.
    const inRow = row === rows - 1 ? count - row * cols : cols;
    const shift = ((cols - inRow) * (cellW + gap)) / 2;
    drawInto(context, image, gap + col * (cellW + gap) + shift, gap + row * (cellH + gap), cellW, cellH, { fit: "fill" });
  });
  const preview = $("#coCanvas");
  preview.width = canvas.width;
  preview.height = canvas.height;
  preview.getContext("2d").drawImage(canvas, 0, 0);
  $("#coStageHost").hidden = false;
  const link = $("#coDownload");
  link.href = setUrl("collage", await toBlob(canvas, "image/jpeg", 0.92));
  link.download = "collage.jpg";
  link.hidden = false;
  status(`${canvas.width} × ${canvas.height} px`);
}
dropTarget($("#coFile").closest("label"), $("#coFile"), async (files) => {
  const picked = files.filter((file) => /^image\/(jpeg|png|webp)$/.test(file.type));
  if (picked.length < 2) { status(T("coNeedTwo")); return; }
  if (picked.length > MAX_PHOTOS) status(T("coTooMany", { n: MAX_PHOTOS }));
  const loaded = [];
  for (const file of picked.slice(0, MAX_PHOTOS)) { const { image, url } = await loadImage(file); loaded.push({ image, url }); }
  state.images = loaded.map((item) => item.image);
  $("#coEmpty").hidden = true;
  const info = $("#coInfo");
  info.textContent = `${T("coCount", { n: state.images.length })} · ${kb(picked.slice(0, MAX_PHOTOS).reduce((sum, file) => sum + file.size, 0))} KB · ${T("tapToChange")}`;
  info.hidden = false;
  await draw();
});
const choose = (attribute, key, parse = (value) => value) => $$(`[${attribute}]`).forEach((chip) => chip.addEventListener("click", () => {
  state[key] = parse(chip.getAttribute(attribute));
  $$(`[${attribute}]`).forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
  draw();
}));
choose("data-co-layout", "layout");
choose("data-co-shape", "shape", Number);
choose("data-co-gap", "gap", Number);
choose("data-co-back", "back");
offerSave($("#coDownload"), "collage", () => "photo");
})();
