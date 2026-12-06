/*
 * File tools in a real browser: production build, the production headers from vercel.json (so the
 * Content-Security-Policy is the real one), and a "canary" file with a unique marker. The test fails if
 * any request leaves the site while a tool works on the file, if the browser reports a CSP violation,
 * or if a tool opened once stops working without a network.
 *
 *   npm run test:e2e                         (Chrome; or E2E_CHANNEL=msedge)
 *   E2E_EXECUTABLE=/path/to/chromium npm run test:e2e   (any Chromium-based browser)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { chromium } = require('playwright-core');

const root = path.join(__dirname, '..');
const publicDir = path.join(root, 'public');
const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
// vercel.json sources: literal text, (…) regex groups such as (.*), and :name / :name* parameters.
const toRegex = source => new RegExp(`^${source.replace(/\./g, '\\.').replace(/\\\.\*/g, '.*').replace(/:(\w+)\*/g, '.*').replace(/:(\w+)/g, '[^/]+')}$`);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const CANARY = 'SECRET-CANARY-7731';
let server, browser, base;
const state = { up: true };

function serve(req, res) {
  if (!state.up) return req.socket.destroy();
  const url = new URL(req.url, 'http://x');
  let pathname = url.pathname;
  const headers = {};
  for (const rule of config.headers) {
    if (!toRegex(rule.source).test(pathname)) continue;
    if (rule.has && !rule.has.every(condition => url.searchParams.has(condition.key))) continue;
    for (const { key, value } of rule.headers) headers[key] = value;
  }
  for (const rule of config.rewrites) if (toRegex(rule.source).test(pathname)) { pathname = rule.destination; break; }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = path.join(publicDir, pathname);
  if (!file.startsWith(publicDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { ...headers, 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

test.before(async () => {
  // A production build, as Vercel makes it (analytics then loads from this site, not Vercel's development host).
  // The API address points nowhere, so the build's optional API calls fail fast and are skipped.
  const built = spawnSync(process.execPath, ['build.js'], { cwd: root, encoding: 'utf8', env: { ...process.env, VERCEL: '1', PUBLIC_API_BASE_URL: 'http://127.0.0.1:9/api' } });
  assert.equal(built.status, 0, built.stderr);
  server = http.createServer(serve);
  await new Promise(resolve => server.listen(0, 'localhost', resolve));
  base = `http://localhost:${server.address().port}`;
  browser = await chromium.launch(process.env.E2E_EXECUTABLE ? { executablePath: process.env.E2E_EXECUTABLE, headless: true } : { channel: process.env.E2E_CHANNEL || 'chrome', headless: true });
});
test.after(async () => {
  await browser?.close();
  server?.closeAllConnections?.();
  server?.close();
});
test.beforeEach(() => { state.up = true; });

// Every request the page makes, and every CSP violation the browser reports.
async function watchedPage() {
  const context = await browser.newContext({ serviceWorkers: 'allow', acceptDownloads: true });
  const page = await context.newPage();
  page.requests = [];
  page.violations = [];
  context.on('request', request => page.requests.push(request.url()));
  page.on('console', message => { if (/Content Security Policy/i.test(message.text())) page.violations.push(message.text()); });
  return { context, page };
}
const offSite = page => page.requests.filter(url => !url.startsWith(base) && !url.startsWith('blob:') && !url.startsWith('data:'));
async function upload(page, selector, files) {
  await page.setInputFiles(selector, files.map(({ name, mimeType, buffer }) => ({ name, mimeType, buffer })));
}
// A one-page PDF whose text is the canary marker.
function canaryPdf() {
  const stream = `BT /F1 18 Tf 20 100 Td (${CANARY}) Tj ET`;
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${stream.length}>>stream\n${stream}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => { const at = body.length; body += `${index + 1} 0 obj${object}endobj\n`; return at; });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(at => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return { name: 'canary.pdf', mimeType: 'application/pdf', buffer: Buffer.from(body, 'latin1') };
}
// A picture with the canary marker drawn on it, made in the page.
async function canaryPng(page, width = 900, height = 1000) {
  const base64 = await page.evaluate(async ({ width, height, text }) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const context = canvas.getContext('2d');
    for (let i = 0; i < 2000; i++) { context.fillStyle = `hsl(${i % 360},55%,55%)`; context.fillRect((i * 97) % width, (i * 53) % height, 28, 28); }
    context.fillStyle = '#000'; context.font = '48px sans-serif'; context.fillText(text, 30, 80);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    return btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
  }, { width, height, text: CANARY });
  return { name: 'canary.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
}

test('the strict CSP is served on tools pages', async () => {
  const { context, page } = await watchedPage();
  const response = await page.goto(`${base}/tools/`);
  assert.match(response.headers()['content-security-policy'] || '', /connect-src 'self'/);
  assert.equal(await page.locator('.tool-group[data-category] .tool-card').count() >= 5, true);
  assert.deepEqual(page.violations, []);
  assert.deepEqual(offSite(page), []);
  await context.close();
});

test('photo and signature: job settings from the address, a fitting result, nothing leaves the site', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/photo-resize/?w=200&h=230&min=20&max=50`);
  await upload(page, '#resizeFile', [await canaryPng(page)]);
  await page.waitForFunction(() => !document.querySelector('#resizeOutput').hidden);
  const kb = Number(await page.textContent('#resizeKb'));
  assert.ok(kb >= 20 && kb <= 50, `photo should be 20–50 KB, got ${kb}`);
  const download = page.waitForEvent('download');
  await page.click('#resizeDownload');
  assert.equal((await download).suggestedFilename(), 'setbget-photo-200x230.jpg');
  assert.deepEqual(page.violations, []);
  assert.deepEqual(offSite(page), []);
  await context.close();
});

test('compress PDF: ?max fills the limit, the canary PDF is processed with no request off the site', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/compress-pdf/?max=100`);
  assert.equal(await page.inputValue('#compressTarget'), '100');
  await upload(page, '#compressFile', [canaryPdf()]);
  await page.click('#compressRun');
  await page.waitForFunction(() => document.querySelector('#compressStatus').textContent.length > 0);
  assert.deepEqual(page.violations, []);
  assert.deepEqual(offSite(page), []);
  await context.close();
});

test('merge PDF and convert image work under the CSP', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/merge-pdf/`);
  await upload(page, '#pdfFiles', [canaryPdf(), await canaryPng(page, 400, 300)]);
  await page.click('#pdfMake');
  await page.waitForFunction(() => /2/.test(document.querySelector('#pdfStatus').textContent) && !document.querySelector('#pdfDownload').hidden);
  await page.goto(`${base}/tools/convert-image/`);
  await upload(page, '#convertFile', [await canaryPng(page, 300, 200)]);
  await page.click('[data-format="image/webp"]');
  await page.waitForFunction(() => document.querySelector('#convertDownload').download.endsWith('.webp'));
  assert.deepEqual(page.violations, []);
  assert.deepEqual(offSite(page), []);
  await context.close();
});

test('My documents: a saved result appears on the hub and can be reused in another tool', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/photo-resize/`);
  await upload(page, '#resizeFile', [await canaryPng(page)]);
  await page.waitForFunction(() => !document.querySelector('#resizeOutput').hidden);
  await page.click('.doc-save');
  await page.waitForFunction(() => document.querySelector('.doc-save').dataset.t === 'savedToDocs');
  await page.goto(`${base}/tools/`);
  await page.waitForSelector('#docList .doc-item');
  assert.match(await page.textContent('#docList'), /setbget-photo-200x230\.jpg/);
  await page.goto(`${base}/tools/merge-pdf/`);
  await page.click('.doc-from');
  await page.check('dialog.doc-picker input[type="checkbox"]');
  await page.click('dialog.doc-picker .tool-action');
  assert.match(await page.textContent('#pdfList'), /setbget-photo-200x230\.jpg/);
  assert.deepEqual(offSite(page), []);
  await context.close();
});

test('old /tools/#tab links open the tool page', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/#compress`);
  await page.waitForURL(`${base}/tools/compress-pdf/`);
  await context.close();
});

test('a tool opened once works with the site unreachable', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/photo-resize/`);
  await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then(r => r && r.active));
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.waitForTimeout(500);
  state.up = false;
  await context.setOffline(true);
  await page.reload();
  await upload(page, '#resizeFile', [await canaryPng(page)]);
  await page.waitForFunction(() => !document.querySelector('#resizeOutput').hidden);
  assert.match(await page.textContent('#resizeVerdict'), /KB/);
  await context.close();
});
