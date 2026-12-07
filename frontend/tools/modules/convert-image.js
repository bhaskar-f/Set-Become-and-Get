// Convert images to JPG, PNG, WEBP, BMP or ICO. Runs in this browser; nothing is uploaded.
(() => {
const { T, $, $$, kb, toBlob, debounce, setUrl, loadImage, loadPdfLibrary, loadPdfJs, clearPreview, showImagePreview, showPdfPreview, dropTarget, offerSave, param, textParam, dateParam } = window.SetBGetToolKit;

const convert = { image: null, name: "image", format: "image/jpeg" };
const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/bmp": "bmp", "image/x-icon": "ico" };
// The picture in the chosen format, with its pixel size. An icon is a square of at most 256 px.
async function render(image, format, quality) {
  const { encodeBmp, encodeIco } = window.SetBGetImages;
  // An SVG without its own size reports 0: give it a usable one.
  let width = image.naturalWidth || 1024;
  let height = image.naturalHeight || 1024;
  const canvas = document.createElement("canvas");
  const icon = format === "image/x-icon";
  const side = Math.min(256, Math.max(width, height));
  canvas.width = icon ? side : width;
  canvas.height = icon ? side : height;
  const context = canvas.getContext("2d");
  if (format === "image/jpeg" || format === "image/bmp") { context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height); }
  if (icon) {
    const scale = side / Math.max(width, height);
    context.drawImage(image, (side - width * scale) / 2, (side - height * scale) / 2, width * scale, height * scale);
    width = height = side;
  } else context.drawImage(image, 0, 0, width, height);
  let blob;
  if (format === "image/bmp") blob = new Blob([encodeBmp(context.getImageData(0, 0, width, height).data, width, height)], { type: format });
  else if (icon) {
    const png = await toBlob(canvas, "image/png");
    blob = png && new Blob([encodeIco(new Uint8Array(await png.arrayBuffer()), side)], { type: format });
  } else blob = await toBlob(canvas, format, quality);
  return { blob, width, height };
}
async function runConvert() {
  if (!convert.image) return;
  const { format } = convert;
  const { blob, width, height } = await render(convert.image, format, Number($("#convertQuality").value) / 100);
  if (!blob || (format === "image/webp" && blob.type !== "image/webp")) {
    $("#convertInfo").textContent = T("noWebp");
    $("#convertDownload").hidden = true;
    clearPreview($("#convertDownload"));
    return;
  }
  const extension = EXTENSIONS[format];
  const link = $("#convertDownload");
  link.href = setUrl("convert", blob);
  link.download = `${convert.name}.${extension}`;
  link.textContent = T("downloadExt", { ext: extension.toUpperCase() });
  link.hidden = false;
  showImagePreview(link, link.href);
  const info = $("#convertInfo");
  delete info.dataset.t;
  info.textContent = `${width} × ${height} px · ${kb(blob.size)} KB`;
}
const rerunConvert = debounce(runConvert);
$$("[data-format]").forEach((chip) => chip.addEventListener("click", () => {
  convert.format = chip.dataset.format;
  $$("[data-format]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  $("#convertQualityField").hidden = !["image/jpeg", "image/webp"].includes(convert.format);
  runConvert();
}));
$("#convertQuality").addEventListener("input", () => { $("#convertQualityValue").textContent = $("#convertQuality").value; rerunConvert(); });
dropTarget($("#convertFile").closest("label"), $("#convertFile"), async ([file]) => {
  try {
    const info = $("#convertInfo");
    delete info.dataset.t;
    info.textContent = "…";
    const { image, url } = await window.SetBGetImages.openPicture(file);
    if (convert.sourceUrl) URL.revokeObjectURL(convert.sourceUrl);
    convert.sourceUrl = url;
    convert.image = image;
    convert.name = file.name.replace(/\.[^.]+$/, "") || "image";
    const source = $("#convertSource");
    source.src = url;
    source.alt = "";
    source.hidden = false;
    $("#convertEmpty").hidden = true;
    await runConvert();
  } catch (error) {
    $("#convertInfo").textContent = T("convertHint");
  }
});
offerSave($("#convertDownload"), "convert");
document.addEventListener("setbget:localechange", () => { if (convert.image) runConvert(); });
})();
