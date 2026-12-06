// Name and date on a photo: the photo on top, a white strip with the name and date below. Runs in this browser.
(() => {
const { T, $, kb, setUrl, loadImage, clearPreview, showImagePreview, dropTarget, offerSave, param, dateParam } = window.SetBGetToolKit;
const { fitJpeg, drawInto, whiteCanvas, fitText, loadFonts } = window.SetBGetImages;

const PRESETS = [
  { id: "a", tag: "presetCommon", w: 200, h: 230, min: 20, max: 50 },
  { id: "b", tag: "presetCommon", w: 413, h: 531, min: 20, max: 50 },
  { id: "c", tag: "presetPassport", w: 350, h: 450, min: 20, max: 100 },
];
// Share of the height used by the strip.
const STRIP = 0.2;
const state = { image: null, url: null };
const status = (text) => { $("#stripStatus").textContent = text; };
const fields = { w: $("#stripW"), h: $("#stripH"), min: $("#stripMin"), max: $("#stripMax") };
const presetSelect = $("#stripPreset");

function fillPresets(keep = false) {
  const selected = presetSelect.value;
  presetSelect.replaceChildren(...PRESETS.map((preset) => new Option(`${T(preset.tag)}: ${preset.w} × ${preset.h} px, ${preset.min}–${preset.max} KB`, preset.id)), new Option(T("presetCustom"), "custom"));
  if (keep && selected) presetSelect.value = selected;
}
function applyPreset(preset) { for (const key of Object.keys(fields)) fields[key].value = preset[key]; }
presetSelect.addEventListener("change", () => { const preset = PRESETS.find((item) => item.id === presetSelect.value); if (preset) applyPreset(preset); resetResult(); });
Object.values(fields).forEach((input) => input.addEventListener("input", () => { presetSelect.value = "custom"; resetResult(); }));
["#stripName", "#stripDate"].forEach((id) => $(id).addEventListener("input", () => { resetResult(); ready(); }));

// The date as DD-MM-YYYY, as Indian forms write it.
const shownDate = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split("-").reverse().join("-") : "");
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
function ready() { $("#stripRun").disabled = !(state.image && $("#stripName").value.trim() && $("#stripDate").value); }
function resetResult() {
  const link = $("#stripDownload");
  link.hidden = true;
  clearPreview(link);
  status("");
}

dropTarget($("#stripFile").closest("label"), $("#stripFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    if (state.url) URL.revokeObjectURL(state.url);
    Object.assign(state, { image, url });
    const source = $("#stripSource");
    source.src = url;
    source.hidden = false;
    $("#stripEmpty").hidden = true;
    const info = $("#stripInfo");
    info.textContent = `${image.naturalWidth} × ${image.naturalHeight} px · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    resetResult();
  } catch {
    status(T("chooseImageHint"));
  }
  ready();
});

$("#stripRun").addEventListener("click", async () => {
  if (!state.image) return;
  const value = (input, fallback) => Math.max(1, Math.round(Number(input.value) || fallback));
  const w = Math.min(3000, value(fields.w, 200)), h = Math.min(3000, value(fields.h, 230));
  const min = value(fields.min, 1), max = Math.max(min, value(fields.max, 50));
  const name = $("#stripName").value.trim();
  const date = shownDate($("#stripDate").value);
  $("#stripRun").disabled = true;
  try {
    await loadFonts(name);
    const { canvas, context } = whiteCanvas(w, h);
    const stripHeight = Math.round(h * STRIP);
    drawInto(context, state.image, 0, 0, w, h - stripHeight, { fit: "fill", posY: 0.3 });
    context.fillStyle = "#000000";
    context.fillRect(0, h - stripHeight, w, Math.max(1, Math.round(h / 400)));
    fitText(context, name, 0, h - stripHeight, w, stripHeight / 2);
    fitText(context, date, 0, h - stripHeight / 2, w, stripHeight / 2, { weight: 500 });
    const result = await fitJpeg(canvas, { min, max });
    const link = $("#stripDownload");
    link.href = setUrl("strip", result.blob);
    link.download = `setbget-photo-name-date-${w}x${h}.jpg`;
    link.hidden = false;
    showImagePreview(link, link.href);
    const size = kb(result.blob.size);
    status(result.fits ? T("verdictFits", { min, max }) + ` (${size} KB)` : result.tooBig ? T("verdictBig", { max }) : T("verdictSmall", { min }));
  } catch (error) {
    console.error("Name and date failed:", error);
    status(T("imageFailed"));
  } finally {
    ready();
  }
});
// ?w=&h=&min=&max=&date=YYYY-MM-DD from a job page.
{
  fillPresets();
  applyPreset(PRESETS[0]);
  $("#stripDate").value = dateParam("date") || today();
  const asked = { w: param("w", { min: 50, max: 3000 }), h: param("h", { min: 50, max: 3000 }), min: param("min", { min: 1, max: 5000 }), max: param("max", { min: 1, max: 5000 }) };
  if (Object.values(asked).some((item) => item !== null)) {
    for (const [key, item] of Object.entries(asked)) if (item !== null) fields[key].value = Math.round(item);
    presetSelect.value = "custom";
  }
}
offerSave($("#stripDownload"), "strip", () => "photo");
document.addEventListener("setbget:localechange", () => fillPresets(true));
})();
