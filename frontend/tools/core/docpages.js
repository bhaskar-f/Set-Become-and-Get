/* A Word document drawn as pages, shared by the Word viewer and Word to PDF. The model comes from
   tools/workers/docx-model.js. Layout makes pages of drawing steps; painting turns one page into a canvas at
   any sharpness, so a long document never holds every page as a picture at once. Fonts are the Noto Sans
   families this site ships, so the pages look close to Word's but not identical. Nothing leaves this browser. */
(() => {
const kit = window.SetBGetToolKit;
const { make } = kit;

const SANS = '"Noto Sans", "Noto Sans Devanagari", "Noto Sans Bengali", sans-serif';
const MONO = '"Noto Sans Mono", "Noto Sans", monospace';
const MAX_PAGES = 300;

const roman = (n, upper) => {
  const out = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]].reduce((text, [value, glyph]) => { while (n >= value) { text += glyph; n -= value; } return text; }, "");
  return upper ? out.toUpperCase() : out;
};
const letters = (n, upper) => { let out = ""; for (; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(97 + ((n - 1) % 26)) + out; return upper ? out.toUpperCase() : out; };
function numberText(fmt, n) {
  if (fmt === "lowerLetter") return letters(n, false);
  if (fmt === "upperLetter") return letters(n, true);
  if (fmt === "lowerRoman") return roman(n, false);
  if (fmt === "upperRoman") return roman(n, true);
  return String(n);
}
// Bullet glyphs from Word's symbol fonts live in a private range that our fonts do not have.
const bulletGlyph = (text) => (!text || /[-]/.test(text) ? "•" : text);

async function layoutDocument(model) {
  const sample = model.blocks.map(function text(block) { return block.type === "p" ? block.runs.map((run) => run.text || "").join("") : block.rows.map((row) => row.cells.map((cell) => cell.blocks.map(text).join(" ")).join(" ")).join(" "); }).join(" ").slice(0, 4000) || "a";
  await Promise.all(["Noto Sans", "Noto Sans Devanagari", "Noto Sans Bengali"].flatMap((name) => [400, 700].map((weight) => document.fonts?.load?.(`${weight} 12px "${name}"`, sample)?.catch(() => {}))));
  const bitmaps = {};
  for (const [id, picture] of Object.entries(model.images)) {
    try { bitmaps[id] = await createImageBitmap(new Blob([picture.bytes], { type: picture.type })); } catch { /* a picture the browser cannot open is left out */ }
  }
  const measure = make("canvas").getContext("2d");
  const widths = new Map();
  const widthOf = (font, text) => {
    const key = `${font}|${text}`;
    let width = widths.get(key);
    if (width === undefined) { measure.font = font; width = measure.measureText(text).width; widths.set(key, width); }
    return width;
  };
  const { page } = model;
  const contentWidth = page.width - page.left - page.right;
  const pageBottom = page.height - page.bottom;
  const counters = {};

  /* ---- A paragraph broken into lines (not yet placed) ---- */
  function tokensOf(block) {
    const tokens = [];
    for (const run of block.runs) {
      const base = run.size || block.size || 11;
      const size = run.script ? base * 0.65 : base;
      const mono = /courier|consolas|mono/i.test(run.font || "");
      const style = { font: `${run.i ? "italic " : ""}${run.b ? 700 : 400} ${size}px ${mono ? MONO : SANS}`, size, color: `#${run.color || "000000"}`, u: run.u, strike: run.strike, shift: run.script === "superscript" ? -base * 0.33 : run.script === "subscript" ? base * 0.12 : 0 };
      if (run.picture) {
        const bitmap = bitmaps[run.picture.id];
        if (!bitmap) continue;
        let width = run.picture.width || bitmap.width * 0.75, height = run.picture.height || bitmap.height * 0.75;
        if (width > contentWidth) { height *= contentWidth / width; width = contentWidth; }
        tokens.push({ kind: "img", bitmap, width, height, ...style });
      } else if (run.brk) tokens.push({ kind: "brk", page: run.brk === "page", ...style });
      else if (run.tab) tokens.push({ kind: "tab", width: 0, ...style });
      else if (run.text) {
        const text = run.caps ? run.text.toUpperCase() : run.text;
        for (const part of text.split(/(\s+)/)) if (part) tokens.push({ kind: /^\s/.test(part) ? "space" : "word", text: /^\s/.test(part) ? " " : part, ...style });
      }
    }
    return tokens;
  }
  function layoutParagraph(block, width) {
    const tokens = tokensOf(block);
    const available = Math.max(40, width - block.left - block.right);
    // A list item's marker sits in the hanging space; its text starts at the indent.
    const markerAt = block.left + Math.min(0, block.first);
    const first = block.list ? 0 : block.first;
    const lines = [];
    let line = null;
    const start = (first) => { line = { items: [], width: 0, size: 0, image: 0, first, end: false, page: false }; };
    const startX = (isFirst) => block.left + (isFirst ? first : 0);
    const limit = (isFirst) => available - (isFirst ? first : 0);
    const finish = (end, pageBreak) => {
      while (line.items.length && line.items[line.items.length - 1].kind === "space") line.width -= line.items.pop().width;
      line.end = end; line.page = pageBreak;
      const natural = (line.size || block.size || 11) * 1.25;
      const spec = block.line;
      line.height = spec.pt ? (spec.exact ? spec.pt : Math.max(spec.pt, natural)) : natural * (spec.multiple || 1);
      line.height = Math.max(line.height, line.image ? line.image + (line.size || 11) * 0.28 : 0);
      line.base = line.height - (line.size || 11) * 0.28;
      lines.push(line);
      start(false);
    };
    start(true);
    for (const token of tokens) {
      if (token.kind === "brk") { line.size = Math.max(line.size, token.size); finish(true, token.page); continue; }
      if (token.kind === "tab") {
        const at = startX(lines.length === 0 && line.first) + line.width;
        token.width = (Math.floor(at / 36) + 1) * 36 - at;
      } else if (token.kind !== "img") token.width = widthOf(token.font, token.text);
      if (token.kind === "space" && !line.items.length) continue;
      if (token.kind !== "space" && token.kind !== "tab" && line.width + token.width > limit(line.first) && line.items.some((item) => item.kind !== "space")) finish(false, false);
      // A single word wider than the line is cut into pieces.
      if (token.kind === "word" && token.width > limit(line.first)) {
        let rest = token.text;
        while (rest) {
          let cut = rest.length;
          while (cut > 1 && widthOf(token.font, rest.slice(0, cut)) > limit(line.first) - line.width) cut--;
          const piece = { ...token, text: rest.slice(0, cut), width: widthOf(token.font, rest.slice(0, cut)) };
          line.items.push(piece); line.width += piece.width; line.size = Math.max(line.size, piece.size);
          rest = rest.slice(cut);
          if (rest) finish(false, false);
        }
        continue;
      }
      line.items.push(token);
      line.width += token.width;
      line.size = Math.max(line.size, token.size);
      if (token.kind === "img") line.image = Math.max(line.image, token.height);
    }
    if (line.items.length || !lines.length) {
      if (!line.size) line.size = block.runs.find((run) => run.size)?.size || block.size || 11;
      finish(true, false);
    }
    let marker = null;
    if (block.list) {
      const set = (counters[block.list.id] = counters[block.list.id] || []);
      const level = block.list.level;
      set[level] = (set[level] === undefined ? block.list.start - 1 : set[level]) + 1;
      set.length = level + 1;
      const first = block.runs.find((run) => run.text);
      const font = `${first?.b ? 700 : 400} ${first?.size || block.size || 11}px ${SANS}`;
      const text = block.list.fmt === "bullet" ? bulletGlyph(block.list.text) : block.list.text.replace(/%(\d)/g, (_, n) => { const index = Number(n) - 1; const info = block.list.levels[index] || block.list; return numberText(info.fmt, set[index] ?? info.start); });
      marker = { text, font, size: first?.size || block.size || 11, color: `#${first?.color || "000000"}` };
    }
    return { block, lines, available, first, markerAt, marker, height: lines.reduce((sum, item) => sum + item.height, 0) };
  }
  // Drawing steps for lines [from, to) of a laid-out paragraph, with its top edge at (x, top).
  function emitLines(layout, x, top, ops, from = 0, to = layout.lines.length) {
    const { block, lines } = layout;
    let y = top;
    for (let index = from; index < to; index++) {
      const line = lines[index];
      const first = index === 0;
      const left = x + block.left + (first ? layout.first : 0);
      const room = layout.available - (first ? layout.first : 0);
      let offset = 0, extra = 0;
      if (block.align === "center") offset = (room - line.width) / 2;
      else if (block.align === "right") offset = room - line.width;
      else if (block.align === "both" && !line.end) { const spaces = line.items.filter((item) => item.kind === "space").length; if (spaces) extra = (room - line.width) / spaces; }
      let cursor = left + Math.max(0, offset);
      if (first && layout.marker) ops.push({ k: "t", x: x + layout.markerAt, y: y + line.base, s: layout.marker.text, font: layout.marker.font, color: layout.marker.color });
      for (const item of line.items) {
        const width = item.width + (item.kind === "space" ? extra : 0);
        if (item.kind === "img") ops.push({ k: "i", bitmap: item.bitmap, x: cursor, y: y + line.base - item.height, w: item.width, h: item.height });
        else if (item.kind === "word") {
          const baseline = y + line.base + item.shift;
          ops.push({ k: "t", x: cursor, y: baseline, s: item.text, font: item.font, color: item.color });
          if (item.u) ops.push({ k: "l", x1: cursor, y1: baseline + item.size * 0.12, x2: cursor + width, y2: baseline + item.size * 0.12, w: Math.max(0.5, item.size / 18), color: item.color });
          if (item.strike) ops.push({ k: "l", x1: cursor, y1: baseline - item.size * 0.3, x2: cursor + width, y2: baseline - item.size * 0.3, w: Math.max(0.5, item.size / 18), color: item.color });
        }
        cursor += width;
      }
      y += line.height;
    }
    return y;
  }

  /* ---- A table: rows with a height each, and a way to draw them ---- */
  function layoutBlocks(blocks, width) {
    const parts = blocks.map((block) => (block.type === "p" ? layoutParagraph(block, width) : layoutTable(block, width)));
    let height = 0;
    for (const part of parts) height += part.rows ? part.height : part.block.before + part.height + part.block.after;
    return {
      height,
      emit(x, top, ops) {
        let y = top;
        for (const part of parts) {
          if (part.rows) { y = part.emit(x, y, ops); continue; }
          y += part.block.before;
          y = emitLines(part, x, y, ops);
          y += part.block.after;
        }
        return y;
      },
    };
  }
  function layoutTable(table, width) {
    const columns = Math.max(1, table.grid.length, ...table.rows.map((row) => row.cells.reduce((sum, cell) => sum + cell.span, 0)));
    let grid = Array.from({ length: columns }, (_, index) => table.grid[index] || 0);
    if (grid.some((value) => !value)) grid = grid.map(() => width / columns);
    const total = grid.reduce((sum, value) => sum + value, 0);
    if (total > width) grid = grid.map((value) => (value * width) / total);
    const pad = 5, pad_y = 2;
    const rows = table.rows.map((row) => {
      let column = 0;
      const cells = row.cells.map((cell) => {
        const w = grid.slice(column, column + cell.span).reduce((sum, value) => sum + value, 0);
        const x = grid.slice(0, column).reduce((sum, value) => sum + value, 0);
        column += cell.span;
        const content = cell.continued ? { height: 0, emit() {} } : layoutBlocks(cell.blocks, Math.max(20, w - pad * 2));
        return { w, x, content };
      });
      return { cells, height: Math.max(14, ...cells.map((cell) => cell.content.height + pad_y * 2)) };
    });
    const emitRow = (row, x, top, ops) => {
      for (const cell of row.cells) {
        if (table.lined) ops.push({ k: "r", x: x + cell.x, y: top, w: cell.w, h: row.height, color: "#000000" });
        cell.content.emit(x + cell.x + pad, top + pad_y, ops);
      }
    };
    return { rows, emitRow, height: rows.reduce((sum, row) => sum + row.height, 0), emit(x, top, ops) { let y = top; for (const row of rows) { emitRow(row, x, y, ops); y += row.height; } return y; } };
  }

  /* ---- Placing blocks on pages ---- */
  const pages = [{ ops: [] }];
  let y = page.top;
  let truncated = false;
  const newPage = () => { if (pages.length >= MAX_PAGES) { truncated = true; return false; } pages.push({ ops: [] }); y = page.top; return true; };
  const current = () => pages[pages.length - 1].ops;
  outer:
  for (const block of model.blocks) {
    if (block.type === "table") {
      const table = layoutTable(block, contentWidth);
      for (const row of table.rows) {
        if (y + row.height > pageBottom && y > page.top && !newPage()) break outer;
        table.emitRow(row, page.left, y, current());
        y += row.height;
      }
      continue;
    }
    const layout = layoutParagraph(block, contentWidth);
    if (block.pageBreakBefore && y > page.top && !newPage()) break;
    if (y > page.top) y += block.before;
    for (let index = 0; index < layout.lines.length; index++) {
      const line = layout.lines[index];
      if (y + line.height > pageBottom && y > page.top && !newPage()) break outer;
      y = emitLines(layout, page.left, y, current(), index, index + 1);
      if (line.page && !newPage()) break outer;
    }
    y += block.after;
  }
  return { pages, width: page.width, height: page.height, truncated };
}

// Draws one laid-out page onto a canvas at `dpi` pixels to the inch.
function paintPage(canvas, doc, index, dpi) {
  const scale = dpi / 72;
  canvas.width = Math.round(doc.width * scale);
  canvas.height = Math.round(doc.height * scale);
  const context = canvas.getContext("2d");
  context.scale(scale, scale);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, doc.width, doc.height);
  context.textBaseline = "alphabetic";
  for (const op of doc.pages[index].ops) {
    if (op.k === "t") { context.font = op.font; context.fillStyle = op.color; context.fillText(op.s, op.x, op.y); }
    else if (op.k === "l") { context.strokeStyle = op.color; context.lineWidth = op.w; context.beginPath(); context.moveTo(op.x1, op.y1); context.lineTo(op.x2, op.y2); context.stroke(); }
    else if (op.k === "r") { context.strokeStyle = op.color; context.lineWidth = 0.5; context.strokeRect(op.x, op.y, op.w, op.h); }
    else if (op.k === "i") context.drawImage(op.bitmap, op.x, op.y, op.w, op.h);
  }
}

window.SetBGetDocPages = { layoutDocument, paintPage };
})();
