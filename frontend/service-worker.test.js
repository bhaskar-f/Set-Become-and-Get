const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'service-worker.js'), 'utf8').replace('const SHELL_TIMEOUT_MS = 3000;', 'const SHELL_TIMEOUT_MS = 30;').replace('const TOOLS_PAGE_TIMEOUT_MS = 4000;', 'const TOOLS_PAGE_TIMEOUT_MS = 30;');
const page = body => new Response(body, { headers: { 'content-type': 'text/html' } });

function loadWorker() {
  const store = new Map([['/offline.html', page('offline')]]);
  const cache = {
    match: async key => store.get(key)?.clone(),
    put: async (key, value) => { store.set(key, value); },
  };
  const handlers = {};
  const context = {
    self: { addEventListener: (type, handler) => { handlers[type] = handler; }, location: { origin: 'https://site.example' } },
    caches: { open: async () => cache },
    URL, Response, Request, Promise, setTimeout, clearTimeout,
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  const navigate = (pathname, network) => {
    context.fetch = network;
    let answer;
    const waiting = [];
    handlers.fetch({
      request: { method: 'GET', mode: 'navigate', url: `https://site.example${pathname}` },
      respondWith: value => { answer = value; },
      waitUntil: value => waiting.push(value),
    });
    return answer.then(async response => response.text());
  };
  const keep = urls => {
    let done;
    handlers.message({ data: { type: 'keep-tools', urls }, waitUntil: value => { done = value; } });
    return done;
  };
  return { navigate, keep, store, context };
}
const after = (ms, body) => () => new Promise(resolve => setTimeout(() => resolve(page(body)), ms));

test('a quick page comes from the network and is kept as the app shell', async () => {
  const { navigate, store } = loadWorker();
  assert.equal(await navigate('/jobs', after(0, 'fresh')), 'fresh');
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.ok(store.has('/__app-shell'));
});

test('a stalled page shows the saved app shell instead of leaving the click waiting', async () => {
  const { navigate } = loadWorker();
  await navigate('/', after(0, 'shell'));
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(await navigate('/jobs', after(200, 'late')), 'shell');
});

test('standalone pages never receive the app shell', async () => {
  const { navigate } = loadWorker();
  await navigate('/', after(0, 'shell'));
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(await navigate('/tools/', after(60, 'tools')), 'tools');
});

test('a network failure still shows the offline page', async () => {
  const { navigate } = loadWorker();
  await navigate('/', after(0, 'shell'));
  assert.equal(await navigate('/jobs', () => Promise.reject(new TypeError('offline'))), 'offline');
});

test('a tools page opened once still opens when the network fails', async () => {
  const { navigate, store } = loadWorker();
  assert.equal(await navigate('/tools/compress-pdf/?max=200', after(0, 'compress')), 'compress');
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.ok(store.has('https://site.example/tools/compress-pdf/'), 'kept without the query string');
  assert.equal(await navigate('/tools/compress-pdf/', () => Promise.reject(new TypeError('offline'))), 'compress');
});

test('a tools page shows the new release when the network answers, and the kept copy when it stalls', async () => {
  const { navigate } = loadWorker();
  await navigate('/tools/merge-pdf/', after(0, 'old'));
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(await navigate('/tools/merge-pdf/', after(0, 'new')), 'new');
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(await navigate('/tools/merge-pdf/', after(200, 'late')), 'new');
});

test('a tools page never opened before falls back to the offline page', async () => {
  const { navigate } = loadWorker();
  assert.equal(await navigate('/tools/age-calculator/', () => Promise.reject(new TypeError('offline'))), 'offline');
});

test('the files of a first visit, sent by the page, are kept for offline use', async () => {
  const { keep, store, context } = loadWorker();
  context.fetch = async url => page(url);
  await keep([
    'https://site.example/tools/photo-resize/?w=200#top',
    'https://site.example/tools/modules/photo-resize.js?v=1',
    'https://site.example/paper.css?v=2',
    'https://site.example/_vercel/insights/script.js',
    'https://site.example/api/jobs',
    'https://elsewhere.example/tools/x.js',
  ]);
  assert.deepEqual([...store.keys()].filter(key => key !== '/offline.html').sort(), [
    'https://site.example/paper.css?v=2',
    'https://site.example/tools/modules/photo-resize.js?v=1',
    'https://site.example/tools/photo-resize/',
  ]);
});
