/*
 * The app design (app-boot.js, app-shell.js) in a real browser with the app's user agent, and a check that a
 * normal browser gets none of it. Production build and headers, as in tools.e2e.js.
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
const toRegex = source => new RegExp(`^${source.replace(/\./g, '\\.').replace(/\\\.\*/g, '.*').replace(/:(\w+)\*/g, '.*').replace(/:(\w+)/g, '[^/]+')}$`);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const APP = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 SetBecomeGetApp/2';
let server, browser, base;

function serve(req, res) {
  const url = new URL(req.url, 'http://x');
  let pathname = url.pathname;
  const headers = {};
  for (const rule of config.headers) {
    if (!toRegex(rule.source).test(pathname) || (rule.has && !rule.has.every(condition => url.searchParams.has(condition.key)))) continue;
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
  const built = spawnSync(process.execPath, ['build.js'], { cwd: root, encoding: 'utf8', env: { ...process.env, VERCEL: '1', PUBLIC_API_BASE_URL: 'http://127.0.0.1:9/api' } });
  assert.equal(built.status, 0, built.stderr);
  server = http.createServer(serve);
  await new Promise(resolve => server.listen(0, 'localhost', resolve));
  base = `http://localhost:${server.address().port}`;
  browser = await chromium.launch(process.env.E2E_EXECUTABLE ? { executablePath: process.env.E2E_EXECUTABLE, headless: true } : { channel: process.env.E2E_CHANNEL || 'chrome', headless: true });
});
test.after(async () => { await browser?.close(); server?.closeAllConnections?.(); server?.close(); });

const START = { jobs: [], communities: [], notifications: [], boards: [], faqs: [], preparation: [], resources: [] };
const nothing = address => (address === '/bootstrap' ? START : []);
async function open(address, { app = true, mode, api = nothing, init, slowConfig, before } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block', ...(app ? { userAgent: APP, isMobile: true, hasTouch: true } : {}) });
  if (slowConfig) await context.route('**/api-config.js', async route => { await new Promise(resolve => setTimeout(resolve, slowConfig)); await route.continue(); });
  await context.route('http://127.0.0.1:9/api/**', route => {
    const url = new URL(route.request().url());
    route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify({ success: true, data: api(url.pathname.slice(4) + url.search, route.request()) }) });
  });
  if (mode) await context.addInitScript(value => { if (!localStorage.getItem('setbget_app_mode')) localStorage.setItem('setbget_app_mode', value); }, mode);
  if (init) await context.addInitScript(init);
  if (before) await before(context);
  const page = await context.newPage();
  page.problems = [];
  page.asked = [];
  page.on('pageerror', error => page.problems.push(error.message));
  page.on('console', message => { if (/Content Security Policy/i.test(message.text())) page.problems.push(message.text()); });
  page.on('request', request => page.asked.push(request.url()));
  await page.goto(`${base}${address}`);
  return page;
}
const tabs = page => page.locator('.app-menu a').allInnerTexts().then(list => list.map(text => text.trim()));

test('a normal browser gets the website with nothing of the app', async () => {
  for (const address of ['/', '/tools/', '/tools/compress-pdf/', '/typing/']) {
    const page = await open(address, { app: false });
    await page.waitForLoadState('load');
    assert.equal(await page.locator('.app-top, .app-menu, .app-first').count(), 0, address);
    assert.equal(page.asked.some(url => url.includes('/app-shell.')), false, `${address} must not load the app design`);
    assert.equal(await page.locator('.site-header:visible, .paper-page-header:visible').count(), 1, address);
    await page.context().close();
  }
  const page = await open('/services/practice', { app: false });
  await page.waitForURL(`${base}/services`);
  await page.context().close();
});

test('the first question appears once, and each answer opens its own side', async () => {
  const page = await open('/');
  await page.getByRole('button', { name: /Work with files/ }).click();
  await page.waitForURL(`${base}/tools/`);
  assert.deepEqual(await tabs(page), ['Tools', 'All tools', 'My documents', 'More']);
  // The choice is remembered: the start address goes straight to the tools.
  await page.goto(`${base}/`);
  await page.waitForURL(`${base}/tools/`);
  // It can be changed in More.
  await page.locator('.app-menu a').last().click();
  await page.getByRole('button', { name: /Exams and jobs/ }).click();
  await page.waitForURL(`${base}/`);
  await page.waitForSelector('.app-menu');
  assert.deepEqual(await tabs(page), ['Today', 'Jobs', 'Tools', 'Practice', 'More']);
  assert.equal(await page.locator('.app-first').count(), 0);
  assert.deepEqual(page.problems, []);
  await page.context().close();
});

test('a sign-in link still opens the sign-in window for someone who only uses tools', async () => {
  const page = await open('/?auth=login', { mode: 'tools' });
  await page.waitForSelector('.auth-view');
  assert.equal(new URL(page.url()).pathname, '/');
  await page.context().close();
});

test('the tools home shows one view at a time, with search and kinds of tool', async () => {
  const page = await open('/tools/', { mode: 'tools' });
  await page.waitForSelector('#popular:visible');
  assert.equal(await page.locator('#allTools, #myDocs, #offlinePack').filter({ visible: true }).count(), 0);
  await page.getByRole('link', { name: 'All tools' }).last().click();
  await page.waitForSelector('#toolSearch:visible');
  assert.equal(await page.locator('#popular:visible').count(), 0);
  assert.equal(await page.evaluate(() => scrollY), 0);
  await page.locator('.app-kinds').getByRole('tab', { name: 'PDF', exact: true }).click();
  assert.deepEqual(await page.locator('#allTools > .tool-group:visible').evaluateAll(list => list.map(item => item.dataset.category)), ['pdf']);
  await page.locator('.app-kinds').getByRole('tab', { name: 'Other' }).click();
  assert.ok(await page.locator('#allTools .tool-card:visible').count() > 0);
  await page.locator('.app-menu a').nth(2).click();
  await page.waitForSelector('#myDocs:visible');
  await page.locator('.app-menu a').nth(3).click();
  await page.getByRole('link', { name: /Use offline/ }).click();
  await page.waitForSelector('#offlinePack:visible');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(page.problems, []);
  await page.context().close();
});

test('every word of the frame changes with the language', async () => {
  const page = await open('/services', { mode: 'student' });
  await page.locator('.app-language').getByRole('button', { name: 'हिन्दी' }).click();
  await page.waitForFunction(() => document.querySelector('.app-title').textContent === 'और');
  assert.deepEqual(await tabs(page), ['आज', 'नौकरियाँ', 'टूल्स', 'अभ्यास', 'और']);
  await page.context().close();
});

// Stands in for the Android part (SaveFilePlugin.java): it collects the pieces.
const android = () => {
  window.kept = [];
  window.Capacitor = { isPluginAvailable: name => name === 'SaveFile', nativePromise: async (plugin, method, options) => {
    window.kept.push([method, options]);
    return { begin: { id: 'a' }, append: undefined, save: { saved: true, name: 'photo.jpg' }, share: undefined }[method];
  } };
};
async function makeFile(page) {
  const picture = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 700 });
    const paint = canvas.getContext('2d');
    for (let x = 0; x < 600; x += 20) for (let y = 0; y < 700; y += 20) { paint.fillStyle = `hsl(${(x * 7 + y * 3) % 360} 60% 60%)`; paint.fillRect(x, y, 20, 20); }
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.setInputFiles('#resizeFile', { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(picture, 'base64') });
  await page.waitForSelector('.app-dock:visible');
}
test('Save to phone hands the finished file to the Android app, whole', async () => {
  const page = await open('/tools/photo-resize/', { mode: 'tools', init: android });
  await makeFile(page);
  assert.equal(await page.locator('.app-menu:visible').count(), 0);
  await page.getByRole('button', { name: 'Save to phone' }).click();
  await page.waitForSelector('.app-toast');
  const kept = await page.evaluate(() => window.kept);
  assert.deepEqual(kept.map(([method]) => method).filter((method, at, all) => method !== all[at - 1]), ['begin', 'append', 'save']);
  assert.match(kept[0][1].name, /\.jpg$/);
  assert.equal(kept[0][1].type, 'image/jpeg');
  const bytes = Buffer.concat(kept.filter(([method]) => method === 'append').map(([, options]) => Buffer.from(options.data, 'base64')));
  assert.deepEqual([...bytes.subarray(0, 2), ...bytes.subarray(-2)], [0xff, 0xd8, 0xff, 0xd9], 'a whole JPEG');
  await page.getByRole('button', { name: 'Share' }).click();
  await page.waitForFunction(() => window.kept.at(-1)[0] === 'share');
  assert.deepEqual(page.problems, []);
  await page.context().close();
});
test('on iPhone the share sheet takes the file; an old Android app is asked to update', async () => {
  let page = await open('/tools/photo-resize/', { mode: 'tools', init: () => {
    Object.defineProperty(navigator, 'canShare', { value: () => true });
    Object.defineProperty(navigator, 'share', { value: async ({ files }) => { window.sharedName = files[0].name; } });
  } });
  await makeFile(page);
  await page.getByRole('button', { name: 'Save to phone' }).click();
  await page.waitForFunction(() => /\.jpg$/.test(window.sharedName || ''));
  await page.context().close();
  page = await open('/tools/photo-resize/', { mode: 'tools', init: () => { Object.defineProperty(navigator, 'canShare', { value: undefined }); } });
  await makeFile(page);
  await page.getByRole('button', { name: 'Save to phone' }).click();
  await page.waitForSelector('.app-toast a[href="/app/"]');
  await page.context().close();
});

const jobsApi = address => {
  if (address.startsWith('/jobs/public/job-0/related')) return [];
  if (address.startsWith('/jobs/public/')) return { ...JOBS[0], contentDocument: [{ type: 'h2', text: 'Important dates' }, { type: 'p', text: 'Last date: soon.' }, { type: 'h2', text: 'Application fee' }, { type: 'p', text: 'General: 100 rupees.' }] };
  if (address.startsWith('/jobs?')) return JOBS;
  return nothing(address);
};
const JOBS = [0, 1, 2].map(i => ({ _id: String(i + 1).repeat(24), slug: `job-${i}`, title: `Test recruitment ${i}`, organization: 'Test Board', boardName: 'TB', status: 'PUBLISHED', vacancyCount: 10 + i,
  applicationDeadline: new Date(Date.now() + [2, 9, 20][i] * 86400000).toISOString(), publishedAt: new Date(Date.now() - [0, 1, 4][i] * 86400000).toISOString(), officialApplyUrl: 'https://example.org/apply', contentDocument: [] }));

test('Jobs: chips, posted dates on New, nearly-over deadlines in red, filters from the top bar', async () => {
  const page = await open('/jobs', { mode: 'student', api: jobsApi });
  await page.waitForSelector('.public-job-card');
  assert.deepEqual(await page.locator('.app-jobkinds [role="tab"]').allInnerTexts(), ['All', 'New', 'Closing soon', 'Saved']);
  assert.equal(await page.locator('.public-filter-form:visible').count(), 0);
  assert.equal(await page.locator('.public-job-card.is-soon').count(), 1);
  assert.equal(await page.locator('.app-posted').count(), 0);
  await page.getByRole('button', { name: 'Filters' }).click();
  assert.equal(await page.locator('.public-filter-form:visible').count(), 1);
  await page.getByRole('tab', { name: 'New', exact: true }).click();
  await page.waitForURL(/sort=newest/);
  await page.waitForSelector('.app-posted');
  assert.deepEqual(await page.locator('.app-posted').allInnerTexts(), ['posted today', 'posted yesterday', 'posted 4 days ago']);
  assert.equal(await page.locator('.app-jobkinds [aria-selected="true"]').innerText(), 'New');
  await page.getByRole('tab', { name: 'Closing soon' }).click();
  await page.waitForURL(/deadlineBefore=/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(page.problems, []);
  await page.context().close();
});
test('A job: summary first, sections fold, Apply stays at the bottom, save and share in the top bar', async () => {
  const page = await open('/jobs/job-0', { mode: 'student', api: jobsApi });
  await page.waitForSelector('.app-fold');
  assert.equal(await page.locator('.app-title').innerText(), 'Job details');
  assert.equal(await page.locator('.app-apply a').innerText(), 'Apply on Official Website ↗');
  assert.equal(await page.locator('.app-menu:visible').count(), 0);
  assert.deepEqual(await page.locator('.app-fold').evaluateAll(list => list.map(item => item.classList.contains('is-folded'))), [false, true]);
  await page.locator('.app-fold > h2').nth(1).click();
  assert.equal(await page.locator('.app-fold.is-folded').count(), 0);
  assert.equal(await page.getByRole('button', { name: /Save job|Share job/ }).count(), 2);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(page.problems, []);
  await page.context().close();
});

const NOTES = [{ _id: 'a', user: 'u', read: false, title: 'Test job closes in 2 days', message: 'Apply soon.', createdAt: new Date().toISOString(), relatedJob: { _id: '1'.repeat(24), slug: 'job-0' } },
  { _id: 'b', user: 'u', read: true, title: 'An older alert', createdAt: new Date(Date.now() - 4 * 86400000).toISOString() }];
const homeApi = address => {
  if (address.startsWith('/jobs?')) return address.includes('limit=1&') ? [JOBS[0]] : JOBS;
  if (address.startsWith('/notifications/unread-count')) return { count: 1 };
  if (address.startsWith('/notifications?')) return NOTES;
  if (address.startsWith('/users/me')) return { user: { name: 'Asha Verma', email: 'asha@example.org' } };
  if (address.startsWith('/saved-jobs')) return JOBS;
  return nothing(address);
};
const signedIn = () => localStorage.setItem('sbg-signed-in', '1');
test('Today: closing soon, New jobs shortcut, quick start, and a dot on the bell', async () => {
  const page = await open('/', { mode: 'student', api: homeApi, init: signedIn });
  await page.waitForSelector('.app-card-link');
  assert.match(await page.locator('.app-screen').innerText(), /Test recruitment 0[\s\S]*2 days left/);
  assert.match(await page.locator('.app-screen').innerText(), /2 posted since yesterday/);
  assert.equal(await page.locator('.app-tile').count(), 4);
  await page.waitForSelector('.app-icon.has-dot');
  await page.getByRole('link', { name: /New jobs/ }).click();
  await page.waitForURL(/sort=newest/);
  assert.deepEqual(page.problems, []);
  await page.context().close();
});
test('Alerts: groups, unread filter, mark all read; a job alert opens the job', async () => {
  const page = await open('/notifications', { mode: 'student', api: homeApi, init: signedIn });
  await page.waitForSelector('.app-dot');
  assert.deepEqual(await page.locator('.app-h').allInnerTexts(), ['Today', 'Earlier']);
  await page.getByRole('tab', { name: 'Unread' }).click();
  assert.equal(await page.locator('.app-card').count(), 1);
  await page.getByRole('button', { name: 'Mark all read' }).click();
  await page.waitForSelector('.app-note');
  assert.equal(await page.locator('.app-dot').count(), 0);
  await page.getByRole('tab', { name: 'All', exact: true }).click();
  await page.getByRole('link', { name: /Test job closes/ }).click();
  await page.waitForURL(/\/jobs\/job-0/);
  await page.context().close();
});
test('Profile: name, counts, rows; and a sign-in card when signed out', async () => {
  let page = await open('/dashboard', { mode: 'student', api: homeApi, init: signedIn });
  await page.waitForSelector('.app-stat');
  assert.match(await page.locator('.app-screen').innerText(), /Asha Verma[\s\S]*3[\s\S]*Saved jobs[\s\S]*Sign out/);
  await page.context().close();
  page = await open('/dashboard', { mode: 'student' });
  await page.waitForSelector('.app-card a.app-main');
  assert.match(await page.locator('.app-card a.app-main').getAttribute('href'), /^\/\?auth=login&returnTo=%2Fdashboard$/);
  await page.context().close();
});

test('The top bar stays put while scrolling, and Today and Alerts ask the API named in api-config.js', async () => {
  const page = await open('/tools/photo-background/', { mode: 'tools' });
  await page.waitForSelector('.app-top');
  await page.evaluate(() => scrollTo(0, 400));
  assert.equal(await page.locator('.app-top').evaluate(bar => Math.round(bar.getBoundingClientRect().top)), 0);
  assert.equal(await page.locator('.app-top').evaluate(bar => getComputedStyle(bar).position), 'fixed');
  await page.context().close();
  // app-shell.js can run before api-config.js: the address must be read when used, not when the file loads.
  const late = await open('/', { mode: 'student', api: homeApi, slowConfig: 600 });
  await late.waitForSelector('.app-card-link');
  assert.ok(late.asked.some(url => url.startsWith('http://127.0.0.1:9/api/jobs')), 'the API address from api-config.js is used');
  assert.equal(late.asked.some(url => url.startsWith(`${base}/api/`)), false, 'never this site\'s own /api');
  await late.context().close();
});

test('Sign-in card: the button has words you can see; the website does not flash before the app screen', async () => {
  const page = await open('/dashboard', { mode: 'student' });
  const button = page.locator('.app-card a.app-main');
  await button.waitFor();
  const [color, background] = await button.evaluate(item => [getComputedStyle(item).color, getComputedStyle(item).backgroundColor]);
  assert.notEqual(color, background, 'text and background must differ');
  assert.equal(await button.innerText(), 'Sign in');
  await page.context().close();
  // The home page's own content must never be visible while the app's screen is still loading.
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, userAgent: APP, isMobile: true, serviceWorkers: 'block' });
  await context.route('**/app-shell.js*', async route => { await new Promise(resolve => setTimeout(resolve, 800)); await route.continue(); });
  await context.addInitScript(() => localStorage.setItem('setbget_app_mode', 'student'));
  const slow = await context.newPage();
  await slow.goto(`${base}/`, { waitUntil: 'commit' });
  await slow.waitForSelector('#home', { state: 'attached' });
  assert.equal(await slow.evaluate(() => getComputedStyle(document.body).visibility), 'hidden');
  await slow.waitForSelector('.app-top');
  assert.equal(await slow.evaluate(() => getComputedStyle(document.body).visibility), 'visible');
  await context.close();
});

test('An expired session is renewed once, even when several requests find it expired together', async () => {
  let renewed = false, renewals = 0;
  const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const page = await open('/dashboard', { mode: 'student', api: homeApi, init: signedIn, before: async context => {
    await context.route('http://127.0.0.1:9/api/**', route => {
      const request = route.request(), url = new URL(request.url()), address = url.pathname.slice(4) + url.search;
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (address === '/auth/refresh') { renewals++; return setTimeout(() => { if (renewals === 1) renewed = true; route.fulfill({ status: renewed ? 200 : 401, contentType: 'application/json', headers: cors, body: JSON.stringify({ success: renewed }) }); }, 150); }
      if (!renewed && (address.startsWith('/users/me') || address.startsWith('/notifications/unread-count'))) return route.fulfill({ status: 401, contentType: 'application/json', headers: cors, body: JSON.stringify({ success: false }) });
      route.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ success: true, data: homeApi(address) }) });
    });
  } });
  await page.waitForSelector('.app-stat');
  assert.equal(renewals, 1, 'the session is renewed exactly once');
  assert.equal(await page.locator('.app-card a.app-main').count(), 0, 'not shown as signed out');
  await page.context().close();
});

test('A job shows a placeholder card while it loads', async () => {
  const page = await open('/jobs/job-0', { mode: 'student', before: context => context.route('http://127.0.0.1:9/api/jobs/public/**', () => {}) });
  await page.waitForSelector('.app-top');
  await page.waitForTimeout(600);
  const box = await page.evaluate(() => { const root = document.querySelector('#jobDetailRoot'); const style = getComputedStyle(root, '::before'); return { shown: !root.hidden, height: style.height, content: style.content }; });
  assert.equal(box.shown, true);
  assert.equal(box.height, '170px');
  await page.context().close();
});

test('No pills: choices are tabs, a joined bar or a picker, in the app and on the pages it reaches', async () => {
  // Compress PDF: three strengths are a joined bar, the preset limits are a picker that opens a list.
  const page = await open('/tools/compress-pdf/', { mode: 'tools' });
  await page.waitForSelector('.sel-bar');
  assert.equal(await page.locator('.sel-bar > button').count(), 3);
  const row = page.locator('.app-pickrow').first();
  assert.match(await row.innerText(), /Common upload limits/);
  await row.click();
  await page.getByRole('button', { name: '200 KB' }).click();
  assert.equal(await page.locator('#compressTarget').inputValue(), '200');
  await page.waitForSelector('.app-over', { state: 'detached' });
  // No control anywhere is pill-shaped any more.
  const pills = await page.evaluate(() => [...document.querySelectorAll('button, a')].filter(item => {
    const box = item.getBoundingClientRect(), style = getComputedStyle(item);
    return box.width > 30 && box.height > 28 && box.height < 56 && box.width < 260 && parseFloat(style.borderRadius) >= 16 && (parseFloat(style.borderTopWidth) >= 1 || style.backgroundColor !== 'rgba(0, 0, 0, 0)') && !item.closest('.app-top, .app-menu');
  }).map(item => item.className));
  assert.deepEqual(pills, []);
  await page.context().close();
});

test('Jobs in the app shows its list without waiting for the signed-in user lookup', async () => {
  const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const page = await open('/jobs', { mode: 'student', api: jobsApi, init: signedIn, before: async context => {
    // A slow, cold server: signed-in requests take four seconds.
    await context.route('http://127.0.0.1:9/api/**', async route => {
      const request = route.request(), url = new URL(request.url()), address = url.pathname.slice(4) + url.search;
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (address.startsWith('/users/me') || address.startsWith('/notifications/unread-count')) { await new Promise(resolve => setTimeout(resolve, 4000)); return route.fulfill({ status: 401, contentType: 'application/json', headers: cors, body: '{"success":false}' }); }
      route.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ success: true, data: jobsApi(address), pagination: { page: 1, limit: 20, total: 3, pages: 1 } }) });
    });
  } });
  await page.waitForSelector('.public-job-card', { timeout: 2500 });
  assert.equal(await page.locator('.public-job-card').count(), 3);
  await page.context().close();
});

function smallPdf() {
  const stream = 'BT /F1 18 Tf 20 100 Td (Marksheet 412) Tj ET';
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${stream.length}>>stream\n${stream}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => { const at = body.length; body += `${index + 1} 0 obj${object}endobj\n`; return at; });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(at => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return { name: 'marksheet.pdf', mimeType: 'application/pdf', buffer: Buffer.from(body, 'latin1') };
}
test('A PDF viewer has Edit: in the top bar in the app, listing the editors, and the file arrives open', async () => {
  const page = await open('/tools/pdf-viewer/', { mode: 'tools' });
  await page.waitForSelector('.app-top');
  assert.equal(await page.locator('.app-edit').count(), 0, 'no Edit before a file is chosen');
  await page.setInputFiles('#vwFile', smallPdf());
  await page.waitForSelector('.app-edit');
  await page.locator('.app-edit').click();
  const rows = await page.locator('.edit-row strong').allInnerTexts();
  assert.equal(rows.length, 6);
  await page.locator('.edit-row').first().click();
  await page.waitForURL(/\/tools\/edit-pdf-text\//);
  await page.waitForFunction(() => /marksheet\.pdf/.test(document.body.innerText), null, { timeout: 15000 });
  assert.deepEqual(page.problems.filter(text => !/Failed to load resource/.test(text)), []);
  await page.context().close();
});
test('On the website the viewer has a plain Edit button, and no top bar of the app', async () => {
  const page = await open('/tools/pdf-viewer/', { app: false });
  await page.waitForSelector('#vwFile', { state: 'attached' });
  assert.equal(await page.locator('#editFile:visible').count(), 0);
  await page.setInputFiles('#vwFile', smallPdf());
  await page.waitForSelector('#editFile:visible');
  assert.equal(await page.locator('.app-top').count(), 0);
  await page.context().close();
});

async function studioPicture(page) {
  const base64 = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 800, height: 600 });
    const paint = canvas.getContext('2d');
    for (let x = 0; x < 800; x += 10) for (let y = 0; y < 600; y += 10) { paint.fillStyle = `hsl(${(x * 0.4 + y * 0.2) % 360} 55% ${35 + ((x + y) % 40)}%)`; paint.fillRect(x, y, 10, 10); }
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.setInputFiles('#psFile', { name: 'family.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') });
  await page.waitForSelector('#psStudio:not([hidden])');
  await page.waitForFunction(() => document.querySelector('#psSize').textContent.includes('800'));
}
const studioSize = async (page, want) => { if (want) await page.waitForFunction(text => document.querySelector('#psSize').textContent === text, want, { timeout: 5000 }).catch(() => {}); return page.locator('#psSize').innerText(); };
const meanOfView = page => page.evaluate(() => { const c = document.querySelector('#psView'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4 * 3); });

test('Photo studio: tone, shape, turn, text, drawing, undo, and saving under a size', async () => {
  const page = await open('/tools/photo-studio/', { mode: 'tools' });
  await studioPicture(page);
  assert.equal(await studioSize(page), '800 × 600 px');
  // Shape: 3:4 as large as fits, chosen from the shape list.
  await page.locator('#psShapeRow').click();
  await page.getByRole('button', { name: '3:4 form photo' }).click();
  assert.equal(await studioSize(page, '3 : 4 · 450 × 600 px'), '3 : 4 · 450 × 600 px');
  // Turning swaps the shape and resets the frame.
  await page.locator('#psRotR').click();
  assert.equal(await studioSize(page, '600 × 800 px'), '600 × 800 px');
  await page.locator('#psUndo').click();
  assert.equal(await studioSize(page, '3 : 4 · 450 × 600 px'), '3 : 4 · 450 × 600 px');
  // Light: more exposure makes the picture brighter, and undo takes it back exactly.
  await page.locator('[data-ps-tool="adjust"]').click();
  await page.waitForTimeout(300);
  const before = await meanOfView(page);
  await page.locator('[data-adj="exposure"]').evaluate(input => { input.value = 60; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(250);
  const brighter = await meanOfView(page);
  assert.ok(brighter > before + 15, `${brighter} vs ${before}`);
  await page.locator('#psUndo').click();
  await page.waitForTimeout(250);
  assert.ok(Math.abs(await meanOfView(page) - before) < 1);
  // A filter, text and a drawing are edits too.
  await page.locator('[data-ps-tool="filters"]').click();
  await page.locator('.studio-filter[data-filter="mono"]').click();
  await page.waitForTimeout(250);
  assert.ok(await page.evaluate(() => window.SetBGetStudioState.doc.filter.id === 'mono'));
  await page.locator('[data-ps-tool="text"]').click();
  await page.locator('#psAddText').click();
  await page.locator('#psTextInput').fill('Asha Roy');
  assert.equal(await page.evaluate(() => window.SetBGetStudioState.doc.layers.find(l => l.type === 'text').text), 'Asha Roy');
  await page.locator('[data-ps-tool="draw"]').click();
  await page.waitForTimeout(300);
  const box = await page.locator('#psOverlay').boundingBox();
  await page.mouse.move(box.x + 40, box.y + 40); await page.mouse.down(); await page.mouse.move(box.x + 120, box.y + 90, { steps: 6 }); await page.mouse.up();
  assert.equal(await page.evaluate(() => window.SetBGetStudioState.doc.layers.filter(l => l.type === 'paint').reduce((n, l) => n + l.strokes.length, 0)), 1);
  // Save under 12 KB, at 120 wide (the height follows). The source is a PNG, which a size limit turns into a JPG.
  await page.locator('[data-ps-tool="export"]').click();
  await page.locator('#psExpW').fill('120');
  await page.locator('#psExpW').dispatchEvent('input');
  assert.equal(await page.locator('#psExpH').inputValue(), '160');
  await page.locator('#psKeep').fill('12');
  await page.locator('#psRun').click();
  await page.waitForSelector('#psDownload:not([hidden])', { state: 'attached', timeout: 20000 });
  const saved = await page.evaluate(() => { const blob = window.SetBGetToolKit.resultBlob('photoStudio'); return { size: blob.size, type: blob.type }; });
  assert.equal(saved.type, 'image/jpeg');
  assert.ok(saved.size <= 12 * 1024, `${saved.size} bytes`);
  assert.deepEqual(page.problems.filter(text => !/Failed to load resource|va\.vercel/.test(text)), []);
  await page.context().close();
});
test('Photo studio: the tone curve moves a tone and a point can be removed', async () => {
  const page = await open('/tools/photo-studio/', { mode: 'tools' });
  await studioPicture(page);
  await page.locator('[data-ps-tool="adjust"]').click();
  await page.getByRole('button', { name: 'Curves' }).click();
  await page.waitForTimeout(250);
  await page.evaluate(() => document.querySelector('#psCurve').scrollIntoView({ block: 'end' }));
  const before = await meanOfView(page);
  const box = await page.locator('#psCurve').boundingBox();
  // Drag the middle of the line upwards: a brighter picture.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 4, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => window.SetBGetStudioState.doc.curve.length), 3);
  assert.ok(await meanOfView(page) > before + 10);
  // Drag it out of the box: it is removed.
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 4 };
  await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.move(box.x + box.width + 60, at.y, { steps: 5 }); await page.mouse.up();
  assert.equal(await page.evaluate(() => window.SetBGetStudioState.doc.curve.length), 2);
  await page.context().close();
});

const layerNames = page => page.locator('.studio-name b').allInnerTexts();
test('Photo studio layers: text and drawings are layers that can be hidden, moved, copied, blended and removed', async () => {
  const page = await open('/tools/photo-studio/', { mode: 'tools' });
  await studioPicture(page);
  await page.locator('[data-ps-tool="text"]').click();
  await page.locator('#psAddText').click();
  await page.locator('#psTextInput').fill('Asha');
  await page.locator('[data-ps-tool="draw"]').click();
  await page.waitForTimeout(300);
  const box = await page.locator('#psOverlay').boundingBox();
  await page.mouse.move(box.x + 30, box.y + 30); await page.mouse.down(); await page.mouse.move(box.x + 90, box.y + 70, { steps: 5 }); await page.mouse.up();
  await page.locator('[data-ps-tool="layers"]').click();
  assert.deepEqual(await layerNames(page), ['Drawing', 'Text', 'Photo'], 'newest on top, the picture at the bottom');
  assert.equal(await page.locator('#psLayerDelete').isDisabled(), false);
  // Hide the text layer: it is gone from the drawn picture but stays in the list.
  await page.getByRole('button', { name: 'Hide Text' }).click();
  assert.equal(await page.evaluate(() => window.SetBGetStudioState.doc.layers.find(l => l.type === 'text').visible), false);
  await page.getByRole('button', { name: 'Show Text' }).click();
  // Drag the drawing by its handle below the text.
  const grip = await page.locator('.studio-layer').first().locator('.studio-grip').boundingBox();
  const lower = await page.locator('.studio-layer').nth(1).boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2); await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2, lower.y + lower.height - 6, { steps: 8 }); await page.mouse.up();
  assert.deepEqual(await layerNames(page), ['Text', 'Drawing', 'Photo']);
  // Opacity and blend belong to the chosen layer.
  await page.locator('#psLayerOpacity').evaluate(input => { input.value = 40; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.locator('#psBlendRow').click();
  await page.getByRole('button', { name: 'Darken' }).click();
  const chosen = await page.evaluate(() => { const s = window.SetBGetStudioState; const layer = s.doc.layers.find(l => l.id === s.sel); return [layer.type, layer.opacity, layer.blend]; });
  assert.deepEqual(chosen, ['paint', 0.4, 'multiply']);
  // Copy, then delete the copy; the picture cannot be deleted or copied.
  await page.locator('#psLayerCopy').click();
  assert.deepEqual(await layerNames(page), ['Text', 'Drawing 2', 'Drawing', 'Photo']);
  await page.locator('#psLayerDelete').click();
  assert.deepEqual(await layerNames(page), ['Text', 'Drawing', 'Photo']);
  await page.locator('.studio-pick').last().click();
  assert.equal(await page.locator('#psLayerDelete').isDisabled(), true);
  assert.equal(await page.locator('#psLayerCopy').isDisabled(), true);
  // Undo walks back through the changes.
  for (let i = 0; i < 3; i++) await page.locator('#psUndo').click();
  assert.deepEqual(await layerNames(page), ['Text', 'Drawing', 'Photo'].slice(0, 3));
  assert.deepEqual(page.problems.filter(text => !/Failed to load resource|va\.vercel/.test(text)), []);
  await page.context().close();
});
test('Photo studio cut-out: the person goes on their own layer, the background can change, and a transparent PNG is saved', async () => {
  const page = await open('/tools/photo-studio/', { mode: 'tools' });
  const base64 = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 520 });
    const c = canvas.getContext('2d');
    c.fillStyle = '#b03030'; c.fillRect(0, 0, 400, 520);
    c.fillStyle = '#e0b090'; c.beginPath(); c.ellipse(200, 190, 85, 110, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#233a6b'; c.beginPath(); c.moveTo(40, 520); c.quadraticCurveTo(200, 270, 360, 520); c.fill();
    return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  });
  await page.setInputFiles('#psFile', { name: 'me.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') });
  await page.waitForSelector('#psStudio:not([hidden])');
  await page.locator('[data-ps-tool="cut"]').click();
  assert.equal(await page.locator('#psCutTools:visible').count(), 0, 'background choices appear after the person is found');
  await page.locator('#psFind').click();
  await page.waitForFunction(() => !document.querySelector('#psCutOut').disabled, null, { timeout: 150000 });
  assert.equal(await page.locator('#psCutTools:visible').count(), 0, 'nothing is cut until Cut out is tapped');
  await page.locator('#psCutOut').click();
  await page.waitForSelector('#psCutTools:not([hidden])');
  await page.locator('[data-ps-tool="layers"]').click();
  assert.deepEqual(await layerNames(page), ['Person', 'Photo']);
  await page.locator('[data-ps-tool="cut"]').click();
  await page.getByRole('button', { name: 'White' }).click();
  await page.waitForTimeout(400);
  const corner = () => page.evaluate(() => [...document.querySelector('#psView').getContext('2d').getImageData(3, 3, 1, 1).data]);
  const close = (got, want) => got.every((value, i) => Math.abs(value - want[i]) <= 3);
  assert.ok(close(await corner(), [255, 255, 255, 255]), 'the wall behind the person is white');
  await page.getByRole('button', { name: 'Light blue' }).click();
  await page.waitForTimeout(400);
  assert.ok(close(await corner(), [0xcf, 0xe3, 0xf7, 255]), 'light blue');
  // Transparent, saved as PNG: the corner of the saved file has no colour.
  await page.getByRole('button', { name: 'Transparent' }).click();
  await page.locator('[data-ps-tool="export"]').click();
  await page.locator('#psFormat [data-type="image/png"]').click();
  await page.locator('#psRun').click();
  await page.waitForSelector('#psDownload:not([hidden])', { state: 'attached', timeout: 30000 });
  const alpha = await page.evaluate(async () => {
    const blob = window.SetBGetToolKit.resultBlob('photoStudio');
    const bitmap = await createImageBitmap(blob);
    const canvas = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height });
    const c = canvas.getContext('2d'); c.drawImage(bitmap, 0, 0);
    return { type: blob.type, corner: c.getImageData(2, 2, 1, 1).data[3], centre: c.getImageData(200, 190, 1, 1).data[3] };
  });
  assert.equal(alpha.type, 'image/png');
  assert.equal(alpha.corner, 0, 'the background is transparent');
  assert.ok(alpha.centre > 200, 'the person is kept');
  // Nothing about the photo left the phone.
  assert.ok(page.asked.every(url => url.startsWith(base) || url.startsWith('blob:') || url.startsWith('data:') || url.includes('127.0.0.1:9') || url.includes('vercel')));
  await page.context().close();
});

test('Photo studio layers: two drawings can be merged into one', async () => {
  const page = await open('/tools/photo-studio/', { mode: 'tools' });
  await studioPicture(page);
  await page.locator('[data-ps-tool="draw"]').click();
  await page.waitForTimeout(300);
  const box = await page.locator('#psOverlay').boundingBox();
  const stroke = async (dx) => { await page.mouse.move(box.x + dx, box.y + 30); await page.mouse.down(); await page.mouse.move(box.x + dx + 40, box.y + 60, { steps: 4 }); await page.mouse.up(); };
  await stroke(20);
  await page.locator('[data-ps-tool="layers"]').click();
  await page.locator('#psLayerAdd').click();
  await page.locator('[data-ps-tool="draw"]').click();
  await page.waitForTimeout(200);
  await stroke(90);
  await page.locator('[data-ps-tool="layers"]').click();
  assert.deepEqual(await layerNames(page), ['Drawing 2', 'Drawing', 'Photo']);
  assert.equal(await page.locator('#psLayerMerge').isDisabled(), false);
  await page.locator('#psLayerMerge').click();
  assert.deepEqual(await layerNames(page), ['Drawing', 'Photo']);
  assert.equal(await page.evaluate(() => window.SetBGetStudioState.doc.layers.find(l => l.type === 'paint').strokes.length), 2);
  await page.locator('#psUndo').click();
  assert.deepEqual(await layerNames(page), ['Drawing 2', 'Drawing', 'Photo']);
  await page.context().close();
});
