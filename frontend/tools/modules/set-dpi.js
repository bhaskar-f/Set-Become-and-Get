// Set the DPI written in a JPG or PNG. The pixels are not touched. Runs in this browser.
(() => {
const { T, $, $$, kb, setUrl, loadImage, clearPreview, dropTarget, offerSave, param } = window.SetBGetToolKit;
const { setDpi, readDpi, stem } = window.SetBGetImages;

const state = { file: null, bytes: null, width: 0, height: 0, url: null };
const status = (text) => { $("#dpiStatus").textContent = text; };
const value = () => Math.round(Number($("#dpiValue").value));
const cm = (pixels, dpi) => Math.round(((pixels * 2.54) / dpi) * 10) / 10;

function describe() {
  const dpi = value();
  const box = $("#dpiPrint");
  $$("[data-dpi-value]").forEach((chip) => chip.setAttribute("aria-pressed", String(Number(chip.dataset.dpiValue) === dpi)));
  $("#dpiRun").disabled = !state.bytes || !(dpi >= 1 && dpi <= 65535);
  if (!state.bytes) return;
  box.dataset.t = "";
  box.textContent = dpi >= 1 ? T("dpiPrintSize", { dpi, w: cm(state.width, dpi), h: cm(state.height, dpi) }) : "";
}
function resetResult() {
  const link = $("#dpiDownload");
  link.hidden = true;
  clearPreview(link);
  status("");
}
$$("[data-dpi-value]").forEach((chip) => chip.addEventListener("click", () => { $("#dpiValue").value = chip.dataset.dpiValue; describe(); resetResult(); }));
$("#dpiValue").addEventListener("input", () => { describe(); resetResult(); });

dropTarget($("#dpiFile").closest("label"), $("#dpiFile"), async ([file]) => {
  resetResult();
  if (!/^image\/(jpeg|png)$/.test(file.type)) { status(T("dpiOnlyJpgPng")); return; }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { image, url } = await loadImage(file);
    if (state.url) URL.revokeObjectURL(state.url);
    Object.assign(state, { file, bytes, width: image.naturalWidth, height: image.naturalHeight, url });
    const source = $("#dpiSource");
    source.src = url;
    source.hidden = false;
    $("#dpiEmpty").hidden = true;
    const now = readDpi(bytes);
    const info = $("#dpiInfo");
    info.textContent = `${state.width} × ${state.height} px · ${now ? `${now} DPI` : T("dpiUnknown")} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    describe();
  } catch {
    status(T("chooseImageHint"));
  }
});

$("#dpiRun").addEventListener("click", () => {
  if (!state.bytes) return;
  const dpi = value();
  const bytes = setDpi(state.bytes, dpi);
  if (!bytes) { status(T("dpiOnlyJpgPng")); return; }
  const blob = new Blob([bytes], { type: state.file.type });
  const link = $("#dpiDownload");
  link.href = setUrl("dpi", blob);
  link.download = `${stem(state.file.name)}-${dpi}dpi.${state.file.type === "image/png" ? "png" : "jpg"}`;
  link.hidden = false;
  status(T("dpiDone", { dpi, size: kb(blob.size) }));
});
// ?dpi=300 from a job page.
{
  const asked = param("dpi", { min: 1, max: 65535 });
  if (asked) $("#dpiValue").value = Math.round(asked);
  describe();
}
offerSave($("#dpiDownload"), "dpi", () => "photo");
})();
