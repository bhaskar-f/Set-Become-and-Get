/* Searchable PDFs from OCR results. The page picture stays exactly as it is; the words the reader found are written
   on top as invisible text (rendering mode 3), each in a marked span that carries its exact text, so searching and
   copying work in English, Hindi and Bengali. Letters are drawn with the Noto subset from pdf-noto.js.
   A plain function on data, so tests run it in Node.
   input: { pages: [{ width, height (pixels of the picture the words were found on),
                      words: [{ text, x0, y0, x1, y1 }] (pixels, y downwards),
                      jpeg?: bytes (when there is no PDF to put the text on) }] } */
const { PDFDocument, PDFOperator, PDFName, PDFHexString, pushGraphicsState, popGraphicsState, beginText, endText, setTextRenderingMode, setFontAndSize, setTextMatrix, showText, endMarkedContent } = require('pdf-lib');
const { loadNoto } = require('./pdf-noto.js');

class OcrError extends Error { constructor(code, message) { super(message || code); this.code = code; } }

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

async function ocrPdf(bytes, input) {
  const pages = input.pages || [];
  if (!pages.length) throw new OcrError('pages');
  const doc = bytes ? await PDFDocument.load(bytes) : await PDFDocument.create();
  if (bytes && doc.getPageCount() !== pages.length) throw new OcrError('pages');

  const chars = new Set();
  for (const page of pages) for (const word of page.words) for (const ch of clean(word.text)) chars.add(ch.codePointAt(0));
  const noto = await loadNoto(doc, chars, ['400']);

  let written = 0;
  for (let index = 0; index < pages.length; index++) {
    const found = pages[index];
    let page;
    if (bytes) page = doc.getPage(index);
    else {
      if (!found.jpeg) throw new OcrError('picture');
      const picture = await doc.embedJpg(found.jpeg);
      // A photo is taken to be 150 dots per inch, and the page is never longer than about A4.
      const scale = Math.min(72 / 150, 842 / Math.max(found.width, found.height));
      const width = found.width * scale, height = found.height * scale;
      page = doc.addPage([width, height]);
      page.drawImage(picture, { x: 0, y: 0, width, height });
    }
    const { width: pageWidth, height: pageHeight } = page.getSize();
    const sx = pageWidth / found.width, sy = pageHeight / found.height;
    const fonts = new Map();
    for (const word of found.words) {
      const text = clean(word.text);
      if (!text) continue;
      // The whole word goes in one font: the one that has most of its letters.
      const counts = new Map();
      for (const ch of text) { const entry = noto.pick(ch.codePointAt(0), false); if (entry) counts.set(entry, (counts.get(entry) || 0) + 1); }
      const entry = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (!entry) continue;
      if (!fonts.has(entry)) { page.setFont(entry.pdf); fonts.set(entry, page.fontKey); }
      const key = fonts.get(entry);
      const usable = [...text].filter((ch) => entry.use.has(ch.codePointAt(0))).join('');
      if (!usable) continue;
      const boxWidth = Math.max(1, (word.x1 - word.x0) * sx), boxHeight = Math.max(1, (word.y1 - word.y0) * sy);
      const size = Math.max(1, Math.min(boxHeight * 0.9, 96));
      const natural = entry.pdf.widthOfTextAtSize(usable, size) || 1;
      const stretch = Math.max(10, Math.min(400, (boxWidth / natural) * 100));
      const x = word.x0 * sx, y = pageHeight - word.y1 * sy + boxHeight * 0.15;
      page.pushOperators(
        pushGraphicsState(),
        PDFOperator.of('BDC', [PDFName.of('Span'), page.doc.context.obj({ ActualText: PDFHexString.fromText(text) })]),
        beginText(),
        setTextRenderingMode(3),
        PDFOperator.of('Tz', [page.doc.context.obj(stretch)]),
        setFontAndSize(key, size),
        setTextMatrix(1, 0, 0, 1, x, y),
        showText(entry.pdf.encodeText(usable)),
        endText(),
        endMarkedContent(),
        popGraphicsState(),
      );
      written++;
    }
  }
  if (!written) throw new OcrError('nothing');
  return { bytes: await doc.save({ useObjectStreams: true }), words: written, pages: pages.length };
}

module.exports = { ocrPdf, OcrError };
