// Convert images to JPG, PNG, WEBP, BMP or ICO. Runs in this browser; nothing is uploaded.
(() => {
const { T, $, $$, kb, toBlob, debounce, setUrl, loadImage, loadPdfLibrary, loadPdfJs, clearPreview, showImagePreview, showPdfPreview, dropTarget, offerSave, param, textParam, dateParam } = window.SetBGetToolKit;

// HEIC (iPhone photos) and TIFF (scanners): most browsers cannot open them, so a decoder is loaded when needed.
const libraries = {};
function loadScript(src) {
  libraries[src] = libraries[src] || new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => { delete libraries[src]; script.remove(); reject(new Error("library-load-failed")); };
    document.head.append(script);
  });
  return libraries[src];
}
function canvasFor(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
async function decodeHeic(buffer) {
  await loadScript("/tools/lib/heif.js");
  const heif = await window.libheif();
  const [picture] = new heif.HeifDecoder().decode(new Uint8Array(buffer));
  if (!picture) throw new Error("unreadable");
  const canvas = canvasFor(picture.get_width(), picture.get_height());
  const context = canvas.getContext("2d");
  const pixels = context.createImageData(canvas.width, canvas.height);
  await new Promise((resolve, reject) => picture.display(pixels, (done) => (done ? resolve() : reject(new Error("unreadable")))));
  context.putImageData(pixels, 0, 0);
  return canvas;
}
// The first page of a TIFF.
async function decodeTiff(buffer) {
  await loadScript("/tools/lib/tiff.js");
  const tiff = window.SetBGetTiff;
  const [page] = tiff.decode(buffer);
  tiff.decodeImage(buffer, page);
  const rgba = tiff.toRGBA8(page);
  const canvas = canvasFor(page.width, page.height);
  canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length), page.width, page.height), 0, 0);
  return canvas;
}
// The browser opens what it can (Safari opens HEIC and TIFF itself); otherwise decode to PNG first.
async function openPicture(file) {
  try {
    return await loadImage(file);
  } catch (error) {
    const decode = /\.(heic|heif)$/i.test(file.name) || /^image\/hei[cf]/i.test(file.type) ? decodeHeic
      : /\.tiff?$/i.test(file.name) || file.type === "image/tiff" ? decodeTiff : null;
    if (!decode) throw error;
    return loadImage(await toBlob(await decode(await file.arrayBuffer()), "image/png"));
  }
}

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
    const { image, url } = await openPicture(file);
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
