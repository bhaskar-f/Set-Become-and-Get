/* Bio-data and resume maker: writes a real-text A4 PDF (selectable, searchable) from form data, in English, Hindi and
   Bengali. All text is Noto Sans, embedded as a subset by pdf-noto.js. Plain function on data, so tests run it in Node. */
const { PDFDocument, rgb } = require('pdf-lib');
const { loadNoto } = require('./pdf-noto.js');

class ResumeError extends Error { constructor(code, message) { super(message || code); this.code = code; } }
const isPng = (bytes) => bytes[0] === 0x89 && bytes[1] === 0x50;
const clean = (text) => String(text ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, ' ');

/* input: {
     template: 'biodata' | 'resume', name, subtitle,
     photo: bytes | null, signature: bytes | null,
     sections: [{ title, kind: 'pairs' | 'text' | 'table' | 'list', pairs: [[label, value]], text, columns: [..], rows: [[..]], items: [..] }],
     declaration, place, date, labels: { place, date, signature } } */
async function makeResume(input) {
  // Plain ASCII is always there (labels, colons, bullets and capital letters made at drawing time).
  const chars = new Set([...Array(95).keys()].map((n) => n + 32).concat([0x2022]));
  const note = (text) => { for (const ch of clean(text)) if (!/\s/.test(ch)) chars.add(ch.codePointAt(0)); };
  note(input.name); note(input.subtitle); note(input.declaration); note(input.place); note(input.date);
  for (const label of Object.values(input.labels || {})) note(label);
  for (const section of input.sections || []) {
    note(section.title); note(section.text);
    (section.pairs || []).forEach((pair) => pair.forEach(note));
    (section.columns || []).forEach(note);
    (section.rows || []).forEach((row) => row.forEach(note));
    (section.items || []).forEach(note);
  }
  const doc = await PDFDocument.create();
  const noto = await loadNoto(doc, chars, ['400', '700']);
  if (!noto.pick(63, false)) throw new ResumeError('fonts', 'The fonts for this text could not be loaded.');
  const photo = input.photo ? (isPng(input.photo) ? await doc.embedPng(input.photo) : await doc.embedJpg(input.photo)) : null;
  const signature = input.signature ? (isPng(input.signature) ? await doc.embedPng(input.signature) : await doc.embedJpg(input.signature)) : null;
  const WIDTH = 595.28, HEIGHT = 841.89, M = 46;
  const ink = rgb(0.07, 0.07, 0.07), soft = rgb(0.4, 0.4, 0.4), line = rgb(0.75, 0.75, 0.75), accent = rgb(0.1, 0.25, 0.55);
  let page = doc.addPage([WIDTH, HEIGHT]);
  let y = HEIGHT - M;

  // Text as runs, each in the Noto file that has its letters (Latin, Hindi, Bengali), measured and drawn run by run.
  const runsOf = (text, bold) => {
    const runs = [];
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      const entry = noto.pick(cp, bold) || noto.pick(63, bold);
      const last = runs[runs.length - 1];
      if (last && last.entry === entry) last.text += noto.pick(cp, bold) ? ch : '?'; else runs.push({ entry, text: noto.pick(cp, bold) ? ch : '?' });
    }
    return runs;
  };
  const widthOf = (text, size, bold) => runsOf(text, bold).reduce((sum, run) => sum + run.entry.pdf.widthOfTextAtSize(run.text, size), 0);
  const drawAt = (text, x, baseline, size, { bold = false, color = ink } = {}) => {
    let at = x;
    for (const run of runsOf(text, bold)) { page.drawText(run.text, { x: at, y: baseline, size, font: run.entry.pdf, color }); at += run.entry.pdf.widthOfTextAtSize(run.text, size); }
    return at - x;
  };
  const wrap = (text, size, maxWidth, bold = false) => {
    const lines = [];
    for (const paragraph of clean(text).split('\n')) {
      let current = '';
      for (const word of paragraph.split(' ')) {
        const next = current ? `${current} ${word}` : word;
        if (current && widthOf(next, size, bold) > maxWidth) {
          lines.push(current);
          current = word;
          // A single word wider than the line is cut between letters.
          while (widthOf(current, size, bold) > maxWidth && current.length > 1) {
            let cut = current.length - 1;
            while (cut > 1 && widthOf(current.slice(0, cut), size, bold) > maxWidth) cut--;
            lines.push(current.slice(0, cut));
            current = current.slice(cut);
          }
        } else current = next;
      }
      lines.push(current);
    }
    return lines;
  };
  const need = (height) => { if (y - height < M) { page = doc.addPage([WIDTH, HEIGHT]); y = HEIGHT - M; } };

  // Heading: name (and a picture on the right).
  const photoW = photo ? 82 : 0;
  const photoH = photo ? Math.min(104, (photoW * photo.height) / photo.width) : 0;
  const headWidth = WIDTH - 2 * M - (photo ? photoW + 16 : 0);
  const nameLines = wrap(input.name || '', 22, headWidth, true);
  let headBottom = y;
  nameLines.forEach((text, index) => { drawAt(text, M, y - 22 - index * 27, 22, { bold: true, color: accent }); headBottom = y - 22 - index * 27 - 8; });
  if (input.subtitle) { for (const text of wrap(input.subtitle, 11, headWidth)) { headBottom -= 14; drawAt(text, M, headBottom + 4, 11, { color: soft }); } }
  if (photo) { page.drawImage(photo, { x: WIDTH - M - photoW, y: y - photoH, width: photoW, height: photoH }); page.drawRectangle({ x: WIDTH - M - photoW, y: y - photoH, width: photoW, height: photoH, borderColor: line, borderWidth: 0.6 }); }
  y = Math.min(headBottom, photo ? y - photoH : headBottom) - 10;
  page.drawLine({ start: { x: M, y }, end: { x: WIDTH - M, y }, thickness: 1.2, color: accent });
  y -= 14;

  const usable = WIDTH - 2 * M;
  for (const section of input.sections || []) {
    const hasBody = (section.pairs || []).some((pair) => pair[1]) || clean(section.text).trim() || (section.rows || []).length || (section.items || []).some(Boolean);
    if (!hasBody) continue;
    need(54);
    drawAt(section.title.toUpperCase(), M, y - 11, 11, { bold: true, color: accent });
    y -= 17;
    page.drawLine({ start: { x: M, y }, end: { x: WIDTH - M, y }, thickness: 0.5, color: line });
    y -= 8;
    if (section.kind === 'pairs') {
      const labelW = usable * 0.3;
      for (const [label, value] of section.pairs.filter((pair) => pair[1])) {
        const lines = wrap(value, 10.5, usable - labelW - 10);
        need(lines.length * 14 + 6);
        drawAt(label, M, y - 11, 10.5, { bold: true, color: soft });
        lines.forEach((text, index) => drawAt(text, M + labelW, y - 11 - index * 14, 10.5));
        y -= lines.length * 14 + 5;
      }
    } else if (section.kind === 'text') {
      for (const text of wrap(section.text, 10.5, usable)) { need(16); drawAt(text, M, y - 11, 10.5); y -= 14.5; }
    } else if (section.kind === 'list') {
      for (const item of section.items.filter(Boolean)) {
        const lines = wrap(item, 10.5, usable - 14);
        need(lines.length * 14.5);
        drawAt('•', M + 2, y - 11, 10.5);
        lines.forEach((text, index) => drawAt(text, M + 14, y - 11 - index * 14.5, 10.5));
        y -= lines.length * 14.5 + 2;
      }
    } else if (section.kind === 'table') {
      const count = section.columns.length;
      const weights = section.weights && section.weights.length === count ? section.weights : section.columns.map(() => 1);
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      const widths = weights.map((weight) => (usable * weight) / total);
      const rowHeight = (cells, bold) => Math.max(...cells.map((cell, c) => wrap(cell, 10, widths[c] - 8, bold).length)) * 13 + 7;
      const drawRow = (cells, bold, shade) => {
        const height = rowHeight(cells, bold);
        need(height);
        if (shade) page.drawRectangle({ x: M, y: y - height, width: usable, height, color: rgb(0.93, 0.95, 0.98) });
        let x = M;
        cells.forEach((cell, c) => {
          wrap(cell, 10, widths[c] - 8, bold).forEach((text, index) => drawAt(text, x + 4, y - 12 - index * 13, 10, { bold }));
          page.drawRectangle({ x, y: y - height, width: widths[c], height, borderColor: line, borderWidth: 0.5 });
          x += widths[c];
        });
        y -= height;
      };
      drawRow(section.columns, true, true);
      for (const row of section.rows) drawRow(section.columns.map((_, c) => row[c] || ''), false, false);
    }
    y -= 12;
  }

  // Declaration, place and date, signature.
  const declaration = clean(input.declaration).trim();
  const lines = declaration ? wrap(declaration, 10.5, usable) : [];
  need(lines.length * 14.5 + 80);
  lines.forEach((text) => { drawAt(text, M, y - 11, 10.5); y -= 14.5; });
  y -= 14;
  const labels = input.labels || {};
  drawAt(`${labels.place || 'Place'}: ${input.place || ''}`, M, y - 11, 10.5);
  drawAt(`${labels.date || 'Date'}: ${input.date || ''}`, M, y - 28, 10.5);
  const signW = 120;
  if (signature) {
    const h = Math.min(46, (signW * signature.height) / signature.width);
    page.drawImage(signature, { x: WIDTH - M - signW, y: y - 6 - h, width: (h * signature.width) / signature.height, height: h });
  }
  const caption = labels.signature || 'Signature';
  drawAt(caption, WIDTH - M - widthOf(caption, 10, false), y - 62, 10, { color: soft });
  return { bytes: await doc.save(), pages: doc.getPageCount() };
}

module.exports = { makeResume, ResumeError };
