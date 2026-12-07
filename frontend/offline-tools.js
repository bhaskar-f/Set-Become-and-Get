/* Offline screens (Number Rush and the fallback page): lists the file tools this phone or browser has
   kept for offline use, so someone without internet can still reach them. The service worker keeps every
   tools page you open (see service-worker.js); this only reads that list. Nothing goes to the network. */
(function () {
  "use strict";
  const box = document.getElementById("offlineTools");
  if (!box || typeof caches === "undefined") return;
  const TOOLS_CACHE = "setbget-tools-v1";
  const isPage = (pathname) => /^\/tools\/(?:[a-z0-9-]+\/)?$/.test(pathname);

  // The tool's name, from the <title> of the kept page ("Resize photo | Set Become Get").
  async function nameOf(response) {
    try {
      const html = await response.text();
      const title = (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || "";
      const holder = document.createElement("textarea");
      holder.innerHTML = title;
      return holder.value.split("|")[0].trim();
    } catch (_) { return ""; }
  }

  async function show() {
    if (!(await caches.has(TOOLS_CACHE))) return;
    const cache = await caches.open(TOOLS_CACHE);
    const pages = (await cache.keys()).map((request) => new URL(request.url)).filter((url) => url.origin === location.origin && isPage(url.pathname));
    if (!pages.length) return;
    const tools = [];
    let hub = false;
    for (const url of pages) {
      if (url.pathname === "/tools/") { hub = true; continue; }
      const response = await cache.match(url.href);
      const name = response && (await nameOf(response));
      if (name) tools.push({ href: url.pathname, name });
    }
    if (!tools.length && !hub) return;
    tools.sort((a, b) => a.name.localeCompare(b.name));
    const title = document.createElement("h2");
    title.textContent = "Works without internet";
    const note = document.createElement("p");
    note.textContent = "These file tools are saved on this device. Your files stay on it too.";
    const list = document.createElement("ul");
    for (const tool of tools) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = tool.href;
      link.textContent = tool.name;
      item.append(link);
      list.append(item);
    }
    if (hub) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = "/tools/";
      link.textContent = tools.length ? "All file tools →" : "File tools →";
      item.append(link);
      list.append(item);
    }
    box.replaceChildren(title, note, list);
    box.hidden = false;
  }
  show().catch(() => {});
})();
