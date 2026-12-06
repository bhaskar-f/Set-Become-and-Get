// Merge PDFs and photos into one PDF. Runs in this browser; nothing is uploaded.
(() => {
const { T, $, $$, kb, toBlob, debounce, setUrl, loadImage, loadPdfLibrary, loadPdfJs, clearPreview, showImagePreview, showPdfPreview, dropTarget, offerSave, param, textParam, dateParam } = window.SetBGetToolKit;

let pdfItems = [];
function renderPdfList() {
  const list = $("#pdfList");
  list.replaceChildren(...pdfItems.map((file, index) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = file.name;
    const meta = document.createElement("small");
    meta.textContent = `${file.type === "application/pdf" ? T("kindPdf") : T("kindImage")} · ${Math.max(1, Math.round(file.size / 1024))} KB`;
    const text = document.createElement("span");
    text.className = "tool-list-text";
    text.append(name, meta);
    const buttons = [["↑", "moveUp", -1], ["↓", "moveDown", 1], ["✕", "remove", 0]].map(([label, aria, move]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("aria-label", `${T(aria)}: ${file.name}`);
      button.disabled = (move === -1 && index === 0) || (move === 1 && index === pdfItems.length - 1);
      button.addEventListener("click", () => {
        if (move === 0) pdfItems.splice(index, 1);
        else [pdfItems[index], pdfItems[index + move]] = [pdfItems[index + move], pdfItems[index]];
        renderPdfList();
      });
      return button;
    });
    item.append(text, ...buttons);
    return item;
  }));
  $("#pdfEmpty").hidden = pdfItems.length > 0;
  $("#pdfMake").disabled = pdfItems.length === 0;
  $("#pdfDownload").hidden = true;
  clearPreview($("#pdfDownload"));
  $("#pdfStatus").textContent = "";
}
async function imageToPngBytes(file) {
  const { image, url } = await loadImage(file);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d").drawImage(image, 0, 0);
  URL.revokeObjectURL(url);
  return new Uint8Array(await (await toBlob(canvas, "image/png")).arrayBuffer());
}
$("#pdfMake").addEventListener("click", async () => {
  const status = $("#pdfStatus");
  const button = $("#pdfMake");
  button.disabled = true;
  status.textContent = T("pdfWorking");
  try {
    const { PDFDocument } = await loadPdfLibrary();
    const output = await PDFDocument.create();
    for (const file of pdfItems) {
      if (file.type === "application/pdf") {
        const source = await PDFDocument.load(await file.arrayBuffer());
        const pages = await output.copyPages(source, source.getPageIndices());
        pages.forEach((page) => output.addPage(page));
      } else {
        const bytes = file.type === "image/jpeg" ? new Uint8Array(await file.arrayBuffer()) : await imageToPngBytes(file);
        const image = file.type === "image/jpeg" ? await output.embedJpg(bytes) : await output.embedPng(bytes);
        const page = output.addPage([595.28, 841.89]);
        const margin = 28;
        const fit = Math.min((595.28 - margin * 2) / image.width, (841.89 - margin * 2) / image.height, 1);
        const w = image.width * fit;
        const h = image.height * fit;
        page.drawImage(image, { x: (595.28 - w) / 2, y: (841.89 - h) / 2, width: w, height: h });
      }
    }
    const blob = new Blob([await output.save()], { type: "application/pdf" });
    const link = $("#pdfDownload");
    link.href = setUrl("pdf", blob);
    link.hidden = false;
    showPdfPreview(link, blob);
    status.textContent = T("pdfDone", { n: output.getPageCount(), kb: kb(blob.size) });
  } catch (error) {
    status.textContent = /encrypt/i.test(error.message)
      ? T("pdfLocked")
      : /load-failed/.test(error.message)
        ? T("pdfLoadFailed")
        : T("pdfFailed");
  } finally {
    button.disabled = pdfItems.length === 0;
  }
});
dropTarget($("#pdfFiles").closest("label"), $("#pdfFiles"), (files) => {
  pdfItems = pdfItems.concat(files.filter((file) => /^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.type)));
  renderPdfList();
});
offerSave($("#pdfDownload"), "pdf");
document.addEventListener("setbget:localechange", () => { if (pdfItems.length) renderPdfList(); });
})();
