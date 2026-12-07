// Photos into one PDF, one per page. Runs in this browser; nothing is uploaded.
(() => {
const { T, $, $$, kb, setUrl, loadPdfLibrary, clearPreview, showPdfPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const A4 = [595.28, 841.89];
const PICTURE = /^image\/(jpeg|png|webp|gif|bmp|avif|heic|heif|tiff)$|\.(heic|heif|tiff?)$/i;

let files = [];
let size = "a4";
// Any change makes the finished PDF out of date.
function reset() {
  $("#itpDownload").hidden = true;
  clearPreview($("#itpDownload"));
  $("#itpStatus").textContent = "";
}
function renderList() {
  $("#itpList").replaceChildren(...files.map((file, index) => {
    const item = document.createElement("li");
    const text = document.createElement("span");
    text.className = "tool-list-text";
    const name = document.createElement("span");
    name.textContent = file.name;
    const meta = document.createElement("small");
    meta.textContent = `${T("kindImage")} · ${Math.max(1, Math.round(file.size / 1024))} KB`;
    text.append(name, meta);
    const buttons = [["↑", "moveUp", -1], ["↓", "moveDown", 1], ["✕", "remove", 0]].map(([label, aria, move]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("aria-label", `${T(aria)}: ${file.name}`);
      button.disabled = (move === -1 && index === 0) || (move === 1 && index === files.length - 1);
      button.addEventListener("click", () => {
        if (move === 0) files.splice(index, 1);
        else [files[index], files[index + move]] = [files[index + move], files[index]];
        renderList();
      });
      return button;
    });
    item.append(text, ...buttons);
    return item;
  }));
  $("#itpEmpty").hidden = files.length > 0;
  $("#itpMake").disabled = files.length === 0;
  reset();
}
// The page for one picture, and where the picture goes on it (points).
function layout(width, height) {
  const margin = Number($("#itpMargin").value);
  if (size === "photo") {
    // 96 pixels to the inch, within the largest page PDF readers accept.
    const scale = Math.min(0.75, (14400 - margin * 2) / Math.max(width, height));
    const w = width * scale, h = height * scale;
    return { page: [w + margin * 2, h + margin * 2], x: margin, y: margin, width: w, height: h };
  }
  const turn = $("#itpTurn").value;
  const wide = turn === "landscape" || (turn === "auto" && width > height);
  const page = wide ? [A4[1], A4[0]] : A4;
  const fit = Math.min((page[0] - margin * 2) / width, (page[1] - margin * 2) / height);
  const w = width * fit, h = height * fit;
  return { page, x: (page[0] - w) / 2, y: (page[1] - h) / 2, width: w, height: h };
}
$("#itpMake").addEventListener("click", async () => {
  const status = $("#itpStatus");
  const button = $("#itpMake");
  button.disabled = true;
  status.textContent = T("pdfWorking");
  try {
    const { PDFDocument } = await loadPdfLibrary();
    const output = await PDFDocument.create();
    for (const file of files) {
      const { bytes, png } = await window.SetBGetImages.uprightPicture(file);
      const image = png ? await output.embedPng(bytes) : await output.embedJpg(bytes);
      const { page, ...place } = layout(image.width, image.height);
      output.addPage(page).drawImage(image, place);
    }
    const blob = new Blob([await output.save()], { type: "application/pdf" });
    const link = $("#itpDownload");
    link.href = setUrl("itp", blob);
    link.hidden = false;
    showPdfPreview(link, blob);
    status.textContent = T("pdfDone", { n: output.getPageCount(), kb: kb(blob.size) });
  } catch (error) {
    status.textContent = /load-failed/.test(error.message) ? T("pdfLoadFailed") : T("pdfFailed");
  } finally {
    button.disabled = files.length === 0;
  }
});
$$("[data-size]").forEach((chip) => chip.addEventListener("click", () => {
  size = chip.dataset.size;
  $$("[data-size]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  $("#itpTurnField").hidden = size === "photo";
  reset();
}));
["#itpTurn", "#itpMargin"].forEach((id) => $(id).addEventListener("change", reset));
dropTarget($("#itpFiles").closest("label"), $("#itpFiles"), (added) => {
  files = files.concat(added.filter((file) => PICTURE.test(file.type) || PICTURE.test(file.name)));
  renderList();
});
offerSave($("#itpDownload"), "itp");
document.addEventListener("setbget:localechange", () => { if (files.length) renderList(); });
})();
