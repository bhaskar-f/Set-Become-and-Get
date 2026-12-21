// "Open a file", on the tools home and on its own page (/tools/open/): choose a file here, or let the Android app hand one over ("Open with" or Share in another app),
// and see the tools that can work on it. The file is kept on this device for one hop to the tool you choose.
(() => {
const { T, $, make, kb, toolCard, dropTarget, handOffFiles, fileMatches } = window.SetBGetToolKit;
const list = window.SetBGetToolList;

// What each tool's file box accepts. tools.test.js checks every line against the tool's own panel, so a change
// there that is not copied here fails the build.
const ACCEPT = {
  "pdf-viewer": "application/pdf", "edit-pdf-text": "application/pdf", "edit-pdf": "application/pdf", "compress-pdf": "application/pdf",
  "sign-pdf": "application/pdf", "fill-pdf": "application/pdf", "split-pdf": "application/pdf", "organize-pdf": "application/pdf",
  "merge-pdf": "application/pdf,image/jpeg,image/png,image/webp", "pdf-to-jpg": "application/pdf", "pdf-to-word": "application/pdf", "pdf-to-excel": "application/pdf",
  "redact-pdf": "application/pdf", "protect-pdf": "application/pdf", "unlock-pdf": "application/pdf", "crop-pdf": "application/pdf",
  "pdf-images": "application/pdf", "pdf-info": "application/pdf", "check-signature": "application/pdf", "repair-pdf": "application/pdf,.pdf", "compare-pdf": "application/pdf",
  "ocr": "application/pdf,image/*", "file-checker": "image/jpeg,image/png,image/webp,application/pdf",
  "word-viewer": ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "word-editor": ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "word-to-pdf": ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "word-to-text": ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "excel-viewer": ".xlsx,.ods,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet,text/csv",
  "excel-editor": ".xlsx,.ods,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet,text/csv",
  "excel-csv": ".xlsx,.ods,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet,text/csv",
  "excel-to-pdf": ".xlsx,.ods,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet,text/csv",
  "merge-excel": ".xlsx,.ods,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet,text/csv",
  "photo-studio": "image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif",
  "photo-resize": "image/jpeg,image/png,image/webp", "resize-image": "image/jpeg,image/png,image/webp",
  "convert-image": "image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,image/svg+xml,image/heic,image/heif,image/tiff,.heic,.heif,.tif,.tiff",
  "image-to-pdf": "image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,image/heic,image/heif,image/tiff,.heic,.heif,.tif,.tiff",
  "edit-image": "image/jpeg,image/png,image/webp", "set-dpi": "image/jpeg,image/png", "photo-name-date": "image/jpeg,image/png,image/webp",
  "photo-background": "image/jpeg,image/png,image/webp", "passport-sheet": "image/jpeg,image/png,image/webp", "image-watermark": "image/jpeg,image/png,image/webp",
  "face-blur": "image/jpeg,image/png,image/webp", "photo-upscale": "image/jpeg,image/png,image/webp", "photo-details": "image/jpeg,image/png",
  "photo-collage": "image/jpeg,image/png,image/webp", "qr-code": "image/*", "scan-document": "image/*",
};
// Tools that take several files at once. compare-pdf takes exactly two.
const MANY = new Set(["merge-pdf", "image-to-pdf", "photo-collage", "merge-excel", "compare-pdf"]);
// Most useful first: reading and editing, then the common jobs, then the rest.
const ORDER = ["pdf-viewer", "edit-pdf-text", "edit-pdf", "word-viewer", "word-editor", "excel-viewer", "excel-editor", "photo-studio", "photo-resize", "compress-pdf",
  "resize-image", "convert-image", "image-to-pdf", "sign-pdf", "fill-pdf", "split-pdf", "merge-pdf", "organize-pdf", "pdf-to-jpg", "pdf-to-word", "pdf-to-excel",
  "word-to-pdf", "word-to-text", "excel-to-pdf", "excel-csv", "ocr", "photo-background", "edit-image", "set-dpi", "photo-name-date", "passport-sheet",
  "image-watermark", "face-blur", "photo-upscale", "photo-details", "qr-code", "scan-document", "redact-pdf", "protect-pdf", "unlock-pdf", "crop-pdf",
  "pdf-images", "pdf-info", "check-signature", "repair-pdf", "compare-pdf", "file-checker", "photo-collage", "merge-excel"];
const SHOWN = 6;

function toolsFor(files) {
  return ORDER.filter((slug) => {
    if (files.length > 1 && !MANY.has(slug)) return false;
    if (slug === "compare-pdf" && files.length !== 2) return false;
    return files.every((file) => fileMatches(ACCEPT[slug], file));
  });
}

// With values the text is set here (and again on a language change); without, the page's own translation applies.
const say = (key, values) => {
  const status = $("#openStatus");
  status.dataset.t = values ? "" : key;
  status.textContent = T(key, values);
};
let chosen = [];
// Before a file is chosen the page shows the waiting card, the tools home shows none.
const startsHidden = $("#openResult").hidden;
const addMore = make("input", { type: "file", multiple: true, className: "visually-hidden", id: "openAddFile" });
const addLabel = make("label", { className: "open-add", hidden: true }, [make("span", { textContent: T("openAddMore") }), addMore]);
addLabel.firstChild.dataset.t = "openAddMore";
$("#openFiles").after(addLabel);
addMore.addEventListener("change", () => {
  const more = [...addMore.files].filter((file) => !chosen.some((have) => have.name === file.name && have.size === file.size && have.lastModified === file.lastModified));
  addMore.value = "";
  if (more.length) show([...chosen, ...more]);
});
function row(file, index) {
  const remove = make("button", { type: "button", className: "open-remove" });
  remove.setAttribute("aria-label", `${T("clearFile")}: ${file.name}`);
  remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  remove.addEventListener("click", () => show(chosen.filter((_, i) => i !== index)));
  return make("li", {}, [make("span", {}, [make("strong", { textContent: file.name }), make("small", { textContent: ` · ${kb(file.size)} KB` })]), remove]);
}
// The last file was removed: the page is as before one was chosen.
function empty() {
  releaseNative();
  document.body.classList.remove("has-file");
  $("#openResult").hidden = startsHidden;
  $("#openFiles").hidden = addLabel.hidden = $("#openSuggest").hidden = true;
  $("#openFiles").replaceChildren();
  say("openWaiting");
  if (location.hash) history.replaceState(null, "", location.pathname);
}
function show(files) {
  chosen = files;
  if (!files.length) return empty();
  addLabel.hidden = false;
  $("#openResult").hidden = false;
  document.body.classList.add("has-file");
  const names = $("#openFiles");
  names.replaceChildren(...files.map(row));
  names.hidden = false;
  const slugs = toolsFor(files).filter((slug) => list.find(slug));
  say(slugs.length ? "openChosen" : "openNone", { n: files.length });
  $("#openSuggest").hidden = !slugs.length;
  $("#openCards").replaceChildren(...slugs.slice(0, SHOWN).map((slug) => toolCard(list.find(slug))));
  $("#openMoreCards").replaceChildren(...slugs.slice(SHOWN).map((slug) => toolCard(list.find(slug))));
  $("#openMore").hidden = slugs.length <= SHOWN;
  $("#openMoreLabel").textContent = T("openMore", { n: slugs.length - SHOWN });
}

// A card is a normal link; first the chosen files are kept for the next page, which opens with them loaded.
document.addEventListener("click", async (event) => {
  const card = event.target.closest?.(".tool-card");
  if (!card || !chosen.length || !card.closest("#openSuggest")) return;
  event.preventDefault();
  try { await handOffFiles(chosen); } catch (error) { console.error("Could not keep the file for the next page:", error); }
  // The app's copy is kept: Back from the tool shows this page with the file again. It is deleted at the next
  // hand-over or start of the app.
  location.href = `${card.getAttribute("href")}?opened=1`;
});

/* ---------- A file handed over by the Android app ---------- */
// The app answers these addresses itself (nothing goes over the network) and only for the token it gave this page.
const token = /^#t=([a-f0-9]{32}|none)$/.exec(location.hash)?.[1] || "";
const base = token && token !== "none" ? `/__opened/${token}/` : "";
function releaseNative() { if (base) fetch(`${base}done`).catch(() => {}); }
async function readNative() {
  say("openReading");
  try {
    const { files } = await (await fetch(`${base}index.json`)).json();
    const out = [];
    for (let index = 0; index < files.length; index++) {
      const response = await fetch(`${base}${index}`);
      if (!response.ok) throw new Error("read");
      out.push(new File([await response.blob()], files[index].name, { type: files[index].type }));
    }
    if (!out.length) throw new Error("none");
    show(out);
  } catch (error) {
    console.error("Could not read the file from the app:", error);
    say("openFailed");
  }
}

dropTarget($("#openDrop"), $("#openFile"), (files) => {
  show(files);
  // On a phone the suggestions start below the fold.
  ($("#openSuggest").hidden ? $("#openResult") : $("#openSuggest")).scrollIntoView({ block: "nearest" });
});
if (base) readNative();
else if (token === "none") say("openFailed");
// Another file opened with the app while this page is showing: only the part after # is new, so the page is loaded again for it.
window.addEventListener("hashchange", () => { if (/^#t=/.test(location.hash)) location.reload(); });
document.addEventListener("setbget:localechange", () => { if (chosen.length) show(chosen); });
})();
