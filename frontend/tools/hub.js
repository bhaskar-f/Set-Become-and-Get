// The tools home (choosing a file is in open.js): search, all tools, recently opened tools, offline marks and My documents.
(() => {
const { T, $, $$, kb, make, toolCard, recentTools, docKindLabel } = window.SetBGetToolKit;
const list = window.SetBGetToolList;
const docs = window.SetBGetDocuments;

// Old links such as /tools/#compress go to the tool's own page.
{
  const tool = list.TOOLS.find((item) => item.legacyHash && `#${item.legacyHash}` === location.hash);
  if (tool) location.replace(list.url(tool.slug));
}

/* ---------- Search ---------- */
const search = $("#toolSearch");
const all = $("#allTools");
const words = (tool) => `${T(tool.nameKey)} ${T(tool.blurbKey)} ${tool.title} ${tool.keywords}`.toLowerCase();
function filter() {
  const asked = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const card of $$(".tool-group[data-category] .tool-card")) {
    const tool = list.find(card.dataset.slug);
    // The short list has one card per family; a search shows the exact tools instead.
    const match = asked.length ? !("family" in card.dataset) && asked.every((word) => words(tool).includes(word)) : !("member" in card.dataset);
    card.hidden = !match;
    if (match) shown++;
  }
  for (const group of $$(".tool-group[data-category]")) group.hidden = !group.querySelector(".tool-card:not([hidden])");
  $("#recentGroup").hidden = asked.length > 0 || !$("#recentCards").children.length;
  $("#toolNoMatch").hidden = shown > 0;
  $("#popular").hidden = asked.length > 0;
}
// Searching opens the full list; clearing the search puts it back as it was.
let openBefore = null;
search.addEventListener("input", () => {
  const asking = Boolean(search.value.trim());
  if (asking && openBefore === null) openBefore = all.open;
  if (asking) all.open = true;
  else if (openBefore !== null) { all.open = openBefore; openBefore = null; }
  filter();
});
// The "All tools" links open the list as well as scrolling to it.
function followHash() {
  if (location.hash !== "#allTools") return;
  all.open = true;
  if (!window.SetBGetApp) all.scrollIntoView(); // the app shows this list as a screen of its own
}
window.addEventListener("hashchange", followHash);
document.addEventListener("click", (event) => { if (event.target.closest?.('a[href$="#allTools"]')) followHash(); });

/* ---------- Recently opened ---------- */
function showRecent() {
  const recent = recentTools().slice(0, 3).map((slug) => list.find(slug));
  $("#recentCards").replaceChildren(...recent.map(toolCard));
  $("#recentGroup").hidden = !recent.length || Boolean(search.value.trim());
}

/* ---------- Works offline ---------- */
async function markOffline() {
  if (typeof caches === "undefined") return;
  for (const card of $$(".tool-card[data-slug]")) {
    if (card.querySelector(".tool-offline")) continue;
    try {
      if (await caches.match(list.url(card.dataset.slug), { ignoreSearch: true })) {
        const mark = make("small", { className: "tool-offline", textContent: T("worksOffline") });
        mark.dataset.t = "worksOffline";
        card.append(mark);
      }
    } catch { /* cache unavailable */ }
  }
}

/* ---------- My documents ---------- */
let addKind = "photo";
const thumbUrls = [];
function size(bytes) {
  return bytes >= 1024 * 1024 ? `${Math.round(bytes / 104857.6) / 10} MB` : `${kb(bytes)} KB`;
}
async function showDocuments() {
  thumbUrls.splice(0).forEach((url) => URL.revokeObjectURL(url));
  let records;
  try {
    records = await docs.list();
  } catch (error) {
    console.error("My documents unavailable:", error);
    $("#docUnavailable").hidden = false;
    $("#docEmpty").hidden = true;
    $(".doc-add").hidden = true;
    return;
  }
  $("#docEmpty").hidden = records.length > 0;
  $("#docFooter").hidden = records.length === 0;
  $("#docList").replaceChildren(...records.map((record) => {
    const isImage = record.type.startsWith("image/");
    const thumb = isImage ? make("img", { src: (thumbUrls[thumbUrls.length] = URL.createObjectURL(record.blob)), alt: "" }) : make("span", { className: "doc-thumb-pdf", textContent: record.type === "application/pdf" ? "PDF" : "FILE" });
    const date = new Date(record.added).toLocaleDateString({ en: "en-GB", hi: "hi-IN", bn: "bn-IN" }[window.SetBGetPageI18n?.locale] || "en-GB", { day: "numeric", month: "short", year: "numeric" });
    const text = make("span", { className: "doc-text" }, [
      make("strong", { textContent: record.name }),
      make("small", { textContent: `${docKindLabel(record.kind)} · ${size(record.size)} · ${date}` }),
    ]);
    const download = make("button", { type: "button", className: "tool-chip", textContent: T("docDownload") });
    download.addEventListener("click", () => {
      const url = URL.createObjectURL(record.blob);
      const link = make("a", { href: url, download: record.name });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    });
    const remove = make("button", { type: "button", className: "tool-chip", textContent: T("docDelete") });
    remove.setAttribute("aria-label", `${T("docDelete")}: ${record.name}`);
    remove.addEventListener("click", () => docs.remove(record.id));
    return make("li", { className: "doc-item" }, [thumb, text, make("span", { className: "doc-actions" }, [download, remove])]);
  }));
  const usage = await docs.usage();
  $("#docUsage").textContent = T(usage.count === 1 ? "docsUsageOne" : "docsUsage", { n: usage.count, size: size(usage.used) });
}
$$("[data-doc-kind]").forEach((chip) => chip.addEventListener("click", () => {
  addKind = chip.dataset.docKind;
  $$("[data-doc-kind]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
}));
$("#docAddFile").addEventListener("change", async (event) => {
  const files = [...event.target.files].filter((file) => /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type));
  event.target.value = "";
  try {
    for (const file of files) await docs.add(file, { name: file.name, kind: addKind, source: "hub" });
  } catch (error) {
    console.error("Could not keep the file:", error);
    $("#docUnavailable").hidden = false;
  }
});
$("#docErase").addEventListener("click", async () => {
  if (!window.confirm(T("eraseConfirm"))) return;
  await docs.clear();
});
document.addEventListener("setbget:documents", showDocuments);
document.addEventListener("setbget:localechange", () => { showRecent(); filter(); showDocuments(); });

showRecent();
filter();
followHash();
showDocuments();
markOffline();
navigator.serviceWorker?.ready.then(() => setTimeout(markOffline, 1500)).catch(() => {});
})();
