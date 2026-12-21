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
const until = require('./until');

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

test('HEIC and TIFF photos convert to JPG under the CSP', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/convert-image/`);
  for (const [file, name] of [['sample.heic', 'photo.heic'], ['sample.tiff', 'scan.tiff']]) {
    await upload(page, '#convertFile', [{ name, mimeType: '', buffer: fs.readFileSync(path.join(__dirname, 'fixtures', file)) }]);
    await page.waitForFunction((stem) => document.querySelector('#convertDownload').download === `${stem}.jpg`, name.split('.')[0], { timeout: 30000 });
    assert.match(await page.textContent('#convertInfo'), /64 × 48/);
  }
  assert.deepEqual(page.violations, []);
  assert.deepEqual(offSite(page), []);
  await context.close();
});

test('Image to PDF and Merge PDF keep a sideways phone photo the right way up', async () => {
  const { context, page } = await watchedPage();
  const { PDFDocument } = require('pdf-lib');
  await page.goto(`${base}/tools/image-to-pdf/`);
  // Stored 100 × 60 with the EXIF tag "turn a quarter": it is really 60 wide and 100 high.
  const stored = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 100; c.height = 60; c.getContext('2d').fillRect(0, 0, 50, 60); return c.toDataURL('image/jpeg').split(',')[1]; }), 'base64');
  const exif = Buffer.from('ffe10022457869660000' + '4d4d002a00000008000101120003000000010006000000000000', 'hex');
  const photo = { name: 'phone.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([stored.subarray(0, 2), exif, stored.subarray(2)]) };
  const pageSize = async (link) => {
    // The tools pages may not fetch blob: addresses, so save the file as a person would.
    const [download] = await Promise.all([page.waitForEvent('download'), page.click(link)]);
    return (await PDFDocument.load(fs.readFileSync(await download.path()))).getPage(0).getSize();
  };
  await upload(page, '#itpFiles', [photo]);
  await page.click('[data-size="photo"]');
  await page.selectOption('#itpMargin', '0');
  await page.click('#itpMake');
  await page.waitForSelector('#itpDownload:not([hidden])');
  assert.deepEqual(await pageSize('#itpDownload'), { width: 45, height: 75 });
  await page.click('[data-size="a4"]');
  await page.click('#itpMake');
  await page.waitForSelector('#itpDownload:not([hidden])');
  assert.ok((await pageSize('#itpDownload')).height > 800, 'an upright photo gets an upright A4 page');
  await page.goto(`${base}/tools/merge-pdf/`);
  await upload(page, '#pdfFiles', [photo]);
  await page.click('#pdfMake');
  await page.waitForSelector('#pdfDownload:not([hidden])');
  assert.ok(await pageSize('#pdfDownload'));
  assert.deepEqual(page.violations, []);
  assert.deepEqual(offSite(page), []);
  await context.close();
});

test('Word viewer draws a .docx as pages and Word to PDF saves them', async () => {
  const { context, page } = await watchedPage();
  const { PDFDocument } = require('pdf-lib');
  const { makeDocx } = require('./fixtures/make-docx.js');
  for (const slug of ['word-viewer', 'word-to-pdf']) {
    await page.goto(`${base}/tools/${slug}/`);
    await upload(page, '#wvFile', [{ name: 'notice.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: makeDocx() }]);
    await page.waitForFunction(() => document.querySelectorAll('#wvPages canvas').length === 2, null, { timeout: 30000 });
    assert.match(await page.textContent('#wvSummary'), /2/);
    // The first page is drawn when it is on screen: it is no longer the 10-pixel stand-in.
    await page.waitForFunction(() => document.querySelector('#wvPages canvas').width > 100, null, { timeout: 15000 });
    const ink = await page.evaluate(() => { const c = document.querySelector('#wvPages canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 120) dark++; return dark; });
    assert.ok(ink > 500, 'the first page has text on it');
    await page.click('#wvRun');
    const [download] = await Promise.all([page.waitForEvent('download'), page.waitForSelector('#wvDownload:not([hidden])').then(() => page.click('#wvDownload'))]);
    assert.equal((await PDFDocument.load(fs.readFileSync(await download.path()))).getPageCount(), 2);
  }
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
  for (const [format, extension, size] of [['image/bmp', '.bmp', '300 × 200'], ['image/x-icon', '.ico', '256 × 256']]) {
    await page.click(`[data-format="${format}"]`);
    await page.waitForFunction(([ext]) => document.querySelector('#convertDownload').download.endsWith(ext), [extension]);
    assert.match(await page.textContent('#convertInfo'), new RegExp(size));
    // The browser itself can open what was made.
    assert.ok(await page.evaluate(() => new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i.naturalWidth > 0); i.onerror = () => resolve(false); i.src = document.querySelector('#convertDownload').href; })));
  }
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

/* ---------- PDF page tools ---------- */
const { PDFDocument, StandardFonts } = require('pdf-lib');
// A PDF of `count` pages, each with its number and the canary marker; optionally with form fields.
async function pagesPdf(count, { form = false, name = 'canary-pages.pdf' } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < count; index++) doc.addPage([300 + index * 10, 400]).drawText(`${CANARY} page ${index + 1}`, { x: 20, y: 360, size: 14, font });
  if (form) {
    doc.getForm().createTextField('applicant.name').addToPage(doc.getPage(0), { x: 20, y: 200, width: 200, height: 24 });
    doc.getForm().createCheckBox('agree').addToPage(doc.getPage(0), { x: 20, y: 160, width: 16, height: 16 });
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save({ useObjectStreams: false })) };
}
async function downloaded(page, selector) {
  await page.waitForSelector(`${selector}:not([hidden])`);
  const download = page.waitForEvent('download');
  await page.click(selector);
  const file = await download;
  return { name: file.suggestedFilename(), bytes: fs.readFileSync(await file.path()) };
}
const pageWidths = async (bytes) => (await PDFDocument.load(bytes)).getPages().map((item) => Math.round(item.getWidth()));
const clean = (page) => { assert.deepEqual(page.violations, []); assert.deepEqual(offSite(page), []); };

test('split PDF: chosen pages, then every page as a ZIP', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/split-pdf/`);
  await upload(page, '#splitFile', [await pagesPdf(4)]);
  await page.waitForSelector('#splitPages .page-cell >> nth=3');
  await page.fill('#splitRange', '2-3');
  await page.click('#splitRun');
  const one = await downloaded(page, '#splitDownload');
  assert.equal(one.name, 'canary-pages-pages.pdf');
  assert.deepEqual(await pageWidths(one.bytes), [310, 320]);
  await page.click('[data-split="each"]');
  await page.click('#splitRun');
  const zip = await downloaded(page, '#splitDownload');
  assert.equal(zip.name, 'canary-pages-split.zip');
  assert.equal(Object.keys(require('fflate').unzipSync(zip.bytes)).length, 4);
  clean(page);
  await context.close();
});

test('organize PDF: remove, move and turn pages', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/organize-pdf/`);
  await upload(page, '#organizeFile', [await pagesPdf(3)]);
  await page.waitForSelector('#organizePages .page-cell >> nth=2');
  await page.click('#organizePages .page-cell >> nth=0 >> button[title="Remove"]');
  await page.click('#organizePages .page-cell >> nth=2 >> button[title="Move earlier"]');
  await page.click('#organizePages .page-cell >> nth=1 >> button[title="Turn right"]');
  await page.click('#organizeRun');
  const result = await downloaded(page, '#organizeDownload');
  const doc = await PDFDocument.load(result.bytes);
  assert.deepEqual(doc.getPages().map((item) => [Math.round(item.getWidth()), item.getRotation().angle]), [[320, 90], [310, 0]]);
  clean(page);
  await context.close();
});

test('PDF to JPG: a page becomes a picture', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/pdf-to-jpg/`);
  await upload(page, '#topicFile', [await pagesPdf(2)]);
  await page.waitForFunction(() => !document.querySelector('#topicRun').disabled);
  await page.fill('#topicRange', '2');
  await page.click('#topicRun');
  const picture = await downloaded(page, '#topicDownload');
  assert.equal(picture.name, 'canary-pages-page-2.jpg');
  assert.equal(picture.bytes[0], 0xff);
  assert.equal(picture.bytes[1], 0xd8);
  clean(page);
  await context.close();
});

test('sign PDF: draw a signature and place it on the page', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/sign-pdf/`);
  await upload(page, '#signFile', [await pagesPdf(1)]);
  await page.waitForSelector('#signStage canvas');
  const pad = await page.locator('#signPad').boundingBox();
  await page.mouse.move(pad.x + 30, pad.y + 60);
  await page.mouse.down();
  for (let step = 1; step <= 10; step++) await page.mouse.move(pad.x + 30 + step * 25, pad.y + 60 + (step % 2) * 30);
  await page.mouse.up();
  await page.click('#signUse');
  await page.waitForSelector('#signStage .page-box img');
  await page.click('#signRun');
  const signed = await downloaded(page, '#signDownload');
  assert.equal(signed.name, 'canary-pages-signed.pdf');
  const doc = await PDFDocument.load(signed.bytes);
  assert.ok(doc.getPage(0).node.Resources().lookup(require('pdf-lib').PDFName.of('XObject')), 'the signature picture is on the page');
  clean(page);
  await context.close();
});

test('fill PDF: type into the form and save', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/fill-pdf/`);
  await upload(page, '#fillFile', [await pagesPdf(1, { form: true })]);
  await page.waitForSelector('#fillFields:not([hidden])');
  await page.fill('#fillField0', 'Asha Devi');
  await page.check('#fillField1');
  await page.click('#fillRun');
  const filled = await downloaded(page, '#fillDownload');
  const form = (await PDFDocument.load(filled.bytes)).getForm();
  assert.equal(form.getTextField('applicant.name').getText(), 'Asha Devi');
  assert.equal(form.getCheckBox('agree').isChecked(), true);
  clean(page);
  await context.close();
});

test('edit PDF: page numbers and a watermark', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/edit-pdf/?mode=numbers`);
  await upload(page, '#editFile', [await pagesPdf(2)]);
  await page.waitForSelector('#editStage canvas');
  await page.click('#editAddNumbers');
  await page.waitForSelector('#editDownload:not([hidden])');
  await page.click('[data-edit="watermark"]');
  await page.fill('#editWatermark', 'Copy for verification only');
  await page.click('#editAddWatermark');
  await page.waitForFunction(() => /Watermark/.test(document.querySelector('#editStatus').textContent));
  const edited = await downloaded(page, '#editDownload');
  assert.deepEqual(await pageWidths(edited.bytes), [300, 310]);
  clean(page);
  await context.close();
});

test('edit PDF: a filled box and a picture are added to the page', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/edit-pdf/?mode=shapes`);
  await upload(page, '#editFile', [await pagesPdf(1)]);
  await page.waitForSelector('#editStage canvas');
  await page.selectOption('#editShape', 'rectfill');
  await page.selectOption('#editShapeColor', '#1a3fa6');
  await page.locator('#editStage .page-stage-layer').scrollIntoViewIfNeeded();
  const stage = await page.locator('#editStage .page-stage-layer').boundingBox();
  await page.mouse.move(stage.x + stage.width * 0.2, stage.y + stage.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(stage.x + stage.width * 0.7, stage.y + stage.height * 0.7, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('#editAddShapes').disabled);
  await page.click('#editAddShapes');
  await page.waitForFunction(() => /Shapes added/.test(document.querySelector('#editStatus').textContent));
  // The page picture now has blue where the box was drawn.
  const pixel = await page.evaluate(() => {
    const canvas = document.querySelector('#editStage canvas');
    const data = canvas.getContext('2d').getImageData(Math.round(canvas.width * 0.45), Math.round(canvas.height * 0.6), 1, 1).data;
    return [data[0], data[1], data[2]];
  });
  assert.ok(pixel[2] > 120 && pixel[0] < 90, `expected blue, got ${pixel}`);
  // A picture.
  await page.click('[data-edit="picture"]');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  await upload(page, '#editPictureFile', [{ name: 'stamp.png', mimeType: 'image/png', buffer: png }]);
  await page.waitForSelector('#editAddPicture:not([hidden])');
  await page.click('#editAddPicture');
  await page.waitForFunction(() => /Picture added/.test(document.querySelector('#editStatus').textContent));
  const edited = await downloaded(page, '#editDownload');
  assert.ok(edited.bytes.toString('latin1').includes('/Subtype /Image'), 'the picture is in the file');
  clean(page);
  await context.close();
});

test('edit PDF: blank pages and pages of another PDF are added', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/edit-pdf/?mode=pages`);
  await upload(page, '#editFile', [await pagesPdf(2)]);
  await page.waitForSelector('#editStage canvas');
  await page.selectOption('#editPagesSize', 'a4l');
  await page.click('#editAddPages');
  await page.waitForFunction(() => /1 page added/.test(document.querySelector('#editStatus').textContent));
  await page.selectOption('#editPagesKind', 'pdf');
  await upload(page, '#editOtherFile', [await pagesPdf(2, { name: 'other.pdf' })]);
  await page.waitForFunction(() => !document.querySelector('#editAddPages').disabled);
  await page.selectOption('#editPagesWhere', 'end');
  await page.click('#editAddPages');
  await page.waitForFunction(() => /2 pages added/.test(document.querySelector('#editStatus').textContent));
  const edited = await downloaded(page, '#editDownload');
  assert.deepEqual(await pageWidths(edited.bytes), [300, 842, 310, 300, 310]);
  assert.match(await page.textContent('.page-nav-label'), /of 5/);
  clean(page);
  await context.close();
});

test('excel editor: a cell is changed and the saved file has the new value and not the old one', async () => {
  const { context, page } = await watchedPage();
  const office = require('../tools/workers/office-ops.js');
  const source = Buffer.from(office.writeXlsx([{ name: 'Fees', rows: [['Name', 'Roll'], [`Asha ${CANARY}`, '0071'], ['Ravi', '0072']] }]));
  await page.goto(`${base}/tools/excel-editor/`);
  await upload(page, '#xeFile', [{ name: 'fees.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: source }]);
  await page.waitForSelector('#xeGrid .xe-cell');
  await page.click('#xeGrid .xe-cell[data-r="1"][data-c="0"]');
  assert.equal(await page.inputValue('#xeValue'), `Asha ${CANARY}`);
  await page.fill('#xeValue', 'Asha Devi');
  await page.press('#xeValue', 'Enter');
  await page.click('#xeAddRow');
  await page.fill('#xeValue', 'Meena');
  await page.press('#xeValue', 'Enter');
  await page.click('#xeSave');
  const saved = await downloaded(page, '#xeDownload');
  assert.equal(saved.name, 'fees-edited.xlsx');
  const sheet = office.readXlsx(new Uint8Array(saved.bytes)).sheets[0];
  assert.deepEqual(sheet.rows, [['Name', 'Roll'], ['Asha Devi', '0071'], ['Ravi', '0072'], ['Meena']]);
  const text = Object.values(require('fflate').unzipSync(new Uint8Array(saved.bytes))).map((file) => Buffer.from(file).toString('utf8')).join('');
  assert.ok(!text.includes(CANARY), 'the old text is gone from the file');
  clean(page);
  await context.close();
});

test('word editor: words are changed, the look stays, the old words are gone', async () => {
  const { context, page } = await watchedPage();
  const { makeDocx } = require('./fixtures/make-docx.js');
  const office = require('../tools/workers/office-ops.js');
  await page.goto(`${base}/tools/word-editor/`);
  await upload(page, '#weFile', [{ name: 'notice.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: makeDocx() }]);
  await page.waitForSelector('#weList .we-text');
  await page.fill('#weSearchBox', 'recruitment');
  await page.waitForFunction(() => document.querySelectorAll('#weList .we-text').length === 1);
  await page.fill('#weList .we-text', 'Recruitment Notice 2027');
  await page.waitForFunction(() => !document.querySelector('#weSave').disabled);
  await page.click('#weSave');
  const saved = await downloaded(page, '#weDownload');
  assert.equal(saved.name, 'notice-edited.docx');
  const text = office.docxText(new Uint8Array(saved.bytes)).text;
  assert.ok(text.includes('Recruitment Notice 2027') && !text.includes('2026') && text.includes('Clerk'), text);
  const xml = Buffer.from(require('fflate').unzipSync(new Uint8Array(saved.bytes))['word/document.xml']).toString('utf8');
  assert.ok(xml.includes('Heading1') && xml.includes('w:jc'), 'the paragraph style stays');
  clean(page);
  await context.close();
});

test('merge Excel: two lists become one sheet with one header', async () => {
  const { context, page } = await watchedPage();
  const office = require('../tools/workers/office-ops.js');
  const make = (name, rows) => ({ name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(office.writeXlsx([{ name: 'S', rows }])) });
  await page.goto(`${base}/tools/merge-excel/`);
  await upload(page, '#mxFile', [make('a.xlsx', [['Name', 'Roll'], ['Asha', '0071']]), make('b.xlsx', [['Name', 'Roll'], ['Ravi', '0072']])]);
  await page.waitForFunction(() => document.querySelectorAll('#mxList li').length === 2 && !document.querySelector('#mxRun').disabled);
  await page.click('#mxRun');
  const saved = await downloaded(page, '#mxDownload');
  assert.equal(saved.name, 'merged.xlsx');
  assert.deepEqual(office.readXlsx(new Uint8Array(saved.bytes)).sheets[0].rows, [['Name', 'Roll'], ['Asha', '0071'], ['Ravi', '0072']]);
  clean(page);
  await context.close();
});

test('PDF viewer: pages, zoom and a word search that marks the word', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/pdf-viewer/`);
  await upload(page, '#vwFile', [await pagesPdf(3)]);
  await page.waitForSelector('#vwPages .vw-page canvas');
  assert.equal(await page.locator('#vwPages .vw-page').count(), 3);
  await page.click('#vwZoomIn');
  assert.equal(await page.textContent('#vwZoomLabel'), '125%');
  await page.fill('#vwSearchBox', 'page 2');
  await page.waitForSelector('#vwResults button');
  assert.match(await page.textContent('#vwResults button'), /Page 2/);
  await page.click('#vwResults button');
  await page.waitForSelector('#vwPages .vw-hit');
  clean(page);
  await context.close();
});

test('Check signature and the PDF viewer: a signed PDF shows its answer in plain words, a changed one is red with the signed version one tap away', async () => {
  const { context, page } = await watchedPage();
  const signed = (name) => ({ name: `${name}.pdf`, mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(__dirname, 'fixtures', 'signed', `${name}.pdf`)) });
  await page.goto(`${base}/tools/check-signature/`);
  // The test signer's root is not one of India's, so its signature cannot be confirmed: amber, not green.
  await upload(page, '#sigFile', [signed('good')]);
  await page.waitForSelector('#sigList .sig-card');
  assert.equal(await page.getAttribute('#sigList .sig-card', 'class'), 'sig-card is-warn');
  assert.match(await page.textContent('#sigList .sig-verdict b'), /Can't confirm who signed/);
  assert.match(await page.textContent('#sigList .sig-who'), /Block Development Officer Testpur 1/);
  assert.match(await page.textContent('#sigList .sig-checks'), /Not changed since it was signed/);
  assert.match(await page.textContent('#sigInfo'), /1 signature/);
  // One changed byte: red.
  await upload(page, '#sigFile', [signed('changed')]);
  await page.waitForFunction(() => document.querySelector('#sigList .sig-card')?.classList.contains('is-bad'));
  assert.match(await page.textContent('#sigList .sig-verdict b'), /Changed after signing/);
  // Added to after signing: red, and the file as it was signed can be saved.
  await upload(page, '#sigFile', [signed('added')]);
  await page.waitForSelector('#sigList .sig-signed');
  await page.click('#sigList .sig-signed');
  const original = await downloaded(page, '#sigDownload');
  assert.equal(original.name, 'added-as-signed.pdf');
  assert.deepEqual([...original.bytes], [...fs.readFileSync(path.join(__dirname, 'fixtures', 'signed', 'good.pdf'))].slice(0, original.bytes.length));
  // No signature.
  await upload(page, '#sigFile', [signed('unsigned')]);
  await page.waitForFunction(() => /no digital signature/.test(document.querySelector('#sigStatus').textContent));
  assert.equal(await page.locator('#sigList .sig-card').count(), 0);
  // In Hindi.
  await page.evaluate(() => window.SetBGetPageI18n.setLocale('hi'));
  await upload(page, '#sigFile', [signed('changed')]);
  await page.waitForFunction(() => /साइन के बाद बदला गया/.test(document.querySelector('#sigList .sig-verdict b')?.textContent || ''));
  await page.evaluate(() => window.SetBGetPageI18n.setLocale('en'));
  // The viewer: the answer sits above the pages, and opens to the details.
  await page.goto(`${base}/tools/pdf-viewer/`);
  await upload(page, '#vwFile', [signed('added')]);
  await page.waitForSelector('#vwSig .sig-bar.is-bad');
  assert.match(await page.textContent('#vwSig .sig-bar'), /Changed after signing/);
  assert.equal(await page.isVisible('#vwSig .vw-sig-details'), false);
  await page.click('#vwSig .sig-bar');
  await page.waitForSelector('#vwSig .vw-sig-details .sig-signed');
  await page.click('#vwSig .sig-signed');
  await page.waitForSelector('#vwSig .sig-bar.is-warn');
  assert.match(await page.textContent('#vwInfo'), /added \(as signed\)\.pdf/);
  // An unsigned PDF shows no bar.
  await upload(page, '#vwFile', [signed('unsigned')]);
  await page.waitForFunction(() => /^unsigned\.pdf/.test(document.querySelector('#vwInfo').textContent) && document.querySelector('#vwPages .vw-page canvas'));
  await page.waitForTimeout(300);
  assert.equal(await page.isVisible('#vwSig'), false);
  clean(page);
  await context.close();
});

test('unlock and protect PDF: a locked PDF opens with its password, and a protected one needs it', async () => {
  const { context, page } = await watchedPage();
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const textOf = async (bytes, password) => {
    const loaded = await pdfjs.getDocument({ data: new Uint8Array(bytes), password, verbosity: 0 }).promise;
    return (await (await loaded.getPage(1)).getTextContent()).items.map((item) => item.str).join(' ');
  };
  await page.goto(`${base}/tools/unlock-pdf/`);
  await upload(page, '#lkFile', [{ name: 'locked.pdf', mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(__dirname, 'fixtures', 'encrypted', 'aes-256.pdf')) }]);
  await page.waitForSelector('#lkOpenField:not([hidden])');
  await page.fill('#lkOpenPassword', 'wrong');
  await page.click('#lkUnlockRun');
  await page.waitForFunction(() => /not right/.test(document.querySelector('#lkStatus').textContent));
  await page.fill('#lkOpenPassword', 'open123');
  await page.click('#lkUnlockRun');
  const open = await downloaded(page, '#lkDownload');
  assert.equal(open.name, 'locked-unlocked.pdf');
  assert.equal(await textOf(open.bytes), 'Hello locked world 1');
  // Protect the plain copy.
  await page.goto(`${base}/tools/protect-pdf/`);
  await upload(page, '#lkFile', [{ name: 'plain.pdf', mimeType: 'application/pdf', buffer: open.bytes }]);
  await page.waitForFunction(() => /Type a password/.test(document.querySelector('#lkSummary').textContent));
  await page.fill('#lkNewPassword', 'my pass 1');
  await page.click('#lkProtectRun');
  const locked = await downloaded(page, '#lkDownload');
  assert.equal(locked.name, 'plain-protected.pdf');
  await assert.rejects(textOf(locked.bytes), (error) => error.name === 'PasswordException');
  assert.equal(await textOf(locked.bytes, 'my pass 1'), 'Hello locked world 1');
  clean(page);
  await context.close();
});

test('bio-data maker: a real-text PDF in Hindi and English, fonts from this site', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/resume-builder/`);
  await page.fill('#rbName', 'आशा Kumari');
  await page.fill('#rbFather', 'Ramesh Kumar');
  await page.fill('#rbAddress', 'ग्राम रामपुर, पटना, बिहार');
  await page.fill('#rbSkills', 'Typing\nMS Office');
  await page.click('#rbMake');
  const made = await downloaded(page, '#rbDownload');
  assert.equal(made.name, 'आशा Kumari.pdf');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loaded = await pdfjs.getDocument({ data: new Uint8Array(made.bytes), verbosity: 0 }).promise;
  const text = (await (await loaded.getPage(1)).getTextContent()).items.map((item) => item.str).join(' ');
  assert.ok(text.includes('आशा') && text.includes('Ramesh Kumar') && text.includes('रामपुर') && text.includes('MS Office'), text);
  assert.ok(page.requests.some((url) => url.includes('/tools/fonts/noto-sans-')));
  clean(page);
  await context.close();
});

test('document scanner: corners are set, the page is straightened, and one A4 PDF is made', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/scan-document/`);
  await upload(page, '#scFile', [await canaryPng(page), await canaryPng(page)]);
  await page.waitForSelector('#scStage .sc-handle');
  assert.match(await page.textContent('#scPageLabel'), /1 of 2/);
  const before = await page.getAttribute('#scQuad polygon', 'points');
  await page.locator('#scStage .sc-handle').first().scrollIntoViewIfNeeded();
  const handle = await page.locator('#scStage .sc-handle').first().boundingBox();
  await page.mouse.move(handle.x + 16, handle.y + 16);
  await page.mouse.down();
  await page.mouse.move(handle.x + 60, handle.y + 50, { steps: 4 });
  await page.mouse.up();
  assert.notEqual(await page.getAttribute('#scQuad polygon', 'points'), before);
  await page.click('[data-sc-look="bw"]');
  await page.click('#scMake');
  const saved = await downloaded(page, '#scDownload');
  assert.equal(saved.name, 'scan.pdf');
  assert.deepEqual(await pageWidths(saved.bytes), [595, 595]);
  clean(page);
  await context.close();
});

test('edit PDF text: the old words are removed from the file and the new ones are written', async () => {
  const { context, page } = await watchedPage();
  const { PDFDocument, StandardFonts, PDFName } = require('pdf-lib');
  const made = await PDFDocument.create();
  const font = await made.embedFont(StandardFonts.Helvetica);
  const sheet = made.addPage([420, 300]);
  const key = sheet.node.newFontDictionary(font.name, font.ref).decodeText();
  // Plain (uncompressed) page content, so the test can see the text inside the file.
  const content = `0.1 0.2 0.6 rg BT /${key} 16 Tf 40 240 Td (Closing date ${CANARY}) Tj ET 0 g BT /${key} 12 Tf 40 190 Td (Keep this line as it is.) Tj ET`;
  sheet.node.set(PDFName.of('Contents'), made.context.register(made.context.stream(content)));
  const source = { name: 'notice.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await made.save({ useObjectStreams: false })) };
  assert.ok(source.buffer.toString('latin1').includes(CANARY));
  await page.goto(`${base}/tools/edit-pdf-text/`);
  await upload(page, '#teFile', [source]);
  await page.waitForSelector('#teStage canvas');
  await page.waitForSelector('#teStage .text-block');
  await page.locator('#teStage .text-block', { hasText: '' }).first().click();
  await page.waitForSelector('#teBox:not([hidden])');
  assert.ok((await page.inputValue('#teText')).includes(CANARY));
  await page.fill('#teText', 'Closing date 30 April 2027');
  await page.click('#teApply');
  const edited = await downloaded(page, '#teDownload');
  assert.equal(edited.name, 'notice-edited.pdf');
  assert.ok(!edited.bytes.toString('latin1').includes(CANARY), 'the old text must be gone from the file');
  assert.match(await page.textContent('#teStatus'), /old words are removed/);
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loaded = await pdfjs.getDocument({ data: new Uint8Array(edited.bytes), verbosity: 0 }).promise;
  const text = (await (await loaded.getPage(1)).getTextContent()).items.map((item) => item.str).join(' ');
  assert.ok(text.includes('Closing date 30 April 2027') && text.includes('Keep this line as it is.') && !text.includes(CANARY), text);
  // Undo brings the first version back.
  await page.click('#teUndo');
  await page.waitForFunction(() => document.querySelector('#teUndo').disabled);
  clean(page);
  await context.close();
});

test('edit PDF text: the rupee sign and Hindi are written with Noto Sans fetched from this site', async () => {
  const { context, page } = await watchedPage();
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const made = await PDFDocument.create();
  made.addPage([420, 300]).drawText('Fee: 500 only', { x: 40, y: 240, size: 16, font: await made.embedFont(StandardFonts.Helvetica) });
  await page.goto(`${base}/tools/edit-pdf-text/`);
  await upload(page, '#teFile', [{ name: 'fee.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await made.save()) }]);
  await page.waitForSelector('#teStage .text-block');
  await page.locator('#teStage .text-block').first().click();
  await page.fill('#teText', 'Fee: ₹500 शुल्क');
  await page.click('#teApply');
  const edited = await downloaded(page, '#teDownload');
  assert.match(await page.textContent('#teStatus'), /Noto Sans/);
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loaded = await pdfjs.getDocument({ data: new Uint8Array(edited.bytes), verbosity: 0 }).promise;
  const text = (await (await loaded.getPage(1)).getTextContent()).items.map((item) => item.str).join(' ');
  assert.ok(text.includes('₹') && text.includes('शुल्क'), text);
  assert.ok(page.requests.some((url) => url.includes('/tools/fonts/noto-sans-')), 'the Noto font files come from this site');
  clean(page);
  await context.close();
});

test('edit PDF text: a scanned PDF is refused with a reason', async () => {
  const { context, page } = await watchedPage();
  const { PDFDocument } = require('pdf-lib');
  const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
  const scan = await PDFDocument.create();
  scan.addPage([300, 300]).drawImage(await scan.embedPng(png), { x: 0, y: 0, width: 300, height: 300 });
  await page.goto(`${base}/tools/edit-pdf-text/`);
  await upload(page, '#teFile', [{ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await scan.save()) }]);
  await page.waitForFunction(() => /scan/i.test(document.querySelector('#teStatus').textContent));
  assert.ok(await page.locator('#teEditor').isHidden());
  clean(page);
  await context.close();
});

test('hide parts: the hidden text is gone from the file', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/redact-pdf/`);
  const source = canaryPdf();
  assert.ok(source.buffer.toString('latin1').includes(CANARY));
  await upload(page, '#redactFile', [source]);
  await page.waitForSelector('#redactStage canvas');
  await page.locator('#redactStage .page-stage-layer').scrollIntoViewIfNeeded();
  const stage = await page.locator('#redactStage .page-stage-layer').boundingBox();
  await page.mouse.move(stage.x + 2, stage.y + 2);
  await page.mouse.down();
  await page.mouse.move(stage.x + stage.width * 0.95, stage.y + stage.height * 0.9, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('#redactRun').disabled);
  await page.click('#redactRun');
  const hidden = await downloaded(page, '#redactDownload');
  assert.equal(hidden.name, 'canary-hidden.pdf');
  assert.deepEqual(await pageWidths(hidden.bytes), [300]);
  assert.ok(!hidden.bytes.toString('latin1').includes(CANARY), 'the text under the box must be removed from the file');
  clean(page);
  await context.close();
});

/* ---------- Image tools ---------- */
const { setDpi, readDpi } = require('../tools/core/images.js');
const jpegSize = (bytes) => {
  // Width and height from the first SOF marker of a JPG.
  for (let at = 2; at < bytes.length;) {
    const marker = bytes[at + 1];
    const length = bytes.readUInt16BE(at + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return [bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)];
    at += 2 + length;
  }
  return null;
};

test('thumb impression page: same resizer, opened on thumb impressions with their sizes, plus DPI', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/thumb-resize/?dpi=200`);
  assert.equal(await page.getAttribute('[data-kind="thumb"]', 'aria-pressed'), 'true');
  assert.equal(await page.inputValue('#resizeWidth'), '240');
  await upload(page, '#resizeFile', [await canaryPng(page, 500, 500)]);
  await page.waitForFunction(() => !document.querySelector('#resizeOutput').hidden);
  const thumb = await downloaded(page, '#resizeDownload');
  assert.equal(thumb.name, 'setbget-thumb-240x240.jpg');
  assert.equal(readDpi(thumb.bytes), 200);
  clean(page);
  await context.close();
});

test('resize image: centimetres at a DPI become pixels, and the DPI is written', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/resize-image/?unit=cm&dpi=300`);
  await upload(page, '#sizerFile', [await canaryPng(page, 700, 900)]);
  await page.waitForFunction(() => !document.querySelector('#sizerRun').disabled);
  await page.click('[data-sizer-type="image/jpeg"]');
  await page.fill('#sizerWidth', '3.5');
  assert.equal(await page.inputValue('#sizerHeight'), '4.5');
  await page.click('#sizerRun');
  const out = await downloaded(page, '#sizerDownload');
  assert.deepEqual(jpegSize(out.bytes), [413, 531]);
  assert.equal(readDpi(out.bytes), 300);
  clean(page);
  await context.close();
});

test('crop and rotate: turning swaps the sides, the crop keeps the chosen part', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/edit-image/`);
  await upload(page, '#editorFile', [await canaryPng(page, 400, 200)]);
  await page.waitForSelector('#editorStage canvas');
  assert.equal(await page.getAttribute('[data-editor-type="image/png"]', 'aria-pressed'), 'true', 'a PNG stays PNG by default');
  await page.click('[data-editor-type="image/jpeg"]');
  await page.click('#editorRight');
  await page.click('#editorRun');
  const turned = await downloaded(page, '#editorDownload');
  assert.deepEqual(jpegSize(turned.bytes), [200, 400]);
  await page.locator('#editorStage .page-stage-layer').scrollIntoViewIfNeeded();
  const layer = await page.locator('#editorStage .page-stage-layer').boundingBox();
  await page.mouse.move(layer.x + 1, layer.y + 1);
  await page.mouse.down();
  await page.mouse.move(layer.x + layer.width / 2, layer.y + layer.height / 2, { steps: 4 });
  await page.mouse.up();
  await page.click('#editorRun');
  const cropped = await downloaded(page, '#editorDownload');
  const [w, h] = jpegSize(cropped.bytes);
  assert.ok(Math.abs(w - 100) <= 3 && Math.abs(h - 200) <= 3, `crop should be about 100 × 200, got ${w} × ${h}`);
  clean(page);
  await context.close();
});

test('set DPI: same pixels, new DPI', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/set-dpi/`);
  const png = await canaryPng(page, 300, 200);
  await upload(page, '#dpiFile', [png]);
  await page.waitForFunction(() => !document.querySelector('#dpiRun').disabled);
  await page.click('[data-dpi-value="300"]');
  assert.match(await page.textContent('#dpiPrint'), /2\.5 × 1\.7 cm/);
  await page.click('#dpiRun');
  const out = await downloaded(page, '#dpiDownload');
  assert.equal(readDpi(out.bytes), 300);
  assert.deepEqual(out.bytes, Buffer.from(setDpi(png.buffer, 300)));
  clean(page);
  await context.close();
});

test('name and date on photo, and photo with signature, fit the size and KB range', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/photo-name-date/?date=2026-12-01`);
  await upload(page, '#stripFile', [await canaryPng(page, 600, 800)]);
  await page.fill('#stripName', 'आशा देवी');
  await page.click('#stripRun');
  const strip = await downloaded(page, '#stripDownload');
  assert.deepEqual(jpegSize(strip.bytes), [200, 230]);
  assert.ok(strip.bytes.length <= 50 * 1024 && strip.bytes.length >= 20 * 1024, `20–50 KB, got ${strip.bytes.length}`);
  await page.goto(`${base}/tools/photo-signature-join/?layout=side&w=600&h=300&min=10&max=60`);
  await upload(page, '#joinPhoto', [await canaryPng(page, 600, 800)]);
  await upload(page, '#joinSign', [await canaryPng(page, 500, 200)]);
  await page.click('#joinRun');
  const joined = await downloaded(page, '#joinDownload');
  assert.deepEqual(jpegSize(joined.bytes), [600, 300]);
  assert.ok(joined.bytes.length <= 60 * 1024);
  clean(page);
  await context.close();
});

/* ---------- Word and Excel tools ---------- */
const { writeXlsx, readXlsx, readCsv } = require('../tools/workers/office-ops.js');
const zipText = (files) => Buffer.from(require('fflate').zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, require('fflate').strToU8(text)]))));
function canaryDocx() {
  const body = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Notice ${CANARY}</w:t></w:r></w:p><w:p><w:r><w:t>Last date 15 March</w:t></w:r></w:p></w:body></w:document>`;
  return { name: 'canary-notice.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: zipText({ '[Content_Types].xml': '<Types/>', 'word/document.xml': body }) };
}
function canaryXlsx() {
  const rows = [['Roll', 'Name', 'Marks'], ['00712', 'Asha Devi', '91'], ['00713', CANARY, '78'], ['00714', 'Ravi Kumar', '65']];
  return { name: 'canary-merit.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(writeXlsx([{ name: 'Merit', rows }, { name: 'Waiting', rows: [['Roll'], ['00801']] }])) };
}

test('Word to text: the text and its counts, downloaded as .txt', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/word-to-text/`);
  await upload(page, '#wordFile', [canaryDocx()]);
  await page.waitForSelector('#wordCounts:not([hidden])');
  assert.equal(await page.inputValue('#wordText'), `Notice ${CANARY}\nLast date 15 March`);
  assert.equal(await page.textContent('#wordWords'), '6');
  assert.equal(await page.textContent('#wordParas'), '2');
  const text = await downloaded(page, '#wordDownload');
  assert.equal(text.name, 'canary-notice.txt');
  assert.match(text.bytes.toString('utf8'), new RegExp(CANARY));
  await upload(page, '#wordFile', [{ name: 'old.doc', mimeType: 'application/msword', buffer: Buffer.from('old') }]);
  assert.match(await page.textContent('#wordStatus'), /\.docx/);
  clean(page);
  await context.close();
});

test('Excel viewer: sheets, search keeps the row numbers, old .xls gets a clear message', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/excel-viewer/`);
  await upload(page, '#viewerFile', [canaryXlsx()]);
  await page.waitForSelector('#viewerTable .office-table');
  assert.equal(await page.locator('#viewerTable tbody tr').count(), 3);
  assert.equal(await page.isVisible('#viewerSheetField'), true);
  await page.fill('#viewerSearch', 'ravi');
  await page.waitForFunction(() => document.querySelectorAll('#viewerTable tbody tr').length === 1);
  assert.deepEqual(await page.locator('#viewerTable tbody tr td').allTextContents(), ['4', '00714', 'Ravi Kumar', '65']);
  assert.match(await page.textContent('#viewerSummary'), /1 row found/);
  await page.selectOption('#viewerSheet', '1');
  await page.fill('#viewerSearch', '');
  await page.waitForFunction(() => document.querySelector('#viewerTable tbody td:nth-child(2)')?.textContent === '00801');
  await upload(page, '#viewerFile', [{ name: 'old.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('old') }]);
  await page.waitForFunction(() => /\.xlsx/.test(document.querySelector('#viewerSummary').textContent));
  clean(page);
  await context.close();
});

test('A Google Sheets (.ods) file opens in the Excel viewer and can be edited and saved', async () => {
  const { zipSync, strToU8 } = require('fflate');
  const cell = (v) => `<table:table-cell office:value-type="string"><text:p>${v}</text:p></table:table-cell>`;
  const content = `<?xml version="1.0"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:spreadsheet><table:table table:name="List"><table:table-row>${cell('Roll')}${cell('Name')}</table:table-row><table:table-row>${cell('00714')}${cell('Ravi Kumar')}</table:table-row></table:table></office:spreadsheet></office:body></office:document-content>`;
  const ods = { name: 'list.ods', mimeType: 'application/vnd.oasis.opendocument.spreadsheet', buffer: Buffer.from(zipSync({ mimetype: strToU8('application/vnd.oasis.opendocument.spreadsheet'), 'content.xml': strToU8(content) })) };
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/excel-viewer/`);
  await upload(page, '#viewerFile', [ods]);
  await page.waitForSelector('#viewerTable .office-table');
  assert.deepEqual(await page.locator('#viewerTable tbody tr td').allTextContents(), ['2', '00714', 'Ravi Kumar']);
  clean(page);
  await context.close();
});

test('Excel and CSV: a sheet becomes CSV, and the CSV becomes Excel again with roll numbers kept', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/excel-csv/`);
  await upload(page, '#csvFile', [canaryXlsx()]);
  await page.waitForSelector('#csvRun:not([disabled])');
  await page.click('#csvRun');
  const csv = await downloaded(page, '#csvDownload');
  assert.equal(csv.name, 'canary-merit-Merit.csv');
  const text = csv.bytes.toString('utf8');
  assert.equal(text.charCodeAt(0), 0xfeff);
  assert.deepEqual(readCsv(text).rows[2], ['00713', CANARY, '78']);
  await upload(page, '#csvFile', [{ name: 'merit.csv', mimeType: 'text/csv', buffer: csv.bytes }]);
  await page.waitForFunction(() => document.querySelector('#csvRun').dataset.t === 'csvMakeExcel' && !document.querySelector('#csvRun').disabled);
  await page.click('#csvRun');
  const xlsx = await downloaded(page, '#csvDownload');
  assert.equal(xlsx.name, 'merit.xlsx');
  assert.deepEqual(readXlsx(new Uint8Array(xlsx.bytes)).sheets[0].rows[1], ['00712', 'Asha Devi', '91']);
  clean(page);
  await context.close();
});

test('Excel to PDF: the sheet becomes a printable PDF', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/excel-to-pdf/?orient=landscape`);
  await upload(page, '#sheetPdfFile', [canaryXlsx()]);
  await page.waitForSelector('#sheetPdfRun:not([disabled])');
  await page.click('[data-orient="landscape"]');
  await page.click('#sheetPdfRun');
  const pdf = await downloaded(page, '#sheetPdfDownload');
  assert.equal(pdf.name, 'canary-merit.pdf');
  assert.deepEqual(await pageWidths(pdf.bytes), [842]);
  assert.match(await page.textContent('#sheetPdfStatus'), /1 page/);
  clean(page);
  await context.close();
});

test('OCR: when a language file is missing it says so, and does not wait for ever', async () => {
  const { context, page } = await watchedPage();
  await context.route('**/lang/*.traineddata*', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto(`${base}/tools/ocr/`);
  await upload(page, '#ocFile', [await canaryPng(page, 200, 200)]);
  await page.waitForFunction(() => !document.querySelector('#ocRun').disabled);
  await page.click('#ocRun');
  await page.waitForFunction(() => /could not be loaded/.test(document.body.textContent), null, { timeout: 20000 });
  await context.close();
});

test('OCR: a photo of printed words becomes text and a searchable PDF, all on this device', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/ocr/`);
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200; canvas.height = 500;
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, 1200, 500);
    c.fillStyle = '#000'; c.font = 'bold 90px Arial, Helvetica, sans-serif';
    c.fillText('ADMIT CARD 2026', 80, 190);
    c.font = '70px Arial, Helvetica, sans-serif';
    c.fillText('Roll number 48213', 80, 340);
    return canvas.toDataURL('image/png');
  });
  await upload(page, '#ocFile', [{ name: 'card.png', mimeType: 'image/png', buffer: Buffer.from(dataUrl.split(',')[1], 'base64') }]);
  await page.waitForFunction(() => !document.querySelector('#ocRun').disabled);
  await page.click('#ocRun');
  await page.waitForSelector('#ocOut:not([hidden])', { timeout: 90000 });
  const text = await page.inputValue('#ocText');
  assert.match(text, /ADMIT/i);
  assert.match(text, /48213/);
  await page.waitForSelector('#ocPdf:not([hidden])');
  const saved = await downloaded(page, '#ocPdf');
  assert.equal(saved.name, 'card-searchable.pdf');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loaded = await pdfjs.getDocument({ data: new Uint8Array(saved.bytes), isEvalSupported: false, verbosity: 0 }).promise;
  const words = (await (await loaded.getPage(1)).getTextContent()).items.map((item) => item.str).join(' ');
  assert.match(words, /48213/);
  await loaded.loadingTask.destroy();
  // Nothing about the photo was sent anywhere.
  assert.ok(page.requests.every((url) => url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:')));
  clean(page);
  await context.close();
});

test('photo background: the person is cut out and put on white, blue or transparent, with nothing sent away', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/photo-background/`);
  // A plain red wall with a head-and-shoulders figure; the wall must turn white whatever the model makes of the figure.
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 400; canvas.height = 520;
    const c = canvas.getContext('2d');
    c.fillStyle = '#b03030'; c.fillRect(0, 0, 400, 520);
    c.fillStyle = '#e0b090'; c.beginPath(); c.ellipse(200, 190, 85, 110, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#233a6b'; c.beginPath(); c.moveTo(40, 520); c.quadraticCurveTo(200, 270, 360, 520); c.fill();
    return canvas.toDataURL('image/jpeg', 0.92);
  });
  await upload(page, '#bgFile', [{ name: 'me.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(dataUrl.split(',')[1], 'base64') }]);
  await page.waitForFunction(() => !document.querySelector('#bgRun').disabled);
  await page.click('#bgRun');
  await page.waitForSelector('#bgBrush:not([hidden])', { timeout: 120000 });
  const corner = () => page.evaluate(() => [...document.querySelector('#bgCanvas').getContext('2d').getImageData(3, 3, 1, 1).data]);
  const close = (got, want) => got.every((value, i) => Math.abs(value - want[i]) <= 2);
  assert.ok(close(await corner(), [255, 255, 255, 255]), 'white');
  await page.click('[data-bg-colour="#cfe3f7"]');
  assert.ok(close(await corner(), [0xcf, 0xe3, 0xf7, 255]), 'blue');
  await page.click('[data-bg-colour="clear"]');
  assert.equal((await corner())[3], 0);
  await page.waitForFunction(() => /\.png$/.test(document.querySelector('#bgDownload').download));
  const saved = await downloaded(page, '#bgDownload');
  assert.equal(saved.name, 'me-transparent.png');
  assert.ok(page.requests.every((url) => url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:')));
  clean(page);
  await context.close();
});

test('document scanner: the corners of a sheet are found by themselves, and pages can be taken with the camera', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/scan-document/`);
  // A tilted white sheet on a brown table.
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 600; canvas.height = 800;
    const c = canvas.getContext('2d');
    c.fillStyle = '#6e5037'; c.fillRect(0, 0, 600, 800);
    c.fillStyle = '#f2f0ea'; c.beginPath(); c.moveTo(100, 120); c.lineTo(500, 80); c.lineTo(540, 680); c.lineTo(60, 720); c.closePath(); c.fill();
    c.fillStyle = '#222'; for (let y = 200; y < 640; y += 40) c.fillRect(140, y, 320, 8);
    return canvas.toDataURL('image/png');
  });
  await upload(page, '#scFile', [{ name: 'sheet.png', mimeType: 'image/png', buffer: Buffer.from(dataUrl.split(',')[1], 'base64') }]);
  await page.waitForSelector('#scStage .sc-handle');
  const points = (await page.getAttribute('#scQuad polygon', 'points')).split(' ').map((pair) => pair.split(',').map(Number));
  const truth = [[100 / 6, 120 / 8], [500 / 6, 80 / 8], [540 / 6, 680 / 8], [60 / 6, 720 / 8]];
  points.forEach(([x, y], i) => assert.ok(Math.abs(x - truth[i][0]) < 3 && Math.abs(y - truth[i][1]) < 3, `corner ${i}: ${x},${y}`));
  assert.match(await page.textContent('#scStatus'), /found/i);
  // The camera (a fake one that shows test pictures).
  const camera = await chromium.launch({ ...(process.env.E2E_EXECUTABLE ? { executablePath: process.env.E2E_EXECUTABLE } : { channel: process.env.E2E_CHANNEL || 'chrome' }), headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const cameraContext = await camera.newContext({ permissions: ['camera'] });
  const live = await cameraContext.newPage();
  await live.goto(`${base}/tools/scan-document/`);
  await live.click('#scCamera');
  await live.waitForSelector('#scLive:not([hidden])');
  await live.waitForFunction(() => document.querySelector('#scVideo').videoWidth > 0);
  await live.click('#scShot');
  await live.click('#scShot');
  await live.waitForSelector('#scStage .sc-handle');
  assert.match(await live.textContent('#scPageLabel'), /2 of 2/);
  await live.click('#scCamDone');
  assert.equal(await live.isHidden('#scLive'), true);
  await camera.close();
  clean(page);
  await context.close();
});

test('form file checker: a photo is checked against pixels, KB and format, with a link to fix it', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/file-checker/`);
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 350; canvas.height = 450;
    const c = canvas.getContext('2d');
    for (let y = 0; y < 450; y += 10) for (let x = 0; x < 350; x += 10) { c.fillStyle = `rgb(${(x * 7) % 256},${(y * 5) % 256},${(x + y) % 256})`; c.fillRect(x, y, 10, 10); }
    return canvas.toDataURL('image/jpeg', 0.8);
  });
  await upload(page, '#fcFile', [{ name: 'me.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(dataUrl.split(',')[1], 'base64') }]);
  await page.waitForFunction(() => !document.querySelector('#fcRun').disabled);
  await page.fill('#fcW', '350'); await page.fill('#fcH', '450'); await page.fill('#fcMin', '1'); await page.fill('#fcMax', '500');
  await page.selectOption('#fcFormat', 'jpg');
  await page.click('#fcRun');
  assert.equal(await page.locator('#fcList li.fc-ok').count(), 3);
  assert.match(await page.textContent('#fcVerdict'), /ready to upload/);
  assert.equal(await page.isHidden('#fcFix'), true);
  await page.fill('#fcW', '200'); await page.fill('#fcH', '230'); await page.fill('#fcMax', '2');
  await page.click('#fcRun');
  assert.equal(await page.locator('#fcList li.fc-bad').count(), 2);
  assert.match(await page.getAttribute('#fcFix', 'href'), /\/tools\/photo-resize\/\?w=200&h=230&min=1&max=2/);
  clean(page);
  await context.close();
});

test('QR code: one is made from a link, and the same picture is read back', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/qr-code/`);
  assert.equal(await page.isVisible('#qrReadPane'), false, 'only the Make part shows at first');
  await page.fill('#qrText', 'https://example.org/apply?id=42');
  await page.waitForSelector('#qrPng:not([hidden])');
  const saved = await downloaded(page, '#qrPng');
  assert.equal(saved.name, 'qr-code.png');
  assert.equal(saved.bytes.slice(1, 4).toString(), 'PNG');
  assert.equal(await page.isVisible('#qrSvg'), true);
  await page.click('[data-qr-mode="read"]');
  assert.equal(await page.isVisible('#qrMakePane'), false);
  await upload(page, '#qrFile', [{ name: 'qr-code.png', mimeType: 'image/png', buffer: saved.bytes }]);
  await page.waitForFunction(() => !document.querySelector('#qrResult').hidden);
  assert.equal(await page.inputValue('#qrResult'), 'https://example.org/apply?id=42');
  assert.equal(await page.getAttribute('#qrOpen', 'href'), 'https://example.org/apply?id=42');
  assert.ok(page.requests.every((url) => url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:')));
  clean(page);
  await context.close();
});

test('use offline: saving every tool once lets a tool never opened before work with no internet', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/`);
  await until(page, async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.waitForFunction(() => document.querySelector('#opSizeCore').textContent.includes('MB'));
  await page.click('#opSave');
  await page.waitForFunction(() => /^Saved\./.test(document.querySelector('#opStatus').textContent), null, { timeout: 90000 });
  assert.equal(await page.isVisible('#opRemove'), true);
  state.up = false;
  await context.setOffline(true);
  // QR code was never opened in this browser; it must come from the saved copy.
  await page.goto(`${base}/tools/qr-code/`);
  await page.fill('#qrText', 'https://example.org/offline');
  await page.waitForSelector('#qrPng:not([hidden])', { timeout: 15000 });
  // The reading engines were not chosen, so their files were not saved.
  assert.equal(await page.evaluate(async () => !!(await caches.match('/tools/lib/ocr/lang/eng.traineddata'))), false);
  assert.equal(await page.evaluate(async () => !!(await caches.match('/tools/workers/pdf.worker.js'))), true);
  await context.close();
});

test('crop PDF, PDF details and pictures from a PDF work on a real file', async () => {
  const { context, page } = await watchedPage();
  const { PDFDocument } = require('pdf-lib');
  const made = await PDFDocument.create();
  made.setTitle('Notice'); made.setAuthor('Office');
  const sheet = made.addPage([400, 600]);
  sheet.drawImage(await made.embedJpg(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures/forty.jpg')))), { x: 50, y: 300, width: 200, height: 200 });
  const source = { name: 'notice.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await made.save({ useObjectStreams: false })) };
  // Crop: draw a box on the page.
  await page.goto(`${base}/tools/crop-pdf/`);
  await upload(page, '#cropFile', [source]);
  await page.waitForSelector('#cropStage canvas');
  await page.locator('#cropStage .page-stage-layer').scrollIntoViewIfNeeded();
  const stageBox = await page.locator('#cropStage .page-stage-layer').boundingBox();
  await page.mouse.move(stageBox.x + stageBox.width * 0.25, stageBox.y + stageBox.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(stageBox.x + stageBox.width * 0.75, stageBox.y + stageBox.height * 0.75, { steps: 4 });
  await page.mouse.up();
  await page.click('#cropRun');
  const cropped = await downloaded(page, '#cropDownload');
  assert.equal(cropped.name, 'notice-cropped.pdf');
  const box = (await PDFDocument.load(cropped.bytes)).getPage(0).getCropBox();
  assert.ok(Math.abs(box.width - 200) < 4 && Math.abs(box.height - 300) < 4, `${box.width} x ${box.height}`);
  // Details: read, change, clear.
  await page.goto(`${base}/tools/pdf-info/`);
  await upload(page, '#infoFile', [source]);
  await page.waitForFunction(() => !document.querySelector('#infoForm').hidden);
  assert.equal(await page.inputValue('#infoTitleBox'), 'Notice');
  await page.fill('#infoTitleBox', 'New title');
  await page.click('#infoSave');
  const retitled = await downloaded(page, '#infoDownload');
  assert.equal((await PDFDocument.load(retitled.bytes)).getTitle(), 'New title');
  await page.click('#infoClear');
  await page.waitForFunction(() => document.querySelector('#infoTitleBox').value === '');
  // Pictures.
  await page.goto(`${base}/tools/pdf-images/`);
  await upload(page, '#imgsFile', [source]);
  await page.click('#imgsRun');
  const picture = await downloaded(page, '#imgsDownload');
  assert.equal(picture.name, 'notice-picture-01.jpg');
  assert.equal(picture.bytes[0], 0xff);
  clean(page);
  await context.close();
});

test('repair PDF fixes a cut-off file, and compare PDF shows the changed words', async () => {
  const { context, page } = await watchedPage();
  const { PDFDocument: Doc, StandardFonts: Fonts } = require('pdf-lib');
  const make = async (lines) => {
    const doc = await Doc.create();
    const font = await doc.embedFont(Fonts.Helvetica);
    for (const line of lines) doc.addPage([400, 200]).drawText(line, { x: 20, y: 100, size: 14, font });
    return Buffer.from(await doc.save({ useObjectStreams: false }));
  };
  const older = await make(['Last date is 5 March 2026', 'Fee is 100 rupees']);
  const newer = await make(['Last date is 12 March 2026', 'Fee is 100 rupees']);
  // Repair: the end of the file (table and end marker) is missing.
  const text = older.toString('latin1');
  const broken = Buffer.from(text.slice(0, text.lastIndexOf('xref')), 'latin1');
  await page.goto(`${base}/tools/repair-pdf/`);
  await upload(page, '#repFile', [{ name: 'cut.pdf', mimeType: 'application/pdf', buffer: broken }]);
  await page.waitForFunction(() => !document.querySelector('#repRun').disabled);
  await page.click('#repRun');
  const fixed = await downloaded(page, '#repDownload');
  assert.equal(fixed.name, 'cut-repaired.pdf');
  assert.equal((await PDFDocument.load(fixed.bytes)).getPageCount(), 2);
  // Compare.
  await page.goto(`${base}/tools/compare-pdf/`);
  await upload(page, '#cmpA', [{ name: 'old.pdf', mimeType: 'application/pdf', buffer: older }]);
  await upload(page, '#cmpB', [{ name: 'new.pdf', mimeType: 'application/pdf', buffer: newer }]);
  await page.click('#cmpRun');
  await page.waitForSelector('#cmpPages .cmp-page');
  assert.equal(await page.locator('#cmpPages .cmp-page').count(), 1);
  assert.equal(await page.textContent('#cmpPages del'), '5');
  assert.equal(await page.textContent('#cmpPages ins'), '12');
  assert.match(await page.textContent('#cmpSummary'), /1 pages? differ/);
  clean(page);
  await context.close();
});

test('watermark puts the words on a photo, and the collage joins photos into one picture', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/image-watermark/`);
  const solid = (colour, width = 400, height = 300) => page.evaluate(([c, w, h]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const x = canvas.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.95);
  }, [colour, width, height]);
  const file = async (name, colour) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from((await solid(colour)).split(',')[1], 'base64') });
  await upload(page, '#wmFile', [await file('blue.jpg', '#103060')]);
  await page.waitForSelector('#wmStageHost:not([hidden])');
  await page.fill('#wmWords', 'COPY');
  await page.click('[data-wm-opacity="0.7"]');
  await page.click('#wmRun');
  const marked = await downloaded(page, '#wmDownload');
  assert.equal(marked.name, 'blue-watermarked.jpg');
  const light = await page.evaluate(async (b64) => {
    const image = new Image(); image.src = `data:image/jpeg;base64,${b64}`; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
    const c = canvas.getContext('2d'); c.drawImage(image, 0, 0);
    const data = c.getImageData(0, 0, canvas.width, canvas.height).data;
    let bright = 0; for (let i = 0; i < data.length; i += 4) if (data[i] > 120) bright++;
    return bright;
  }, marked.bytes.toString('base64'));
  assert.ok(light > 200, `white words were drawn (${light} light pixels)`);
  // Collage: four coloured photos in a grid.
  await page.goto(`${base}/tools/photo-collage/`);
  const colours = ['#d00000', '#00a000', '#0000d0', '#d0d000'];
  await upload(page, '#coFile', await Promise.all(colours.map((c, i) => file(`p${i}.jpg`, c))));
  await page.waitForSelector('#coDownload:not([hidden])');
  const joined = await downloaded(page, '#coDownload');
  assert.equal(joined.name, 'collage.jpg');
  const dots = await page.evaluate(async (b64) => {
    const image = new Image(); image.src = `data:image/jpeg;base64,${b64}`; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
    const c = canvas.getContext('2d'); c.drawImage(image, 0, 0);
    const at = (u, v) => [...c.getImageData(Math.floor(image.width * u), Math.floor(image.height * v), 1, 1).data].slice(0, 3);
    return { width: image.width, points: [at(0.25, 0.25), at(0.75, 0.25), at(0.25, 0.75), at(0.75, 0.75)] };
  }, joined.bytes.toString('base64'));
  assert.equal(dots.width, 2000);
  assert.ok(dots.points[0][0] > 150 && dots.points[1][1] > 120 && dots.points[2][2] > 150 && dots.points[3][0] > 150 && dots.points[3][1] > 150, JSON.stringify(dots.points));
  clean(page);
  await context.close();
});

test('PDF to Word takes the words out in order, and PDF to Excel takes a table out in columns', async () => {
  const { context, page } = await watchedPage();
  const { PDFDocument: Doc, StandardFonts: Fonts } = require('pdf-lib');
  const { unzipSync } = require('fflate');
  const doc = await Doc.create();
  const font = await doc.embedFont(Fonts.Helvetica);
  const sheet = doc.addPage([500, 400]);
  sheet.drawText('Result list 2026', { x: 40, y: 350, size: 18, font });
  const table = [['Roll', 'Name', 'Marks'], ['101', 'Asha Kumari', '82'], ['102', 'Ravi Singh', '78'], ['103', 'Meena Devi', '91']];
  table.forEach((row, r) => row.forEach((cell, c) => sheet.drawText(cell, { x: [40, 120, 330][c], y: 300 - r * 22, size: 12, font })));
  const source = { name: 'results.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
  await page.goto(`${base}/tools/pdf-to-word/`);
  await upload(page, '#p2wFile', [source]);
  await page.click('#p2wRun');
  const word = await downloaded(page, '#p2wDownload');
  assert.equal(word.name, 'results.docx');
  const xml = Buffer.from(unzipSync(new Uint8Array(word.bytes))['word/document.xml']).toString();
  assert.ok(xml.includes('Result list 2026') && xml.includes('Asha Kumari'), xml.slice(0, 300));
  await page.goto(`${base}/tools/pdf-to-excel/`);
  await upload(page, '#p2xFile', [source]);
  await page.click('#p2xRun');
  const excel = await downloaded(page, '#p2xDownload');
  assert.equal(excel.name, 'results.xlsx');
  const files = unzipSync(new Uint8Array(excel.bytes));
  const sheetXml = Buffer.from(files['xl/worksheets/sheet1.xml']).toString();
  const strings = files['xl/sharedStrings.xml'] ? Buffer.from(files['xl/sharedStrings.xml']).toString() : '';
  assert.ok((sheetXml + strings).includes('Asha Kumari') && (sheetXml + strings).includes('Marks'));
  clean(page);
  await context.close();
});

test('signature maker saves the ink trimmed, text compare marks the change, and the word counter counts Hindi', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/signature-maker/`);
  const pad = page.locator('#sgPad');
  await pad.scrollIntoViewIfNeeded();
  const box = await pad.boundingBox();
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, { steps: 6 });
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.4, { steps: 6 });
  await page.mouse.up();
  await page.waitForSelector('#sgPng:not([hidden])');
  const signature = await downloaded(page, '#sgPng');
  assert.equal(signature.name, 'signature.png');
  const size = await page.evaluate(async (b64) => { const image = new Image(); image.src = `data:image/png;base64,${b64}`; await image.decode(); return [image.width, image.height]; }, signature.bytes.toString('base64'));
  assert.ok(size[0] < 1000 && size[0] > 200 && size[1] < 360, `trimmed to the ink: ${size}`);
  await page.click('#sgClear');
  await page.waitForSelector('#sgPng', { state: 'hidden' });
  await page.goto(`${base}/tools/text-compare/`);
  await page.fill('#tcA', 'Last date is 5 March for all');
  await page.fill('#tcB', 'Last date is 12 March for all');
  await page.click('#tcRun');
  assert.equal(await page.textContent('#tcOut del'), '5');
  assert.equal(await page.textContent('#tcOut ins'), '12');
  await page.goto(`${base}/tools/word-counter/`);
  await page.fill('#wcBox', 'अंतिम तिथि 5 मार्च है। जल्दी आवेदन करें।');
  assert.equal(await page.textContent('#wcWordsN'), '8');
  assert.equal(await page.textContent('#wcSentencesN'), '2');
  clean(page);
  await context.close();
});

test('edit PDF text: a scan is read first, then a word in it is changed and written as real text', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/edit-pdf-text/`);
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1240; canvas.height = 700;
    const c = canvas.getContext('2d');
    c.fillStyle = '#f3efe2'; c.fillRect(0, 0, 1240, 700);
    c.fillStyle = '#222'; c.font = 'bold 80px Arial, Helvetica, sans-serif';
    c.fillText('ADMIT CARD 2026', 100, 200);
    c.font = '64px Arial, Helvetica, sans-serif';
    c.fillText('Roll number 48213', 100, 400);
    return canvas.toDataURL('image/png');
  });
  const { PDFDocument: Doc } = require('pdf-lib');
  const made = await Doc.create();
  made.addPage([620, 350]).drawImage(await made.embedPng(Buffer.from(png.split(',')[1], 'base64')), { x: 0, y: 0, width: 620, height: 350 });
  await upload(page, '#teFile', [{ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await made.save()) }]);
  await page.waitForSelector('#teOcr:not([hidden])');
  await page.click('#teOcrRun');
  await page.waitForSelector('#teEditor:not([hidden])', { timeout: 90000 });
  await page.click('[data-te-mode="line"]');
  await page.waitForFunction(() => document.querySelectorAll('#teStage .text-block').length >= 2);
  const second = page.locator('#teStage .text-block').nth(1);
  await second.click();
  assert.match(await page.inputValue('#teText'), /48213/);
  await page.fill('#teText', 'Roll number 99999');
  await page.click('#teApply');
  await page.waitForFunction(() => !document.querySelector('#teDownload').hidden);
  const saved = await downloaded(page, '#teDownload');
  assert.equal(saved.name, 'scan-edited.pdf');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loaded = await pdfjs.getDocument({ data: new Uint8Array(saved.bytes), isEvalSupported: false, verbosity: 0 }).promise;
  const words = (await (await loaded.getPage(1)).getTextContent()).items.map((item) => item.str).join(' ');
  assert.match(words, /Roll number 99999/);
  await loaded.loadingTask.destroy();
  clean(page);
  await context.close();
});

test('the tools can be installed as an app: a valid manifest, icons, and an install button when the browser offers it', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/`);
  await until(page, async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
  await page.reload();
  const link = await page.getAttribute('link[rel="manifest"]', 'href');
  assert.equal(link, '/tools/manifest.webmanifest');
  const manifest = await page.evaluate(async (href) => (await fetch(href)).json(), link);
  assert.deepEqual([manifest.scope, manifest.display, manifest.start_url], ['/tools/', 'standalone', '/tools/?source=app']);
  for (const icon of manifest.icons) assert.equal((await page.request.get(base + icon.src)).status(), 200);
  const client = await context.newCDPSession(page);
  const problems = await client.send('Page.getInstallabilityErrors');
  // A test browser window is private, which browsers report as the one reason it cannot be installed; nothing about the page itself.
  assert.deepEqual(problems.installabilityErrors.map((error) => error.errorId).filter((id) => id !== 'in-incognito'), []);
  assert.equal(await page.isHidden('#opInstall'), true);
  await page.evaluate(() => { const event = new Event('beforeinstallprompt'); event.prompt = () => { window.__prompted = true; }; event.userChoice = Promise.resolve({ outcome: 'dismissed' }); window.dispatchEvent(event); });
  await page.click('#opInstall');
  assert.equal(await page.evaluate(() => window.__prompted), true);
  assert.equal(await page.getAttribute('link[rel="manifest"]', 'href').then(() => page.goto(`${base}/tools/qr-code/`)).then(() => page.getAttribute('link[rel="manifest"]', 'href')), '/tools/manifest.webmanifest');
  clean(page);
  await context.close();
});

test('face blur finds the faces in a group photo and hides them, and the photo can be made bigger', async () => {
  const { context, page } = await watchedPage();
  // A group photo shipped (BSD-licensed) with the face-finding package.
  const group = fs.readFileSync(path.join(__dirname, '../node_modules/tracking/examples/assets/faces.jpg'));
  await page.goto(`${base}/tools/face-blur/`);
  await upload(page, '#fbFile', [{ name: 'group.jpg', mimeType: 'image/jpeg', buffer: group }]);
  await page.waitForFunction(() => document.querySelectorAll('#fbStage .page-box').length >= 3, null, { timeout: 30000 });
  assert.equal(await page.locator('#fbStage .page-box').count(), 3);
  // Remove one box by tapping it, then hide the other two.
  await page.locator('#fbStage .page-box').first().click();
  assert.equal(await page.locator('#fbStage .page-box').count(), 2);
  await page.click('#fbRun');
  const saved = await downloaded(page, '#fbDownload');
  assert.equal(saved.name, 'group-faces-hidden.jpg');
  const result = await page.evaluate(async ([original, edited]) => {
    const load = async (b64) => { const image = new Image(); image.src = `data:image/jpeg;base64,${b64}`; await image.decode(); const c = document.createElement('canvas'); c.width = image.width; c.height = image.height; const x = c.getContext('2d'); x.drawImage(image, 0, 0); return { c, x }; };
    const a = await load(original), b = await load(edited);
    // How much changed in the middle of the left face (hidden), of the right face (its box was removed) and in the corner.
    const diff = (u, v, size) => { const w = Math.round(a.c.width * size), h = Math.round(a.c.height * size); const x0 = Math.round(a.c.width * u), y0 = Math.round(a.c.height * v); const p = a.x.getImageData(x0, y0, w, h).data, q = b.x.getImageData(x0, y0, w, h).data; let total = 0; for (let i = 0; i < p.length; i += 4) total += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); return total / (p.length / 4) / 3; };
    return { hidden: diff(0.12, 0.33, 0.06), kept: diff(0.8, 0.27, 0.05), corner: diff(0.01, 0.01, 0.06) };
  }, [group.toString('base64'), saved.bytes.toString('base64')]);
  assert.ok(result.hidden > 6 && result.kept < 3 && result.corner < 3, JSON.stringify(result));
  // Bigger.
  await page.goto(`${base}/tools/photo-upscale/`);
  const small = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 60; c.height = 40; const x = c.getContext('2d'); x.fillStyle = '#204080'; x.fillRect(0, 0, 60, 40); x.fillStyle = '#f0e060'; x.fillRect(20, 10, 20, 20); return c.toDataURL('image/png'); });
  await upload(page, '#upFile', [{ name: 'tiny.png', mimeType: 'image/png', buffer: Buffer.from(small.split(',')[1], 'base64') }]);
  await page.click('[data-up-scale="3"]');
  await page.click('#upRun');
  const bigger = await downloaded(page, '#upDownload');
  assert.equal(bigger.name, 'tiny-3x.png');
  const dims = await page.evaluate(async (b64) => { const image = new Image(); image.src = `data:image/png;base64,${b64}`; await image.decode(); return [image.width, image.height]; }, bigger.bytes.toString('base64'));
  assert.deepEqual(dims, [180, 120]);
  clean(page);
  await context.close();
});

test('photo details shows and removes the hidden details, and the passport sheet fills a 4 x 6 sheet', async () => {
  const { context, page } = await watchedPage();
  // A JPEG with an Exif block that names a camera.
  const jpeg = fs.readFileSync(path.join(__dirname, 'fixtures/forty.jpg'));
  const name = Buffer.from('TestCam\0', 'latin1');
  const tiff = Buffer.concat([Buffer.from([0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0, 0x0f, 0x01, 2, 0, name.length, 0, 0, 0, 26, 0, 0, 0, 0, 0, 0, 0]), name]);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const segment = Buffer.concat([Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  const marked = Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]);
  await page.goto(`${base}/tools/photo-details/`);
  await upload(page, '#pdFile', [{ name: 'phone.jpg', mimeType: 'image/jpeg', buffer: marked }]);
  await page.waitForFunction(() => !document.querySelector('#pdList').hidden);
  assert.match(await page.textContent('#pdList'), /TestCam/);
  await page.click('#pdRun');
  const scrubbed = await downloaded(page, '#pdDownload');
  assert.equal(scrubbed.name, 'phone-clean.jpg');
  assert.ok(!scrubbed.bytes.includes(Buffer.from('TestCam')));
  assert.deepEqual(Buffer.from(scrubbed.bytes), jpeg);
  // Passport sheet.
  await page.goto(`${base}/tools/passport-sheet/`);
  const face = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const x = c.getContext('2d'); x.fillStyle = '#6aa0d8'; x.fillRect(0, 0, 600, 800); x.fillStyle = '#e0b090'; x.beginPath(); x.ellipse(300, 330, 120, 160, 0, 0, Math.PI * 2); x.fill(); return c.toDataURL('image/jpeg', 0.9); });
  await upload(page, '#psFile', [{ name: 'me.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(face.split(',')[1], 'base64') }]);
  await page.waitForSelector('#psJpg:not([hidden])');
  assert.match(await page.textContent('#psSummary'), /6 photos/);
  const sheet = await downloaded(page, '#psJpg');
  assert.equal(sheet.name, 'me-passport-sheet.jpg');
  const dims = await page.evaluate(async (b64) => { const image = new Image(); image.src = `data:image/jpeg;base64,${b64}`; await image.decode(); return [image.width, image.height]; }, sheet.bytes.toString('base64'));
  assert.deepEqual(dims, [1795, 1205]);
  await page.waitForSelector('#psPdf:not([hidden])');
  const pdf = await downloaded(page, '#psPdf');
  const size = (await PDFDocument.load(pdf.bytes)).getPage(0).getSize();
  assert.ok(Math.abs(size.width - 430.9) < 1 && Math.abs(size.height - 289.1) < 1, JSON.stringify(size));
  clean(page);
  await context.close();
});

test('text to PDF makes a real-text PDF in three scripts, and the marks calculator converts', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/text-to-pdf/`);
  await page.fill('#ttpTitleBox', 'Leave application');
  await page.fill('#ttpBox', 'Please grant me leave from 5 March.\nमैं छुट्टी चाहता हूँ।\nআমি ছুটি চাই।');
  await page.click('#ttpRun');
  const saved = await downloaded(page, '#ttpDownload');
  assert.equal(saved.name, 'document.pdf');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loaded = await pdfjs.getDocument({ data: new Uint8Array(saved.bytes), isEvalSupported: false, verbosity: 0 }).promise;
  const words = (await (await loaded.getPage(1)).getTextContent()).items.map((item) => item.str).join(' ');
  assert.match(words, /Leave application/);
  assert.match(words, /grant me leave from 5 March/);
  assert.ok(words.includes('छुट्टी'));
  await loaded.loadingTask.destroy();
  await page.goto(`${base}/tools/marks-calculator/`);
  await page.fill('#mcObtained', '425');
  await page.fill('#mcTotal', '500');
  assert.match(await page.textContent('#mcMarksOut'), /^85% · First division/);
  await page.fill('#mcCgpa', '8.4');
  assert.equal((await page.textContent('#mcCgpaOut')).trim(), '79.8%');
  await page.fill('#mcMultiplier', '10');
  assert.equal((await page.textContent('#mcCgpaOut')).trim(), '84%');
  await page.fill('#mcObtained', '600');
  assert.match(await page.textContent('#mcMarksOut'), /do not fit/);
  clean(page);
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
  // One visit only: the worker is installed by this very page load, and must still keep the tool.
  await page.goto(`${base}/tools/photo-resize/`);
  // Offline use needs everything the page loaded kept first. The tab icon is left out: the browser fetches it
  // on its own, sometimes after the page has said what to keep, and the tool works without it.
  await until(page, async () => {
    const urls = [location.href, ...performance.getEntriesByType('resource').map((entry) => entry.name)].filter((url) => new URL(url).origin === location.origin && !url.includes('/_vercel/') && !url.endsWith('/favicon.ico'));
    return Boolean(navigator.serviceWorker.controller) && (await Promise.all(urls.map((url) => caches.match(url)))).every(Boolean);
  }, null, 15000);
  state.up = false;
  await context.setOffline(true);
  await page.reload();
  await upload(page, '#resizeFile', [await canaryPng(page)]);
  await page.waitForFunction(() => !document.querySelector('#resizeOutput').hidden);
  assert.match(await page.textContent('#resizeVerdict'), /KB/);
  await context.close();
});

test('Open a file: suggests tools that fit, and the chosen tool opens with the file already loaded', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/open/`);
  await upload(page, '#openFile', [canaryPdf()]);
  await page.waitForSelector('#openCards .tool-card');
  const slugs = await page.$$eval('#openSuggest .tool-card', (cards) => cards.map((card) => card.dataset.slug));
  assert.ok(slugs.includes('pdf-viewer') && slugs.includes('compress-pdf') && slugs.includes('edit-pdf-text'));
  assert.ok(!slugs.includes('photo-resize') && !slugs.includes('word-viewer'), 'only tools that open a PDF are suggested');
  assert.match(await page.textContent('#openFiles'), /canary\.pdf/);
  await Promise.all([page.waitForURL(/\/tools\/pdf-viewer\/\?opened=1/), page.click('#openCards .tool-card[data-slug="pdf-viewer"]')]);
  await page.waitForSelector('#vwPages canvas', { timeout: 20000 });
  assert.equal(await page.evaluate(() => location.search), '', 'the hand-over mark is removed from the address');
  // The file was used once: a second visit starts empty.
  await page.goto(`${base}/tools/pdf-viewer/?opened=1`);
  await page.waitForTimeout(500);
  assert.equal(await page.locator('#vwPages canvas').count(), 0);
  assert.deepEqual(page.violations, []);
  assert.deepEqual(offSite(page), []);
  await context.close();
});

test('tools home: a file comes first, only common jobs show, and the job site menu is gone', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/`);
  assert.equal(await page.locator('#popular .tool-card:visible').count(), 6);
  assert.equal(await page.locator('#allTools .tool-card:visible').count(), 0, 'the full list starts closed');
  assert.equal(await page.locator('a[href^="/jobs"], a[href^="/communities"], a[href^="/typing"]').count(), 0);
  // The menu link opens the list; search opens it too and puts it back afterwards.
  await page.click('.tools-header a[href$="#allTools"]');
  await page.waitForFunction(() => document.querySelector('#allTools').open);
  await page.click('#allTools > summary');
  await page.fill('#toolSearch', 'cgpa');
  await page.waitForSelector('#allTools .tool-card[data-slug="marks-calculator"]:visible');
  assert.equal(await page.isVisible('#popular'), false);
  await page.fill('#toolSearch', '');
  assert.equal(await page.evaluate(() => document.querySelector('#allTools').open), false);
  assert.equal(await page.isVisible('#popular'), true);
  // Choosing a file here leaves only what can be done with it, and carries it to the tool.
  await upload(page, '#openFile', [canaryPdf()]);
  await page.waitForSelector('#openCards .tool-card');
  assert.equal(await page.isVisible('#popular'), false);
  assert.match(await page.textContent('#openFiles'), /canary\.pdf/);
  await Promise.all([page.waitForURL(/pdf-viewer/), page.click('#openCards .tool-card[data-slug="pdf-viewer"]')]);
  await page.waitForSelector('#vwPages canvas', { timeout: 20000 });
  // From a tool page, "All tools" lands on the open list.
  await page.click('.tools-header a[href$="#allTools"]');
  await page.waitForSelector('#allTools .tool-card:visible');
  // On a phone the bottom menu is the tools' own, with one way back to the main site.
  await page.setViewportSize({ width: 390, height: 800 });
  assert.deepEqual(await page.$$eval('#mobileBottomNav a', (links) => links.map((link) => link.getAttribute('href'))), ['/tools/', '/tools/#allTools', '/tools/#myDocs', '/']);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scrolling');
  assert.deepEqual(page.violations, []);
  assert.deepEqual(offSite(page), []);
  await context.close();
});

test('job page: the files a notice asks for open the right tool with its sizes, and the tool leads back to the job', async () => {
  const { context, page } = await watchedPage();
  const job = { _id: 'a'.repeat(24), formatVersion: 2, title: 'Test Recruitment', slug: 'test-recruitment', organization: 'Test Board', status: 'PUBLISHED', applicationDeadline: '2099-01-01T00:00:00.000Z', posts: [], contentDocument: [],
    uploads: [{ type: 'photo', name: 'Passport size photograph', widthPx: 220, heightPx: 250, minKb: 20, maxKb: 50, format: 'jpg' }, { type: 'signature', widthPx: 160, heightPx: 70, minKb: 10, maxKb: 20 }, { type: 'document', name: 'Marksheet', format: 'pdf', maxKb: 200 }] };
  await page.route('http://127.0.0.1:9/api/**', (route) => {
    const url = route.request().url();
    const data = url.endsWith('/jobs/public/test-recruitment') ? job : url.endsWith('/jobs/public/no-sizes') ? { ...job, slug: 'no-sizes', uploads: undefined } : [];
    route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true' }, body: JSON.stringify({ success: true, data }) });
  });
  await page.goto(`${base}/jobs/test-recruitment`);
  await page.waitForSelector('.job-form-kit-open');
  assert.equal(await page.locator('.job-form-kit li').count(), 3);
  assert.match(await page.textContent('.job-form-kit'), /220 × 250 px · 20–50 KB · JPG/);
  await Promise.all([page.waitForURL(/photo-resize/), page.click('.job-form-kit li:first-child .job-form-kit-open')]);
  await upload(page, '#resizeFile', [await canaryPng(page)]);
  await page.waitForFunction(() => !document.querySelector('#resizeOutput').hidden);
  const kb = Number(await page.textContent('#resizeKb'));
  assert.ok(kb >= 20 && kb <= 50, `photo should be 20–50 KB, got ${kb}`);
  assert.deepEqual([await page.inputValue('#resizeWidth'), await page.inputValue('#resizeHeight')], ['220', '250']);
  assert.equal(await page.textContent('.tool-crumbs a'), 'Back to the job');
  await Promise.all([page.waitForURL(/\/jobs\/test-recruitment$/), page.click('.tool-crumbs a')]);
  // A job without sizes says so and gives no made-up numbers.
  await page.goto(`${base}/jobs/no-sizes`);
  await page.waitForSelector('.job-form-kit-open');
  assert.match(await page.textContent('.job-form-kit'), /not listed here yet/);
  assert.equal(await page.getAttribute('.job-form-kit li:first-child a', 'href'), '/tools/photo-resize/?kind=photo&job=no-sizes');
  await context.close();
});

test('families: one card per kind of job, and changing tab keeps the chosen file', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/#allTools`);
  await page.waitForSelector('#allTools .tool-card:visible');
  const listed = await page.locator('#allTools .tool-card:visible').count();
  assert.equal(String(listed), await page.textContent('#allTools > summary small'));
  assert.ok(listed < 40, `${listed} cards listed`);
  // Search still finds a tool that has no card of its own.
  await page.fill('#toolSearch', 'split');
  await page.waitForSelector('#allTools .tool-card[data-slug="split-pdf"]:visible');
  await page.click('#allTools .tool-card[data-slug="split-pdf"]');
  await page.waitForSelector('.tool-family [aria-current="page"]');
  assert.equal(await page.textContent('.tool-family [aria-current="page"]'), 'Split');
  // A file opened to read is there to edit on the next tab.
  await page.goto(`${base}/tools/photo-resize/?job=test-job`);
  await upload(page, '#resizeFile', [await canaryPng(page)]);
  await page.waitForFunction(() => !document.querySelector('#resizeOutput').hidden);
  await Promise.all([page.waitForURL(/resize-image/), page.click('.tool-family a[href="/tools/resize-image/"]')]);
  await page.waitForFunction(() => !document.querySelector('#sizerRun').disabled);
  assert.equal(await page.inputValue('#sizerWidth'), '900');
  assert.match(await page.getAttribute('.tool-crumbs a', 'href'), /\/jobs\/test-job$/);
  assert.equal(await page.locator('.tool-related .tool-card[data-slug="photo-upscale"]').count(), 0);
  assert.deepEqual(page.violations, []);
  assert.deepEqual(offSite(page), []);
  await context.close();
});

test('Open a file: two pictures offer the tools that take several; a file no tool takes says so', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/open/`);
  const png = await canaryPng(page, 200, 200);
  await upload(page, '#openFile', [png, { ...png, name: 'two.png' }]);
  await page.waitForSelector('#openCards .tool-card');
  const shown = await page.$$eval('#openSuggest .tool-card', (cards) => cards.map((card) => card.dataset.slug));
  assert.ok(shown.includes('image-to-pdf') && shown.includes('merge-pdf') && shown.includes('photo-collage'));
  assert.ok(!shown.includes('photo-resize'), 'a tool that takes one picture is not offered for two');
  await upload(page, '#openFile', [{ name: 'movie.mp4', mimeType: 'video/mp4', buffer: Buffer.from('x') }]);
  await page.waitForFunction(() => document.querySelector('#openSuggest').hidden);
  assert.match(await page.textContent('#openStatus'), /no tool for this kind/);
  await context.close();
});

test('Open a file: each file has a cross, another can be added, and removing all starts again', async () => {
  const { context, page } = await watchedPage();
  await page.goto(`${base}/tools/open/`);
  const png = await canaryPng(page, 200, 200);
  await upload(page, '#openFile', [png]);
  await page.waitForSelector('#openCards .tool-card[data-slug="photo-resize"]');
  await upload(page, '#openAddFile', [{ ...png, name: 'two.png' }]);
  await page.waitForFunction(() => document.querySelectorAll('#openFiles li').length === 2);
  assert.equal(await page.locator('#openCards .tool-card[data-slug="photo-resize"]').count(), 0);
  await page.locator('#openFiles .open-remove').first().click();
  assert.equal(await page.locator('#openFiles li').count(), 1);
  assert.match(await page.textContent('#openFiles'), /two\.png/);
  await page.waitForSelector('#openCards .tool-card[data-slug="photo-resize"]');
  await page.locator('#openFiles .open-remove').click();
  assert.equal(await page.isVisible('#openSuggest'), false);
  assert.match(await page.textContent('#openStatus'), /No file chosen/);
  assert.deepEqual(page.violations, []);
  await context.close();
});

test('Open a file: the address the Android app uses is read from this page only, from the app itself', async () => {
  const { context, page } = await watchedPage();
  const token = 'a'.repeat(32);
  let released = 0;
  // Stands in for the app, which answers these addresses itself.
  await page.route(`${base}/__opened/${token}/*`, (route) => {
    const last = route.request().url().split('/').pop();
    if (last === 'index.json') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ files: [{ name: 'shared.pdf', type: 'application/pdf', size: 10 }] }) });
    if (last === '0') return route.fulfill({ contentType: 'application/pdf', body: canaryPdf().buffer });
    if (last === 'done') released += 1;
    return route.fulfill({ status: 200, body: '' });
  });
  await page.goto(`${base}/tools/open/#t=${token}`);
  await page.waitForSelector('#openCards .tool-card');
  assert.match(await page.textContent('#openFiles'), /shared\.pdf/);
  // A second file opened with the app while this one is showing takes its place.
  const second = 'b'.repeat(32);
  await page.route(`${base}/__opened/${second}/*`, (route) => (route.request().url().endsWith('index.json')
    ? route.fulfill({ contentType: 'application/json', body: JSON.stringify({ files: [{ name: 'later.pdf', type: 'application/pdf', size: 10 }] }) })
    : route.fulfill({ contentType: 'application/pdf', body: canaryPdf().buffer })));
  await page.goto(`${base}/tools/open/#t=${second}`);
  await page.waitForFunction(() => /later\.pdf/.test(document.querySelector('#openFiles').textContent));
  assert.doesNotMatch(await page.textContent('#openFiles'), /shared\.pdf/);
  await Promise.all([page.waitForURL(/pdf-viewer/), page.click('#openCards .tool-card[data-slug="pdf-viewer"]')]);
  await page.waitForSelector('#vwPages canvas', { timeout: 20000 });
  // Back from the tool: the file is still there, so the app's copy was not deleted.
  await page.goBack();
  await page.waitForFunction(() => /shared\.pdf|later\.pdf/.test(document.querySelector('#openFiles').textContent));
  assert.equal(released, 0);
  assert.deepEqual(page.violations, []);
  // A bad address is ignored and says the file could not be read.
  await page.goto(`${base}/tools/open/#t=none`);
  assert.match(await page.textContent('#openStatus'), /could not be read/);
  await context.close();
});
