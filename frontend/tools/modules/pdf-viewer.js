// Read a PDF: scroll the pages, zoom, search and jump to a page. Runs in this browser; nothing is uploaded.
(() => {
const { T, $, make, kb, debounce, loadPdfJs, dropTarget } = window.SetBGetToolKit;

const state = { file: null, bytes: null, doc: null, task: null, scale: 1, sizes: [], text: new Map(), query: "", hits: new Map(), observer: null, token: 0 };
const say = (text) => { const summary = $("#vwSummary"); summary.dataset.t = ""; summary.textContent = text; };
const host = () => Math.max(260, Math.min(900, ($("#vwPages").clientWidth || 600) - 4));
const pageWidth = () => Math.round(host() * state.scale);

function layout() {
  const width = pageWidth();
  $("#vwZoomLabel").textContent = `${Math.round(state.scale * 100)}%`;
  state.observer?.disconnect();
  const pages = $("#vwPages");
  pages.replaceChildren(...state.sizes.map((size, index) => {
    const box = make("div", { className: "vw-page" });
    box.dataset.index = index;
    box.style.width = `${width}px`;
    box.style.height = `${Math.round(width * size.height / size.width)}px`;
    box.setAttribute("aria-label", T("pageN", { n: index + 1 }));
    return box;
  }));
  state.observer = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) { state.observer.unobserve(entry.target); drawOne(Number(entry.target.dataset.index), state.token); }
  }, { rootMargin: "600px" });
  pages.querySelectorAll(".vw-page").forEach((box) => state.observer.observe(box));
}
async function drawOne(index, token) {
  const box = $("#vwPages").children[index];
  if (!box) return;
  const page = await state.doc.getPage(index + 1);
  const width = pageWidth();
  const base = page.getViewport({ scale: 1 });
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = page.getViewport({ scale: (width / base.width) * ratio });
  const canvas = make("canvas", { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
  canvas.style.width = `${width}px`;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport }).promise;
  if (token !== state.token || box.firstChild) { page.cleanup(); return; }
  box.append(canvas);
  await highlight(index, box);
  page.cleanup();
}
// Marks the pieces of text that contain the searched word.
async function highlight(index, box) {
  box.querySelectorAll(".vw-hit").forEach((element) => element.remove());
  if (!state.query) return;
  const page = await state.doc.getPage(index + 1);
  const viewport = page.getViewport({ scale: pageWidth() / page.getViewport({ scale: 1 }).width });
  for (const item of (await textOf(index)).items) {
    if (!item.str.toLocaleLowerCase().includes(state.query)) continue;
    const [a, b, c, d, e, f] = viewport.transform;
    const at = (x, y) => [a * x + c * y + e, b * x + d * y + f];
    const [x1, y1] = at(item.transform[4], item.transform[5]);
    const [x2, y2] = at(item.transform[4] + item.width, item.transform[5] + item.height);
    const mark = make("span", { className: "vw-hit" });
    mark.style.cssText = `left:${Math.min(x1, x2)}px;top:${Math.min(y1, y2)}px;width:${Math.abs(x2 - x1)}px;height:${Math.abs(y2 - y1)}px`;
    box.append(mark);
  }
}
async function textOf(index) {
  if (!state.text.has(index)) state.text.set(index, (await state.doc.getPage(index + 1)).getTextContent());
  return state.text.get(index);
}

function goTo(number) {
  const box = $("#vwPages").children[Math.max(0, Math.min(state.sizes.length - 1, number - 1))];
  box?.scrollIntoView({ behavior: "smooth", block: "start" });
}
function zoom(by) {
  state.scale = Math.max(0.5, Math.min(3, Math.round((state.scale + by) * 100) / 100));
  state.token++;
  layout();
}
$("#vwZoomIn").addEventListener("click", () => zoom(0.25));
$("#vwZoomOut").addEventListener("click", () => zoom(-0.25));
$("#vwGoto").addEventListener("change", () => goTo(Number($("#vwGoto").value) || 1));

const search = debounce(async () => {
  const query = $("#vwSearchBox").value.trim().toLocaleLowerCase();
  state.query = query;
  const results = $("#vwResults");
  results.replaceChildren();
  state.hits = new Map();
  if (query) {
    const token = state.token;
    for (let index = 0; index < state.sizes.length; index++) {
      const text = (await textOf(index)).items.map((item) => item.str).join(" ").toLocaleLowerCase();
      if (token !== state.token || state.query !== query) return;
      const count = text.split(query).length - 1;
      if (count) { state.hits.set(index, count); const chip = make("button", { type: "button", className: "tool-chip", textContent: `${T("pageN", { n: index + 1 })} (${count})` }); chip.addEventListener("click", () => goTo(index + 1)); results.append(chip); }
    }
    if (!state.hits.size) results.append(make("span", { className: "tool-waiting", textContent: T("vwNoMatch") }));
  }
  for (let index = 0; index < state.sizes.length; index++) { const box = $("#vwPages").children[index]; if (box?.firstChild) highlight(index, box); }
}, 250);
$("#vwSearchBox").addEventListener("input", search);

async function open(file, password) {
  const library = await loadPdfJs();
  state.task?.destroy().catch(() => {});
  const task = library.getDocument({ data: state.bytes.slice(), isEvalSupported: false, password });
  state.task = task;
  state.doc = await task.promise;
  state.token++;
  state.text = new Map();
  state.sizes = [];
  for (let number = 1; number <= state.doc.numPages; number++) { const { width, height } = (await state.doc.getPage(number)).getViewport({ scale: 1 }); state.sizes.push({ width, height }); }
  state.scale = 1;
  $("#vwPasswordForm").hidden = true;
  $("#vwTools").hidden = false;
  $("#vwPages").hidden = false;
  $("#vwGoto").max = state.sizes.length;
  say(`${T("pagesCount", { n: state.sizes.length })} · ${kb(file.size)} KB`);
  layout();
}
async function load(file, password) {
  try { await open(file, password); } catch (error) {
    if (error?.name === "PasswordException") {
      $("#vwPasswordForm").hidden = false;
      $("#vwTools").hidden = true;
      $("#vwPages").hidden = true;
      say(T(password ? "vwWrongPassword" : "pdfErrLocked2"));
      $("#vwPassword").focus();
      return;
    }
    console.error("PDF viewer could not open the file:", error);
    say(T("pdfErrUnreadable"));
  }
}
/* A signed PDF shows its answer straight away, above the pages: green, amber or red. Tap it for the details. */
async function showSignatures(bytes) {
  const host = $("#vwSig");
  host.replaceChildren();
  host.hidden = true;
  const view = window.SetBGetSigView;
  if (!view) return;
  const token = state.token;
  let results;
  try { results = await view.check(bytes); } catch (error) { console.error("Signatures could not be checked:", error); return; }
  if (token !== state.token || state.bytes !== bytes || !results.length) return;
  const bar = view.bar(results);
  const details = make("div", { className: "vw-sig-details" }, [...results].reverse().map((result) => view.details(result, { onSigned: (one) => showSigned(bytes, one) })));
  details.hidden = true;
  bar.addEventListener("click", () => { details.hidden = !details.hidden; bar.setAttribute("aria-expanded", String(!details.hidden)); });
  host.replaceChildren(bar, details);
  host.hidden = false;
}
// "Show the signed version": the file as it was when it was signed, without what was added after.
async function showSigned(bytes, result) {
  const signed = bytes.slice(0, result.signedEnd);
  state.bytes = signed;
  state.file = new File([signed], state.file.name.replace(/(\.pdf)?$/i, " (as signed).pdf"), { type: "application/pdf" });
  $("#vwInfo").textContent = `${state.file.name} · ${kb(signed.length)} KB · ${T("tapToChange")}`;
  await load(state.file);
  showSignatures(signed);
  $("#vwSig").scrollIntoView({ block: "start", behavior: "smooth" });
}
dropTarget($("#vwFile").closest("label"), $("#vwFile"), async ([file]) => {
  state.file = file;
  $("#vwSig").hidden = true;
  say(T("pdfOpening"));
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) { say(T("pdfErrNotPdf")); return; }
  state.bytes = new Uint8Array(await file.arrayBuffer());
  $("#vwEmpty").hidden = true;
  const info = $("#vwInfo");
  info.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
  info.hidden = false;
  $("#vwPassword").value = "";
  await load(file);
  showSignatures(state.bytes);
});
$("#vwPasswordForm").addEventListener("submit", (event) => { event.preventDefault(); load(state.file, $("#vwPassword").value); });
document.addEventListener("setbget:localechange", () => { if (state.doc) layout(); });
})();
