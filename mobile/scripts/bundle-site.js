// Puts the built website (../frontend/public, from `node build.js`) inside the app, at www/site/, so the app opens
// its screens from the phone instead of loading them over the internet. Only the files in app-manifest.json are
// copied, each checked against its SHA-256. The app answers www.setbget.in addresses from these files and keeps
// them current by itself (SiteFiles.java), so a new app build is needed only for changes to the app itself.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const from = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'frontend', 'public'));
const to = path.join(__dirname, '..', 'www', 'site');
const manifest = JSON.parse(fs.readFileSync(path.join(from, 'app-manifest.json'), 'utf8'));
fs.rmSync(to, { recursive: true, force: true });
let bytes = 0;
for (const [url, sha] of Object.entries(manifest.files)) {
  if (!/^\/[\w.\-\/@+]+$/.test(url) || url.includes('..')) throw new Error(`Unexpected file name in the manifest: ${url}`);
  // Android's packager unpacks .gz files and drops the ending, so the app would not find them.
  if (url.endsWith('.gz')) throw new Error(`Rename ${url}: a .gz file does not survive in an Android app`);
  const data = fs.readFileSync(path.join(from, url));
  if (crypto.createHash('sha256').update(data).digest('hex') !== sha) throw new Error(`${url} does not match the manifest`);
  fs.mkdirSync(path.dirname(path.join(to, url)), { recursive: true });
  fs.writeFileSync(path.join(to, url), data);
  bytes += data.length;
}
fs.copyFileSync(path.join(from, 'app-manifest.json'), path.join(to, 'app-manifest.json'));
console.info(`Put ${Object.keys(manifest.files).length} files (${(bytes / 1048576).toFixed(1)} MB) of build ${manifest.build} in the app.`);
