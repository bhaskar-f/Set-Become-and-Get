/*
 * Number Rush shell cache, offline fallback, and offline copies of the file tools you have opened.
 *
 * Design rules:
 *  - The service worker never decides that the user is "offline". It only serves the cached
 *    fallback page when a navigation could not complete at the network level. The page then
 *    verifies reachability itself (see offline-connectivity.js).
 *  - HTTP error responses (4xx/5xx) are real answers from the server and are passed through.
 *  - /connectivity-check.txt is never intercepted or cached.
 *  - CACHE carries a content hash stamped by build.js, so any change to a cached asset ships a
 *    new worker, a fresh cache and removal of the old one.
 */
const CACHE = 'setbget-number-rush-__BUILD_ID__';
const ASSETS = ['/offline.html','/offline.css','/offline.js','/offline-tools.js','/offline-connectivity.js','/logo.png','/number-rush/','/number-rush/index.html','/number-rush/game.css','/number-rush/game.js','/number-rush/questions.js','/number-rush/storage.js'];
const isGamePath = pathname => pathname === '/number-rush' || pathname.startsWith('/number-rush/');
const SCRIPT_TIMEOUT_MS = 3000;
const SHELL_TIMEOUT_MS = 3000;
const SHELL_KEY = '/__app-shell';
// File tools: every tools page you open, and the files it needs, are kept so the tool works offline.
// Addresses with ?v= change with their contents, so a kept copy of one is never out of date. Files
// without it (pdf.js, pdf-lib, api-config.js) go to the network first, so a release never pairs new
// code with an old library; the kept copy is used only when the network fails.
const TOOLS_CACHE = 'setbget-tools-v1';
const TOOLS_PAGE_TIMEOUT_MS = 4000;
const isToolsPage = pathname => pathname === '/tools' || pathname.startsWith('/tools/');
const TOOLS_SHARED = ['/paper.css', '/page-i18n.js', '/paper-ui.js', '/api-config.js', '/analytics.js', '/logo.png', '/favicon.ico', '/site-links.json', '/app-boot.js', '/app-shell.js', '/app-shell.css'];
const isToolsFile = pathname => (isToolsPage(pathname) && /\.[a-z0-9]+$/i.test(pathname)) || pathname.startsWith('/fonts/') || TOOLS_SHARED.includes(pathname);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache:'reload' bypasses the HTTP cache so a new worker never precaches stale files.
    await Promise.all(ASSETS.map(async asset => {
      const response = await fetch(new Request(asset, { cache: 'reload' }));
      if (!response.ok) throw new Error(`Precache failed for ${asset}: ${response.status}`);
      await cache.put(asset, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Only this app's own shell caches; never anything else (and localStorage is not touched).
    await Promise.all(keys.filter(key => (key.startsWith('setbget-number-rush-') && key !== CACHE) || (key.startsWith('setbget-tools-') && key !== TOOLS_CACHE)).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Reachability probe: leave it entirely to the network.
  if (url.pathname === '/connectivity-check.txt') return;

  if (request.mode === 'navigate') {
    event.respondWith(isGamePath(url.pathname) ? gameNavigation(event) : isToolsPage(url.pathname) ? toolsNavigation(event) : siteNavigation(event));
    return;
  }

  if (isToolsFile(url.pathname)) {
    event.respondWith(url.searchParams.has('v') || url.pathname.startsWith('/fonts/') ? toolsCacheFirst(event) : toolsNetworkFirst(event));
    return;
  }

  if (url.pathname === '/offline-connectivity.js') {
    event.respondWith(networkFirst(request, SCRIPT_TIMEOUT_MS));
    return;
  }

  if (isGamePath(url.pathname) || ['/offline.html', '/offline.css', '/offline.js', '/offline-tools.js', '/logo.png'].includes(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event));
  }
});

// The first visit to a tool happens before this worker controls the page, so the page and its files never
// pass through the fetch handler above. The page sends their addresses and they are kept here.
self.addEventListener('message', event => {
  if (event.data?.type === 'keep-tools' && Array.isArray(event.data.urls)) event.waitUntil(keepTools(event.data.urls));
});

async function keepTools(addresses) {
  const cache = await caches.open(TOOLS_CACHE);
  await Promise.allSettled(addresses.map(async address => {
    const url = new URL(address, self.location.origin);
    if (url.origin !== self.location.origin) return;
    const isPage = isToolsPage(url.pathname) && !isToolsFile(url.pathname);
    if (!isPage && !isToolsFile(url.pathname)) return;
    if (isPage) url.search = '';
    url.hash = '';
    if (await cache.match(url.href)) return;
    const response = await fetch(url.href);
    if (response.ok) await cache.put(url.href, response);
  }));
}

// Normal pages come from the network. A real HTTP response (even 5xx) is returned untouched, and the
// fallback page is used only when the request failed at the network level. One exception: if an app
// page has not answered within a few seconds, the last good copy of the app shell is shown, so a
// stalled connection cannot leave a click looking dead.
const isShellPath = pathname => !/^\/(tools|typing|admin|api)(\/|$)/.test(pathname) && !/\.[a-z0-9]+$/i.test(pathname);
async function siteNavigation(event) {
  const request = event.request;
  const usesShell = isShellPath(new URL(request.url).pathname);
  const network = fetch(request).then(async response => {
    if (usesShell && response.ok && (response.headers.get('content-type') || '').includes('text/html')) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(SHELL_KEY, copy)).catch(() => {}));
    }
    return response;
  });
  try {
    if (usesShell) {
      const cache = await caches.open(CACHE);
      const shell = await cache.match(SHELL_KEY);
      if (shell) {
        let timer;
        const slow = new Promise(resolve => { timer = setTimeout(() => resolve(shell), SHELL_TIMEOUT_MS); });
        try { return await Promise.race([network, slow]); } finally { clearTimeout(timer); }
      }
    }
    return await network;
  } catch (_) {
    const cache = await caches.open(CACHE);
    return (await cache.match('/offline.html')) || Response.error();
  }
}

async function gameNavigation(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match('/number-rush/index.html');
  const update = fetch(event.request).then(response => {
    if (response.ok) cache.put('/number-rush/index.html', response.clone());
    return response;
  });
  if (cached) { event.waitUntil(update.catch(() => {})); return cached; }
  try { return await update; } catch (_) { return (await cache.match('/offline.html')) || Response.error(); }
}

async function networkFirst(request, timeoutMs) {
  const cache = await caches.open(CACHE);
  try {
    const response = await Promise.race([
      fetch(request, { cache: 'no-store' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs)),
    ]);
    if (response.ok) { await cache.put(request, response.clone()); return response; }
    return (await cache.match(request)) || response;
  } catch (_) {
    return (await cache.match(request)) || Response.error();
  }
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(event.request);
  const update = fetch(event.request).then(response => {
    if (response.ok) cache.put(event.request, response.clone());
    return response;
  });
  if (cached) { event.waitUntil(update.catch(() => {})); return cached; }
  return update;
}

// A tools page: the network first, so a release shows at once. If the network fails (or stalls), the
// copy kept from the last visit; only a page never opened before falls back to the offline page.
async function toolsNavigation(event) {
  const cache = await caches.open(TOOLS_CACHE);
  const key = new URL(event.request.url);
  key.search = '';
  key.hash = '';
  const network = fetch(event.request).then(response => {
    if (response.ok && (response.headers.get('content-type') || '').includes('text/html'))
      event.waitUntil(cache.put(key.href, response.clone()).catch(() => {}));
    return response;
  });
  const kept = await cache.match(key.href);
  if (!kept) {
    try { return await network; } catch (_) { return (await (await caches.open(CACHE)).match('/offline.html')) || Response.error(); }
  }
  let timer;
  const slow = new Promise(resolve => { timer = setTimeout(() => resolve(kept), TOOLS_PAGE_TIMEOUT_MS); });
  try { return await Promise.race([network.catch(() => kept), slow]); } finally { clearTimeout(timer); }
}

async function toolsCacheFirst(event) {
  const cache = await caches.open(TOOLS_CACHE);
  const kept = await cache.match(event.request);
  if (kept) return kept;
  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(cache.put(event.request, response.clone()).catch(() => {}));
  return response;
}

async function toolsNetworkFirst(event) {
  const cache = await caches.open(TOOLS_CACHE);
  try {
    const response = await fetch(event.request);
    if (response.ok) event.waitUntil(cache.put(event.request, response.clone()).catch(() => {}));
    return response;
  } catch (error) {
    const kept = await cache.match(event.request);
    if (kept) return kept;
    throw error;
  }
}
