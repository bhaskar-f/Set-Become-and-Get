// Convert images between JPG, PNG and WEBP. Runs in this browser; nothing is uploaded.
(() => {
const { T, $, $$, kb, toBlob, debounce, setUrl, loadImage, loadPdfLibrary, loadPdfJs, clearPreview, showImagePreview, showPdfPreview, dropTarget, offerSave, param, textParam, dateParam } = window.SetBGetToolKit;

const convert = { image: null, name: "image", format: "image/jpeg" };
async function runConvert() {
  if (!convert.image) return;
  const { image } = convert;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (convert.format === "image/jpeg") { context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height); }
  context.drawImage(image, 0, 0);
  const quality = Number($("#convertQuality").value) / 100;
  const blob = await toBlob(canvas, convert.format, quality);
  if (!blob || (convert.format === "image/webp" && blob.type !== "image/webp")) {
    $("#convertInfo").textContent = T("noWebp");
    $("#convertDownload").hidden = true;
    clearPreview($("#convertDownload"));
    return;
  }
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[convert.format];
  const link = $("#convertDownload");
  link.href = setUrl("convert", blob);
  link.download = `${convert.name}.${extension}`;
  link.textContent = T("downloadExt", { ext: extension.toUpperCase() });
  link.hidden = false;
  showImagePreview(link, link.href);
  const info = $("#convertInfo");
  delete info.dataset.t;
  info.textContent = `${image.naturalWidth} × ${image.naturalHeight} px · ${kb(blob.size)} KB`;
}
const rerunConvert = debounce(runConvert);
$$("[data-format]").forEach((chip) => chip.addEventListener("click", () => {
  convert.format = chip.dataset.format;
  $$("[data-format]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  $("#convertQualityField").hidden = convert.format === "image/png";
  runConvert();
}));
$("#convertQuality").addEventListener("input", () => { $("#convertQualityValue").textContent = $("#convertQuality").value; rerunConvert(); });
dropTarget($("#convertFile").closest("label"), $("#convertFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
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
    $("#convertInfo").textContent = T("chooseImageHint");
  }
});
offerSave($("#convertDownload"), "convert");
document.addEventListener("setbget:localechange", () => { if (convert.image) runConvert(); });
})();
