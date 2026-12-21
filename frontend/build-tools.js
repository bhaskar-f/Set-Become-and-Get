/* Build steps for the file tools and the self-hosted fonts. Used by build.js. */
const fs = require('node:fs');
const path = require('node:path');
const registry = require('./tools/registry.js');

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (match, name) => {
  if (!(name in values)) throw new Error(`Template value ${name} is missing.`);
  return values[name];
});

// English names and blurbs from page-i18n.js, so the HTML has real text before scripts run (and for search engines).
function englishText() {
  const source = fs.readFileSync(path.join(__dirname, 'page-i18n.js'), 'utf8');
  const sandbox = { window: {}, document: { readyState: 'complete', documentElement: {}, querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, dispatchEvent() {} }, localStorage: { getItem: () => 'en', setItem() {} }, CustomEvent: class {} };
  require('node:vm').runInNewContext(source, sandbox);
  return (key) => {
    const text = sandbox.window.SetBGetPageI18n.t(key);
    if (text === key) throw new Error(`page-i18n.js has no English text for "${key}".`);
    return text;
  };
}

// One card for a family of tools; its other members are in the page for search, and hidden until then.
function listCards(tools, en) {
  return tools.map((tool) => {
    const family = registry.familyOf(tool.slug);
    if (!family) return cardHtml(tool, en);
    return (tool.slug === family.lead ? `${cardHtml({ ...tool, nameKey: family.nameKey, blurbKey: family.blurbKey }, en, 'data-family')}\n` : '') + cardHtml(tool, en, 'data-member hidden');
  }).join('\n');
}
function familyTabs(tool, en) {
  const family = registry.familyOf(tool.slug);
  if (!family) return '';
  const current = family.tabs.some(([slug]) => slug === tool.slug) ? tool.slug : family.lead;
  return `\n      <nav class="tool-family" aria-label="${escapeHtml(en(family.nameKey))}" data-t-aria="${family.nameKey}">${family.tabs.map(([slug, key]) =>
    `<a class="tool-chip" href="${registry.url(slug)}"${slug === current ? ' aria-current="page"' : ''} data-t="${key}">${escapeHtml(en(key))}</a>`).join('')}</nav>\n`;
}

function cardHtml(tool, en, mark = '') {
  return `          <a class="tool-card" href="${registry.url(tool.slug)}" data-slug="${tool.slug}"${mark ? ` ${mark}` : ''}>
            <svg viewBox="0 0 48 48" aria-hidden="true">${tool.icon}</svg>
            <strong data-t="${tool.nameKey}">${escapeHtml(en(tool.nameKey))}</strong><span data-t="${tool.blurbKey}">${escapeHtml(en(tool.blurbKey))}</span>
          </a>`;
}

/* Writes public/tools/index.html (the hub) and public/tools/<slug>/index.html for every tool.
   Returns the written pages, relative to output. */
function buildToolPages({ root, output, canonicalHost }) {
  const en = englishText();
  const toolsDir = path.join(root, 'tools');
  const outDir = path.join(output, 'tools');
  fs.mkdirSync(path.join(outDir, 'core'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'modules'), { recursive: true });
  for (const name of ['registry.js', 'hub.js', 'open.js', 'offline-pack.js']) fs.copyFileSync(path.join(toolsDir, name), path.join(outDir, name));
  for (const name of ['kit.js', 'store.js', 'pages.js', 'images.js', 'office.js', 'docpages.js', 'corners.js', 'textdiff.js', 'pdftext.js', 'textstats.js', 'reader.js', 'resample.js', 'exif.js', 'marks.js', 'studio.js', 'studio-brush.js', 'studio-icons.js', 'matting.js', 'sigcheck.js', 'cca-roots.js', 'sigview.js']) fs.copyFileSync(path.join(toolsDir, 'core', name), path.join(outDir, 'core', name));

  const pages = [];
  const hub = registry.url('');
  // The tools have their own header and footer, without the job site's menu.
  const part = (name) => fill(fs.readFileSync(path.join(toolsDir, `${name}.html`), 'utf8').trimEnd(), { HUB: hub });
  const shell = { HUB: hub, HEADER: part('header'), FOOTER: part('footer') };
  const groups = registry.CATEGORIES.map((category) => {
    const tools = registry.TOOLS.filter((tool) => tool.category === category.id);
    if (!tools.length) return '';
    return `      <section class="tool-group" data-category="${category.id}" aria-labelledby="cat-${category.id}">
        <h2 id="cat-${category.id}" data-t="${category.nameKey}">${escapeHtml(en(category.nameKey))}</h2>
        <div class="tool-cards">
${listCards(tools, en)}
        </div>
      </section>`;
  }).filter(Boolean).join('\n\n');
  // The tools as an installable app: its own address space (scope) is the tools folder, wherever it is served from.
  const manifestUrl = `${hub}manifest.webmanifest`;
  fs.writeFileSync(path.join(outDir, 'manifest.webmanifest'), `${JSON.stringify({
    id: hub, name: 'Set Become Get tools', short_name: 'SBG tools', description: 'Free file tools that work on your device, with or without internet.',
    start_url: `${hub}?source=app`, scope: hub, display: 'standalone', orientation: 'any', background_color: '#f6f1e6', theme_color: '#ea4a1f', lang: 'en',
    icons: [{ src: '/favicon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: '/favicon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }],
  }, null, 2)}\n`);
  const hubHtml = fill(fs.readFileSync(path.join(toolsDir, 'index.html'), 'utf8'), {
    ...shell, CANONICAL: `${canonicalHost}${hub}`, CARDS: groups, MANIFEST: manifestUrl, COUNT: String(registry.TOOLS.length - registry.FAMILIES.reduce((sum, family) => sum + family.slugs.length - 1, 0)),
    POPULAR: registry.POPULAR.map((slug) => cardHtml(registry.find(slug), en)).join('\n'),
  });
  fs.writeFileSync(path.join(outDir, 'index.html'), hubHtml);
  pages.push(path.join('tools', 'index.html'));

  // "Open a file": choose a file (or receive one from the Android app) and see the tools that fit it. Not in the sitemap.
  fs.mkdirSync(path.join(outDir, 'open'), { recursive: true });
  fs.writeFileSync(path.join(outDir, 'open', 'index.html'), fill(fs.readFileSync(path.join(toolsDir, 'open.html'), 'utf8'), { ...shell, CANONICAL: `${canonicalHost}${hub}open/`, MANIFEST: manifestUrl }));
  pages.push(path.join('tools', 'open', 'index.html'));

  const template = fs.readFileSync(path.join(toolsDir, 'tool.html'), 'utf8');
  for (const tool of registry.TOOLS) {
    if (!/^[a-z0-9-]+$/.test(tool.slug)) throw new Error(`Tool slug "${tool.slug}" must use only a-z, 0-9 and -.`);
    // A tool can reuse another tool's panel and script (base), with its own page, name and presets.
    const source = tool.base || tool.slug;
    const panel = fs.readFileSync(path.join(toolsDir, 'panels', `${source}.html`), 'utf8');
    fs.copyFileSync(path.join(toolsDir, 'modules', `${source}.js`), path.join(outDir, 'modules', `${source}.js`));
    const canonical = `${canonicalHost}${registry.url(tool.slug)}`;
    const jsonLd = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'WebApplication', name: tool.title, url: canonical,
      description: tool.description, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any (runs in the browser)',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
      publisher: { '@type': 'Organization', name: 'Set Become Get', url: canonicalHost },
    }).replace(/</g, '\\u003c');
    const html = fill(template, {
      SLUG: tool.slug, TITLE: escapeHtml(tool.title), DESCRIPTION: escapeHtml(tool.description), CANONICAL: canonical, JSONLD: jsonLd, ...shell, MANIFEST: manifestUrl,
      NAME_KEY: tool.nameKey, NAME: escapeHtml(en(tool.nameKey)), BLURB_KEY: tool.blurbKey, BLURB: escapeHtml(en(tool.blurbKey)), PANEL: panel.trimEnd(), FAMILY: familyTabs(tool, en),
      // PDF tools also get the page helpers (background PDF jobs, page pictures, page ranges).
      // Helpers by kind of tool: page tools for PDFs (and any tool that asks for them), picture helpers for images.
      HELPERS: [...new Set([...(tool.category === 'pdf' ? ['pages'] : []), ...(tool.category === 'image' ? ['images'] : []), ...(tool.category === 'office' ? ['office'] : []), ...(tool.uses || [])])]
        .map((name) => `\n    <script defer src="/tools/core/${name}.js"></script>`).join(''),
      MODULE: source,
    });
    fs.mkdirSync(path.join(outDir, tool.slug), { recursive: true });
    fs.writeFileSync(path.join(outDir, tool.slug, 'index.html'), html);
    pages.push(path.join('tools', tool.slug, 'index.html'));
  }
  return pages;
}

/* Fonts are served from our own address instead of Google's, so no visitor's address is sent to Google
   and tools pages can forbid every other host. Only the scripts the site uses are kept. */
const FONTS = [
  { pkg: 'anek-latin', css: 'standard.css', family: 'Anek Latin' },
  { pkg: 'anek-devanagari', css: 'wght.css', family: 'Anek Devanagari' },
  { pkg: 'anek-bangla', css: 'wght.css', family: 'Anek Bangla' },
  { pkg: 'noto-sans', css: 'wght.css', family: 'Noto Sans' },
  { pkg: 'noto-sans-devanagari', css: 'wght.css', family: 'Noto Sans Devanagari' },
  { pkg: 'noto-sans-bengali', css: 'wght.css', family: 'Noto Sans Bengali' },
  { pkg: 'noto-sans-mono', css: 'wght.css', family: 'Noto Sans Mono' },
];
const SUBSETS = new Set(['latin', 'latin-ext', 'devanagari', 'bengali']);
function buildFonts({ root, output }) {
  const outDir = path.join(output, 'fonts');
  fs.mkdirSync(outDir, { recursive: true });
  const css = ['/* Self-hosted fonts (SIL Open Font License), from @fontsource-variable. Built by build-tools.js. */'];
  for (const font of FONTS) {
    const pkgDir = path.join(root, 'node_modules', '@fontsource-variable', font.pkg);
    const source = fs.readFileSync(path.join(pkgDir, font.css), 'utf8');
    let kept = 0;
    for (const [, name, body] of source.matchAll(/\/\* ([\w-]+) \*\/\s*@font-face\s*\{([^}]*)\}/g)) {
      const subset = name.slice(font.pkg.length + 1).replace(/-(standard|wght|wdth)-(normal|italic)$/, '');
      if (!SUBSETS.has(subset) || !name.endsWith('-normal')) continue;
      const file = body.match(/url\(\.\/files\/([\w.-]+\.woff2)\)/)?.[1];
      if (!file) throw new Error(`No font file in ${font.pkg}/${font.css} for ${name}.`);
      fs.copyFileSync(path.join(pkgDir, 'files', file), path.join(outDir, file));
      css.push(`@font-face {${body.replace(/font-family:\s*'[^']+'/, `font-family: '${font.family}'`).replace(/url\(\.\/files\//, 'url(/fonts/')}}`);
      kept++;
    }
    if (!kept) throw new Error(`No usable font faces found for ${font.pkg}.`);
  }
  fs.writeFileSync(path.join(outDir, 'fonts.css'), `${css.join('\n')}\n`);
}

module.exports = { buildToolPages, buildFonts, FONTS };
