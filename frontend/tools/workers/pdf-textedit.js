/* Reading a PDF's text blocks and changing them (see pdf-text.js for how text is read).
   Plain functions on an opened pdf-lib document, so tests can run them in Node. */
const { PDFName, PDFArray, PDFDict, PDFRef, PDFRawStream, decodePDFRawStream } = require('pdf-lib');
const T = require('./pdf-text.js');
const { loadNoto, setFontLoader } = require('./pdf-noto.js');
const { TextError, parseContent, interpret, buildBlocks, readFont, standardKit, closestStandard, widthOf, codeFor, fmt, latin1, toBytes, hex, look, get, nameOf } = T;

const rotationOf = (page) => ((page.getRotation().angle % 360) + 360) % 360;

// A point on the page (PDF coordinates) as 0–1 from the top left of the page as the reader sees it.
function toView(box, rotation, x, y) {
  const lx = x - box.x;
  const ly = y - box.y;
  const W = box.width;
  const H = box.height;
  if (rotation === 90) return { u: ly / H, v: lx / W };
  if (rotation === 180) return { u: (W - lx) / W, v: ly / H };
  if (rotation === 270) return { u: (H - ly) / H, v: (W - lx) / W };
  return { u: lx / W, v: (H - ly) / H };
}
function rectToView(box, rotation, rect) {
  const a = toView(box, rotation, rect.x0, rect.yBottom);
  const b = toView(box, rotation, rect.x1, rect.yTop);
  const u = Math.min(a.u, b.u);
  const v = Math.min(a.v, b.v);
  return { u, v, w: Math.abs(a.u - b.u), h: Math.abs(a.v - b.v) };
}

// The page's content streams as one text, and the objects they came from.
function readContents(doc, page) {
  const ctx = doc.context;
  const contents = page.node.Contents();
  const refs = [];
  const parts = [];
  const add = (item) => {
    const stream = look(ctx, item);
    if (item instanceof PDFRef) refs.push(item);
    if (stream instanceof PDFRawStream) parts.push(latin1(decodePDFRawStream(stream).decode()));
    else if (stream && stream.getUnencodedContents) parts.push(latin1(stream.getUnencodedContents()));
  };
  if (contents instanceof PDFArray) contents.asArray().forEach(add);
  else if (contents) {
    const ref = page.node.get(PDFName.of('Contents'));
    add(ref instanceof PDFRef ? ref : contents);
  }
  return { text: parts.join('\n'), refs };
}

function pageKinds(doc, page) {
  const ctx = doc.context;
  const xobjects = get(ctx, page.node.Resources(), 'XObject');
  const kinds = { image: false, form: false };
  if (xobjects instanceof PDFDict) {
    for (const [, value] of xobjects.entries()) {
      const subtype = nameOf(get(ctx, look(ctx, value).dict, 'Subtype'));
      if (subtype === 'Image') kinds.image = true; else if (subtype === 'Form') kinds.form = true;
    }
  }
  return kinds;
}

// Reads every page: fonts, text operators, and blocks. Fonts are shared between pages, so all pages are
// read before blocks are made (an embedded font only holds the letters used anywhere in the file).
async function readDocument(doc, mode) {
  const ctx = doc.context;
  const kit = await standardKit();
  const cache = new Map();
  let nextFont = 1;
  const pages = [];
  for (let index = 0; index < doc.getPageCount(); index++) {
    const page = doc.getPage(index);
    const fonts = new Map();
    const fontDict = get(ctx, page.node.Resources(), 'Font');
    if (fontDict instanceof PDFDict) {
      for (const [key, value] of fontDict.entries()) {
        const dict = look(ctx, value);
        const cacheKey = value instanceof PDFRef ? value.tag : dict;
        if (!cache.has(cacheKey)) cache.set(cacheKey, await readFont(ctx, dict, kit, nextFont++));
        fonts.set(key.decodeText(), cache.get(cacheKey));
      }
    }
    const contents = readContents(doc, page);
    const ops = parseContent(contents.text);
    const read = interpret(ops, fonts);
    pages.push({ index, page, fonts, contents, ops, ...read, box: page.getCropBox(), rotation: rotationOf(page), kinds: pageKinds(doc, page) });
  }
  for (const entry of pages) entry.blocks = buildBlocks(entry, entry, { mode, pageIndex: entry.index });
  return { ctx, kit, pages };
}

/* What the editor shows: blocks per page (position as fractions of the page), or a reason to refuse. */
async function analyze(doc, { mode = 'paragraph' } = {}) {
  const { pages } = await readDocument(doc, mode);
  const out = pages.map((entry) => {
    const turned = entry.rotation === 90 || entry.rotation === 270;
    return {
      width: turned ? entry.box.height : entry.box.width,
      height: turned ? entry.box.width : entry.box.height,
      blocks: entry.blocks.map((block) => ({
        id: block.id, text: block.text, editable: block.editable, reason: block.reason, lines: block.lines.length, align: block.align,
        font: block.fontName, size: Math.round(block.size * 10) / 10,
        rect: rectToView(entry.box, entry.rotation, block.rect),
      })),
    };
  });
  const all = out.flatMap((entry) => entry.blocks);
  const editable = all.filter((block) => block.editable).length;
  const indic = all.filter((block) => block.reason === 'indic').length;
  const visible = pages.some((entry) => entry.shows.some((show) => !show.skip && show.tr === 0 && show.glyphs.length));
  const images = pages.some((entry) => entry.kinds.image || entry.found.images);
  const forms = pages.some((entry) => entry.kinds.form);
  const hidden = pages.some((entry) => entry.found.invisible);
  let refusal = null;
  if (!editable) {
    if (!visible && (images || hidden)) refusal = 'scanned';
    else if (!visible && forms) refusal = 'uneditable';
    else if (!visible) refusal = 'notext';
    else if (indic) refusal = 'indic';
    else refusal = 'uneditable';
  }
  return { pages: out, editable, indic, locked: all.length - editable, refusal };
}

/* ---------- Changing a block ---------- */
// For each new letter, the old letter it was kept from (index), or -1. Longest common run of letters.
function matchLetters(before, after) {
  const n = before.length;
  const m = after.length;
  const source = new Array(m).fill(-1);
  if (n * m > 4e6) {
    let head = 0;
    while (head < n && head < m && before[head] === after[head]) head++;
    let tail = 0;
    while (tail < n - head && tail < m - head && before[n - 1 - tail] === after[m - 1 - tail]) tail++;
    for (let k = 0; k < head; k++) source[k] = k;
    for (let k = 0; k < tail; k++) source[m - 1 - k] = n - 1 - k;
    return source;
  }
  const width = m + 1;
  const table = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) table[i * width + j] = before[i] === after[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) { source[j] = i; i++; j++; } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++; else j++;
  }
  return source;
}

const hexOf = (item) => (item.std ? [...item.std.font.encodeText(item.ch).asBytes()].map((code) => hex(code, 1)).join('') : hex(item.code, item.font.codeLen));

/* Lays out `text` for a block and writes the operators. Returns { ops, notes }. */
function layoutBlock(block, text, entry, registerStd, kit, noto) {
  const before = block.chars.map((item) => item.ch);
  const after = Array.from(text.replace(/\r\n?/g, '\n').replace(/\t/g, ' '));
  const source = matchLetters(before, after);
  const notes = { missing: [], fallback: null, fonts: [], unwritable: [] };
  const items = [];
  const fallbackFor = (style) => closestStandard({ name: style.font.name, serif: style.font.serif, mono: style.font.mono, bold: style.font.bold, italic: style.font.italic });
  let style = block.chars[0].style;
  for (let j = 0; j < after.length; j++) {
    const ch = after[j];
    if (ch === '\n') { items.push({ newline: true }); continue; }
    const at = source[j];
    const old = at >= 0 ? block.chars[at] : null;
    if (old) style = old.style; else if (j > 0 && source.slice(0, j).some((value) => value >= 0)) { /* keep the style of the letter before */ } else if (source.some((value) => value >= 0)) style = block.chars[source[source.findIndex((value) => value >= 0)]].style;
    // A letter kept from the old text keeps its exact glyph (a ligature stays one glyph only while all its letters stay).
    if (old && old.glyph && old.head >= 1) {
      let whole = true;
      for (let k = 1; k < old.head; k++) if (source[j + k] !== at + k) whole = false;
      if (whole) {
        items.push({ ch, style, font: old.glyph.show.font, code: old.glyph.code, w: old.glyph.w, text: [...old.glyph.ch].length > 1 ? old.glyph.ch : ch });
        j += old.head - 1;
        continue;
      }
    }
    const code = codeFor(style.font, ch);
    if (code !== undefined) { items.push({ ch, style, font: style.font, code, w: widthOf(style.font, code) }); continue; }
    if (/^[  ]$/.test(ch)) { items.push({ ch: ' ', style, space: true, w: 250 }); continue; }
    const key = fallbackFor(style);
    const std = kit.fonts.get(key);
    if (std && std.set.has(ch.codePointAt(0))) {
      items.push({ ch, style, std, w: std.font.widthOfTextAtSize(ch, 1000) });
      if (!notes.missing.includes(ch)) notes.missing.push(ch);
      notes.fallback = notes.fallback || key;
      const family = /^Times/.test(key) ? 'Times' : /^Courier/.test(key) ? 'Courier' : 'Helvetica';
      if (!notes.fonts.includes(family)) notes.fonts.push(family);
    } else {
      const found = noto && noto.pick(ch.codePointAt(0), style.font.bold);
      if (found) {
        items.push({ ch, style, noto: found, w: found.pdf.widthOfTextAtSize(ch, 1000) });
        if (!notes.missing.includes(ch)) notes.missing.push(ch);
        if (!notes.fonts.includes('Noto')) notes.fonts.push('Noto');
      } else if (!notes.unwritable.includes(ch)) notes.unwritable.push(ch);
    }
  }
  if (notes.unwritable.length) throw new TextError('glyphs', notes.unwritable.join(' '), { chars: notes.unwritable });
  const widthOfItem = (item) => ((item.w / 1000) * item.style.size + item.style.tc) * item.style.hs;
  // Words and the spaces between them, then lines.
  const tokens = [];
  let word = [];
  const endWord = (gap) => { tokens.push({ word, gap }); word = []; };
  for (const item of items) {
    if (item.newline) { endWord(null); tokens[tokens.length - 1].hard = true; } else if (item.ch === ' ') endWord(item); else word.push(item);
  }
  endWord(null);
  const isSingle = block.lines.length === 1;
  const page = entry.box;
  const margin = 18;
  let leftEdge = block.left;
  let rightEdge = isSingle ? block.limitRight : block.right;
  let centre = (block.left + block.right) / 2;
  if (block.align === 'center') { const reach = Math.max((block.right - block.left) / 2, Math.min(centre - page.x - margin, page.x + page.width - margin - centre)); leftEdge = centre - reach; rightEdge = centre + reach; }
  if (block.align === 'right') { rightEdge = block.right; leftEdge = Math.min(block.left, isSingle ? page.x + margin : block.left); }
  const availFor = (index) => rightEdge - (block.align === 'left' || block.align === 'justify' ? (index === 0 ? block.firstLeft : block.restLeft) : leftEdge);
  const lines = [{ items: [], width: 0, hard: false }];
  const push = (line, list) => { for (const item of list) { line.items.push(item); line.width += widthOfItem(item); } };
  for (const token of tokens) {
    let line = lines[lines.length - 1];
    const wordWidth = token.word.reduce((sum, item) => sum + widthOfItem(item), 0);
    const gapWidth = line.items.length && line.pending ? widthOfItem(line.pending) : 0;
    if (line.items.length && line.width + gapWidth + wordWidth > availFor(lines.length - 1) + 0.01) {
      lines.push({ items: [], width: 0, hard: false });
      line = lines[lines.length - 1];
    } else if (line.items.length && line.pending) push(line, [line.pending]);
    // A word wider than the whole line is split between letters.
    if (wordWidth > availFor(lines.length - 1) && token.word.length > 1) {
      for (const item of token.word) {
        if (line.items.length && line.width + widthOfItem(item) > availFor(lines.length - 1) + 0.01) { lines.push({ items: [], width: 0, hard: false }); line = lines[lines.length - 1]; }
        push(line, [item]);
      }
    } else push(line, token.word);
    line.pending = token.gap;
    if (token.hard) { line.hard = true; lines.push({ items: [], width: 0, hard: false }); }
  }
  if (!lines[lines.length - 1].items.length && lines.length > 1) lines.pop();
  const pitch = block.pitch || block.size * 1.2;
  const lastBaseline = block.y - (lines.length - 1) * pitch;
  if (lastBaseline < page.y + 4) throw new TextError('overflow', 'The new text does not fit above the bottom of the page.');
  // Operators.
  const out = [];
  lines.forEach((line, index) => {
    if (!line.items.length) return;
    const y = block.y - index * pitch;
    let x = index === 0 ? block.firstLeft : block.restLeft;
    let extra = 0;
    const last = index === lines.length - 1 || line.hard;
    if (block.align === 'center') x = centre - line.width / 2;
    else if (block.align === 'right') x = rightEdge - line.width;
    else if (block.align === 'justify' && !last) {
      const spaces = line.items.filter((item) => item.ch === ' ').length;
      if (spaces) extra = (availFor(index) - line.width) / spaces;
    }
    const parts = [`BT\n1 0 0 1 ${fmt(x)} ${fmt(y)} Tm\n0 Tr`];
    let current = null;
    let array = [];
    let string = '';
    let notoText = '';
    let notoEntry = null;
    const flushNoto = () => { if (notoText) { string += [...notoEntry.pdf.encodeText(notoText).asBytes()].map((code) => hex(code, 1)).join(''); notoText = ''; notoEntry = null; } };
    const flushString = () => { flushNoto(); if (string) { array.push(`<${string}>`); string = ''; } };
    const flushArray = () => { flushString(); if (array.length) { parts.push(`[${array.join(' ')}] TJ`); array = []; } };
    for (const item of line.items) {
      const style = item.style;
      if (item.space) {
        // A space the font does not have: move on by its width.
        if (current !== null) { flushString(); array.push(fmt((-(widthOfItem(item) + extra) * 1000) / (style.size * style.hs))); }
        continue;
      }
      const res = item.std ? registerStd(item.std) : item.noto ? registerStd(item.noto) : style.res;
      const runKey = `${style.fill}|${res}|${fmt(style.size)}|${fmt(style.hs)}|${fmt(style.tc)}`;
      if (current !== runKey) {
        flushArray();
        parts.push(`${style.fill} /${res} ${fmt(style.size)} Tf ${fmt(style.hs * 100)} Tz ${fmt(style.tc)} Tc`);
        current = runKey;
      }
      if (item.noto) { if (notoEntry && notoEntry !== item.noto) flushNoto(); notoEntry = item.noto; notoText += item.ch; } else { flushNoto(); string += hexOf(item); }
      if (extra && item.ch === ' ') { flushString(); array.push(fmt((-extra * 1000) / (style.size * style.hs))); }
    }
    flushArray();
    parts.push('ET');
    out.push(parts.join('\n'));
  });
  notes.lines = lines.length;
  notes.moreLines = lines.length - block.lines.length;
  return { ops: out.join('\n'), notes };
}

// The operator text for a show operator with some letters taken out; letters left in stay where they were.
function withoutLetters(show, removed) {
  const parts = [];
  let string = '';
  let pending = 0;
  const flushString = () => { if (string) { parts.push(`<${string}>`); string = ''; } };
  const flushNumber = () => { if (Math.abs(pending) > 1e-6) { flushString(); parts.push(fmt(pending)); } pending = 0; };
  for (const item of show.items) {
    if (item.adj !== undefined) { flushString(); pending += item.adj; continue; }
    const glyph = item.g;
    if (removed.has(glyph)) {
      pending -= glyph.w + (1000 * (show.tc + (glyph.len === 1 && glyph.code === 32 ? show.tw : 0))) / show.size;
      flushString();
      continue;
    }
    flushNumber();
    string += hex(glyph.code, glyph.len);
  }
  flushString();
  flushNumber();
  if (!parts.length) return '';
  const lead = show.op === "'" ? 'T*\n' : show.op === '"' ? `${fmt(show.tw)} Tw ${fmt(show.tc)} Tc T*\n` : '';
  return `${lead}[${parts.join(' ')}] TJ`;
}

/* edits: [{ page (0-based), id, text }]. Returns { notes } and changes the document. */
async function editText(doc, edits, { mode = 'paragraph' } = {}) {
  const read = await readDocument(doc, mode);
  const { ctx, kit, pages } = read;
  const notes = { missing: [], fallback: null, fonts: [], moreLines: 0, edited: 0 };
  const used = new Map();
  for (const entry of pages) for (const ref of entry.contents.refs) used.set(ref.tag, (used.get(ref.tag) || 0) + 1);
  const byPage = new Map();
  for (const edit of edits) {
    const entry = pages[edit.page];
    const block = entry && entry.blocks.find((item) => item.id === edit.id);
    if (!block) throw new TextError('block', 'That text is no longer on the page.');
    if (!block.editable) throw new TextError(block.reason || 'font', 'That text cannot be edited.');
    if (!byPage.has(entry)) byPage.set(entry, []);
    byPage.get(entry).push({ block, text: String(edit.text ?? '') });
  }
  // Fallback fonts are loaded before the layout, which is plain code.
  const wanted = new Set();
  for (const list of byPage.values()) for (const { block } of list) for (const item of block.chars) wanted.add(closestStandard({ name: item.style.font.name, serif: item.style.font.serif, mono: item.style.font.mono, bold: item.style.font.bold, italic: item.style.font.italic }));
  for (const key of wanted) await kit.get(key);
  // Letters no standard font has: Noto fonts are loaded and embedded for just those letters.
  const helvetica = await kit.get('Helvetica');
  const extra = new Set();
  const weights = new Set();
  for (const list of byPage.values()) for (const { block, text } of list) for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (!helvetica.set.has(cp) && !/\s/.test(ch)) { extra.add(cp); weights.add(block.chars[0].style.font.bold ? '700' : '400'); }
  }
  const noto = extra.size ? await loadNoto(doc, extra, ['400', ...(weights.has('700') ? ['700'] : [])]) : null;
  const embedded = new Map();
  for (const [entry, list] of byPage) {
    const removed = new Map();
    const writers = new Map();
    const registerStd = (std) => {
      if (!writers.has(std.key)) {
        if (!embedded.has(std.key)) embedded.set(std.key, std.pdf ? Promise.resolve(std.pdf) : doc.embedFont(std.font.name));
        writers.set(std.key, null);
      }
      return std.key;
    };
    // Layout first (needs the fonts registered), operators last.
    const written = [];
    const names = new Map();
    for (const { block, text } of list) {
      const result = layoutBlock(block, text, entry, (std) => { registerStd(std); return `__STD_${std.key}__`; }, kit, noto);
      written.push(result.ops);
      for (const ch of result.notes.missing) if (!notes.missing.includes(ch)) notes.missing.push(ch);
      notes.fallback = notes.fallback || result.notes.fallback;
      for (const family of result.notes.fonts) if (!notes.fonts.includes(family)) notes.fonts.push(family);
      notes.moreLines += Math.max(0, result.notes.moreLines);
      notes.edited++;
      for (const glyph of block.refs) { if (!removed.has(glyph.show)) removed.set(glyph.show, new Set()); removed.get(glyph.show).add(glyph); }
    }
    for (const key of writers.keys()) {
      const font = await embedded.get(key);
      names.set(`__STD_${key}__`, entry.page.node.newFontDictionary(font.name, font.ref).decodeText());
    }
    const extra = written.join('\n').replace(/__STD_[A-Za-z0-9-]+__/g, (token) => names.get(token));
    // Rewrite the page's content: take the old letters out, then add the new text on top.
    const replacements = [];
    for (const [show, glyphs] of removed) {
      const op = entry.ops[show.opIndex];
      replacements.push({ start: op.start, end: op.end, text: withoutLetters(show, glyphs) });
    }
    for (const op of entry.ops) {
      if (op.op === 'BDC' && /\/(ActualText|Alt|E)\b/.test(entry.contents.text.slice(op.start, op.end)) && op.args[0] && op.args[0].n !== undefined) replacements.push({ start: op.start, end: op.end, text: `/${op.args[0].n} BMC` });
    }
    replacements.sort((a, b) => a.start - b.start);
    let text = '';
    let at = 0;
    for (const item of replacements) { if (item.start < at) continue; text += entry.contents.text.slice(at, item.start) + item.text; at = item.end; }
    text += entry.contents.text.slice(at);
    const stream = ctx.register(ctx.flateStream(toBytes(`q\n${text}\nQ\nq\n${extra}\nQ\n`)));
    entry.page.node.set(PDFName.of('Contents'), stream);
    for (const ref of entry.contents.refs) if (used.get(ref.tag) === 1) ctx.delete(ref);
  }
  return notes;
}

module.exports = { setFontLoader, analyze, editText, matchLetters, withoutLetters, readDocument, rectToView, toView, parseContent };
