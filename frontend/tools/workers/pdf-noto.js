/* Noto Sans fonts (SIL Open Font Licence) for letters a PDF's own font and the standard fonts cannot write:
   the rupee sign, Hindi and Bengali. The font files are small static files served from this site
   (/tools/fonts/) and fetched only when such a letter is typed; the worker is given a loader for them. Only the
   letters used are embedded in the PDF (a subset), shaped by fontkit so Hindi and Bengali join correctly. */
// fontkit's Hindi and Bengali shaping was compiled with generators and needs this runtime in a global.
if (typeof globalThis.regeneratorRuntime === 'undefined') globalThis.regeneratorRuntime = require('regenerator-runtime');
const fontkit = require('@pdf-lib/fontkit');

const FAMILIES = ['latin', 'latin-ext', 'devanagari', 'bengali'];
const fileName = (family, weight) => (family === 'devanagari' || family === 'bengali'
  ? `noto-sans-${family}-${family}-${weight}-normal.woff`
  : `noto-sans-${family}-${weight}-normal.woff`);

let loader = null;
function setFontLoader(fn) { loader = fn; }

/* Loads and embeds the Noto fonts needed for `chars` (code points) in the given weights ("400", "700").
   Returns { pick(codePoint, bold) → { key, pdf } | null }. */
async function loadNoto(doc, chars, weights) {
  if (!loader) return { pick: () => null };
  doc.registerFontkit(fontkit);
  const entries = [];
  for (const weight of weights) {
    for (const family of FAMILIES) {
      const bytes = await loader(fileName(family, weight));
      const face = fontkit.create(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      const covers = [...chars].filter((cp) => face.hasGlyphForCodePoint(cp));
      entries.push({ key: `Noto-${family}-${weight}`, weight, family, face, covers: new Set(covers), bytes, pdf: null });
    }
  }
  const claimed = new Set();
  for (const weight of weights) {
    for (const entry of entries.filter((item) => item.weight === weight)) {
      entry.use = new Set([...entry.covers].filter((cp) => !claimed.has(`${weight}:${cp}`)));
      entry.use.forEach((cp) => claimed.add(`${weight}:${cp}`));
    }
  }
  for (const entry of entries) if (entry.use.size) entry.pdf = await doc.embedFont(entry.bytes instanceof Uint8Array ? entry.bytes : new Uint8Array(entry.bytes), { subset: true });
  return {
    pick(cp, bold) {
      const weight = bold && weights.includes('700') ? '700' : weights[0];
      return entries.find((entry) => entry.weight === weight && entry.pdf && entry.use.has(cp)) || null;
    },
  };
}

module.exports = { loadNoto, setFontLoader, FAMILIES, fileName };
