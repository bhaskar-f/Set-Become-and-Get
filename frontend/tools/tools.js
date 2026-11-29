// File tools. Every file is processed in the browser and never uploaded.
// The PDF library (/tools/pdf.js) loads only when someone makes a PDF.
(() => {
let pdfLibrary = null;
function loadPdfLibrary() {
  if (window.SetBGetPDF) return Promise.resolve(window.SetBGetPDF);
  if (!pdfLibrary) {
    pdfLibrary = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/tools/pdf.js";
      script.onload = () => resolve(window.SetBGetPDF);
      script.onerror = () => { pdfLibrary = null; reject(new Error("The PDF tool could not load. Check your connection and try again.")); };
      document.head.append(script);
    });
  }
  return pdfLibrary;
}

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const kb = (bytes) => Math.round(bytes / 102.4) / 10;
const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
const urls = new Map();
function setUrl(key, blob) {
  if (urls.has(key)) URL.revokeObjectURL(urls.get(key));
  const url = URL.createObjectURL(blob);
  urls.set(key, url);
  return url;
}
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ image, url });
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This file could not be opened as an image.")); };
    image.src = url;
  });
}
function debounce(fn, wait = 180) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
}

/* ---------- Tabs ---------- */
const tabs = $$("[data-tab]");
function showTab(id, focus = false) {
  if (!tabs.some((tab) => tab.dataset.tab === id)) id = "resize";
  tabs.forEach((tab) => {
    const on = tab.dataset.tab === id;
    tab.setAttribute("aria-selected", String(on));
    tab.tabIndex = on ? 0 : -1;
    if (on && focus) tab.focus();
  });
  $$("[data-panel]").forEach((panel) => { panel.hidden = panel.dataset.panel !== id; });
}
tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => { showTab(tab.dataset.tab); history.replaceState(null, "", `#${tab.dataset.tab}`); });
  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    showTab(next.dataset.tab, true);
    history.replaceState(null, "", `#${next.dataset.tab}`);
  });
});
window.addEventListener("hashchange", () => showTab(location.hash.slice(1)));
showTab(location.hash.slice(1));

function dropTarget(label, input, onFiles) {
  ["dragenter", "dragover"].forEach((name) => label.addEventListener(name, (event) => { event.preventDefault(); label.classList.add("is-dragging"); }));
  ["dragleave", "drop"].forEach((name) => label.addEventListener(name, () => label.classList.remove("is-dragging")));
  label.addEventListener("drop", (event) => { event.preventDefault(); if (event.dataTransfer?.files?.length) onFiles([...event.dataTransfer.files]); });
  input.addEventListener("change", () => { if (input.files.length) onFiles([...input.files]); input.value = ""; });
}

/* ---------- Photo and signature ---------- */
const PRESETS = {
  photo: [
    { id: "p-a", label: "Common: 200 × 230 px, 20–50 KB", w: 200, h: 230, min: 20, max: 50 },
    { id: "p-b", label: "Common: 413 × 531 px, 20–50 KB", w: 413, h: 531, min: 20, max: 50 },
    { id: "p-c", label: "Passport style: 350 × 450 px, 20–100 KB", w: 350, h: 450, min: 20, max: 100 },
  ],
  signature: [
    { id: "s-a", label: "Common: 140 × 60 px, 10–20 KB", w: 140, h: 60, min: 10, max: 20 },
    { id: "s-b", label: "Common: 350 × 150 px, 10–20 KB", w: 350, h: 150, min: 10, max: 20 },
    { id: "s-c", label: "Larger: 500 × 200 px, 10–40 KB", w: 500, h: 200, min: 10, max: 40 },
  ],
};
const resize = { kind: "photo", image: null };
const presetSelect = $("#resizePreset");
const fields = { w: $("#resizeWidth"), h: $("#resizeHeight"), min: $("#resizeMin"), max: $("#resizeMax") };

function fillPresets() {
  presetSelect.replaceChildren(
    ...PRESETS[resize.kind].map((preset) => new Option(preset.label, preset.id)),
    new Option("My own size", "custom"),
  );
  applyPreset(PRESETS[resize.kind][0]);
}
function applyPreset(preset) {
  fields.w.value = preset.w;
  fields.h.value = preset.h;
  fields.min.value = preset.min;
  fields.max.value = preset.max;
}
function rule() {
  const value = (input, fallback) => Math.max(1, Math.round(Number(input.value) || fallback));
  const w = Math.min(4000, value(fields.w, 200));
  const h = Math.min(4000, value(fields.h, 230));
  const min = value(fields.min, 1);
  const max = Math.max(min, value(fields.max, 50));
  return { w, h, min, max };
}

async function runResize() {
  if (!resize.image) return;
  const r = rule();
  const image = resize.image;
  const canvas = document.createElement("canvas");
  canvas.width = r.w;
  canvas.height = r.h;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, r.w, r.h);
  const zoom = Number($("#resizeZoom").value) / 100;
  const scale = Math.max(r.w / image.naturalWidth, r.h / image.naturalHeight) * zoom;
  const dw = image.naturalWidth * scale;
  const dh = image.naturalHeight * scale;
  const x = (r.w - dw) * (Number($("#resizeX").value) / 100);
  const y = (r.h - dh) * (Number($("#resizeY").value) / 100);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, x, y, dw, dh);

  let best = await toBlob(canvas, "image/jpeg", 0.95);
  if (best.size > r.max * 1024) {
    let low = 0.05, high = 0.95;
    best = await toBlob(canvas, "image/jpeg", low);
    for (let step = 0; step < 9; step++) {
      const middle = (low + high) / 2;
      const blob = await toBlob(canvas, "image/jpeg", middle);
      if (blob.size <= r.max * 1024) { best = blob; low = middle; } else high = middle;
    }
  }
  const size = kb(best.size);
  const fits = size >= r.min && size <= r.max;
  const url = setUrl("resize", best);
  $("#resizePreview").src = url;
  $("#resizeKb").textContent = size;
  $("#resizeDims").textContent = `${r.w} × ${r.h} px · JPG`;
  const scaleMax = Math.max(r.max * 1.6, size * 1.1);
  $("#resizeBand").style.cssText = `left:${(r.min / scaleMax) * 100}%;width:${((r.max - r.min) / scaleMax) * 100}%`;
  $("#resizeNeedle").style.left = `${Math.min(100, (size / scaleMax) * 100)}%`;
  $("#resizeVerdict").textContent = fits
    ? `Inside the ${r.min}–${r.max} KB range.`
    : size > r.max
      ? `Still above ${r.max} KB. Try a smaller width and height.`
      : `Below ${r.min} KB. Try a clearer original or a larger size.`;
  const download = $("#resizeDownload");
  download.href = url;
  download.download = `setbget-${resize.kind}-${r.w}x${r.h}.jpg`;
  download.textContent = `Download ${resize.kind}`;
  const stamp = $("#resizeStamp");
  stamp.hidden = !fits;
  if (fits) { stamp.style.animation = "none"; void stamp.offsetWidth; stamp.style.animation = ""; }
  $("#resizeWaiting").hidden = true;
  $("#resizeOutput").hidden = false;
}
const rerun = debounce(runResize);

$$("[data-kind]").forEach((chip) => chip.addEventListener("click", () => {
  resize.kind = chip.dataset.kind;
  $$("[data-kind]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
  $$("[data-noun]").forEach((item) => { item.textContent = resize.kind; });
  fillPresets();
  runResize();
}));
presetSelect.addEventListener("change", () => {
  const preset = PRESETS[resize.kind].find((item) => item.id === presetSelect.value);
  if (preset) applyPreset(preset);
  runResize();
});
Object.values(fields).forEach((input) => input.addEventListener("input", () => { presetSelect.value = "custom"; rerun(); }));
["#resizeZoom", "#resizeX", "#resizeY"].forEach((id) => $(id).addEventListener("input", rerun));
dropTarget($("#resizeDrop"), $("#resizeFile"), async ([file]) => {
  try {
    const { image, url } = await loadImage(file);
    if (resize.sourceUrl) URL.revokeObjectURL(resize.sourceUrl);
    resize.sourceUrl = url;
    resize.image = image;
    const source = $("#resizeSource");
    source.src = url;
    source.alt = `Your original ${resize.kind}`;
    source.hidden = false;
    $("#resizeEmpty").hidden = true;
    const info = $("#resizeSourceInfo");
    info.textContent = `${image.naturalWidth} × ${image.naturalHeight} px · ${Math.round(file.size / 1024)} KB · tap to change`;
    info.hidden = false;
    ["#resizeZoom"].forEach((id) => { $(id).value = 100; });
    ["#resizeX", "#resizeY"].forEach((id) => { $(id).value = 50; });
    await runResize();
  } catch (error) {
    $("#resizeWaiting").hidden = false;
    $("#resizeWaiting").textContent = error.message;
  }
});
fillPresets();

/* ---------- Make one PDF ---------- */
let pdfItems = [];
function renderPdfList() {
  const list = $("#pdfList");
  list.replaceChildren(...pdfItems.map((file, index) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = file.name;
    const meta = document.createElement("small");
    meta.textContent = `${file.type === "application/pdf" ? "PDF" : "Image"} · ${Math.max(1, Math.round(file.size / 1024))} KB`;
    const text = document.createElement("span");
    text.className = "tool-list-text";
    text.append(name, meta);
    const buttons = [["↑", "Move up", -1], ["↓", "Move down", 1], ["✕", "Remove", 0]].map(([label, aria, move]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("aria-label", `${aria}: ${file.name}`);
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
  status.textContent = "Putting your pages together…";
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
    status.textContent = `Done: ${output.getPageCount()} page${output.getPageCount() === 1 ? "" : "s"}, ${kb(blob.size)} KB.`;
  } catch (error) {
    status.textContent = /encrypt/i.test(error.message)
      ? "One PDF is password-protected and cannot be joined."
      : /could not load/.test(error.message)
        ? error.message
        : "Something went wrong with one of the files. Remove it and try again.";
  } finally {
    button.disabled = pdfItems.length === 0;
  }
});
dropTarget($("#pdfFiles").closest("label"), $("#pdfFiles"), (files) => {
  pdfItems = pdfItems.concat(files.filter((file) => /^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.type)));
  renderPdfList();
});

/* ---------- Convert images ---------- */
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
    $("#convertInfo").textContent = "This browser cannot make WEBP files. Choose JPG or PNG.";
    $("#convertDownload").hidden = true;
    return;
  }
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[convert.format];
  const link = $("#convertDownload");
  link.href = setUrl("convert", blob);
  link.download = `${convert.name}.${extension}`;
  link.textContent = `Download ${extension.toUpperCase()}`;
  link.hidden = false;
  $("#convertInfo").textContent = `${image.naturalWidth} × ${image.naturalHeight} px · ${kb(blob.size)} KB`;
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
    source.alt = "Image to convert";
    source.hidden = false;
    $("#convertEmpty").hidden = true;
    await runConvert();
  } catch (error) {
    $("#convertInfo").textContent = error.message;
  }
});

/* ---------- Age on cut-off date ---------- */
function ageOn(birth, cutoff) {
  let years = cutoff.getFullYear() - birth.getFullYear();
  let months = cutoff.getMonth() - birth.getMonth();
  let days = cutoff.getDate() - birth.getDate();
  if (days < 0) {
    months -= 1;
    days += new Date(cutoff.getFullYear(), cutoff.getMonth(), 0).getDate();
  }
  if (months < 0) { years -= 1; months += 12; }
  return { years, months, days };
}
$("#ageForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const birth = new Date(`${$("#ageDob").value}T00:00:00`);
  const cutoff = new Date(`${$("#ageCutoff").value}T00:00:00`);
  if (Number.isNaN(birth.getTime()) || Number.isNaN(cutoff.getTime())) return;
  const stamp = $("#ageStamp");
  $("#ageEmpty").hidden = true;
  $("#ageOutput").hidden = false;
  if (birth > cutoff) {
    $("#ageYears").textContent = "0";
    $("#ageDetail").textContent = "The date of birth is after the cut-off date. Check both dates.";
    stamp.hidden = true;
    return;
  }
  const age = ageOn(birth, cutoff);
  const dateText = cutoff.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  $("#ageYears").textContent = age.years;
  $("#ageDetail").textContent = `${age.years} years, ${age.months} months and ${age.days} days on ${dateText}.`;
  const min = $("#ageMin").value === "" ? null : Number($("#ageMin").value);
  const max = $("#ageMax").value === "" ? null : Number($("#ageMax").value);
  if (min === null && max === null) { stamp.hidden = true; return; }
  const tooYoung = min !== null && age.years < min;
  const tooOld = max !== null && age.years > max;
  stamp.textContent = tooYoung || tooOld ? "OUTSIDE LIMIT" : "WITHIN LIMIT";
  stamp.classList.toggle("is-ink", !(tooYoung || tooOld));
  stamp.hidden = false;
  stamp.style.animation = "none";
  void stamp.offsetWidth;
  stamp.style.animation = "";
});
})();
