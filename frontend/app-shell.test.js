const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (...parts) => fs.readFileSync(path.join(__dirname, ...parts), 'utf8');
const shell = read('app-shell.js');

test('the app design has every word in English, Hindi and Bengali', () => {
  const words = new Function(`return ${shell.match(/const WORDS = (\{[\s\S]*?\n\});/)[1]}`)();
  const keys = Object.keys(words.en).sort();
  for (const language of ['hi', 'bn']) assert.deepEqual(Object.keys(words[language]).sort(), keys, language);
  for (const language of Object.values(words)) for (const [key, text] of Object.entries(language)) assert.ok(text.trim(), key);
  const used = [...shell.matchAll(/\bw\("(\w+)"\)/g)].map((match) => match[1]);
  assert.deepEqual(used.filter((key) => !keys.includes(key)), []);
});
test('every page starts with app-boot.js, and the exam screen does not', () => {
  for (const page of ['index.html', 'typing/index.html', 'daily-learning/index.html', 'mock-tests/index.html', 'mock-tests/report.html', 'app/index.html', 'tools/index.html', 'tools/open.html', 'tools/tool.html'])
    assert.ok(read(page).indexOf('/app-boot.js') > 0 && read(page).indexOf('/app-boot.js') < read(page).indexOf('rel="stylesheet"'), page);
  assert.equal(read('mock-tests', 'exam.html').includes('app-boot.js'), false);
});
test('the app files are kept for offline use with the tools', () => {
  const shared = read('service-worker.js').match(/const TOOLS_SHARED = \[(.*?)\]/)[1];
  for (const file of ['/app-boot.js', '/app-shell.js', '/app-shell.css']) assert.ok(shared.includes(`'${file}'`), file);
});
test('the Android part offers the calls the page makes, and is registered before the app starts', () => {
  const java = (name) => read('..', 'mobile', 'android', 'app', 'src', 'main', 'java', 'in', 'setbget', 'app', name);
  const plugin = java('SaveFilePlugin.java');
  assert.match(plugin, /@CapacitorPlugin\(name = "SaveFile"\)/);
  for (const method of ['begin', 'append', 'save', 'share']) assert.match(plugin, new RegExp(`void ${method}\\(PluginCall call\\)`));
  const main = java('MainActivity.java');
  assert.ok(main.indexOf('registerPlugin(SaveFilePlugin.class)') > 0 && main.indexOf('registerPlugin(SaveFilePlugin.class)') < main.indexOf('super.onCreate(savedInstanceState)'));
  assert.match(read('..', 'mobile', 'ios', 'App', 'App', 'Info.plist'), /NSPhotoLibraryAddUsageDescription/);
});
