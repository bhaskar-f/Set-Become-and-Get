// Compress PDF. Runs in this browser; the file is never uploaded.
(() => {
const { T, $, $$, kb, toBlob, debounce, setUrl, loadImage, loadPdfLibrary, loadPdfJs, clearPreview, showImagePreview, showPdfPreview, dropTarget, offerSave, param, textParam, dateParam } = window.SetBGetToolKit;

const LEVELS = { light: { scale: 1.6, quality: 0.78 }, balanced: { scale: 1.25, quality: 0.62 }, strong: { scale: 1, quality: 0.45 } };
const compress = { file: null, level: "balanced" };
async function compressOnce(library, PDFDocument, bytes, scale, quality, onPage) {
  const task = library.getDocument({ data: bytes.slice(0), isEvalSupported: false });
  const source = await task.promise;
  const output = await PDFDocument.create();
  for (let number = 1; number <= source.numPages; number++) {
    onPage(number, source.numPages);
    const page = await source.getPage(number);
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;
    const jpeg = await output.embedJpg(new Uint8Array(await (await toBlob(canvas, "image/jpeg", quality)).arrayBuffer()));
    output.addPage([size.width, size.height]).drawImage(jpeg, { x: 0, y: 0, width: size.width, height: size.height });
    page.cleanup();
  }
  await task.destroy();
  return new Blob([await output.save()], { type: "application/pdf" });
}
$$("[data-level]").forEach((chip) => chip.addEventListener("click", () => {
  compress.level = chip.dataset.level;
  $$("[data-level]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
}));
dropTarget($("#compressFile").closest("label"), $("#compressFile"), ([file]) => {
  if (file.type !== "application/pdf") { $("#compressStatus").textContent = T("compressNotPdf"); return; }
  compress.file = file;
  $("#compressEmpty").hidden = true;
  const info = $("#compressSourceInfo");
  info.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
  info.hidden = false;
  $("#compressRun").disabled = false;
  resetCompressResult();
});
function showCompressed(blob, file, message) {
  const link = $("#compressDownload");
  link.href = setUrl("compress", blob);
  link.download = `${file.name.replace(/\.pdf$/i, "")}-compressed.pdf`;
  link.hidden = false;
  showPdfPreview(link, blob);
  const stamp = $("#compressStamp");
  stamp.hidden = false;
  stamp.style.animation = "none";
  void stamp.offsetWidth;
  stamp.style.animation = "";
  $("#compressStatus").textContent = message;
}
function resetCompressResult() {
  $("#compressDownload").hidden = true;
  clearPreview($("#compressDownload"));
  $("#compressStamp").hidden = true;
  $("#compressAsk").hidden = true;
  $("#compressStatus").textContent = "";
}
// Every signed PDF records which bytes its signature covers. Saving it again in any form breaks that.
const isSigned = (bytes) => new TextDecoder("latin1").decode(bytes).includes("/ByteRange");
async function compressWork(work) {
  const file = compress.file;
  if (!file) return;
  const button = $("#compressRun");
  button.disabled = true;
  resetCompressResult();
  $("#compressStatus").textContent = T("compressLoading");
  try {
    await work(file, new Uint8Array(await file.arrayBuffer()), () => compress.file === file);
  } catch (error) {
    console.error("Compress PDF failed:", error);
    $("#compressStatus").textContent = /password|encrypt/i.test(`${error?.name} ${error?.message}`) ? T("compressLocked") : T("compressFailed");
  } finally {
    button.disabled = !compress.file;
  }
}
// Step 1: keep the pages as they are. If that cannot reach the target, ask before doing anything harsher.
$("#compressRun").addEventListener("click", () => compressWork(async (file, bytes, current) => {
  const status = $("#compressStatus");
  const target = Number($("#compressTarget").value) || 0;
  const before = kb(file.size);
  if (isSigned(bytes)) { status.textContent = T("compressSigned"); return; }
  if (target && file.size <= target * 1024) { status.textContent = T("compressFits", { before, target }); return; }
  const { PDFDocument } = await loadPdfLibrary();
  const document_ = await PDFDocument.load(bytes.slice(0), { updateMetadata: false });
  const gentle = new Blob([await document_.save({ useObjectStreams: true, updateFieldAppearances: false })], { type: "application/pdf" });
  if (!current()) return;
  if (target && gentle.size < file.size && gentle.size <= target * 1024) {
    showCompressed(gentle, file, T("compressKept", { before, after: kb(gentle.size) }));
    return;
  }
  status.textContent = "";
  $("#compressAsk").hidden = false;
  $("#compressGo").focus();
}));
$("#compressCancel").addEventListener("click", () => {
  $("#compressAsk").hidden = true;
  $("#compressStatus").textContent = T("compressUnchanged");
});
// Step 2, only after the warning is accepted: redraw every page as a picture.
$("#compressGo").addEventListener("click", () => compressWork(async (file, bytes, current) => {
  const status = $("#compressStatus");
  const target = Number($("#compressTarget").value) || 0;
  const [library, { PDFDocument }] = await Promise.all([loadPdfJs(), loadPdfLibrary()]);
  let { scale, quality } = LEVELS[compress.level];
  let blob = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    blob = await compressOnce(library, PDFDocument, bytes, scale, quality, (page, total) => {
      status.textContent = T(attempt ? "compressTrying" : "compressPage", { page, total });
    });
    if (!target || blob.size <= target * 1024) break;
    scale = Math.max(0.7, scale * 0.8);
    quality = Math.max(0.3, quality - 0.12);
  }
  if (!current()) return;
  const before = kb(file.size);
  const after = kb(blob.size);
  if (blob.size >= file.size) { status.textContent = T("compressAlready", { before }); return; }
  showCompressed(blob, file, T("compressResult", { before, after, pct: Math.round((1 - blob.size / file.size) * 100) }) + (target && after > target ? T("compressStill", { target }) : ""));
}));
// Common upload limits in one tap; a chip stays lit while the box holds its number.
const syncTargetChips = () => $$("[data-target-kb]").forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.targetKb === $("#compressTarget").value)));
$$("[data-target-kb]").forEach((chip) => chip.addEventListener("click", () => {
  $("#compressTarget").value = chip.dataset.targetKb;
  syncTargetChips();
  resetCompressResult();
}));
$("#compressTarget").addEventListener("input", syncTargetChips);
// ?max=200 from a job page fills in the upload limit.
{
  const max = param("max", { min: 20, max: 20000 });
  if (max !== null) $("#compressTarget").value = Math.round(max);
  syncTargetChips();
}
offerSave($("#compressDownload"), "compress");
})();
