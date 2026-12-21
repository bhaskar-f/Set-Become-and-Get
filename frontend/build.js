const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const { buildToolPages, buildFonts } = require('./build-tools.js');
const canonicalHost = 'https://www.setbget.in';
const root = __dirname;
// Tests that run side by side can build into their own temporary folder (never anywhere else).
const output = (() => {
  const asked = process.env.SETBGET_BUILD_OUTPUT;
  if (!asked) return path.join(root, 'public');
  const resolved = path.resolve(asked);
  const temp = fs.realpathSync(require('node:os').tmpdir());
  if (!fs.realpathSync(path.dirname(resolved)).startsWith(temp + path.sep) && fs.realpathSync(path.dirname(resolved)) !== temp)
    throw new Error('SETBGET_BUILD_OUTPUT must be a folder inside the system temporary folder.');
  return resolved;
})();
if (process.env.VERCEL === '1' && !process.env.PUBLIC_API_BASE_URL)
  throw new Error('Set PUBLIC_API_BASE_URL separately in the Vercel Production and Preview environments.');
const apiBase = process.env.PUBLIC_API_BASE_URL || 'http://localhost:3000/api';
let parsed;
try { parsed = new URL(apiBase); } catch { throw new Error('PUBLIC_API_BASE_URL must be an absolute API URL.'); }
if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash || !parsed.pathname.replace(/\/$/, '').endsWith('/api'))
  throw new Error('PUBLIC_API_BASE_URL must be an HTTP(S) API base URL ending in /api.');
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(path.join(output, 'data'), { recursive: true });
fs.mkdirSync(path.join(output, 'number-rush'), { recursive: true });
esbuild.buildSync({
  entryPoints: [path.join(root, 'analytics-entry.js')],
  outfile: path.join(output, 'analytics.js'),
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2017'],
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.VERCEL === '1' ? 'production' : 'development'),
  },
});
for (const name of ['index.html', 'style.css', 'paper.css', 'script.js', 'admin.js', 'public-pages.js', 'job-details.js', 'board-details.js', 'job-content.js', 'job-format.js', 'daily-format.js', 'mock-format.js', 'youtube-video.js', 'i18n.js', 'offline-connectivity.js', 'daily-learning.js', 'daily-learning.css', 'paper-ui.js', 'page-i18n.js', 'app-boot.js', 'app-shell.js', 'app-shell.css', 'data.json', 'logo.png'])
  fs.copyFileSync(path.join(root, name), path.join(output, name));
fs.cpSync(path.join(root, 'locales'), path.join(output, 'locales'), { recursive: true });
for (const name of ['favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png', 'favicon-48x48.png', 'favicon-192x192.png', 'favicon-512x512.png'])
  fs.copyFileSync(path.join(root, 'assets', 'favicons', name), path.join(output, name));
for (const name of ['qualification-taxonomy.json', 'india-locations.json', 'job-taxonomy.json', 'exam-catalogue.json'])
  fs.copyFileSync(path.join(root, 'data', name), path.join(output, 'data', name));
for (const name of ['index.html', 'game.css', 'game.js', 'questions.js', 'storage.js'])
  fs.copyFileSync(path.join(root, 'number-rush', name), path.join(output, 'number-rush', name));
for (const name of ['offline.html', 'offline.css', 'offline.js', 'offline-tools.js', 'service-worker.js'])
  fs.copyFileSync(path.join(root, name), path.join(output, name));
fs.copyFileSync(path.join(root, 'connectivity-check.txt'), path.join(output, 'connectivity-check.txt'));
// Lets the Android app open www.setbget.in links (Android App Links).
fs.mkdirSync(path.join(output, '.well-known'), { recursive: true });
fs.copyFileSync(path.join(root, '.well-known', 'assetlinks.json'), path.join(output, '.well-known', 'assetlinks.json'));
// Fonts, served from this site (see build-tools.js).
buildFonts({ root, output });
// File tools: the hub, one page per tool (tools/registry.js), and pdf-lib bundled for them. Then the Typing Arena.
fs.mkdirSync(path.join(output, 'typing'), { recursive: true });
const toolPages = buildToolPages({ root, output, canonicalHost });
esbuild.buildSync({
  entryPoints: [path.join(root, 'tools', 'pdf-entry.js')],
  outfile: path.join(output, 'tools', 'pdf.js'),
  bundle: true,
  minify: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2017'],
});
// Background workers: PDF jobs (pdf-lib and fflate inside) and Word / Excel jobs (fflate and small XML readers).
for (const name of ['pdf', 'office']) {
  esbuild.buildSync({
    entryPoints: [path.join(root, 'tools', 'workers', `${name}-worker-entry.js`)],
    outfile: path.join(output, 'tools', 'workers', `${name}.worker.js`),
    bundle: true,
    minify: true,
    platform: 'browser',
    format: 'iife',
    target: ['es2018'],
  });
}
for (const name of ['index.html', 'typing.js', 'lessons.js', 'academy.js', 'academy.css', 'hands.jpg', 'race.js', 'race-sound.js', 'engine.wav'])
  fs.copyFileSync(path.join(root, 'typing', name), path.join(output, 'typing', name));
// Computer-based mock tests.
fs.mkdirSync(path.join(output, 'mock-tests'), { recursive: true });
for (const name of ['index.html', 'list.js', 'report.html', 'report.js', 'exam.html', 'exam.css', 'exam.js'])
  fs.copyFileSync(path.join(root, 'mock-tests', name), path.join(output, 'mock-tests', name));
// Pictures used by figure questions.
fs.cpSync(path.join(root, 'mock-tests', 'figures'), path.join(output, 'mock-tests', 'figures'), { recursive: true });
// Daily Learning page.
fs.mkdirSync(path.join(output, 'daily-learning'), { recursive: true });
for (const name of ['index.html', 'page.js'])
  fs.copyFileSync(path.join(root, 'daily-learning', name), path.join(output, 'daily-learning', name));
// "Get the app" page.
fs.mkdirSync(path.join(output, 'app'), { recursive: true });
fs.copyFileSync(path.join(root, 'app', 'index.html'), path.join(output, 'app', 'index.html'));
// HEIC and TIFF decoders for "Convert Image", loaded only when such a file is chosen. libheif (LGPL-3.0) is
// shipped unmodified as its own file, with its licence beside it.
fs.mkdirSync(path.join(output, 'tools', 'lib'), { recursive: true });
fs.copyFileSync(path.join(root, 'node_modules', 'libheif-js', 'libheif-wasm', 'libheif-bundle.js'), path.join(output, 'tools', 'lib', 'heif.js'));
fs.copyFileSync(path.join(root, 'node_modules', 'libheif-js', 'libheif-wasm', 'LICENSE'), path.join(output, 'tools', 'lib', 'heif-LICENSE.txt'));
esbuild.buildSync({ entryPoints: [path.join(root, 'tools', 'tiff-entry.js')], outfile: path.join(output, 'tools', 'lib', 'tiff.js'), minify: true, bundle: true, platform: 'browser', format: 'iife', target: ['es2017'] });
esbuild.buildSync({ entryPoints: [path.join(root, 'tools', 'qr-entry.js')], outfile: path.join(output, 'tools', 'lib', 'qr.js'), minify: true, bundle: true, platform: 'browser', format: 'iife', target: ['es2017'] });
// Noto Sans files (SIL OFL) the PDF text editor fetches when a typed letter is not in the PDF's own font.
fs.mkdirSync(path.join(output, 'tools', 'fonts'), { recursive: true });
for (const [pkg, middle] of [['noto-sans', 'noto-sans-latin'], ['noto-sans', 'noto-sans-latin-ext'], ['noto-sans-devanagari', 'noto-sans-devanagari-devanagari'], ['noto-sans-bengali', 'noto-sans-bengali-bengali']])
  for (const weight of [400, 700]) {
    const name = `${middle}-${weight}-normal.woff`;
    fs.copyFileSync(path.join(root, 'node_modules', '@fontsource', pkg, 'files', name), path.join(output, 'tools', 'fonts', name));
  }
fs.copyFileSync(path.join(root, 'node_modules', '@fontsource', 'noto-sans', 'LICENSE'), path.join(output, 'tools', 'fonts', 'LICENSE-OFL.txt'));
// OCR (tesseract.js and its WebAssembly core, Apache-2.0; language files from tessdata_best, Apache-2.0), loaded only on the OCR page.
fs.mkdirSync(path.join(output, 'tools', 'lib', 'ocr', 'lang'), { recursive: true });
fs.copyFileSync(path.join(root, 'node_modules', 'tesseract.js', 'dist', 'tesseract.min.js'), path.join(output, 'tools', 'lib', 'ocr', 'tesseract.min.js'));
fs.copyFileSync(path.join(root, 'node_modules', 'tesseract.js', 'dist', 'worker.min.js'), path.join(output, 'tools', 'lib', 'ocr', 'worker.min.js'));
for (const name of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'])
  fs.copyFileSync(path.join(root, 'node_modules', 'tesseract.js-core', name), path.join(output, 'tools', 'lib', 'ocr', name));
fs.copyFileSync(path.join(root, 'node_modules', 'tesseract.js-core', 'LICENSE'), path.join(output, 'tools', 'lib', 'ocr', 'LICENSE-tesseract-core.txt'));
for (const lang of ['eng', 'hin', 'ben'])
  fs.copyFileSync(path.join(root, 'node_modules', '@tesseract.js-data', lang, '4.0.0_best_int', `${lang}.traineddata.gz`), path.join(output, 'tools', 'lib', 'ocr', 'lang', `${lang}.traineddata.gz`));
// Background removal for "Photo background": MODNet portrait matting (Apache-2.0, unmodified ONNX export of
// https://huggingface.co/Xenova/modnet, via @dloizides/background-removal) run with onnxruntime-web (MIT). Fetched only on that page.
fs.mkdirSync(path.join(output, 'tools', 'lib', 'bg'), { recursive: true });
fs.copyFileSync(path.join(root, 'node_modules', '@dloizides', 'background-removal', 'models', 'modnet.onnx'), path.join(output, 'tools', 'lib', 'bg', 'modnet.onnx'));
fs.copyFileSync(path.join(root, 'node_modules', '@dloizides', 'background-removal', 'models', 'NOTICE.md'), path.join(output, 'tools', 'lib', 'bg', 'NOTICE-model.txt'));
for (const name of ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'])
  fs.copyFileSync(path.join(root, 'node_modules', 'onnxruntime-web', 'dist', name), path.join(output, 'tools', 'lib', 'bg', name));
// Face finding for "Blur faces": the tracking.js Viola-Jones code and its face data (BSD-3-Clause, Eduardo A. Lundgren Melo), plain scripts with no WebAssembly. Loaded only on that page.
fs.mkdirSync(path.join(output, 'tools', 'lib', 'face'), { recursive: true });
fs.copyFileSync(path.join(root, 'node_modules', 'tracking', 'build', 'tracking-min.js'), path.join(output, 'tools', 'lib', 'face', 'tracking-min.js'));
fs.copyFileSync(path.join(root, 'node_modules', 'tracking', 'build', 'data', 'face-min.js'), path.join(output, 'tools', 'lib', 'face', 'face-min.js'));
fs.copyFileSync(path.join(root, 'node_modules', 'tracking', 'LICENSE.md'), path.join(output, 'tools', 'lib', 'face', 'LICENSE-tracking.txt'));
// PDF rendering for "Compress PDF" (patched pdfjs-dist), loaded only when used.
fs.mkdirSync(path.join(output, 'tools', 'pdfjs'), { recursive: true });
for (const name of ['pdf.min.mjs', 'pdf.worker.min.mjs'])
  fs.copyFileSync(path.join(root, 'node_modules', 'pdfjs-dist', 'build', name), path.join(output, 'tools', 'pdfjs', name));
// Give each stylesheet and script an address that changes with its contents. Browsers can then keep
// it for a year without asking again, and every release is still picked up at once.
const versionedAsset = new Map();
const versioned = (asset) => {
  if (!versionedAsset.has(asset))
    versionedAsset.set(asset, require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(output, asset))).digest('hex').slice(0, 10));
  return `${asset}?v=${versionedAsset.get(asset)}`;
};
// app-boot.js loads the app design's two files, so it names their addresses with their own versions.
{
  const bootPath = path.join(output, 'app-boot.js');
  fs.writeFileSync(bootPath, fs.readFileSync(bootPath, 'utf8').replace(/"(\/app-shell\.(?:css|js))"/g, (match, asset) => `"${versioned(asset)}"`));
}
const keepAddress = new Set(['/analytics.js', '/offline-connectivity.js', '/api-config.js']);
for (const page of ['index.html', ...toolPages, path.join('typing', 'index.html')]) {
  const pagePath = path.join(output, page);
  const html = fs.readFileSync(pagePath, 'utf8').replace(/(href|src)="(\/[\w./-]+\.(?:css|js))"/g, (match, attribute, asset) => {
    if (keepAddress.has(asset) || !fs.existsSync(path.join(output, asset))) return match;
    return `${attribute}="${versioned(asset)}"`;
  });
  // Open the connection to the API while the page is still loading. Tools pages never talk to the API.
  fs.writeFileSync(pagePath, html.includes('data-local-only') ? html : html.replace('<head>', `<head>\n    <link rel="preconnect" href="${parsed.origin}" crossorigin="use-credentials" />`));
}
// Stamp the service worker cache name with a hash of every precached asset, so changing any of
// them ships a new worker, a fresh cache and removal of the old cache (no manual version bumps).
{
  const workerPath = path.join(output, 'service-worker.js');
  const worker = fs.readFileSync(workerPath, 'utf8');
  const assets = JSON.parse(worker.match(/const ASSETS = (\[.*?\]);/)[1].replace(/'/g, '"'));
  const hash = require('node:crypto').createHash('sha256');
  for (const asset of assets) {
    const file = asset.endsWith('/') ? asset + 'index.html' : asset;
    hash.update(asset).update(fs.readFileSync(path.join(output, file)));
  }
  fs.writeFileSync(workerPath, worker.replace('__BUILD_ID__', hash.digest('hex').slice(0, 12)));
}
// The typing race stays hidden until its server address is set.
const raceServer = (process.env.RACE_SERVER_URL || '').replace(/\/$/, '');
if (raceServer && !/^wss?:\/\/[\w.-]+(:\d+)?$/.test(raceServer)) throw new Error('RACE_SERVER_URL must look like wss://host with no path.');
fs.writeFileSync(path.join(output, 'api-config.js'), `window.JPEDIA_CONFIG = Object.freeze({ API_BASE_URL: ${JSON.stringify(apiBase.replace(/\/$/, ''))}, RACE_SERVER_URL: ${JSON.stringify(raceServer)} });\n`);
const publicRoutes = ['/', '/jobs', '/communities', '/faqs', '/boards', '/services', '/services/preparation', '/services/eligibility', '/daily-learning/', '/mock-tests/', '/privacy', '/terms', '/about', '/contact', '/tools/', ...require('./tools/registry.js').TOOLS.map(tool => require('./tools/registry.js').url(tool.slug)), '/typing/', '/app/'];
const escapeXml = value => String(value).replace(/[<>&'\"]/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '\"': '&quot;' })[char]);
async function writeSitemap() {
  const urls = new Set(publicRoutes.map(route => `${canonicalHost}${route}`));
  if (process.env.VERCEL === '1') {
    try {
      const response = await fetch(`${apiBase.replace(/\/$/, '')}/jobs?page=1&limit=100`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(`Public jobs endpoint returned ${response.status}`);
      const payload = await response.json();
      if (!Array.isArray(payload.data)) throw new Error('Public jobs endpoint returned an unexpected response.');
      const pages = Math.min(500, Math.ceil((payload.pagination?.total || payload.data.length) / 100));
      const allPages = [payload];
      for (let start = 2; start <= pages; start += 10) {
        const batch = await Promise.all(Array.from({ length: Math.min(10, pages - start + 1) }, async (_, offset) => {
          const page = start + offset;
          const result = await fetch(`${apiBase.replace(/\/$/, '')}/jobs?page=${page}&limit=100`, { signal: AbortSignal.timeout(8000) });
          if (!result.ok) throw new Error(`Public jobs page ${page} returned ${result.status}`);
          return result.json();
        }));
        allPages.push(...batch);
      }
      for (const job of allPages.flatMap(page => page.data || [])) {
        if (job.status === 'PUBLISHED' && typeof job.slug === 'string' && job.slug.trim())
          urls.add(`${canonicalHost}/jobs/${encodeURIComponent(job.slug.trim())}`);
      }
    } catch (error) {
      console.warn('Could not add public job URLs to sitemap:', error.message);
    }
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...urls].map(url => `  <url><loc>${escapeXml(url)}</loc></url>`).join('\n')}\n</urlset>\n`;
  fs.writeFileSync(path.join(output, 'sitemap.xml'), xml);
}
fs.writeFileSync(path.join(output, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /profile\nDisallow: /settings\nDisallow: /services/tracker\n\nSitemap: ${canonicalHost}/sitemap.xml\n`);
// Social links for pages that never call the API (tools pages). A copy taken at build time; it refreshes on
// every deploy. Without the API (local builds, or the API down) the icons show as "coming soon".
async function writeSiteLinks() {
  let links = {};
  if (process.env.VERCEL === '1') {
    try {
      const response = await fetch(`${apiBase.replace(/\/$/, '')}/site-links`, { signal: AbortSignal.timeout(8000) });
      const result = await response.json();
      if (response.ok && result.success && result.data && typeof result.data === 'object') links = result.data;
    } catch (error) {
      console.warn('Could not copy the social links for tools pages:', error.message);
    }
  }
  const safe = Object.fromEntries(Object.entries(links).filter(([key, value]) => /^[a-z]+$/.test(key) && typeof value === 'string' && value.startsWith('https://')));
  fs.writeFileSync(path.join(output, 'site-links.json'), `${JSON.stringify(safe)}\n`);
}
// The list of files "Use offline" saves: every tool page, the shared files and engines, and the big optional engines
// (reading scans, photo background) in their own groups, each with its size so the page can say how much it will use.
function writeOfflineManifest() {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
  const toUrl = (file) => `/${path.relative(output, file).split(path.sep).join('/')}`;
  const entry = (file) => ({ url: toUrl(file), size: fs.statSync(file).size });
  const toolsDir = path.join(output, 'tools');
  const all = walk(toolsDir);
  const under = (file, folder) => toUrl(file).startsWith(`/tools/${folder}/`);
  const ocrLang = (file, lang) => toUrl(file).endsWith(`/lang/${lang}.traineddata.gz`);
  const pages = all.filter((file) => path.basename(file) === 'index.html').map((file) => toUrl(file).replace(/index\.html$/, ''));
  const core = [...all.filter((file) => !under(file, 'lib/ocr') && !under(file, 'lib/bg') && path.basename(file) !== 'index.html' && path.basename(file) !== 'offline-manifest.json'), ...walk(path.join(output, 'fonts'))].map(entry);
  const ocr = all.filter((file) => under(file, 'lib/ocr') && !toUrl(file).includes('/lang/')).concat(all.filter((file) => ocrLang(file, 'eng'))).map(entry);
  const group = (id, files, extra = {}) => ({ id, files, size: files.reduce((sum, file) => sum + file.size, 0), ...extra });
  const groups = [
    group('core', core, { required: true }),
    group('ocr', ocr),
    group('ocr-hin', all.filter((file) => ocrLang(file, 'hin')).map(entry), { needs: 'ocr' }),
    group('ocr-ben', all.filter((file) => ocrLang(file, 'ben')).map(entry), { needs: 'ocr' }),
    group('bg', all.filter((file) => under(file, 'lib/bg')).map(entry)),
  ];
  const build = require('node:crypto').createHash('sha256').update(JSON.stringify(groups.map((item) => item.files)) + pages.join()).digest('hex').slice(0, 12);
  fs.writeFileSync(path.join(toolsDir, 'offline-manifest.json'), `${JSON.stringify({ build, pages, groups })}\n`);
}
writeOfflineManifest();
// The list the Android app needs to carry the site inside it (see mobile/android/.../SiteFiles.java): every file with
// its SHA-256, and the page addresses that are answered by another page (the rewrites in vercel.json). The app
// compares this list on the live site with its own to download just the files that changed. The large optional
// engines (reading scans, photo background) and the reachability probe are left out: they always come from the network.
function writeAppManifest() {
  const crypto = require('node:crypto');
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
  const files = {};
  for (const file of walk(output).sort()) {
    const url = `/${path.relative(output, file).split(path.sep).join('/')}`;
    if (url === '/app-manifest.json' || url === '/connectivity-check.txt' || url.startsWith('/tools/lib/bg/') || url.startsWith('/tools/lib/ocr/') || url.endsWith('.map')) continue;
    files[url] = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  }
  const { rewrites = [], headers: rules = [] } = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const pages = rewrites.filter((rule) => rule.destination === '/index.html').map((rule) => rule.source);
  // Headers that hold for every request to a path (no "has" condition); the app sets its own Cache-Control.
  const headers = rules.filter((rule) => !rule.has && !rule.source.includes(':')).map((rule) => ({
    source: rule.source,
    headers: Object.fromEntries(rule.headers.filter((header) => header.key.toLowerCase() !== 'cache-control').map((header) => [header.key, header.value])),
  })).filter((rule) => Object.keys(rule.headers).length);
  const build = crypto.createHash('sha256').update(JSON.stringify(files)).update(JSON.stringify(pages)).update(JSON.stringify(headers)).digest('hex').slice(0, 16);
  fs.writeFileSync(path.join(output, 'app-manifest.json'), `${JSON.stringify({ build, pages, headers, files })}\n`);
}
Promise.all([writeSitemap(), writeSiteLinks()]).then(writeAppManifest).then(() => console.info('Built static Set Become Get frontend with public API origin:', parsed.origin)).catch(error => { console.error(error); process.exitCode = 1; });
