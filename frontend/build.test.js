const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = __dirname;
function build(env) {
  return spawnSync(process.execPath, ['build.js'], { cwd: root, env, encoding: 'utf8' });
}

test('Vercel builds require an explicit public API URL and embed only that URL', () => {
  const missing = { ...process.env, VERCEL: '1' };
  delete missing.PUBLIC_API_BASE_URL;
  const rejected = build(missing);
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr, /PUBLIC_API_BASE_URL/);

  const preview = build({ ...process.env, VERCEL: '1', PUBLIC_API_BASE_URL: 'https://api-preview.example/api' });
  assert.equal(preview.status, 0, preview.stderr);
  const config = fs.readFileSync(path.join(root, 'public', 'api-config.js'), 'utf8');
  assert.ok(config.includes('https://api-preview.example/api'));
  assert.doesNotMatch(config, /SECRET|MONGODB|PASSWORD|JWT_/);
  assert.ok(fs.existsSync(path.join(root, 'public', 'i18n.js')));
  assert.ok(fs.existsSync(path.join(root, 'public', 'job-format.js')));
  assert.ok(fs.existsSync(path.join(root, 'public', 'offline-connectivity.js')));
  assert.ok(fs.existsSync(path.join(root, 'public', 'service-worker.js')));
  assert.ok(fs.existsSync(path.join(root, 'public', 'offline.html')));
  assert.ok(fs.existsSync(path.join(root, 'public', 'logo.png')));
  const shippedHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  const linked = [...shippedHtml.matchAll(/(?:href|src)="\/([\w./-]+\.(?:css|js))(?:\?v=[0-9a-f]{10})?"/g)];
  assert.ok(linked.length > 10, 'index.html should link its scripts and styles');
  for (const asset of linked)
    assert.ok(fs.existsSync(path.join(root, 'public', asset[1])), `${asset[1]} is linked from index.html but missing from the build`);
  assert.match(shippedHtml, /href="\/paper\.css\?v=[0-9a-f]{10}"/, 'styles must carry a content version');
  assert.ok(fs.existsSync(path.join(root, 'public', 'connectivity-check.txt')));
  assert.equal(fs.readFileSync(path.join(root, 'public', 'connectivity-check.txt'), 'utf8').trim(), 'ok');
  for (const asset of ['index.html', 'game.css', 'game.js', 'questions.js', 'storage.js'])
    assert.ok(fs.existsSync(path.join(root, 'public', 'number-rush', asset)), `${asset} must ship with the game`);
  assert.match(fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8'), /offline-connectivity\.js/);
  const worker = fs.readFileSync(path.join(root, 'public', 'service-worker.js'), 'utf8');
  assert.match(worker, /const CACHE = 'setbget-number-rush-[0-9a-f]{12}'/, 'cache name must carry the build hash');
  assert.doesNotMatch(worker, /__BUILD_ID__/);
  assert.doesNotMatch(worker.match(/const ASSETS = \[(.*?)\];/)?.[1] || '', /connectivity-check\.txt/);
  assert.match(worker, /pathname === '\/connectivity-check\.txt'\) return;/, 'the probe must never be intercepted');
  assert.match(worker.match(/const ASSETS = \[(.*?)\];/)[1], /'\/offline-tools\.js'/, 'the offline tools list must work offline');
  for (const page of ['offline.html', 'number-rush/index.html'])
    for (const part of [/id="offlineTools"/, /src="\/offline-tools\.js"/])
      assert.match(fs.readFileSync(path.join(root, 'public', page), 'utf8'), part, `${page} lists the tools kept for offline use`);
  // Android App Links: the app (in.setbget.app, signed with the release key) may open www.setbget.in links.
  const links = JSON.parse(fs.readFileSync(path.join(root, 'public', '.well-known', 'assetlinks.json'), 'utf8'));
  assert.equal(links[0].target.package_name, 'in.setbget.app');
  assert.match(links[0].target.sha256_cert_fingerprints[0], /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  const manifest = fs.readFileSync(path.join(root, '..', 'mobile', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /android:autoVerify="true"[\s\S]*?android:scheme="https" android:host="www\.setbget\.in"/);
  assert.doesNotMatch(worker, /status < 500|status >= 500/, 'HTTP errors must not be converted into the offline page');
  const builtHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  assert.match(builtHtml, /<img src="\/logo\.png" alt="Set Become Get"/);
  assert.match(builtHtml, /services-menu-group[\s\S]*data-i18n="navigation\.brainGames"[\s\S]*href="\/number-rush\/"/);
  const mainNav = builtHtml.match(/<nav[^>]*class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1] || '';
  assert.doesNotMatch(mainNav.split('<details')[0], /href="\/number-rush\/"/);
  assert.ok(fs.readFileSync(path.join(root, 'public', 'job-content.js'), 'utf8').includes('renderDocument'));
  const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  assert.match(html, /<script defer src="\/analytics\.js"><\/script>/);
  const analytics = fs.readFileSync(path.join(root, 'public', 'analytics.js'), 'utf8');
  assert.match(analytics, /@vercel\/analytics/);
  assert.match(analytics, /_vercel\/insights\/script\.js/);
  for (const developmentOnly of ['translation-preview.html', 'translation-preview.js', 'translation-preview-restore.js', 'dev-fixtures/content-translated-job.fixture.js'])
    assert.equal(fs.existsSync(path.join(root, 'public', developmentOnly)), false, `${developmentOnly} must not enter production output`);
  for (const locale of ['en', 'hi', 'bn'])
    assert.ok(fs.existsSync(path.join(root, 'public', 'locales', `${locale}.json`)));
});

test('typing academy lessons only ask for keys already taught', () => {
  const { STAGES } = require('./typing/lessons.js');
  let taught = ' ';
  for (const [number, stage] of STAGES.entries()) {
    assert.equal(stage.lessons.length, 5, stage.id);
    taught += stage.keys;
    for (const [index, lesson] of stage.lessons.entries()) {
      assert.equal(lesson.parts.length, 4);
      if (!stage.keys) continue; // real-world practice uses the whole keyboard
      const allowed = number === 0 && index === 0 ? ' asdfjkl;' : taught;
      const unknown = [...lesson.parts.join('')].filter((c) => !allowed.includes(c));
      assert.deepEqual(unknown, [], `${stage.id} lesson ${index + 1}`);
    }
  }
  assert.equal(STAGES.length, 6);
});

test('race cars drive through every letter without leaping', () => {
  const window = {};
  require('node:vm').runInNewContext(fs.readFileSync(path.join(root, 'typing', 'race.js'), 'utf8'), { window, document: {} });
  const { stretches, drive } = window.TypingRace.motion;
  const words = 'the quick brown fox jumps over the lazy dog'.split(' ');
  const pieces = stretches(words, 12);
  assert.equal(pieces[0][0], 0);
  assert.equal(pieces.at(-1)[1], words.join(' ').length);
  pieces.slice(1).forEach(([start], i) => assert.equal(start, pieces[i][1], 'no letters skipped between stretches'));
  // Letters arriving every quarter second: the car keeps rolling rather than dashing and stopping.
  const car = { shown: 0, speed: 0 };
  let still = 0;
  let largest = 0;
  for (let frame = 0; frame < 600; frame++) {
    const target = Math.floor(frame / 15) + 1;
    const before = car.shown;
    drive(car, target, 1 / 60, 0.55);
    assert.ok(car.shown >= before && car.shown <= target, 'never backwards, never ahead of the typing');
    largest = Math.max(largest, car.shown - before);
    if (frame > 60 && car.shown - before < 0.005) still += 1;
  }
  assert.ok(largest < 0.2, 'no leaps');
  assert.ok(still < 30, `stood still for ${still} frames`);
  // And it arrives once the typing stops.
  for (let frame = 0; frame < 180; frame++) drive(car, 40, 1 / 60, 0.55);
  assert.equal(car.shown, 40);
});

test('the race engine revs with typing speed and falls when it stops', () => {
  const window = {};
  require('node:vm').runInNewContext(fs.readFileSync(path.join(root, 'typing', 'race-sound.js'), 'utf8'), { window, document: {} });
  const { rev } = window.RaceSound;
  const every = (gap) => Array.from({ length: 30 }, (_, i) => 10000 - i * gap);
  assert.equal(rev([], 10000), 0);
  assert.ok(rev(every(400), 10000) < rev(every(200), 10000), 'faster typing, higher revs');
  assert.equal(rev(every(50), 10000), 1);
  assert.equal(rev(every(100), 13000), 0, 'quiet again after a pause');
});

test('The app gets a list of the site files with their SHA-256, its pages and headers, engines included', () => {
  const built = build({ ...process.env, VERCEL: '', PUBLIC_API_BASE_URL: 'http://localhost:3000/api' });
  assert.equal(built.status, 0, built.stderr);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public', 'app-manifest.json'), 'utf8'));
  assert.match(manifest.build, /^[a-f0-9]{16}$/);
  const crypto = require('node:crypto');
  for (const url of ['/index.html', '/app-shell.js', '/tools/index.html', '/tools/compress-pdf/index.html', '/tools/open/index.html', '/fonts/anek-latin.woff2'].filter((url) => fs.existsSync(path.join(root, 'public', url))))
    assert.equal(manifest.files[url], crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'public', url))).digest('hex'), url);
  assert.ok(manifest.files['/index.html'] && manifest.files['/tools/open/index.html']);
  for (const url of Object.keys(manifest.files)) {
    assert.ok(fs.existsSync(path.join(root, 'public', url)), `${url} is listed but not built`);
    assert.doesNotMatch(url, /^\/connectivity-check\.txt$|^\/app-manifest\.json$/);
  }
  for (const engine of ['/tools/lib/bg/modnet.onnx', '/tools/lib/ocr/tesseract.min.js', '/tools/lib/ocr/lang/hin.traineddata.gz'])
    assert.ok(manifest.files[engine], `${engine} must be inside the app`);
  assert.ok(manifest.pages.includes('/jobs/:id') && manifest.pages.includes('/services/:path*'));
  const tools = manifest.headers.find((rule) => rule.source === '/tools(.*)');
  assert.match(tools.headers['Content-Security-Policy'], /default-src 'self'/);
  assert.ok(manifest.headers.every((rule) => !Object.keys(rule.headers).some((key) => key.toLowerCase() === 'cache-control')));
});
