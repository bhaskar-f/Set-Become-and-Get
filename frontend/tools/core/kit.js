/* Shared pieces for every file tool page: text, file loading, preview, the drop zone, "My documents"
   buttons, presets from the address bar and the offline cache. Every file is processed in this
   browser and never uploaded; tools pages are served with connect-src 'self', so the browser itself
   refuses to send a file anywhere. */
(() => {
// With a count of 1 (values.n or values.pages), a "<key>One" text is used where the language has one ("1 page", not "1 pages").
const T = (key, values) => {
  const i18n = window.SetBGetPageI18n;
  if (!i18n) return key;
  const one = values && (values.n === 1 || values.pages === 1) && i18n.has?.(`${key}One`);
  return i18n.t(one ? `${key}One` : key, values);
};
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const kb = (bytes) => Math.round(bytes / 102.4) / 10;
const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
const make = (tag, props = {}, children = []) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};
function debounce(fn, wait = 180) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
}

/* ---------- Libraries, loaded only when a tool needs them ---------- */
let pdfLibrary = null;
function loadPdfLibrary() {
  if (window.SetBGetPDF) return Promise.resolve(window.SetBGetPDF);
  if (!pdfLibrary) {
    pdfLibrary = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/tools/pdf.js";
      script.onload = () => resolve(window.SetBGetPDF);
      script.onerror = () => { pdfLibrary = null; reject(new Error("pdf-library-load-failed")); };
      document.head.append(script);
    });
  }
  return pdfLibrary;
}
let pdfJs = null;
function loadPdfJs() {
  if (!pdfJs) {
    pdfJs = import("/tools/pdfjs/pdf.min.mjs").then((library) => {
      library.GlobalWorkerOptions.workerSrc = "/tools/pdfjs/pdf.worker.min.mjs";
      return library;
    }).catch((error) => { pdfJs = null; throw error; });
  }
  return pdfJs;
}

/* ---------- Finished files ---------- */
// Each result keeps its Blob next to its address, so it can be saved to My documents without fetching
// the blob: address (which connect-src 'self' would refuse).
const results = new Map();
function setUrl(key, blob) {
  if (results.has(key)) URL.revokeObjectURL(results.get(key).url);
  const url = URL.createObjectURL(blob);
  results.set(key, { url, blob });
  return url;
}
const resultBlob = (key) => results.get(key)?.blob || null;
// The app saves a finished file itself (app-shell.js), starting from its link.
const blobAt = (url) => [...results.values()].find((item) => item.url === url)?.blob || null;
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ image, url });
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This file could not be opened as an image.")); };
    image.src = url;
  });
}

/* ---------- Preview of the finished file ---------- */
const PREVIEW_PAGES = 6;
const previewRuns = new Map();
function previewBox(link) {
  const id = `${link.id}Preview`;
  let box = document.getElementById(id);
  if (!box) {
    box = make("div", { id, className: "tool-preview" });
    link.before(box);
  }
  previewRuns.set(id, (previewRuns.get(id) || 0) + 1);
  return box;
}
function clearPreview(link) {
  const box = previewBox(link);
  box.replaceChildren();
  box.hidden = true;
}
// Full size opens inside the page: a PDF link opened in a new tab is downloaded by many browsers.
const VIEWER_PAGES = 40;
function openViewer(fill) {
  const viewer = make("dialog", { className: "file-viewer" });
  viewer.setAttribute("aria-label", T("preview"));
  const close = make("button", { type: "button", className: "tool-chip", textContent: T("closeViewer") });
  const bar = make("div", { className: "file-viewer-bar" }, [make("span", { textContent: T("zoomHint") }), close]);
  const body = make("div", { className: "file-viewer-body" });
  viewer.append(bar, body);
  close.addEventListener("click", () => viewer.close());
  body.addEventListener("click", (event) => { if (event.target.matches("img, canvas")) event.target.classList.toggle("is-zoomed"); });
  viewer.addEventListener("close", () => viewer.remove());
  document.body.append(viewer);
  viewer.showModal();
  fill(body, () => viewer.open);
}
async function drawPdfPages(blob, container, limit, width, wanted) {
  try {
    const library = await loadPdfJs();
    const task = library.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false });
    const source = await task.promise;
    for (let number = 1; number <= Math.min(source.numPages, limit) && wanted(); number++) {
      const page = await source.getPage(number);
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      const canvas = make("canvas", { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      if (wanted()) container.append(canvas);
    }
    if (source.numPages > limit && wanted())
      container.append(make("p", { textContent: T("morePages", { n: source.numPages - limit }) }));
    await task.destroy();
  } catch (error) {
    console.error("PDF preview failed:", error);
  }
}
const fullImage = (url) => make("img", { src: url, alt: T("preview") });
function previewParts(box, showFull) {
  const title = make("span", { className: "tool-result-label", textContent: T("preview") });
  const pages = make("div", { className: "tool-preview-pages" });
  const open = make("button", { type: "button", className: "tool-preview-open", textContent: T("openFull") });
  open.addEventListener("click", showFull);
  box.replaceChildren(title, pages, open);
  box.hidden = false;
  return pages;
}
function showImagePreview(link, url) {
  previewParts(previewBox(link), () => openViewer((body) => body.append(fullImage(url)))).append(fullImage(url));
}
// Pages are drawn on canvases because many phone browsers cannot show a PDF inside a page.
function showPdfPreview(link, blob) {
  const box = previewBox(link);
  const run = previewRuns.get(box.id);
  const pages = previewParts(box, () => openViewer((body, open) => drawPdfPages(blob, body, VIEWER_PAGES, 1600, open)));
  drawPdfPages(blob, pages, PREVIEW_PAGES, 900, () => previewRuns.get(box.id) === run);
}

/* ---------- My documents ---------- */
const docs = () => window.SetBGetDocuments;
const accepts = (accept, type) => accept.split(",").map((item) => item.trim()).some((rule) => rule === type || (rule.endsWith("/*") && type.startsWith(rule.slice(0, -1))));
const docKindLabel = (kind) => T(`docKind_${kind}`);

// A dialog listing kept files that this tool can open. Returns the chosen File objects.
function pickDocuments({ accept, multiple }) {
  return new Promise(async (resolve) => {
    let records = [];
    try { records = (await docs().list()).filter((record) => accepts(accept, record.type)); } catch { /* storage unavailable */ }
    const dialog = make("dialog", { className: "doc-picker" });
    dialog.setAttribute("aria-label", T("chooseDocs"));
    const urls = [];
    const heading = make("h2", { textContent: T("chooseDocs") });
    const list = make("ul", { className: "doc-list" });
    const done = (files) => { dialog.close(); resolve(files); };
    const asFile = (record) => new File([record.blob], record.name, { type: record.type, lastModified: record.added });
    if (!records.length) list.append(make("li", { className: "doc-empty", textContent: T("myDocsEmptyHere") }));
    for (const record of records) {
      const thumb = record.type.startsWith("image/") ? make("img", { src: (urls[urls.length] = URL.createObjectURL(record.blob)), alt: "" }) : make("span", { className: "doc-thumb-pdf", textContent: record.type === "application/pdf" ? "PDF" : "FILE" });
      const text = make("span", { className: "doc-text" }, [make("strong", { textContent: record.name }), make("small", { textContent: `${docKindLabel(record.kind)} · ${kb(record.size)} KB` })]);
      if (multiple) {
        const box = make("input", { type: "checkbox", value: record.id });
        list.append(make("li", {}, [make("label", { className: "doc-row" }, [box, thumb, text])]));
      } else {
        const button = make("button", { type: "button", className: "doc-row" }, [thumb, text]);
        button.addEventListener("click", () => done([asFile(record)]));
        list.append(make("li", {}, [button]));
      }
    }
    const actions = make("div", { className: "doc-picker-actions" });
    const cancel = make("button", { type: "button", className: "tool-chip", textContent: T("cancel") });
    cancel.addEventListener("click", () => done([]));
    if (multiple && records.length) {
      const add = make("button", { type: "button", className: "tool-action", textContent: T("addSelected") });
      add.addEventListener("click", () => {
        const chosen = new Set([...list.querySelectorAll("input:checked")].map((box) => box.value));
        done(records.filter((record) => chosen.has(record.id)).map(asFile));
      });
      actions.append(add);
    }
    actions.append(cancel);
    dialog.append(heading, list, actions);
    dialog.addEventListener("cancel", () => resolve([]));
    dialog.addEventListener("close", () => { urls.forEach((url) => URL.revokeObjectURL(url)); dialog.remove(); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

// What was chosen on this page, kept for the tabs of the same family (see "Tabs of one family").
const chosenFiles = new Map();

// The drop zone: tap to choose, drop a file, or pick one kept in My documents.
function dropTarget(label, input, use) {
  const onFiles = (files) => {
    chosenFiles.set(input, input.multiple ? [...(chosenFiles.get(input) || []), ...files] : files);
    document.dispatchEvent(new CustomEvent("setbget:filechosen"));
    use(files);
  };
  ["dragenter", "dragover"].forEach((name) => label.addEventListener(name, (event) => { event.preventDefault(); label.classList.add("is-dragging"); }));
  ["dragleave", "drop"].forEach((name) => label.addEventListener(name, () => label.classList.remove("is-dragging")));
  label.addEventListener("drop", (event) => { event.preventDefault(); if (event.dataTransfer?.files?.length) onFiles([...event.dataTransfer.files]); });
  input.addEventListener("change", () => { if (input.files.length) onFiles([...input.files]); input.value = ""; });
  claimHandOff(input.accept || "*/*", input.multiple, onFiles);
  if (!docs()) return;
  const button = make("button", { type: "button", className: "doc-from", hidden: true });
  button.dataset.t = "fromDocs";
  button.textContent = T("fromDocs");
  // Inside the drop zone: a button inside a label does not open the file chooser.
  label.append(button);
  const accept = input.accept || "*/*";
  const refresh = async () => {
    try { button.hidden = !(await docs().list()).some((record) => accepts(accept, record.type)); } catch { button.hidden = true; }
  };
  button.addEventListener("click", async () => {
    const files = await pickDocuments({ accept, multiple: input.multiple });
    if (files.length) onFiles(files);
  });
  document.addEventListener("setbget:documents", refresh);
  refresh();
}

// "Save to My documents" next to a download link. kind() says what the file is (photo, signature, document).
function offerSave(link, resultKey, kind = () => "document") {
  if (!docs()) return;
  const button = make("button", { type: "button", className: "doc-save", hidden: true });
  button.dataset.t = "saveToDocs";
  button.textContent = T("saveToDocs");
  link.after(button);
  const sync = () => {
    button.hidden = link.hidden || !resultBlob(resultKey);
    button.disabled = false;
    button.dataset.t = "saveToDocs";
    button.textContent = T("saveToDocs");
  };
  new MutationObserver(sync).observe(link, { attributes: true, attributeFilter: ["href", "hidden"] });
  button.addEventListener("click", async () => {
    const blob = resultBlob(resultKey);
    if (!blob) return;
    button.disabled = true;
    try {
      await docs().add(blob, { name: link.download || "file", kind: kind(), source: document.body.dataset.tool || "" });
      button.dataset.t = "savedToDocs";
      button.textContent = T("savedToDocs");
    } catch (error) {
      console.error("Could not keep the file:", error);
      button.disabled = false;
      button.dataset.t = "docsUnavailable";
      button.textContent = T("docsUnavailable");
    }
  });
  sync();
}

/* ---------- Settings from the address bar ---------- */
// A job page can link to a tool with its limits filled in, for example
// /tools/photo-resize/?kind=signature&w=140&h=60&min=10&max=20 or /tools/compress-pdf/?max=200.
const query = new URLSearchParams(location.search);
function param(name, { min = -Infinity, max = Infinity } = {}) {
  if (!query.has(name)) return null;
  const value = Number(query.get(name));
  return Number.isFinite(value) && value >= min && value <= max ? value : null;
}
const textParam = (name, allowed) => (allowed.includes(query.get(name)) ? query.get(name) : null);
function dateParam(name) {
  const value = query.get(name) || "";
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime()) ? value : null;
}

/* ---------- A file handed over from the "Open a file" page ---------- */
// The page that suggests tools (and the Android app, when another app opens a file with Set Become Get) keeps the
// chosen files here for one hop: this browser's IndexedDB, never the network. The first drop zone of the next tool
// that accepts a file takes it, so the tool starts with the file already loaded.
const HANDOFF_DB = "setbget-handoff";
function handoffDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("indexeddb-unavailable")); return; }
    const request = indexedDB.open(HANDOFF_DB, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files", { keyPath: "n" });
      if (!db.objectStoreNames.contains("back")) db.createObjectStore("back", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function handOffFiles(files) {
  const db = await handoffDb();
  await new Promise((resolve, reject) => {
    const transaction = db.transaction("files", "readwrite");
    const store = transaction.objectStore("files");
    store.clear();
    files.forEach((file, n) => store.put({ n, name: file.name, type: file.type, lastModified: file.lastModified, blob: file }));
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("aborted"));
  });
  db.close();
  await keepForBack();
}
// Going to another page with the file: this page's own files are kept too, so Back returns to this page as it was
// (with its file), not to an empty "choose a file" page. The last few pages are kept; older ones are removed.
const toRecord = (file, n) => ({ n, name: file.name, type: file.type, lastModified: file.lastModified, blob: file });
const fromRecord = (record) => new File([record.blob], record.name, { type: record.type, lastModified: record.lastModified });
async function keepForBack() {
  const files = [...chosenFiles.values()].flat();
  if (!files.length) return;
  const key = history.state?.sbgBack || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const db = await handoffDb();
  await new Promise((resolve, reject) => {
    const transaction = db.transaction("back", "readwrite");
    const store = transaction.objectStore("back");
    store.put({ key, at: Date.now(), files: files.map(toRecord) });
    const all = store.getAll();
    all.onsuccess = () => all.result.sort((a, b) => b.at - a.at).slice(6).forEach((old) => store.delete(old.key));
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
  history.replaceState({ ...(history.state || {}), sbgBack: key }, "");
}
async function takeBack(key) {
  const db = await handoffDb();
  const record = await new Promise((resolve, reject) => {
    const request = db.transaction("back").objectStore("back").get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return (record?.files || []).sort((a, b) => a.n - b.n).map(fromRecord);
}
async function takeHandOff() {
  const db = await handoffDb();
  const records = await new Promise((resolve, reject) => {
    const transaction = db.transaction("files", "readwrite");
    const store = transaction.objectStore("files");
    const all = store.getAll();
    store.clear();
    transaction.oncomplete = () => resolve(all.result);
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
  return records.sort((a, b) => a.n - b.n).map((record) => new File([record.blob], record.name, { type: record.type, lastModified: record.lastModified }));
}
// Does this file fit an <input accept> list? Types, groups such as image/*, and extensions such as .heic.
function fileMatches(accept, file) {
  const name = file.name.toLowerCase();
  return accept.split(",").map((rule) => rule.trim().toLowerCase()).filter(Boolean).some((rule) => (
    rule === "*/*" || (rule.startsWith(".") ? name.endsWith(rule) : rule.endsWith("/*") ? (file.type || "").startsWith(rule.slice(0, -1)) : rule === file.type)));
}
let handoffPool = null;
if (query.get("opened") === "1") {
  // Remove the mark so a reload does not look for a file again.
  const rest = new URLSearchParams(location.search);
  rest.delete("opened");
  history.replaceState(null, "", `${location.pathname}${String(rest) ? `?${rest}` : ""}${location.hash}`);
  handoffPool = takeHandOff().catch(() => []);
} else if (history.state?.sbgBack) {
  // Back (or a reload) on a page that had a file: open it again.
  handoffPool = takeBack(history.state.sbgBack).catch(() => []);
}
function claimHandOff(accept, multiple, onFiles) {
  handoffPool?.then((pool) => {
    const mine = pool.filter((file) => fileMatches(accept, file));
    const taken = multiple ? mine : mine.slice(0, 1);
    if (!taken.length) return;
    for (const file of taken) pool.splice(pool.indexOf(file), 1);
    onFiles(taken);
  }).catch((error) => console.error("Could not open the handed-over file:", error));
}

/* ---------- Tabs of one family ---------- */
// Moving to another tab takes the chosen file along, through the same one-hop hand-over as "Open a file".
document.addEventListener("click", async (event) => {
  const tab = event.target.closest?.(".tool-family a");
  if (!tab || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const files = [...chosenFiles.values()].flat();
  const next = new URLSearchParams();
  if (query.get("job")) next.set("job", query.get("job"));
  if (!files.length && !String(next)) return;
  event.preventDefault();
  if (files.length) {
    try { await handOffFiles(files); next.set("opened", "1"); } catch (error) { console.error("Could not keep the file for the next tab:", error); }
  }
  location.href = `${tab.getAttribute("href")}${String(next) ? `?${next}` : ""}`;
});
// On a phone the tabs scroll sideways; show the open one.
{
  const row = $(".tool-family");
  const open = row?.querySelector("[aria-current]");
  if (open) row.scrollLeft = open.offsetLeft - row.offsetLeft - 20;
}

/* ---------- Edit this file ---------- */
// A viewer gets an "Edit" button that opens the same file in the editor for it (the file travels by the same
// one-hop hand-over as the tabs). A PDF can be changed in several ways, so it asks which; Word and Excel have one editor.
const EDIT_WITH = {
  "pdf-viewer": ["edit-pdf-text", "edit-pdf", "sign-pdf", "fill-pdf", "redact-pdf", "organize-pdf"],
  "word-viewer": ["word-editor"],
  "excel-viewer": ["excel-editor"],
};
async function editWith(slug) {
  const files = [...chosenFiles.values()].flat();
  if (!files.length) return;
  try { await handOffFiles(files); } catch (error) { console.error("Could not hand the file to the editor:", error); return; }
  location.href = `${window.SetBGetToolList.url(slug)}?opened=1`;
}
function setupEdit() {
  const targets = EDIT_WITH[document.body.dataset.tool];
  const result = $(".tool-result");
  if (!targets || !result || !window.SetBGetToolList) return;
  const bar = make("div", { className: "edit-bar", hidden: true });
  const button = make("button", { type: "button", className: "tool-action", id: "editFile", textContent: T("editFile") });
  button.dataset.t = "editFile";
  bar.append(button);
  result.before(bar);
  document.addEventListener("setbget:filechosen", () => { bar.hidden = false; button.hidden = false; });
  button.addEventListener("click", () => {
    if (targets.length === 1) { editWith(targets[0]); return; }
    const list = window.SetBGetToolList;
    const sheet = make("dialog", { className: "edit-sheet" });
    sheet.setAttribute("aria-label", T("editChoose"));
    const rows = targets.map((slug) => {
      const tool = list.find(slug);
      const row = make("button", { type: "button", className: "edit-row" }, [make("strong", { textContent: T(tool.nameKey) }), make("span", { textContent: T(tool.blurbKey) })]);
      row.addEventListener("click", () => editWith(slug));
      return row;
    });
    const cancel = make("button", { type: "button", className: "tool-chip", textContent: T("cancel") });
    cancel.addEventListener("click", () => sheet.close());
    sheet.append(make("h2", { textContent: T("editChoose") }), ...rows, cancel);
    sheet.addEventListener("close", () => sheet.remove());
    sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close(); });
    document.body.append(sheet);
    sheet.showModal();
  });
}

/* ---------- Opened from a job page ---------- */
// ?job=<slug> puts a way back to that job where "All tools" was.
{
  const job = query.get("job") || "";
  const crumb = $(".tool-crumbs a");
  if (crumb && /^[a-z0-9-]{1,200}$/i.test(job)) {
    crumb.href = `/jobs/${job}`;
    crumb.dataset.t = "backToJob";
    crumb.textContent = T("backToJob");
  }
}

/* ---------- Recently used and related tools ---------- */
const RECENT = "setbget_tools_recent";
function rememberUse(slug) {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT) || "[]").filter((item) => item !== slug && typeof item === "string");
    localStorage.setItem(RECENT, JSON.stringify([slug, ...list].slice(0, 6)));
  } catch { /* storage unavailable */ }
}
function recentTools() {
  try { return JSON.parse(localStorage.getItem(RECENT) || "[]").filter((slug) => window.SetBGetToolList?.find(slug)); } catch { return []; }
}
function toolCard(tool) {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 48 48");
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML = tool.icon;
  const name = make("strong", { textContent: T(tool.nameKey) });
  name.dataset.t = tool.nameKey;
  const blurb = make("span", { textContent: T(tool.blurbKey) });
  blurb.dataset.t = tool.blurbKey;
  const card = make("a", { className: "tool-card", href: window.SetBGetToolList.url(tool.slug) }, [icon, name, blurb]);
  card.dataset.slug = tool.slug;
  return card;
}
function showRelated(slug) {
  const list = window.SetBGetToolList;
  const section = $(".tool-related");
  const tool = list?.find(slug);
  if (!section || !tool) return;
  // Not the tabs already on this page, and only one tool from any other family.
  const own = list.familyOf(slug);
  const others = list.TOOLS.filter((item) => item.slug !== slug && !own?.slugs.includes(item.slug) && (list.familyOf(item.slug)?.lead ?? item.slug) === item.slug);
  const related = [...others.filter((item) => item.category === tool.category), ...others.filter((item) => item.category !== tool.category)].slice(0, 3);
  section.querySelector(".tool-related-list").replaceChildren(...related.map(toolCard));
  section.hidden = related.length === 0;
}

/* ---------- Offline ---------- */
// Same worker and scope as the rest of the site; it keeps each tool you have opened for offline use.
function registerOffline() {
  if (!("serviceWorker" in navigator) || location.protocol === "file:") return;
  const loaded = new Promise((done) => (document.readyState === "complete" ? done() : addEventListener("load", done, { once: true })));
  navigator.serviceWorker.register("/service-worker.js", { scope: "/" })
    .then(() => Promise.all([navigator.serviceWorker.ready, loaded]))
    // On a first visit the worker did not see these requests, so it is told what to keep.
    .then(([registration]) => registration.active.postMessage({ type: "keep-tools", urls: [location.href, ...performance.getEntriesByType("resource").map((entry) => entry.name)] }))
    .catch(() => {});
}

window.SetBGetToolKit = {
  T, $, $$, kb, toBlob, make, debounce,
  loadPdfLibrary, loadPdfJs, setUrl, resultBlob, blobAt, loadImage,
  previewBox, clearPreview, showImagePreview, showPdfPreview,
  dropTarget, offerSave, pickDocuments, accepts, docKindLabel, handOffFiles, fileMatches,
  param, textParam, dateParam,
  rememberUse, recentTools, toolCard,
};

const slug = document.body.dataset.tool;
if (slug) {
  rememberUse(slug);
  showRelated(slug);
  document.addEventListener("setbget:localechange", () => showRelated(slug));
}
setupEdit();

/* ---------- Clear the chosen file ---------- */
// A small x on the "file · size · tap to change" line starts the tool again without the file.
for (const info of document.querySelectorAll(".tool-drop > .tool-drop-info")) {
  const label = info.parentElement;
  const clear = make("button", { type: "button", className: "drop-clear", hidden: true });
  clear.dataset.tAria = "clearFile";
  clear.setAttribute("aria-label", T("clearFile"));
  clear.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  label.append(clear);
  const sync = () => { clear.hidden = info.hidden; };
  new MutationObserver(sync).observe(info, { attributes: true, attributeFilter: ["hidden"] });
  sync();
  clear.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const keep = new URLSearchParams();
    if (query.get("job")) keep.set("job", query.get("job"));
    history.replaceState(null, "", `${location.pathname}${String(keep) ? `?${keep}` : ""}`);
    location.reload();
  });
}
registerOffline();
})();
