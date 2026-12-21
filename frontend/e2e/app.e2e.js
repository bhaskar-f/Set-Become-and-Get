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
test('Back returns to the page before with its file; an x on the file line starts again without it', async () => {
  const page = await open('/tools/pdf-viewer/', { mode: 'tools' });
  await page.waitForSelector('.app-top');
  assert.equal(await page.locator('.drop-clear:visible').count(), 0, 'no x before a file is chosen');
  await page.setInputFiles('#vwFile', smallPdf());
  await page.waitForSelector('#vwInfo:visible');
  await page.locator('.app-edit').click();
  await page.locator('.edit-row').first().click();
  await page.waitForURL(/\/tools\/edit-pdf-text\//);
  await page.waitForFunction(() => /marksheet\.pdf/.test(document.body.innerText), null, { timeout: 15000 });
  await page.goBack();
  await page.waitForURL(/\/tools\/pdf-viewer\//);
  await page.waitForFunction(() => /marksheet\.pdf/.test(document.querySelector('#vwInfo')?.textContent || ''), null, { timeout: 15000 });
  // Also when the page is loaded again (the phone's web view does not keep pages in memory).
  await page.reload();
  await page.waitForFunction(() => /marksheet\.pdf/.test(document.querySelector('#vwInfo')?.textContent || ''), null, { timeout: 15000 });
  await page.locator('.drop-clear').click();
  await page.waitForSelector('#vwEmpty:visible');
  assert.equal(await page.locator('#vwInfo:visible').count(), 0);
  await page.reload();
  await page.waitForSelector('#vwEmpty:visible');
  assert.equal(await page.locator('#vwInfo:visible').count(), 0, 'a removed file does not come back');
  assert.deepEqual(page.problems.filter(text => !/Failed to load resource/.test(text)), []);
  await page.context().close();
});
test('The simple photo editor is gone: its address opens the photo editor, and no tab or list shows it', async () => {
  const page = await open('/tools/photo-studio/', { mode: 'tools' });
  assert.equal(await page.locator('.tool-family a[href*="photo-editor"]').count(), 0);
  assert.equal(await page.evaluate(() => !window.SetBGetToolList.find('photo-editor')), true);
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

/* ---------- Photo editor. Every tool of the approved mockup is used here the way a person would use it. ---------- */
async function studioPicture(page, draw) {
  const base64 = await page.evaluate(code => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 800, height: 600 });
    const paint = canvas.getContext('2d');
    if (code) new Map([['plain', () => { const g = paint.createLinearGradient(0, 0, 800, 0); g.addColorStop(0, '#c89878'); g.addColorStop(1, '#d8a888'); paint.fillStyle = g; paint.fillRect(0, 0, 800, 600); }], ['spot', () => { paint.fillStyle = '#c89878'; paint.fillRect(0, 0, 800, 600); paint.fillStyle = '#501010'; paint.beginPath(); paint.arc(400, 300, 12, 0, 7); paint.fill(); }], ['halves', () => { paint.fillStyle = '#c03030'; paint.fillRect(0, 0, 400, 600); paint.fillStyle = '#3050c0'; paint.fillRect(400, 0, 400, 600); }]]).get(code)();
    else for (let x = 0; x < 800; x += 10) for (let y = 0; y < 600; y += 10) { paint.fillStyle = `hsl(${(x * 0.4 + y * 0.2) % 360} 55% ${35 + ((x + y) % 40)}%)`; paint.fillRect(x, y, 10, 10); }
    return canvas.toDataURL('image/png').split(',')[1];
  }, draw);
  await page.setInputFiles('#psFile', { name: 'family.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') });
  await page.waitForSelector('#psStudio:not([hidden])');
  await settle(page);
}
const settle = page => page.evaluate(() => new Promise(done => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(done)), 60)));
const studio = (page, read) => page.evaluate(code => new Function('s', `return (${code})(s)`)(window.SetBGetStudioState), read.toString());
const openStudio = async (draw, options = {}) => { const page = await open('/tools/photo-studio/', { mode: 'tools', init: () => { navigator.share = async () => {}; }, ...options }); await studioPicture(page, draw); return page; };
const tool = async (page, name) => { await page.locator(`#psStudio [data-ps-tool="${name}"]`).click(); await settle(page); };
const act = async (page, name, value) => { await page.locator(`#psStudio [data-act="${name}"]${value === undefined ? '' : `[data-v="${value}"]`}`).first().click(); await settle(page); };
const apply = page => act(page, 'apply');
const slide = async (page, key, value) => { await page.locator(`[data-slide="${key}"]`).evaluate((input, v) => { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }, value); await settle(page); };
// Places are given as parts of the picture (0 to 1), so the same test works at every screen size.
const place = async (page, [x, y]) => { const box = await page.locator('#psView').boundingBox(); return [box.x + box.width * x, box.y + box.height * y]; };
const drag = async (page, ...points) => { const at = []; for (const p of points) at.push(await place(page, p)); await page.mouse.move(...at[0]); await page.mouse.down(); for (const p of at.slice(1)) await page.mouse.move(...p, { steps: 6 }); await page.mouse.up(); await settle(page); };
const tapAt = async (page, p) => { await page.mouse.click(...await place(page, p)); await settle(page); };
const pixel = (page, [x, y]) => page.evaluate(([px, py]) => { const c = document.querySelector('#psView'); return [...c.getContext('2d').getImageData(Math.floor(c.width * px), Math.floor(c.height * py), 1, 1).data].slice(0, 3); }, [x, y]);
const like = (got, want, by = 6) => got.every((value, i) => Math.abs(value - want[i]) <= by);
const meanOfView = page => page.evaluate(() => { const c = document.querySelector('#psView'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4 * 3); });
const layerNames = page => page.locator('#psStudio .la .nm b').allInnerTexts();
const saveFile = async (page, again = true) => {
  await page.waitForFunction(() => /KB/.test(document.querySelector('#psKb')?.textContent || ''), null, { timeout: 30000 });
  await page.locator('#psRun').click();
  // Once saved, the save screen closes and the picture shows again.
  await page.waitForFunction(() => window.SetBGetToolKit.resultBlob('photoStudio') && window.SetBGetStudioState.tool === 'home' && !window.SetBGetStudioState.busy, null, { timeout: 30000 });
  const result = await page.evaluate(async () => {
    const blob = window.SetBGetToolKit.resultBlob('photoStudio');
    const made = { size: blob.size, type: blob.type, name: document.querySelector('#psDownload').download };
    if (blob.type === 'application/pdf') return { ...made, head: await blob.slice(0, 5).text() };
    const bitmap = await createImageBitmap(blob), c = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height }).getContext('2d');
    c.drawImage(bitmap, 0, 0);
    return { ...made, w: bitmap.width, h: bitmap.height, corner: [...c.getImageData(2, 2, 1, 1).data], centre: [...c.getImageData(bitmap.width / 2, bitmap.height / 2, 1, 1).data] };
  });
  // It is opened again for the next save.
  if (again) { await page.locator('#psExportTop').click(); await settle(page); }
  return result;
};
const done = async page => { assert.deepEqual(page.problems.filter(text => !/Failed to load resource|va\.vercel/.test(text)), []); await page.context().close(); };

test('Photo editor: the shape, turning, straightening, mirror and typed sizes', async () => {
  const page = await openStudio();
  await tool(page, 'crop');
  assert.equal(await page.locator('#psSize').innerText(), '800 × 600 px');
  await act(page, 'ratio', '34');
  assert.equal(await page.locator('#psSize').innerText(), '450 × 600 px');
  assert.equal(await page.locator('#psOutW').inputValue(), '450');
  await act(page, 'turn');
  assert.deepEqual(await studio(page, s => [s.doc.rotate, s.doc.crop.ratio > 1]), [3, true], 'a quarter turn also turns the shape');
  await page.locator('#psUndo').click();
  assert.deepEqual(await studio(page, s => [s.doc.rotate, s.doc.crop.ratio]), [0, 0.75]);
  // With the lock closed, one side follows the other; with it open, the shape changes.
  await page.locator('#psOutW').fill('300');
  assert.equal(await page.locator('#psOutH').inputValue(), '400');
  await act(page, 'lock');
  await page.locator('#psOutW').fill('500'); await page.locator('#psOutH').fill('250'); await page.locator('#psOutH').press('Enter');
  assert.equal(await studio(page, s => Math.round(s.doc.crop.ratio * 100)), 200);
  // Centimetres, at 300 dots per inch.
  await page.locator('[data-act="unit"]').click();
  await page.locator('.edit-sheet .edit-row').nth(1).click();
  assert.equal(await page.locator('#psOutW').inputValue(), '4.23');
  // The ruler turns the picture by dragging, and the mirror flips it.
  const dial = await page.locator('#psDial').boundingBox();
  await page.mouse.move(dial.x + dial.width / 2, dial.y + 10); await page.mouse.down(); await page.mouse.move(dial.x + dial.width / 2 - 40, dial.y + 10, { steps: 5 }); await page.mouse.up();
  const turned = await studio(page, s => s.doc.straighten);
  assert.ok(turned > 4 && turned < 25, `${turned}°`);
  await act(page, 'mirror');
  assert.equal(await studio(page, s => s.doc.flipH), true);
  // A corner can be dragged with the free shape.
  await act(page, 'ratio', 'free');
  await drag(page, [1, 1], [0.6, 0.5]);
  assert.ok(await studio(page, s => Math.abs(s.doc.crop.w - 0.6) < 0.03 && Math.abs(s.doc.crop.h - 0.5) < 0.03));
  // Applying makes one step of Undo.
  await apply(page);
  assert.equal(await studio(page, s => s.past.length), 1);
  await page.locator('#psUndo').click();
  assert.equal(await studio(page, s => s.doc.crop), null);
  await done(page);
});
test('Photo editor: light, colour, detail and curves; Cancel takes a tool back; Compare shows the original', async () => {
  const page = await openStudio();
  const start = await meanOfView(page);
  await tool(page, 'adjust');
  await act(page, 'adj', 'exposure'); await slide(page, 'adjust', 60);
  assert.ok(await meanOfView(page) > start + 15);
  await page.locator('#psUndo').click(); await settle(page);
  await slide(page, 'adjust', 60);
  for (const key of ['contrast', 'highlights', 'shadows', 'whites', 'blacks']) { await act(page, 'adj', key); const was = await meanOfView(page); await slide(page, 'adjust', -60); assert.notEqual(await meanOfView(page), was, key); }
  await act(page, 'adjTab', 'colour');
  for (const key of ['saturation', 'vibrance', 'warmth', 'tint']) { await act(page, 'adj', key); const was = await pixel(page, [0.5, 0.5]); await slide(page, 'adjust', 70); assert.notDeepEqual(await pixel(page, [0.5, 0.5]), was, key); }
  await act(page, 'adjTab', 'detail');
  for (const key of ['sharpen', 'clarity', 'vignette']) { await act(page, 'adj', key); const was = await page.evaluate(() => document.querySelector('#psView').toDataURL()); await slide(page, 'adjust', 80); assert.notEqual(await page.evaluate(() => document.querySelector('#psView').toDataURL()), was, key); }
  await act(page, 'cancel');
  assert.ok(Math.abs(await meanOfView(page) - start) < 1, 'cancelled');
  // Curves, on the picture: a point is made by dragging, its numbers show, and dragging it out removes it.
  await tool(page, 'adjust'); await act(page, 'adjTab', 'curves');
  const stage = await page.locator('#psStage').boundingBox(), n = 0.722 * Math.min(stage.width, stage.height), x = stage.x + stage.width / 2, y = stage.y + stage.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - n / 4, { steps: 5 }); await page.mouse.up(); await settle(page);
  assert.equal(await studio(page, s => s.doc.curves.all.length), 3);
  assert.match(await page.locator('#psInOut').innerText(), /In 12\d.*Out 19\d/);
  assert.ok(await meanOfView(page) > start + 10);
  await page.mouse.move(x, y - n / 4); await page.mouse.down(); await page.mouse.move(x + n, y - n / 4, { steps: 5 }); await page.mouse.up(); await settle(page);
  assert.equal(await studio(page, s => s.doc.curves.all.length), 2);
  // One channel only: more red.
  await act(page, 'channel', 'r');
  const red = (await pixel(page, [0.3, 0.3]))[0];
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - n / 3, { steps: 5 }); await page.mouse.up(); await settle(page);
  assert.ok((await pixel(page, [0.3, 0.3]))[0] >= red && await studio(page, s => s.doc.curves.r.length === 3 && s.doc.curves.g.length === 2));
  await apply(page);
  await page.locator('#psCompare').click(); await settle(page);
  assert.equal(await page.locator('#psBefore:visible, #psAfter:visible').count(), 2);
  await page.locator('#psCompare').click();
  // A filter with its strength.
  await tool(page, 'filters'); await act(page, 'fltTab', 'bw'); await act(page, 'filter', 'mono');
  const grey = await pixel(page, [0.4, 0.4]);
  assert.ok(Math.max(...grey) - Math.min(...grey) < 4, `${grey}`);
  await slide(page, 'strength', 40);
  assert.deepEqual(await studio(page, s => s.doc.filter), { id: 'mono', strength: 40 });
  await done(page);
});
test('Photo editor: retouching removes a spot, clones, lightens, darkens, smooths and blurs', async () => {
  const page = await openStudio('spot');
  await tool(page, 'retouch');
  assert.ok((await pixel(page, [0.5, 0.5]))[0] < 100, 'the spot is there');
  await slide(page, 'retouchSize', 24);
  await drag(page, [0.49, 0.5], [0.51, 0.5]);
  assert.ok(like(await pixel(page, [0.5, 0.5]), [200, 152, 120], 4), `healed: ${await pixel(page, [0.5, 0.5])}`);
  await page.locator('#psUndo').click(); await settle(page);
  assert.ok((await pixel(page, [0.5, 0.5]))[0] < 100);
  // Clone: the first tap says where to copy from, the next stroke paints it elsewhere.
  await act(page, 'retouch', 'clone');
  await tapAt(page, [0.5, 0.5]); await tapAt(page, [0.2, 0.3]);
  assert.ok((await pixel(page, [0.2, 0.3]))[0] < 100, 'the spot was copied');
  await act(page, 'retouch', 'lighten'); await tapAt(page, [0.7, 0.3]);
  assert.ok((await pixel(page, [0.7, 0.3]))[0] > 204);
  await act(page, 'retouch', 'darken'); await tapAt(page, [0.8, 0.7]);
  assert.ok((await pixel(page, [0.8, 0.7]))[0] < 190);
  await act(page, 'retouch', 'blur'); const dark = (await pixel(page, [0.5, 0.5]))[0]; await drag(page, [0.46, 0.5], [0.54, 0.5]);
  assert.ok((await pixel(page, [0.5, 0.5]))[0] > dark);
  await act(page, 'retouch', 'smooth'); await drag(page, [0.3, 0.8], [0.5, 0.8]);
  assert.equal(await studio(page, s => s.doc.retouch.at(-1).kind), 'smooth');
  await apply(page);
  assert.equal(await studio(page, s => s.past.length), 1);
  await done(page);
});
test('Photo editor: every way of selecting, a change to only that part, and a cut-out of it', async () => {
  const page = await openStudio('halves');
  const chosen = p => page.evaluate(async ([x, y]) => { // what a red wash over the rest shows: inside keeps its colour
    const o = document.querySelector('#psOverlay'), v = document.querySelector('#psView').getBoundingClientRect(), b = o.getBoundingClientRect(), k = o.width / b.width;
    return o.getContext('2d').getImageData(Math.floor((v.x - b.x + v.width * x) * k), Math.floor((v.y - b.y + v.height * y) * k), 1, 1).data[3] < 20;
  }, p);
  await tool(page, 'select');
  await act(page, 'selTool', 'wand'); await tapAt(page, [0.2, 0.5]);
  assert.deepEqual([await chosen([0.3, 0.3]), await chosen([0.7, 0.3])], [true, false], 'the wand takes the red half');
  await act(page, 'selTool', 'shape'); await act(page, 'selMode', 'erase'); await drag(page, [0.05, 0.1], [0.25, 0.5]);
  assert.deepEqual([await chosen([0.15, 0.3]), await chosen([0.4, 0.3])], [false, true], 'a box taken away');
  await act(page, 'selTool', 'lasso'); await act(page, 'selMode', 'add'); await drag(page, [0.6, 0.1], [0.9, 0.1], [0.9, 0.4], [0.6, 0.4]);
  assert.equal(await chosen([0.75, 0.25]), true, 'a lasso added');
  await act(page, 'selTool', 'brush'); await drag(page, [0.6, 0.8], [0.8, 0.8]);
  assert.equal(await chosen([0.7, 0.8]), true, 'the brush added');
  await page.locator('#psInvert').click(); await settle(page);
  assert.equal(await chosen([0.7, 0.8]), false); await page.locator('#psInvert').click(); await settle(page);
  // Adjust only what is selected.
  await act(page, 'selAdjust'); await act(page, 'adj', 'exposure'); await slide(page, 'adjust', 60);
  assert.ok((await pixel(page, [0.4, 0.8]))[0] > 200, 'selected: brighter'); assert.ok(like(await pixel(page, [0.9, 0.6]), [48, 80, 192]), 'the rest: the same');
  await apply(page);
  await tool(page, 'layers'); assert.deepEqual(await layerNames(page), ['Adjustment', 'Photo']); await apply(page);
  // Cut out: the part gets its own layer and a new background goes behind it.
  await tool(page, 'select'); await act(page, 'selTool', 'shape'); await act(page, 'selShape', 'oval'); await drag(page, [0.3, 0.2], [0.7, 0.8]);
  await page.locator('#psCutOut').click(); await settle(page);
  assert.equal(await page.locator('#psStudio').getAttribute('data-tool'), 'backg');
  await act(page, 'back', '#ffffff');
  assert.ok(like(await pixel(page, [0.95, 0.9]), [255, 255, 255]));
  await apply(page);
  await tool(page, 'layers');
  assert.deepEqual([...await layerNames(page)].sort(), ['Adjustment', 'Cut-out', 'Photo', 'White']);
  assert.equal(await studio(page, s => s.doc.layers.find(l => l.type === 'photo').visible), false);
  await done(page);
});
test('Photo editor: text, its font, size, colour, spacing and outline; moving, sizing and turning it', async () => {
  const page = await openStudio('plain');
  await tool(page, 'text');
  await page.locator('#psTextInput').fill('Asha Roy');
  const text = () => studio(page, s => s.doc.layers.find(l => l.type === 'text'));
  assert.equal((await text()).text, 'Asha Roy');
  await act(page, 'font', 'Georgia'); await page.waitForFunction(() => window.SetBGetStudioState.doc.layers.find(l => l.type === 'text').font === 'Georgia');
  await act(page, 'bold'); await act(page, 'align');
  await act(page, 'textTab', 'size'); await slide(page, 'textSize', 60);
  await act(page, 'textTab', 'colour'); await act(page, 'textColor', '#2264a6');
  await act(page, 'textTab', 'spacing'); await slide(page, 'spacing', 12);
  await act(page, 'textTab', 'outline'); await slide(page, 'outline', 20);
  const now = await text();
  assert.deepEqual([now.bold, now.align, now.size, now.color, now.spacing, now.outline], [false, 'right', 60 / 360, '#2264a6', 12, 20]);
  // Move it by dragging, make it larger by a corner, and turn it by the knob.
  const on = async () => studio(page, s => { const l = s.doc.layers.find(i => i.type === 'text'); return { x: l.x / s.W, y: l.y / s.H, size: l.size, rot: l.rot }; });
  const a = await on();
  await drag(page, [a.x, a.y], [a.x, a.y - 0.3]);
  const b = await on(); assert.ok(Math.abs(b.y - (a.y - 0.3)) < 0.03, `${a.y} → ${b.y}`);
  await page.locator('#psUndo').click(); await page.locator('#psRedo').click(); await settle(page);
  assert.ok(Math.abs((await on()).y - b.y) < 0.001, 'undo and redo');
  await apply(page);
  // A tap on the words opens them again.
  await tapAt(page, [b.x, b.y]);
  assert.equal(await page.locator('#psStudio').getAttribute('data-tool'), 'text');
  await done(page);
});
test('Photo editor: Words tells a book, a plain and a typewriter font apart by the shape of the letters', async () => {
  const page = await openStudio('plain');
  const base64 = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1000, height: 700 }), c = canvas.getContext('2d');
    c.fillStyle = '#efe8d8'; c.fillRect(0, 0, 1000, 700); c.translate(500, 350); c.rotate(0.02); c.translate(-500, -350); c.fillStyle = '#26304a';
    [['Times New Roman', 'Saturday morning at noon'], ['Arial', 'Station Road entrance'], ['Courier New', 'Monthly reading list']].forEach(([font, line], i) => { c.font = `44px "${font}"`; c.fillText(line, 90, 170 + i * 160); });
    return canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
  });
  await page.setInputFiles('#psFile', { name: 'fonts.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') });
  await page.waitForFunction(() => window.SetBGetStudioState.W === 1000); await settle(page);
  await tool(page, 'words');
  await page.waitForFunction(() => window.SetBGetStudioState.words.found, null, { timeout: 60000 });
  assert.deepEqual(await studio(page, s => s.words.found.lines.map(u => u.font)), ['Georgia', 'Noto Sans', 'Courier New']);
  await page.context().close();
});

test('Photo editor: the words on a photo are read, changed in place in the look of the photo, removed and put back', async () => {
  const page = await openStudio('plain');
  // A photo of a study plan on slightly shaded, slightly turned paper.
  const base64 = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1000, height: 700 }), c = canvas.getContext('2d'), g = c.createLinearGradient(0, 0, 1000, 700);
    g.addColorStop(0, '#f6f1e4'); g.addColorStop(1, '#d8cfbc'); c.fillStyle = g; c.fillRect(0, 0, 1000, 700);
    c.translate(500, 350); c.rotate(-0.025); c.translate(-500, -350);
    c.fillStyle = '#26304a'; c.font = '40px Georgia, serif';
    ['Weekend study plan', 'Morning: Percentages', 'Evening: Mock test three', 'Night: Revise English'].forEach((line, i) => c.fillText(line, 90, 150 + i * 120));
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.setInputFiles('#psFile', { name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') });
  await page.waitForFunction(() => window.SetBGetStudioState.W === 1000); await settle(page);
  await tool(page, 'words');
  await page.waitForFunction(() => window.SetBGetStudioState.words.found, null, { timeout: 60000 }); await settle(page);
  const units = await studio(page, s => s.words.found.lines.map(u => ({ text: u.text, at: [(u.quad[0][0] + u.quad[2][0]) / 2 / s.W, (u.quad[0][1] + u.quad[2][1]) / 2 / s.H], slope: (u.quad[1][1] - u.quad[0][1]) / (u.quad[1][0] - u.quad[0][0]) })));
  assert.equal(units.length, 4, JSON.stringify(units));
  const evening = units.find(u => /Mock test/.test(u.text));
  assert.ok(Math.abs(evening.slope + 0.025) < 0.012, `the tilt of the page: ${evening.slope}`);
  await tapAt(page, evening.at);
  assert.equal(await page.inputValue('#psWordsInput'), evening.text);
  await page.locator('#psWordsInput').fill(''); await page.locator('#psWordsInput').pressSequentially('Evening: Mock test four'); await settle(page);
  assert.equal(await page.inputValue('#psWordsInput'), 'Evening: Mock test four', 'typing goes on while the panel changes');
  const layer = () => studio(page, s => { const l = s.doc.layers.find(i => i.words); return l && { ...l, W: s.W, patches: s.doc.retouch.length }; });
  const made = await layer();
  assert.equal(made.text, 'Evening: Mock test four'); assert.equal(made.patches, 1);
  assert.ok(made.size * made.W > 32 && made.size * made.W < 48, `about 40 px: ${made.size * made.W}`);
  const ink = [1, 3, 5].map(i => parseInt(made.color.slice(i, i + 2), 16)); assert.ok(like(ink, [0x26, 0x30, 0x4a], 14), made.color);
  // Every look, and Undo steps inside the tool.
  await act(page, 'wordsTab', 'size'); await slide(page, 'wordSize', 50); assert.equal((await layer()).size, 0.05);
  await act(page, 'wordsTab', 'colour'); await act(page, 'wordsColor', '#bd3a20'); await act(page, 'wordsInk'); assert.equal((await layer()).color, made.color);
  await act(page, 'wordsTab', 'font'); await act(page, 'wordsFont', 'Courier New'); await page.waitForFunction(() => window.SetBGetStudioState.doc.layers.find(l => l.words).font === 'Courier New');
  await act(page, 'wordsBold'); assert.equal((await layer()).bold, true);
  await act(page, 'wordsTab', 'font'); await slide(page, 'blendIn', 50); assert.equal((await layer()).opacity, 0.8);
  // Put back: the photo's own words again, and they can be tapped again. Then remove them: only paper is left.
  await act(page, 'wordsBack'); assert.equal(await layer(), undefined); assert.equal(await studio(page, s => s.doc.retouch.length), 0);
  await tapAt(page, evening.at); await page.locator('#psWordsInput').fill(''); await settle(page);
  const dark = () => page.evaluate(([x, y]) => { const c = document.querySelector('#psView'), w = Math.round(c.width * 0.3), h = Math.round(c.height * 0.05), d = c.getContext('2d').getImageData(Math.round(c.width * x - w / 2), Math.round(c.height * y - h / 2), w, h).data; let low = 255; for (let i = 0; i < d.length; i += 4) low = Math.min(low, d[i]); return low; }, evening.at);
  assert.ok(await dark() > 190, `paper only: ${await dark()}`);
  await apply(page);
  assert.equal(await layer(), undefined, 'no empty text is left behind');
  assert.equal(await studio(page, s => s.doc.retouch.length), 1);
  await page.locator('#psUndo').click(); await settle(page);
  assert.ok(await dark() < 110, 'one Undo brings the words back');
  // Single words.
  await tool(page, 'words'); await act(page, 'wordsMode', 'words');
  const word = await studio(page, s => { const u = s.words.found.words.find(i => /English/.test(i.text)); return [(u.quad[0][0] + u.quad[2][0]) / 2 / s.W, (u.quad[0][1] + u.quad[2][1]) / 2 / s.H]; });
  await tapAt(page, word); assert.match(await page.inputValue('#psWordsInput'), /English/);
  await page.locator('#psWordsInput').fill('Maths'); await settle(page); await apply(page);
  assert.equal((await layer()).text, 'Maths');
  await done(page);
});

test('Photo editor: drawing with each brush, the eraser, shapes, a signature, a photo and a colour fill', async () => {
  const page = await openStudio('plain');
  await tool(page, 'draw');
  await act(page, 'brushColor', '#2c7a3a'); await slide(page, 'brushSize', 60);
  let y = 0.1;
  for (const kind of ['pen', 'brush', 'marker', 'spray']) { if (kind !== 'brush') await act(page, 'brush', kind); else await page.evaluate(() => { window.SetBGetStudioState.brush = 'brush'; }); const was = await pixel(page, [0.5, y]); await drag(page, [0.2, y], [0.8, y]); if (kind !== 'spray') assert.notDeepEqual(await pixel(page, [0.5, y]), was, kind); y += 0.15; }
  assert.deepEqual(await studio(page, s => s.doc.layers[1].strokes.map(k => k.kind)), ['pen', 'brush', 'marker', 'spray']);
  await act(page, 'brush', 'erase'); await drag(page, [0.4, 0.1], [0.6, 0.1]);
  assert.ok(like(await pixel(page, [0.5, 0.1]), [208, 160, 128]), `erased: ${await pixel(page, [0.5, 0.1])}`);
  await apply(page);
  await tool(page, 'add'); await act(page, 'add', 'shape'); await act(page, 'shape', 'star'); await act(page, 'solid', '1'); await act(page, 'shapeColor', '#bd3a20');
  assert.ok(like(await pixel(page, [0.5, 0.5]), [189, 58, 32]), 'a filled star in the middle');
  for (const kind of ['round', 'oval', 'line', 'arrow', 'box']) await act(page, 'shape', kind);
  await apply(page);
  await tool(page, 'add'); await act(page, 'add', 'sign');
  const pad = await page.locator('#psPad').boundingBox();
  await page.mouse.move(pad.x + 30, pad.y + 30); await page.mouse.down(); await page.mouse.move(pad.x + 160, pad.y + 60, { steps: 8 }); await page.mouse.up();
  await apply(page);
  await tool(page, 'add');
  const red = await page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 60, height: 60 }), p = c.getContext('2d'); p.fillStyle = '#00a0ff'; p.fillRect(0, 0, 60, 60); return c.toDataURL('image/png').split(',')[1]; });
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-act="add"][data-v="photo"]').click()]);
  await picker.setFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(red, 'base64') });
  await page.waitForFunction(() => window.SetBGetStudioState.doc.layers.some(l => l.type === 'image')); await settle(page);
  assert.ok(like(await pixel(page, [0.5, 0.5]), [0, 160, 255]), 'the added photo is in the middle');
  assert.equal(await studio(page, s => s.tool), 'picture', 'the added photo opens its own tools'); await apply(page);
  await tool(page, 'add'); await act(page, 'add', 'fill'); await slide(page, 'opacity', 50); await apply(page);
  await tool(page, 'layers');
  assert.deepEqual(await layerNames(page), ['Colour fill', 'Added photo', 'Signature', 'Shape', 'Drawing', 'Photo']);
  await done(page);
});
test('Photo editor layers: hide, order, opacity, blend, mask, copy, merge and delete', async () => {
  const page = await openStudio('plain');
  await tool(page, 'text'); await page.locator('#psTextInput').fill('Asha'); await apply(page);
  await tool(page, 'draw'); await slide(page, 'brushSize', 80); await drag(page, [0.2, 0.3], [0.8, 0.3]); await apply(page);
  await tool(page, 'layers');
  assert.deepEqual(await layerNames(page), ['Drawing', 'Asha', 'Photo'], 'newest on top, the picture at the bottom');
  await page.getByRole('button', { name: 'Hide Asha' }).click();
  assert.equal(await studio(page, s => s.doc.layers[1].visible), false);
  await page.getByRole('button', { name: 'Show Asha' }).click();
  const grip = await page.locator('.studio-layer').first().locator('.studio-grip').boundingBox(), lower = await page.locator('.studio-layer').nth(1).boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2); await page.mouse.down(); await page.mouse.move(grip.x + grip.width / 2, lower.y + lower.height - 6, { steps: 8 }); await page.mouse.up();
  assert.deepEqual(await layerNames(page), ['Asha', 'Drawing', 'Photo']);
  await slide(page, 'opacity', 40);
  await page.locator('#psBlendRow').click(); await page.getByRole('button', { name: 'Darken' }).click(); await settle(page);
  assert.deepEqual(await studio(page, s => { const l = s.doc.layers.find(i => i.id === s.sel); return [l.type, l.opacity, l.blend]; }), ['paint', 0.4, 'multiply']);
  // A mask hides a part without deleting it, and brings it back.
  const plain = await pixel(page, [0.5, 0.6]), line = await pixel(page, [0.5, 0.3]);
  assert.ok(!like(line, plain));
  await page.locator('#psLayerMask').click(); await settle(page); await slide(page, 'maskSize', 60); await drag(page, [0.4, 0.3], [0.6, 0.3]);
  assert.ok(like(await pixel(page, [0.5, 0.3]), plain, 5), 'hidden by the mask');
  await act(page, 'maskMode', 'add'); await drag(page, [0.4, 0.3], [0.6, 0.3]);
  assert.ok(like(await pixel(page, [0.5, 0.3]), line, 5), `brought back: ${line} → ${await pixel(page, [0.5, 0.3])}`);
  await apply(page); await tool(page, 'layers');
  assert.match(await page.locator('.studio-layer').nth(1).innerText(), /with mask/);
  await page.locator('.studio-layer .pick').nth(1).click();
  await page.locator('#psLayerCopy').click(); assert.equal((await layerNames(page)).length, 4);
  await page.locator('#psLayerDelete').click(); await settle(page); assert.equal((await layerNames(page)).length, 3);
  // Merging keeps the look.
  const before = await pixel(page, [0.5, 0.3]);
  await page.locator('#psLayerMerge').click(); await settle(page);
  assert.ok(like(await pixel(page, [0.5, 0.3]), before, 4), `${before} → ${await pixel(page, [0.5, 0.3])}`);
  assert.deepEqual(await layerNames(page), ['Asha', 'Merged', 'Photo']);
  await page.locator('.studio-layer .pick').last().click();
  assert.equal(await page.locator('#psLayerDelete').isDisabled(), true, 'the photo itself cannot be deleted');
  await done(page);
});
test('Photo editor: effects, the form size with its checks, and saving as JPG, WebP, PNG and PDF', async () => {
  const page = await openStudio();
  await tool(page, 'effects');
  const look = () => page.evaluate(() => document.querySelector('#psView').toDataURL());
  for (const key of ['vignette', 'sharp', 'grain', 'glow', 'pixel']) { const was = await look(); await act(page, 'fx', key); if (key === 'vignette') await slide(page, 'fx', 60); assert.notEqual(await look(), was, key); }
  await act(page, 'cancel');
  await tool(page, 'form');
  await page.waitForFunction(() => / KB$/.test(document.querySelector('#psFormKb')?.textContent || ''));
  assert.deepEqual(await studio(page, s => [s.doc.out.w, s.doc.out.h, s.doc.limit.max]), [200, 230, 50]);
  await page.locator('#psFormPick').click(); await page.getByRole('button', { name: /^Signature ?140/ }).click();
  await page.waitForFunction(() => / KB$/.test(document.querySelector('#psFormKb')?.textContent || ''));
  assert.deepEqual(await studio(page, s => [s.doc.out.w, s.doc.out.h]), [140, 60]);
  await apply(page);
  await page.locator('#psExportTop').click();
  const form = await saveFile(page);
  assert.deepEqual([form.type, form.w, form.h, form.name], ['image/jpeg', 140, 60, 'family-edited.jpg']);
  assert.ok(form.size <= 20 * 1024);
  assert.equal(await page.evaluate(() => { const b = document.querySelector('#psRun').getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('#psRun') !== null; }), true, 'the app\'s own Save bar does not cover the editor');
  // One side follows the other, and the size limit is kept.
  await page.locator('#psExpW').fill('280'); assert.equal(await page.locator('#psExpH').inputValue(), '120');
  await page.locator('#psKeep').fill('9');
  await page.waitForSelector('#psFits:not(.no)');
  assert.match(await page.locator('#psFits').innerText(), /Fits under 9 KB/);
  const small = await saveFile(page); assert.ok(small.size <= 9 * 1024 && small.w === 280, `${small.size} bytes, ${small.w}`);
  await page.locator('#psKeep').fill('');
  for (const [type, want] of [['image/webp', 'image/webp'], ['image/png', 'image/png']]) { await act(page, 'type', type); const made = await saveFile(page); assert.equal(made.type, want); assert.equal(made.w, 280); }
  await act(page, 'type', 'application/pdf');
  const pdf = await saveFile(page); assert.deepEqual([pdf.type, pdf.head, pdf.name], ['application/pdf', '%PDF-', 'family-edited.pdf']);
  await done(page);
});
test('Photo editor: the person is found on the phone, the background changes, and a clear PNG is saved', async () => {
  const page = await open('/tools/photo-studio/', { mode: 'tools', init: () => { navigator.share = async () => {}; } });
  const base64 = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 520 }), c = canvas.getContext('2d');
    c.fillStyle = '#b03030'; c.fillRect(0, 0, 400, 520);
    c.fillStyle = '#e0b090'; c.beginPath(); c.ellipse(200, 190, 85, 110, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#233a6b'; c.beginPath(); c.moveTo(40, 520); c.quadraticCurveTo(200, 270, 360, 520); c.fill();
    return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  });
  await page.setInputFiles('#psFile', { name: 'me.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') });
  await page.waitForSelector('#psStudio:not([hidden])');
  await tool(page, 'backg');
  await page.locator('[data-act="back"][data-v="#ffffff"]').click();
  await page.waitForFunction(() => window.SetBGetStudioState.doc.layers.length === 3, null, { timeout: 150000 }); await settle(page);
  assert.ok(like(await pixel(page, [0.98, 0.02]), [255, 255, 255], 3), 'the wall is white');
  await act(page, 'back', '#a9cdea'); assert.ok(like(await pixel(page, [0.98, 0.02]), [0xa9, 0xcd, 0xea], 3), 'light blue');
  await act(page, 'backTab', 'blur'); await settle(page); assert.equal(await studio(page, s => s.doc.layers.find(l => l.role === 'back').fill.blur), 40);
  await act(page, 'backTab', 'colour'); await act(page, 'back', 'clear'); await apply(page);
  await page.locator('#psExportTop').click(); await act(page, 'type', 'image/png');
  const made = await saveFile(page);
  assert.equal(made.type, 'image/png'); assert.equal(made.corner[3], 0, 'the background is clear'); assert.ok(made.centre[3] > 200, 'the person is kept');
  // Nothing about the photo left the phone.
  assert.ok(page.asked.every(url => url.startsWith(base) || url.startsWith('blob:') || url.startsWith('data:') || url.includes('127.0.0.1:9') || url.includes('vercel')));
  await done(page);
});
test('Photo editor: leaving asks first when something is not saved, and it works on the website too', async () => {
  const page = await openStudio();
  await tool(page, 'filters'); await act(page, 'filter', 'warm'); await apply(page);
  await page.locator('#psClose').click();
  await page.locator('.edit-sheet .edit-row').first().click();
  assert.equal(await page.locator('#psStudio').getAttribute('data-tool'), 'export');
  await done(page);
  const site = await openStudio('plain', { app: false });
  assert.equal(await site.locator('.app-top').count(), 0);
  await site.locator('[data-ps-tool="export"]').click();
  const [file] = await Promise.all([site.waitForEvent('download'), (async () => { await site.waitForFunction(() => /KB/.test(document.querySelector('#psKb').textContent)); await site.locator('#psRun').click(); })()]);
  assert.equal(file.suggestedFilename(), 'family-edited.png');
  await site.locator('#psClose').click();
  assert.equal(await site.locator('#psEmpty:visible').count(), 1);
  await done(site);
});
test('Photo editor: a file below the lowest size a form takes gets no tick', async () => {
  const page = await openStudio('plain');
  await tool(page, 'form');
  await page.waitForFunction(() => / KB$/.test(document.querySelector('#psFormKb')?.textContent || ''));
  assert.match(await page.locator('#psPanel').innerText(), /Below 20 KB/);
  assert.equal(await page.locator('#psPanel .ck').nth(1).locator('i.no').count(), 1);
  await apply(page); await page.locator('#psExportTop').click();
  await page.waitForSelector('#psFits.no');
  assert.match(await page.locator('#psFits').innerText(), /Below 20 KB/);
  await done(page);
});
test('Photo editor: an added photo has its own tools, and the rows of choices scroll sideways by touch', async () => {
  const page = await openStudio('plain');
  const before = await pixel(page, [0.5, 0.5]), corner = await pixel(page, [0.05, 0.05]);
  await tool(page, 'add');
  const blue = await page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 60, height: 60 }), p = c.getContext('2d'); p.fillStyle = '#00a0ff'; p.fillRect(0, 0, 60, 60); return c.toDataURL('image/png').split(',')[1]; });
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-act="add"][data-v="photo"]').click()]);
  await picker.setFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(blue, 'base64') });
  await page.waitForFunction(() => window.SetBGetStudioState.tool === 'picture'); await settle(page);
  assert.ok(like(await pixel(page, [0.5, 0.5]), [0, 160, 255]), 'the added photo is in the middle');
  for (const name of ['Replace', 'Turn', 'Mirror', 'Erase part', 'Opacity', 'Exposure']) assert.match(await page.locator('#psPanel').innerText(), new RegExp(name));
  await act(page, 'picKey', 'exposure'); await slide(page, 'pic', -100);
  const darker = await pixel(page, [0.5, 0.5]);
  assert.ok(darker[2] < 200 && darker[1] < 130, `the photo alone is darker: ${darker}`);
  assert.ok(like(await pixel(page, [0.05, 0.05]), corner), 'the picture behind is not changed');
  await act(page, 'picMirror'); await act(page, 'picTurn');
  assert.deepEqual(await studio(page, s => { const l = s.doc.layers.find(x => x.type === 'image'); return [l.mirror, Math.round(l.rot * 100) / 100]; }), [true, 1.57]);
  await act(page, 'picKey', 'opacity'); await slide(page, 'pic', 0);
  assert.ok(like(await pixel(page, [0.5, 0.5]), before), 'at no opacity the picture behind shows');
  await slide(page, 'pic', 100); await apply(page);
  assert.equal(await studio(page, s => s.tool), 'home');
  await tapAt(page, [0.5, 0.5]);
  assert.equal(await studio(page, s => s.tool), 'picture', 'a tap on the added photo opens its tools again');
  await apply(page);
  await tool(page, 'filters');
  const row = page.locator('#psPanel .rw.pad').first();
  assert.notEqual(await row.evaluate(el => getComputedStyle(el).touchAction), 'none', 'the row of filters can be swiped');
  assert.ok(await row.evaluate(el => el.scrollWidth > el.clientWidth));
  await done(page);
});
test('Photo editor: no empty editor shows before a picture is chosen', async () => {
  const page = await open('/tools/photo-studio/', { mode: 'tools' });
  await page.waitForSelector('#psFile', { state: 'attached' });
  assert.equal(await page.locator('#psStudio').isVisible(), false);
  await page.context().close();
});
test('Photo editor: the file gets the name typed on the save screen, and the save screen closes after saving', async () => {
  const page = await openStudio('plain');
  await page.locator('#psExportTop').click(); await settle(page);
  assert.equal(await page.locator('#psName').inputValue(), 'family-edited');
  await page.locator('#psName').fill('My photo: final.jpg');
  const made = await saveFile(page, false);
  assert.equal(made.name, 'My photo final.png');
  assert.equal(await page.locator('#psName').count(), 0, 'the save screen is closed');
  await page.locator('#psExportTop').click(); await settle(page);
  assert.equal(await page.locator('#psName').inputValue(), 'My photo: final.jpg', 'the typed name is kept');
  await done(page);
});
