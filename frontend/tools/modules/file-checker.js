// Does a photo or PDF meet a form's rules (pixels, KB, format)? Checked in this browser.
(() => {
const { T, $, make, kb, loadImage, dropTarget } = window.SetBGetToolKit;

const PRESETS = [
  { id: "a", tag: "presetCommon", w: 200, h: 230, min: 20, max: 50 },
  { id: "b", tag: "presetCommon", w: 413, h: 531, min: 20, max: 50 },
  { id: "c", tag: "presetPassport", w: 350, h: 450, min: 20, max: 100 },
];
const state = { file: null, width: null, height: null };
const fields = { w: $("#fcW"), h: $("#fcH"), min: $("#fcMin"), max: $("#fcMax") };
const preset = $("#fcPreset");
preset.replaceChildren(new Option(T("presetCustom"), "custom"), ...PRESETS.map((item) => new Option(`${T(item.tag)}: ${item.w} × ${item.h} px, ${item.min}–${item.max} KB`, item.id)));
preset.addEventListener("change", () => {
  const item = PRESETS.find((one) => one.id === preset.value);
  if (item) for (const key of Object.keys(fields)) fields[key].value = item[key];
  clear();
});
Object.values(fields).forEach((input) => input.addEventListener("input", () => { preset.value = "custom"; clear(); }));
$("#fcFormat").addEventListener("change", clear);

const number = (input) => { const value = Number(input.value); return input.value.trim() && Number.isFinite(value) && value > 0 ? value : null; };
function clear() { $("#fcList").replaceChildren(); $("#fcVerdict").textContent = ""; $("#fcFix").hidden = true; }
const typeOf = (file) => (file.type === "application/pdf" || /\.pdf$/i.test(file.name) ? "pdf" : file.type === "image/png" ? "png" : file.type === "image/jpeg" ? "jpg" : file.type === "image/webp" ? "webp" : "other");

dropTarget($("#fcFile").closest("label"), $("#fcFile"), async ([file]) => {
  clear();
  Object.assign(state, { file, width: null, height: null });
  if (typeOf(file) !== "pdf") {
    try { const { image, url } = await loadImage(file); state.width = image.naturalWidth; state.height = image.naturalHeight; URL.revokeObjectURL(url); } catch { /* not a picture: format check will say so */ }
  }
  $("#fcEmpty").hidden = true;
  const info = $("#fcInfo");
  info.textContent = `${file.name} · ${state.width ? `${state.width} × ${state.height} px · ` : ""}${kb(file.size)} KB · ${T("tapToChange")}`;
  info.hidden = false;
  $("#fcRun").disabled = false;
});

$("#fcRun").addEventListener("click", () => {
  const { file, width, height } = state;
  if (!file) return;
  const rows = [];
  const add = (ok, label, have, need) => rows.push({ ok, text: `${label}: ${have}. ${ok ? T("chkMet") : T("chkNeeds", { need })}` });
  const w = number(fields.w), h = number(fields.h), min = number(fields.min), max = number(fields.max), format = $("#fcFormat").value;
  const type = typeOf(file);
  const size = Math.round((file.size / 1024) * 10) / 10;
  if (format !== "any") add(type === format || (format === "jpg" && type === "jpg"), T("chkFormat2"), type === "other" ? T("chkUnknown") : type.toUpperCase(), format.toUpperCase());
  if ((w || h) && type !== "pdf") add(width ? (!w || width === w) && (!h || height === h) : false, T("chkPixels"), width ? `${width} × ${height} px` : T("chkUnknown"), `${w || T("chkAny")} × ${h || T("chkAny")} px`);
  if (min || max) add((!min || size >= min) && (!max || size <= max), T("chkKb"), `${size} KB`, `${min || 0}${max ? `–${max}` : "+"} KB`);
  const list = $("#fcList");
  list.replaceChildren(...rows.map((row) => { const item = make("li", { className: row.ok ? "fc-ok" : "fc-bad" }); item.textContent = `${row.ok ? "✓" : "✗"} ${row.text}`; return item; }));
  const bad = rows.filter((row) => !row.ok).length;
  $("#fcVerdict").textContent = !rows.length ? T("chkNoRules") : bad ? T("chkBad", { n: bad }) : T("chkOk");
  const fix = $("#fcFix");
  fix.hidden = !bad;
  if (bad) {
    const pdf = type === "pdf";
    const query = new URLSearchParams();
    if (!pdf) { if (w) query.set("w", w); if (h) query.set("h", h); }
    if (min) query.set("min", min);
    if (max) query.set("max", max);
    fix.href = pdf ? "/tools/compress-pdf/" : `/tools/photo-resize/?${query}`;
    fix.dataset.t = pdf ? "chkFixPdf" : "chkFix";
    fix.textContent = T(fix.dataset.t);
  }
});
})();
