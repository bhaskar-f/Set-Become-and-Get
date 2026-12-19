// "Use offline": saves every tool page and file (and the big optional engines you choose) into the browser's cache,
// where the service worker serves them with no internet. Nothing is sent anywhere; files are only fetched from this site.
(() => {
const { T, $, $$, make } = window.SetBGetToolKit;
if (typeof caches === "undefined" || !("serviceWorker" in navigator)) { $("#offlinePack").hidden = true; return; }

const CACHE = "setbget-tools-v1";
const KEY = "setbget_offline_pack";
const mb = (bytes) => (bytes >= 1048576 ? `${Math.round(bytes / 104857.6) / 10} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const status = (text) => { $("#opStatus").textContent = text; };
let manifest = null, busy = false;
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } };

async function loadManifest() {
  if (manifest) return manifest;
  const response = await fetch("/tools/offline-manifest.json", { cache: "no-store" });
  if (!response.ok) throw new Error("manifest");
  manifest = await response.json();
  const sizes = { core: "#opSizeCore", ocr: "#opSizeOcr", "ocr-hin": "#opSizeHin", "ocr-ben": "#opSizeBen", bg: "#opSizeBg" };
  for (const group of manifest.groups) $(sizes[group.id]).textContent = mb(group.size);
  return manifest;
}
function render() {
  const keep = saved();
  $("#opRemove").hidden = !keep;
  $$("[data-op]").forEach((box) => { if (keep?.groups.includes(box.dataset.op)) box.checked = true; });
  if (keep && !busy) {
    const date = new Date(keep.at).toLocaleDateString({ en: "en-GB", hi: "hi-IN", bn: "bn-IN" }[window.SetBGetPageI18n?.locale] || "en-GB", { day: "numeric", month: "short", year: "numeric" });
    status(manifest && manifest.build !== keep.build ? T("opNewer") : T("opSaved", { date }));
  }
}
// Ticking Hindi or Bengali needs the reading engine too.
$$("[data-op]").forEach((box) => box.addEventListener("change", () => {
  if (box.checked && box.dataset.op !== "ocr" && box.dataset.op.startsWith("ocr")) $("#opOcr").checked = true;
  if (!$("#opOcr").checked) { $("#opHin").checked = false; $("#opBen").checked = false; }
}));

// Files a saved page asks for (its scripts, styles and icons from this site), so the page works with its right versions.
const assetsOf = (html, pageUrl) => {
  const urls = new Set();
  for (const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    let url;
    try { url = new URL(match[1], new URL(pageUrl, location.origin)); } catch { continue; }
    if (url.origin === location.origin && /\.(?:js|css|png|ico|json)$/.test(url.pathname) && !url.pathname.startsWith("/_vercel/")) urls.add(url.pathname + url.search);
  }
  return [...urls];
};

async function save() {
  if (busy) return;
  busy = true;
  $("#opSave").disabled = true;
  try {
    status(T("opWorking", { percent: 0 }));
    const { pages, groups } = await loadManifest();
    const chosen = ["core", ...$$("[data-op]").filter((box) => box.checked).map((box) => box.dataset.op)];
    const cache = await caches.open(CACHE);
    const files = new Map();
    for (const group of groups.filter((item) => chosen.includes(item.id))) for (const file of group.files) files.set(file.url, file.size);
    let total = [...files.values()].reduce((sum, size) => sum + size, 0) + pages.length * 20000;
    let done = 0;
    const tick = (bytes) => { done += bytes; status(T("opWorking", { percent: Math.min(99, Math.round((done / total) * 100)) })); };
    const fetchInto = async (url, key) => {
      const response = await fetch(url, { cache: "reload" });
      if (!response.ok) throw new Error(`${url} ${response.status}`);
      const copy = response.clone();
      const text = (response.headers.get("content-type") || "").includes("text/html") ? await response.text() : null;
      await cache.put(key || url, copy);
      return text;
    };
    // Tool pages first (their own addresses, without the query), collecting the versioned files they use.
    const queue = [];
    for (const page of pages) {
      const html = await fetchInto(page);
      tick(20000);
      for (const asset of assetsOf(html || "", page)) if (!files.has(asset)) { files.set(asset, 30000); total += 30000; }
    }
    for (const [url, size] of files) queue.push({ url, size });
    // The rest, four at a time. A file already saved with the same address is kept as it is.
    let next = 0;
    const worker = async () => {
      while (next < queue.length) {
        const { url, size } = queue[next++];
        if (await cache.match(url)) { tick(size); continue; }
        await fetchInto(url);
        tick(size);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    navigator.storage?.persist?.().catch(() => {});
    localStorage.setItem(KEY, JSON.stringify({ build: manifest.build, groups: chosen.filter((id) => id !== "core"), at: Date.now() }));
    busy = false;
    render();
    status(T("opDone"));
  } catch {
    busy = false;
    status(T("opFailed"));
  } finally {
    busy = false;
    $("#opSave").disabled = false;
  }
}
async function remove() {
  if (!window.confirm(T("opRemoveConfirm"))) return;
  await caches.delete(CACHE);
  localStorage.removeItem(KEY);
  $$("[data-op]").forEach((box) => { box.checked = false; });
  status(T("opRemoved"));
  $("#opRemove").hidden = true;
}
$("#opSave").addEventListener("click", save);
$("#opRemove").addEventListener("click", remove);
// Install as an app: browsers that offer it send a prompt we keep for the button; the rest show how to do it by hand.
let installPrompt = null;
window.addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); installPrompt = event; $("#opInstall").hidden = false; });
window.addEventListener("appinstalled", () => { installPrompt = null; $("#opInstall").hidden = true; $("#opInstallBox").hidden = true; });
$("#opInstall").addEventListener("click", async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice.catch(() => {}); installPrompt = null; $("#opInstall").hidden = true; });
if (window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone) $("#opInstallBox").hidden = true;
document.addEventListener("setbget:localechange", render);
loadManifest().then(render).catch(() => { $("#offlinePack").hidden = true; });
})();
