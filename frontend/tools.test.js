/* File tools: one page per tool, text in every language, and the privacy rules that keep files on the device. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const root = __dirname;
// Built into a temporary folder, so this can run alongside build.test.js (which builds into public/).
const publicDir = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'setbget-tools-test-')), 'public');
const registry = require('./tools/registry.js');

// page-i18n.js keeps its tables private; load it once per language and ask for keys.
const i18nSource = fs.readFileSync(path.join(root, 'page-i18n.js'), 'utf8');
function textFor(locale) {
  const sandbox = { window: {}, document: { readyState: 'complete', documentElement: {}, querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, dispatchEvent() {} }, localStorage: { getItem: () => locale, setItem() {} }, CustomEvent: class {} };
  vm.runInNewContext(i18nSource, sandbox);
  return sandbox.window.SetBGetPageI18n;
}

test.before(() => {
  const built = spawnSync(process.execPath, ['build.js'], { cwd: root, encoding: 'utf8', env: { ...process.env, SETBGET_BUILD_OUTPUT: publicDir } });
  assert.equal(built.status, 0, built.stderr);
});
test.after(() => fs.rmSync(path.dirname(publicDir), { recursive: true, force: true }));

test('every tool in the registry has a panel, a module and a built page', () => {
  const slugs = new Set();
  for (const tool of registry.TOOLS) {
    assert.match(tool.slug, /^[a-z0-9-]+$/);
    assert.ok(!slugs.has(tool.slug), `duplicate slug ${tool.slug}`);
    slugs.add(tool.slug);
    assert.ok(registry.CATEGORIES.some((category) => category.id === tool.category), `${tool.slug} has an unknown category`);
    assert.ok(tool.title.length <= 70, `${tool.slug} title is long for search results`);
    assert.ok(tool.description.length >= 70 && tool.description.length <= 170, `${tool.slug} description should be 70–170 characters`);
    const source = tool.base || tool.slug;
    if (tool.base) assert.ok(registry.find(tool.base) && !registry.find(tool.base).base, `${tool.slug} must reuse a tool that has its own panel`);
    for (const file of [path.join('tools', 'panels', `${source}.html`), path.join('tools', 'modules', `${source}.js`)])
      assert.ok(fs.existsSync(path.join(root, file)), `${file} is missing`);
    const html = fs.readFileSync(path.join(publicDir, 'tools', tool.slug, 'index.html'), 'utf8');
    assert.doesNotMatch(html, /\{\{\w+\}\}/, `${tool.slug} page has an unfilled template value`);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://www\\.setbget\\.in/tools/${tool.slug}/" />`));
    assert.match(html, new RegExp(`src="/tools/modules/${source}\\.js\\?v=[0-9a-f]{10}"`), 'tool script must carry a content version');
    assert.match(html, /data-local-only/);
    assert.doesNotMatch(html, /rel="preconnect"/, 'tools pages must not open connections to other hosts');
    assert.ok(JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]).name);
  }
  const hub = fs.readFileSync(path.join(publicDir, 'tools', 'index.html'), 'utf8');
  for (const tool of registry.TOOLS) assert.match(hub, new RegExp(`href="/tools/${tool.slug}/" data-slug="${tool.slug}"`));
  // The few common jobs come first, and tools pages carry their own menu instead of the job site's.
  assert.ok(registry.POPULAR.length <= 6 && registry.POPULAR.every((slug) => registry.find(slug)));
  assert.doesNotMatch(hub, /href="\/(jobs|communities|typing)/);
  // A tool is in one family at most, every family page shows its tabs, and its card is the only one listed.
  const members = registry.FAMILIES.flatMap((family) => family.slugs);
  assert.equal(new Set(members).size, members.length);
  for (const slug of members) {
    assert.ok(registry.find(slug), `${slug} is not a tool`);
    const html = fs.readFileSync(path.join(publicDir, 'tools', slug, 'index.html'), 'utf8');
    assert.equal((html.match(/<nav class="tool-family"[\s\S]*?<\/nav>/)?.[0].match(/aria-current="page"/g) || []).length, 1, `${slug} needs one open tab`);
    assert.match(hub, new RegExp(`data-slug="${slug}" data-member hidden`));
  }
  const sitemap = fs.readFileSync(path.join(publicDir, 'sitemap.xml'), 'utf8');
  for (const tool of registry.TOOLS) assert.ok(sitemap.includes(`https://www.setbget.in/tools/${tool.slug}/`), `${tool.slug} missing from sitemap`);
});

test('every tool text key exists in English, Hindi and Bengali', () => {
  const keys = new Set(registry.CATEGORIES.map((category) => category.nameKey));
  for (const tool of registry.TOOLS) { keys.add(tool.nameKey); keys.add(tool.blurbKey); }
  for (const family of registry.FAMILIES) { keys.add(family.nameKey); keys.add(family.blurbKey); for (const [, key] of family.tabs) keys.add(key); }
  const markup = [path.join('tools', 'index.html'), path.join('tools', 'open.html'), path.join('tools', 'header.html'), path.join('tools', 'footer.html'), path.join('tools', 'tool.html'), ...registry.TOOLS.filter((tool) => !tool.base).map((tool) => path.join('tools', 'panels', `${tool.slug}.html`))]
    .map((file) => fs.readFileSync(path.join(root, file), 'utf8')).join('\n');
  for (const [, key] of markup.matchAll(/data-t(?:-placeholder|-aria)?="([^"{]+)"/g)) keys.add(key);
  const scripts = ['kit.js', 'store.js', 'pages.js', 'images.js', 'office.js', 'docpages.js'].map((name) => path.join('tools', 'core', name)).concat(['hub.js', ...registry.TOOLS.filter((tool) => !tool.base).map((tool) => path.join('modules', `${tool.slug}.js`))].map((name) => path.join('tools', name)))
    .map((file) => fs.readFileSync(path.join(root, file), 'utf8')).join('\n');
  for (const [, key] of scripts.matchAll(/\bT\("([\w.]+)"/g)) keys.add(key);
  for (const [, key] of scripts.matchAll(/dataset\.t = "([\w.]+)"/g)) keys.add(key);
  for (const kind of ['photo', 'signature', 'thumb', 'document']) keys.add(`docKind_${kind}`);
  assert.ok(keys.size > 60);
  for (const locale of ['en', 'hi', 'bn']) {
    const i18n = textFor(locale);
    for (const key of keys) assert.ok(i18n.has(key, locale), `"${key}" has no ${locale} text`);
  }
});

test('tools pages forbid connections to any other host', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const rule = config.headers.find((item) => item.source === '/tools(.*)');
  assert.ok(rule, 'vercel.json needs a header rule for /tools(.*)');
  const csp = rule.headers.find((header) => header.key === 'Content-Security-Policy')?.value || '';
  const directives = Object.fromEntries(csp.split(';').map((part) => part.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));
  assert.deepEqual(directives['connect-src'], ["'self'"], 'connect-src must stay self only: this is what stops uploads');
  assert.deepEqual(directives['default-src'], ["'self'"]);
  assert.deepEqual(directives['script-src'].filter((value) => value !== "'wasm-unsafe-eval'"), ["'self'"], 'no outside or inline scripts');
  assert.deepEqual(directives['font-src'], ["'self'"]);
  assert.deepEqual(directives['frame-ancestors'], ["'none'"]);
  assert.deepEqual(directives['object-src'], ["'none'"]);
  for (const [name, values] of Object.entries(directives)) {
    for (const value of values) {
      assert.doesNotMatch(value, /^https?:|^\*$|^'unsafe-eval'$/, `${name} must not allow ${value}`);
      if (value === "'unsafe-inline'") assert.equal(name, 'style-src', `only styles may be inline, not ${name}`);
    }
  }
  const site = config.headers.find((item) => item.source === '/(.*)' && !item.has);
  assert.ok(site.headers.some((header) => header.key === 'X-Content-Type-Options' && header.value === 'nosniff'));
});

test('built tools pages and scripts load nothing from other hosts', () => {
  const files = [];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (entry.name !== 'pdfjs') walk(full); } else if (/\.(html|js)$/.test(entry.name) && entry.name !== 'pdf.js') files.push(full);
  });
  walk(path.join(publicDir, 'tools'));
  assert.ok(files.length >= registry.TOOLS.length * 2);
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const [tag, url] of text.matchAll(/<(?:script|link|img|iframe|source|video|audio)\b[^>]*?(?:src|href)="(https?:[^"]+)"[^>]*>/g))
      if (!tag.includes('rel="canonical"')) assert.fail(`${path.relative(publicDir, file)} loads ${url}`);
    for (const [, url] of text.matchAll(/(?:fetch|import)\(\s*["'`](https?:[^"'`]+)/g))
      assert.fail(`${path.relative(publicDir, file)} fetches ${url}`);
  }
  const fontsCss = fs.readFileSync(path.join(publicDir, 'fonts', 'fonts.css'), 'utf8');
  assert.doesNotMatch(fontsCss, /https?:/);
  for (const [, file] of fontsCss.matchAll(/url\(\/fonts\/([\w.-]+)\)/g)) assert.ok(fs.existsSync(path.join(publicDir, 'fonts', file)), `${file} missing`);
  for (const family of ['Anek Latin', 'Anek Devanagari', 'Anek Bangla', 'Noto Sans', 'Noto Sans Devanagari', 'Noto Sans Bengali', 'Noto Sans Mono'])
    assert.ok(fontsCss.includes(`font-family: '${family}'`), `${family} missing from fonts.css`);
  for (const page of ['index.html', path.join('typing', 'index.html'), path.join('app', 'index.html'), path.join('daily-learning', 'index.html')])
    assert.doesNotMatch(fs.readFileSync(path.join(publicDir, page), 'utf8'), /fonts\.googleapis\.com/, `${page} still loads Google Fonts`);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(publicDir, 'site-links.json'), 'utf8')), {});
});

test('Open a file lists the same file types as each tool\'s own file box', () => {
  const source = fs.readFileSync(path.join(root, 'tools', 'open.js'), 'utf8');
  const accept = new Function(`return (${source.match(/const ACCEPT = (\{[\s\S]*?\n\});/)[1]});`)();
  const order = new Function(`return (${source.match(/const ORDER = (\[[\s\S]*?\]);/)[1]});`)();
  const many = new Function(`return ${source.match(/const MANY = (new Set\(\[[^\]]*\]\));/)[1]};`)();
  assert.equal(new Set(order).size, order.length, 'a tool is listed twice');
  for (const slug of order) {
    const tool = registry.find(slug);
    assert.ok(tool, `${slug} is not a tool`);
    const panel = fs.readFileSync(path.join(root, 'tools', 'panels', `${tool.base || tool.slug}.html`), 'utf8');
    const inputs = [...panel.matchAll(/<input\b[^>]*type="file"[^>]*>/g)].map((match) => match[0]);
    assert.ok(inputs.length, `${slug} has no file box`);
    assert.equal(accept[slug], inputs[0].match(/\baccept="([^"]*)"/)[1], `${slug}: open.js lists other file types than the tool's panel`);
    if (many.has(slug)) assert.ok(inputs.some((input) => /\bmultiple\b/.test(input)) || inputs.length >= 2, `${slug} cannot take several files`);
  }
  for (const slug of Object.keys(accept)) assert.ok(order.includes(slug), `${slug} has file types but is missing from the order`);
  for (const slug of many) assert.ok(order.includes(slug), `${slug} is in MANY but not in the order`);
  assert.ok(fs.existsSync(path.join(publicDir, 'tools', 'open', 'index.html')));
  assert.match(fs.readFileSync(path.join(publicDir, 'tools', 'open', 'index.html'), 'utf8'), /name="robots" content="noindex"/);
  assert.doesNotMatch(fs.readFileSync(path.join(publicDir, 'sitemap.xml'), 'utf8'), /tools\/open\//);
});

test('the Android app offers its tools for the files they can open', () => {
  const manifest = fs.readFileSync(path.join(root, '..', 'mobile', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
  for (const type of ['application/pdf', 'image/jpeg', 'image/heic', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv'])
    assert.match(manifest, new RegExp(`android:mimeType="${type.replace(/\./g, '\\.')}"`), `${type} is not offered in "Open with"`);
  assert.match(manifest, /android\.intent\.action\.SEND_MULTIPLE/);
  // Only files other apps share are read, and never a file:// address or the app's own provider.
  const java = fs.readFileSync(path.join(root, '..', 'mobile', 'android', 'app', 'src', 'main', 'java', 'in', 'setbget', 'app', 'OpenedFiles.java'), 'utf8');
  assert.match(java, /"content"\.equals\(uri\.getScheme\(\)\)/);
  assert.match(java, /authority\.startsWith\(context\.getPackageName\(\)\)/);
});
