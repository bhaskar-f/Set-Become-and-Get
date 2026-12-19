/* Changing words on a scanned page. The page is a picture, so the old words cannot be taken out of it: the part of
   the picture they cover is painted over with the paper colour, and the new words are written there as real text.
   edits: [{ page (0-based), rect: { u, v, w, h } (0-1 from the top left, as the reader sees the page), text, ink, bg ('#rrggbb'), lines (how many lines the old words had) }].
   A plain function on a document, so tests run it in Node. */
const { rgb, StandardFonts } = require('pdf-lib');
const { loadNoto } = require('./pdf-noto.js');

class ScanEditError extends Error { constructor(code, message) { super(message || code); this.code = code; } }
const colour = (hex) => { const n = parseInt(String(hex || '#000000').replace('#', '').padEnd(6, '0').slice(0, 6), 16); return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

async function editScan(doc, edits) {
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const encodable = (font, text) => { try { font.encodeText(text); return true; } catch { return false; } };
  const needNoto = new Set();
  for (const edit of edits) for (const ch of String(edit.text)) if (!/\s/.test(ch) && !encodable(helvetica, ch)) needNoto.add(ch.codePointAt(0));
  const noto = needNoto.size ? await loadNoto(doc, needNoto, ['400']) : null;
  let changed = 0;
  for (const edit of edits) {
    const page = doc.getPages()[edit.page];
    if (!page) throw new ScanEditError('pages');
    if (((page.getRotation().angle % 360) + 360) % 360 !== 0) throw new ScanEditError('rotated');
    const box = page.getCropBox();
    const x = box.x + edit.rect.u * box.width, w = edit.rect.w * box.width;
    const h = edit.rect.h * box.height, top = box.y + box.height - edit.rect.v * box.height;
    const pad = Math.max(1.5, h * 0.06);
    page.drawRectangle({ x: x - pad, y: top - h - pad, width: w + pad * 2, height: h + pad * 2, color: colour(edit.bg) });
    const text = String(edit.text ?? '').replace(/\s+/g, ' ').trim();
    if (!text) { changed++; continue; }
    // One font for the whole text: Helvetica when it can write every letter, else the Noto file that has most of them.
    let font = helvetica;
    let write = (line) => line;
    if (!encodable(helvetica, text)) {
      const counts = new Map();
      for (const ch of text) { const entry = noto && noto.pick(ch.codePointAt(0), false); if (entry) counts.set(entry, (counts.get(entry) || 0) + 1); }
      const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (!best) throw new ScanEditError('glyphs', text);
      font = best.pdf;
      write = (line) => [...line].filter((ch) => best.use.has(ch.codePointAt(0)) || /\s/.test(ch)).join('');
    }
    // The size the old words had (box height over its lines), made smaller until the new words fit in the box.
    let size = Math.min(48, Math.max(6, h / Math.max(1, edit.lines || 1) / 1.25));
    let lines;
    for (;;) {
      lines = [];
      let current = '';
      for (const word of write(text).split(' ')) {
        const attempt = current ? `${current} ${word}` : word;
        if (font.widthOfTextAtSize(attempt, size) <= w || !current) { current = attempt; } else { lines.push(current); current = word; }
      }
      lines.push(current);
      if (lines.length * size * 1.2 <= h * 1.08 && lines.every((line) => font.widthOfTextAtSize(line, size) <= w * 1.02)) break;
      size *= 0.94;
      if (size < 5) throw new ScanEditError('overflow');
    }
    lines.forEach((line, index) => page.drawText(line, { x, y: top - size * 0.95 - index * size * 1.2, size, font, color: colour(edit.ink) }));
    changed++;
  }
  return changed;
}

module.exports = { editScan, ScanEditError };
