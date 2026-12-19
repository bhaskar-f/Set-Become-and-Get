/* A PDF from typed or pasted text: real, selectable text on A4 pages, in English, Hindi and Bengali (Noto Sans, embedded as a subset).
   A plain function, so tests run it in Node.
   input: { title, text, size (10-18), lines (spacing 1.2-1.8) } */
const { PDFDocument, PDFOperator, PDFName, PDFHexString, endMarkedContent, rgb } = require('pdf-lib');
const { loadNoto } = require('./pdf-noto.js');

class TextDocError extends Error { constructor(code, message) { super(message || code); this.code = code; } }

async function makeTextPdf({ title = '', text = '', size = 12, spacing = 1.45 }) {
  const body = String(text).replace(/\r\n?/g, '\n');
  if (!body.trim() && !String(title).trim()) throw new TextDocError('empty');
  const chars = new Set([...Array(95).keys()].map((n) => n + 32));
  for (const ch of `${title}${body}`) if (!/\s/.test(ch)) chars.add(ch.codePointAt(0));
  const doc = await PDFDocument.create();
  const noto = await loadNoto(doc, chars, ['400', '700']);
  if (!noto.pick(65, false)) throw new TextDocError('fonts', 'The fonts for this text could not be loaded.');
  const WIDTH = 595.28, HEIGHT = 841.89, M = 56;
  const fontOf = (word, bold) => {
    for (const ch of word) { const cp = ch.codePointAt(0); if (cp > 0x2ff) return noto.pick(cp, bold) || noto.pick(65, bold); }
    return noto.pick(word.codePointAt(0), bold) || noto.pick(65, bold);
  };
  const usable = (entry, word) => [...word].filter((ch) => entry.use.has(ch.codePointAt(0))).join('');
  const latin = noto.pick(65, false);
  const space = (fontSize) => latin.pdf.widthOfTextAtSize(' ', fontSize);
  let page = doc.addPage([WIDTH, HEIGHT]);
  let y = HEIGHT - M;
  const lineHeight = size * spacing;
  const drawLine = (words, fontSize, bold) => {
    if (y - fontSize < M) { page = doc.addPage([WIDTH, HEIGHT]); y = HEIGHT - M; }
    let x = M;
    for (const word of words) {
      const entry = fontOf(word, bold);
      const shown = usable(entry, word);
      if (shown) {
        // Hindi and Bengali are drawn as shaped glyphs, whose stored order is not reading order; the exact word is attached so a viewer copies and searches it correctly.
        const marked = /[\u0900-\u09ff]/.test(word);
        if (marked) page.pushOperators(PDFOperator.of('BDC', [PDFName.of('Span'), doc.context.obj({ ActualText: PDFHexString.fromText(word) })]));
        page.drawText(shown, { x, y: y - fontSize, size: fontSize, font: entry.pdf, color: rgb(0.08, 0.08, 0.08) });
        if (marked) page.pushOperators(endMarkedContent());
      }
      x += (shown ? entry.pdf.widthOfTextAtSize(shown, fontSize) : 0) + space(fontSize);
    }
    y -= fontSize === size ? lineHeight : fontSize * spacing;
  };
  const wrap = (paragraph, fontSize, bold) => {
    const words = paragraph.split(/\s+/).filter(Boolean);
    const lines = [];
    let current = [], width = 0;
    for (const word of words) {
      const entry = fontOf(word, bold);
      const w = entry.pdf.widthOfTextAtSize(usable(entry, word) || ' ', fontSize);
      if (current.length && width + space(fontSize) + w > WIDTH - 2 * M) { lines.push(current); current = []; width = 0; }
      width += (current.length ? space(fontSize) : 0) + w;
      current.push(word);
    }
    if (current.length) lines.push(current);
    return lines;
  };
  if (String(title).trim()) {
    for (const line of wrap(String(title).trim(), size + 6, true)) drawLine(line, size + 6, true);
    y -= size * 0.6;
  }
  for (const paragraph of body.split('\n')) {
    if (!paragraph.trim()) { y -= lineHeight * 0.6; continue; }
    for (const line of wrap(paragraph, size, false)) drawLine(line, size, false);
  }
  return { bytes: await doc.save({ useObjectStreams: true }), pages: doc.getPageCount() };
}

module.exports = { makeTextPdf, TextDocError };
