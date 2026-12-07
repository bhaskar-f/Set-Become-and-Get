// PDF to JPG or PNG: draw each chosen page as a picture. Runs in this browser.
(() => {
const { T, $, $$, kb, toBlob, setUrl, clearPreview, showImagePreview, dropTarget, offerSave, param, textParam } = window.SetBGetToolKit;
const { parseRanges, pdfJob, pdfError, openForTool, renderAtDpi, baseName } = window.SetBGetPages;

const state = { file: null, pdf: null, count: 0, format: "jpeg", dpi: 150 };
const status = (text) => { $("#topicStatus").textContent = text; };
// Phones cannot make very large canvases; keep each picture under about 16 million pixels.
const MAX_PIXELS = 16e6;

function resetResult() {
  const link = $("#topicDownload");
  link.hidden = true;
  clearPreview(link);
  status("");
}
function chip(attribute, key, value) {
  state[key] = value;
  $$(`[data-${attribute}]`).forEach((item) => item.setAttribute("aria-pressed", String(item.dataset[attribute] === String(value))));
  resetResult();
}
$$("[data-format]").forEach((item) => item.addEventListener("click", () => chip("format", "format", item.dataset.format)));
$$("[data-dpi]").forEach((item) => item.addEventListener("click", () => chip("dpi", "dpi", Number(item.dataset.dpi))));
$("#topicRange").addEventListener("input", resetResult);

dropTarget($("#topicFile").closest("label"), $("#topicFile"), async ([file]) => {
  state.pdf?.close();
  Object.assign(state, { file: null, pdf: null, count: 0 });
  $("#topicRun").disabled = true;
  resetResult();
  status(T("pdfOpening"));
  try {
    const { info, pdf } = await openForTool(file);
    Object.assign(state, { file, pdf, count: info.pages.length });
    $("#topicEmpty").hidden = true;
    const label = $("#topicInfo");
    label.textContent = `${file.name} · ${T("pagesCount", { n: state.count })} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    $("#topicRun").disabled = false;
    status("");
  } catch (error) {
    console.error("PDF to JPG could not open the file:", error);
    status(pdfError(error));
  }
});

$("#topicRun").addEventListener("click", async () => {
  if (!state.pdf) return;
  const text = $("#topicRange").value.trim();
  const pages = text ? parseRanges(text, state.count) : Array.from({ length: state.count }, (_, index) => index + 1);
  if (!pages) { status(T("pagesInvalid", { total: state.count })); return; }
  const { file, format, dpi } = state;
  const extension = format === "jpeg" ? "jpg" : format;
  const name = baseName(file.name);
  $("#topicRun").disabled = true;
  resetResult();
  try {
    const files = [];
    let first = null;
    for (const [position, number] of pages.entries()) {
      status(T("topicPage", { page: position + 1, total: pages.length }));
      const page = await state.pdf.doc.getPage(number);
      const size = page.getViewport({ scale: 1 });
      const fit = Math.sqrt(MAX_PIXELS / (((size.width * dpi) / 72) * ((size.height * dpi) / 72)));
      const canvas = await renderAtDpi(state.pdf.doc, number, fit < 1 ? dpi * fit : dpi);
      const blob = await toBlob(canvas, `image/${format}`, 0.9);
      canvas.width = 0;
      canvas.height = 0;
      if (state.file !== file) return;
      if (!first) first = blob;
      files.push({ name: `${name}-page-${number}.${extension}`, bytes: new Uint8Array(await blob.arrayBuffer()) });
    }
    const link = $("#topicDownload");
    if (files.length === 1) {
      link.href = setUrl("topic", first);
      link.download = files[0].name;
      link.dataset.t = "downloadImage";
      showImagePreview(link, link.href);
      status(T("topicDoneOne", { size: kb(first.size) }));
    } else {
      status(T("pdfBusy"));
      const result = await pdfJob("zip", null, { files });
      if (state.file !== file) return;
      const zip = new Blob([result.bytes], { type: "application/zip" });
      link.href = setUrl("topic", zip);
      link.download = `${name}-pictures.zip`;
      link.dataset.t = "downloadZip";
      status(T("topicDoneMany", { n: files.length, size: kb(zip.size) }));
    }
    link.textContent = T(link.dataset.t);
    link.hidden = false;
  } catch (error) {
    console.error("PDF to JPG failed:", error);
    status(pdfError(error));
  } finally {
    $("#topicRun").disabled = !state.pdf;
  }
});
// ?format=png&dpi=300 from another page.
{
  const format = textParam("format", ["jpeg", "png", "webp"]);
  if (format) chip("format", "format", format);
  const dpi = param("dpi", { min: 100, max: 300 });
  if ([100, 150, 300].includes(dpi)) chip("dpi", "dpi", dpi);
}
// A single picture can be kept as a photo; a ZIP is kept as a document.
offerSave($("#topicDownload"), "topic", () => ($("#topicDownload").download.endsWith(".zip") ? "document" : "photo"));
})();
