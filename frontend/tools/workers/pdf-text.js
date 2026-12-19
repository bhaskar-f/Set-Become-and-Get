/* Real text editing for PDFs (step 1 of the PDF editor). Runs in the PDF worker, and in Node for tests.

   What it does:
   1. Reads each page's content stream with a small parser and follows the text operators, so every letter
      is known with its font, size, colour and position on the page.
   2. Groups letters into lines and paragraphs ("blocks") the person can tap.
   3. To change a block: the old letters are taken OUT of the content stream (the text-showing operators are
      rewritten; letters of other blocks that share an operator stay exactly where they were), and the new
      text is written with the same font, size, colour and alignment, wrapped inside the same box.
   Letters the PDF's own font does not have (a font subset only holds the letters the file used) are written
   in the closest standard font (Helvetica, Times or Courier) and reported, never silently wrong.

   Not handled in this step, and said so instead of guessed: scanned pages (no text), Hindi and Bengali
   text (the shaped glyphs cannot be turned back into letters reliably), rotated text, text inside form
   objects, Type 3 and vertical fonts. Nothing here touches the network. */
const { PDFDocument, PDFName, PDFArray, PDFDict, PDFRef, PDFRawStream, PDFNumber, decodePDFRawStream, StandardFonts } = require('pdf-lib');

class TextError extends Error {
  constructor(code, message, extra) { super(message || code); this.code = code; Object.assign(this, extra); }
}

/* ---------- Content stream parser ---------- */
const isWs = (c) => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0;
const isDelim = (c) => c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37;
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)$/;

// Text is a latin1 string (one character per byte). Returns [{ op, args, start, end }]; start..end covers the operands and the operator.
function parseContent(s) {
  const n = s.length;
  const ops = [];
  let i = 0;
  let args = [];
  let start = -1;
  const skipSpace = () => {
    while (i < n) {
      const c = s.charCodeAt(i);
      if (isWs(c)) i++;
      else if (c === 37) while (i < n && s.charCodeAt(i) !== 10 && s.charCodeAt(i) !== 13) i++;
      else break;
    }
  };
  function readString() {
    let depth = 1;
    let out = '';
    i++;
    while (i < n && depth > 0) {
      const c = s[i];
      if (c === '\\') {
        const d = s[i + 1];
        i += 2;
        if (d === 'n') out += '\n';
        else if (d === 'r') out += '\r';
        else if (d === 't') out += '\t';
        else if (d === 'b') out += '\b';
        else if (d === 'f') out += '\f';
        else if (d >= '0' && d <= '7') {
          let octal = d;
          while (octal.length < 3 && s[i] >= '0' && s[i] <= '7') octal += s[i++];
          out += String.fromCharCode(parseInt(octal, 8) & 255);
        } else if (d === '\r') { if (s[i] === '\n') i++; } else if (d === '\n') { /* line continuation */ } else out += d;
        continue;
      }
      if (c === '(') depth++;
      else if (c === ')') { depth--; if (!depth) { i++; break; } }
      out += c;
      i++;
    }
    return { s: out };
  }
  function readHex() {
    i++;
    let hex = '';
    while (i < n && s[i] !== '>') { if (!isWs(s.charCodeAt(i))) hex += s[i]; i++; }
    i++;
    if (hex.length % 2) hex += '0';
    let out = '';
    for (let k = 0; k < hex.length; k += 2) out += String.fromCharCode(parseInt(hex.slice(k, k + 2), 16) || 0);
    return { s: out };
  }
  function readArray() {
    i++;
    const list = [];
    for (;;) {
      skipSpace();
      if (i >= n) break;
      if (s[i] === ']') { i++; break; }
      const value = readValue();
      if (value === undefined) break;
      list.push(value);
    }
    return list;
  }
  function readValue() {
    skipSpace();
    if (i >= n) return undefined;
    const c = s[i];
    if (c === '(') return readString();
    if (c === '<') {
      if (s[i + 1] === '<') {
        i += 2;
        for (;;) {
          skipSpace();
          if (i >= n) break;
          if (s[i] === '>' && s[i + 1] === '>') { i += 2; break; }
          if (readValue() === undefined) break;
        }
        return { d: true };
      }
      return readHex();
    }
    if (c === '[') return readArray();
    if (c === ']' || c === '>' || c === ')' || c === '{' || c === '}') { i++; return { k: c }; }
    if (c === '/') {
      let at = ++i;
      while (at < n && !isWs(s.charCodeAt(at)) && !isDelim(s.charCodeAt(at))) at++;
      const name = s.slice(i, at).replace(/#([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
      i = at;
      return { n: name };
    }
    let at = i;
    while (at < n && !isWs(s.charCodeAt(at)) && !isDelim(s.charCodeAt(at))) at++;
    const word = s.slice(i, at);
    i = at;
    if (NUMBER.test(word)) return Number(word);
    return { k: word };
  }
  while (i < n) {
    skipSpace();
    if (i >= n) break;
    const at = i;
    const value = readValue();
    if (value === undefined) break;
    if (value && typeof value === 'object' && !Array.isArray(value) && value.k !== undefined && !['true', 'false', 'null'].includes(value.k)) {
      if (value.k === 'BI') {
        // Inline image: skip to the end marker so its binary data is never read as operators.
        const idPattern = /[\0\t\n\f\r ]ID[\0\t\n\f\r ]/g;
        idPattern.lastIndex = i;
        const id = idPattern.exec(s);
        let stop = n;
        if (id) {
          const endPattern = /[\0\t\n\f\r ]EI(?=[\0\t\n\f\r ]|$)/g;
          endPattern.lastIndex = id.index + id[0].length;
          const end = endPattern.exec(s);
          if (end) stop = end.index + end[0].length;
        }
        ops.push({ op: 'BI', args: [], start: at, end: stop });
        i = stop;
        args = [];
        start = -1;
        continue;
      }
      ops.push({ op: value.k, args, start: start === -1 ? at : start, end: i });
      args = [];
      start = -1;
    } else {
      if (start === -1) start = at;
      args.push(value);
    }
  }
  return ops;
}

const fmt = (value) => {
  const text = (Math.round(value * 1000) / 1000).toFixed(3).replace(/\.?0+$/, '');
  return text === '-0' || text === '' ? '0' : text;
};
const latin1 = (bytes) => { let out = ''; for (let at = 0; at < bytes.length; at += 8192) out += String.fromCharCode.apply(null, bytes.subarray(at, at + 8192)); return out; };
const toBytes = (text) => { const out = new Uint8Array(text.length); for (let at = 0; at < text.length; at++) out[at] = text.charCodeAt(at) & 255; return out; };
const hex = (code, length) => code.toString(16).toUpperCase().padStart(length * 2, '0');

/* ---------- Font reading ---------- */
const NAMES = { space: ' ', exclam: '!', quotedbl: '"', numbersign: '#', dollar: '$', percent: '%', ampersand: '&', quotesingle: "'", parenleft: '(', parenright: ')', asterisk: '*', plus: '+', comma: ',', hyphen: '-', minus: '-', period: '.', slash: '/', colon: ':', semicolon: ';', less: '<', equal: '=', greater: '>', question: '?', at: '@', bracketleft: '[', backslash: '\\', bracketright: ']', asciicircum: '^', underscore: '_', grave: '`', braceleft: '{', bar: '|', braceright: '}', asciitilde: '~', bullet: '•', endash: '–', emdash: '—', quoteleft: '‘', quoteright: '’', quotedblleft: '“', quotedblright: '”', Euro: '€', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', fi: 'ﬁ', fl: 'ﬂ', ellipsis: '…', copyright: '©', registered: '®', degree: '°' };
function glyphNameToText(name) {
  if (NAMES[name]) return NAMES[name];
  if (/^[A-Za-z]$/.test(name)) return name;
  const uni = /^uni([0-9A-Fa-f]{4})$/.exec(name);
  return uni ? String.fromCharCode(parseInt(uni[1], 16)) : undefined;
}

function parseToUnicode(text) {
  const map = new Map();
  const dest = (hexText) => { let out = ''; for (let at = 0; at + 4 <= hexText.length; at += 4) out += String.fromCharCode(parseInt(hexText.slice(at, at + 4), 16)); return hexText.length === 2 ? String.fromCharCode(parseInt(hexText, 16)) : out; };
  for (const [, body] of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const [, from, to] of body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) map.set(parseInt(from, 16), dest(to));
  for (const [, body] of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const [, lo, hi, tail] of body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f]+>|\[[^\]]*\])/g)) {
      const from = parseInt(lo, 16);
      const to = parseInt(hi, 16);
      if (to - from > 65535) continue;
      if (tail[0] === '[') {
        [...tail.matchAll(/<([0-9A-Fa-f]+)>/g)].forEach((item, offset) => map.set(from + offset, dest(item[1])));
      } else {
        const first = tail.slice(1, -1);
        for (let code = from; code <= to; code++) {
          const base = dest(first);
          map.set(code, base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + (code - from)));
        }
      }
    }
  }
  return map;
}

const STANDARD_NAMES = {
  'Helvetica': StandardFonts.Helvetica, 'Helvetica-Bold': StandardFonts.HelveticaBold, 'Helvetica-Oblique': StandardFonts.HelveticaOblique, 'Helvetica-BoldOblique': StandardFonts.HelveticaBoldOblique,
  'Times-Roman': StandardFonts.TimesRoman, 'Times-Bold': StandardFonts.TimesRomanBold, 'Times-Italic': StandardFonts.TimesRomanItalic, 'Times-BoldItalic': StandardFonts.TimesRomanBoldItalic,
  'Courier': StandardFonts.Courier, 'Courier-Bold': StandardFonts.CourierBold, 'Courier-Oblique': StandardFonts.CourierOblique, 'Courier-BoldOblique': StandardFonts.CourierBoldOblique,
};
// The standard font closest to a PDF font (by its name and flags).
function closestStandard({ name = '', serif = false, mono = false, bold = false, italic = false }) {
  const family = /courier|mono|consolas|typewriter/i.test(name) || mono ? 'Courier' : /times|serif|georgia|cambria|garamond|palatino|book|roman|minion|century/i.test(name) && !/sans/i.test(name) || (serif && !/sans|arial|helvet|calibri|verdana|tahoma/i.test(name)) ? 'Times' : 'Helvetica';
  const key = family === 'Times' ? `Times-${bold && italic ? 'BoldItalic' : bold ? 'Bold' : italic ? 'Italic' : 'Roman'}` : `${family}${bold || italic ? '-' : ''}${bold ? 'Bold' : ''}${italic ? (family === 'Courier' || family === 'Helvetica' ? 'Oblique' : 'Italic') : ''}`;
  return STANDARD_NAMES[key] ? key : 'Helvetica';
}

// Fonts used to measure and to write the standard-font fallback.
async function standardKit() {
  const doc = await PDFDocument.create();
  return { doc, fonts: new Map(), async get(key) {
    if (!this.fonts.has(key)) {
      const font = await doc.embedFont(STANDARD_NAMES[key]);
      const set = new Set(font.getCharacterSet());
      const decode = new Map();
      for (const point of set) { try { const [code] = font.encodeText(String.fromCodePoint(point)).asBytes(); if (!decode.has(code)) decode.set(code, String.fromCodePoint(point)); } catch { /* not encodable */ } }
      this.fonts.set(key, { key, font, set, decode });
    }
    return this.fonts.get(key);
  } };
}

const look = (ctx, value) => (value instanceof PDFRef ? ctx.lookup(value) : value);
const get = (ctx, dict, key) => (dict instanceof PDFDict ? look(ctx, dict.get(PDFName.of(key))) : undefined);
const nameOf = (value) => (value instanceof PDFName ? value.decodeText() : undefined);
const numberOf = (value) => (value instanceof PDFNumber ? value.asNumber() : undefined);
const streamText = (stream) => (stream instanceof PDFRawStream ? latin1(decodePDFRawStream(stream).decode()) : stream && stream.getUnencodedContents ? latin1(stream.getUnencodedContents()) : '');

// Reads one font dictionary. Never throws: a font that cannot be read gets kind "unsupported" with a reason.
async function readFont(ctx, dict, kit, id) {
  const subtype = nameOf(get(ctx, dict, 'Subtype'));
  const base = (nameOf(get(ctx, dict, 'BaseFont')) || 'Font').replace(/^[A-Z]{6}\+/, '');
  const font = { id, name: base, kind: 'simple', reason: null, used: new Set(), codeLen: 1, widths: null, first: 0, missing: 0, defaultWidth: 1000, cid: new Map(), toUni: null, embedded: false, bold: /bold|black|heavy/i.test(base), italic: /italic|oblique/i.test(base), serif: false, mono: false, std: null, diffs: new Map(), baseEncoding: 'win' };
  let descriptorOwner = dict;
  try {
    if (subtype === 'Type3') { font.kind = 'unsupported'; font.reason = 'font'; return font; }
    if (subtype === 'Type0') {
      const encoding = get(ctx, dict, 'Encoding');
      const encodingName = nameOf(encoding);
      if (encodingName === 'Identity-V' || (encodingName !== 'Identity-H' && encodingName !== undefined) || encodingName === undefined) { font.kind = 'unsupported'; font.reason = 'font'; return font; }
      font.codeLen = 2;
      const descendants = get(ctx, dict, 'DescendantFonts');
      const descendant = descendants instanceof PDFArray ? look(ctx, descendants.get(0)) : undefined;
      descriptorOwner = descendant;
      font.defaultWidth = numberOf(get(ctx, descendant, 'DW')) ?? 1000;
      const widths = get(ctx, descendant, 'W');
      if (widths instanceof PDFArray) {
        const list = widths.asArray().map((item) => look(ctx, item));
        for (let at = 0; at < list.length;) {
          const first = numberOf(list[at]);
          const next = list[at + 1];
          if (next instanceof PDFArray) { next.asArray().forEach((item, offset) => font.cid.set(first + offset, numberOf(look(ctx, item)))); at += 2; }
          else { const last = numberOf(next); const width = numberOf(list[at + 2]); for (let code = first; code <= last && code - first < 70000; code++) font.cid.set(code, width); at += 3; }
        }
      }
    } else {
      font.first = numberOf(get(ctx, dict, 'FirstChar')) ?? 0;
      const widths = get(ctx, dict, 'Widths');
      if (widths instanceof PDFArray) font.widths = widths.asArray().map((item) => numberOf(look(ctx, item)) ?? 0);
      const encoding = get(ctx, dict, 'Encoding');
      const baseName = nameOf(encoding) || nameOf(get(ctx, encoding, 'BaseEncoding'));
      if (baseName === 'MacRomanEncoding') font.baseEncoding = 'mac';
      else if (baseName === 'WinAnsiEncoding') font.baseEncoding = 'win';
      else font.baseEncoding = subtype === 'TrueType' ? 'win' : 'standard';
      const differences = get(ctx, encoding, 'Differences');
      if (differences instanceof PDFArray) {
        let code = 0;
        for (const item of differences.asArray().map((entry) => look(ctx, entry))) {
          if (item instanceof PDFNumber) code = item.asNumber();
          else if (item instanceof PDFName) font.diffs.set(code++, item.decodeText());
        }
      }
    }
    const descriptor = get(ctx, descriptorOwner, 'FontDescriptor');
    const flags = numberOf(get(ctx, descriptor, 'Flags')) || 0;
    font.missing = numberOf(get(ctx, descriptor, 'MissingWidth')) ?? 0;
    font.serif = Boolean(flags & 2);
    font.mono = Boolean(flags & 1);
    font.italic = font.italic || Boolean(flags & 64) || Math.abs(numberOf(get(ctx, descriptor, 'ItalicAngle')) || 0) > 1;
    font.bold = font.bold || Boolean(flags & (1 << 18)) || (numberOf(get(ctx, descriptor, 'FontWeight')) || 0) >= 600;
    font.embedded = descriptor instanceof PDFDict && ['FontFile', 'FontFile2', 'FontFile3'].some((key) => descriptor.has(PDFName.of(key)));
    const toUnicode = get(ctx, dict, 'ToUnicode');
    if (toUnicode) font.toUni = parseToUnicode(streamText(toUnicode));
    if (!font.embedded && subtype !== 'Type0') {
      font.std = await kit.get(closestStandard(font));
      if (/symbol|zapf|dingbats/i.test(base)) { font.kind = 'unsupported'; font.reason = 'font'; }
    }
  } catch (error) {
    font.kind = 'unsupported';
    font.reason = 'font';
  }
  return font;
}

const baseText = (font, code) => {
  if (font.diffs.has(code)) return glyphNameToText(font.diffs.get(code));
  if (code >= 32 && code < 127) return String.fromCharCode(code);
  if (font.std && font.std.decode.has(code) && font.baseEncoding !== 'standard') return font.std.decode.get(code);
  if (code >= 160 && code <= 255 && font.baseEncoding === 'win') return String.fromCharCode(code);
  return undefined;
};
// What a character code means (text, or undefined when it cannot be read reliably).
function decodeCode(font, code) {
  if (font.toUni && font.toUni.has(code)) return font.toUni.get(code);
  if (font.codeLen === 2) return undefined;
  return baseText(font, code);
}
// Width of a character code in thousandths of the font size.
function widthOf(font, code) {
  if (font.codeLen === 2) return font.cid.has(code) ? font.cid.get(code) : font.defaultWidth;
  if (font.widths && code >= font.first && code - font.first < font.widths.length) return font.widths[code - font.first];
  if (font.std) {
    const ch = decodeCode(font, code);
    if (ch !== undefined) { try { return font.std.font.widthOfTextAtSize(ch, 1000); } catch { /* fall through */ } }
  }
  return font.missing || (font.embedded ? 0 : 500);
}
// The code that writes `ch` with this font, or undefined when the font has no such letter.
// An embedded font holds only the letters the file used, so only codes the file really shows count.
function codeFor(font, ch) {
  if (!font.reverse) {
    font.reverse = new Map();
    const consider = (code) => { const text = decodeCode(font, code); if (text !== undefined && [...text].length === 1 && !font.reverse.has(text)) font.reverse.set(text, code); };
    if (font.embedded || font.codeLen === 2) for (const code of [...font.used].sort((a, b) => a - b)) consider(code);
    else for (let code = 32; code < 256; code++) consider(code);
  }
  return font.reverse.get(ch);
}

/* ---------- Following the text operators ---------- */
const IDENTITY = [1, 0, 0, 1, 0, 0];
const times = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
const argText = (args) => args.map((arg) => (typeof arg === 'number' ? fmt(arg) : arg && arg.n !== undefined ? `/${arg.n}` : '')).join(' ');

function interpret(ops, fonts) {
  const shows = [];
  const found = { forms: 0, images: 0, invisible: 0, odd: 0 };
  let st = { ctm: IDENTITY, font: null, size: 0, tc: 0, tw: 0, th: 1, tl: 0, rise: 0, tr: 0, fill: '0 g', cs: '' };
  const stack = [];
  let tm = IDENTITY;
  let tlm = IDENTITY;
  ops.forEach((entry, index) => {
    const { op, args } = entry;
    const num = (at) => (typeof args[at] === 'number' ? args[at] : 0);
    switch (op) {
      case 'q': stack.push(st); st = { ...st }; break;
      case 'Q': if (stack.length) st = stack.pop(); break;
      case 'cm': if (args.length >= 6) st = { ...st, ctm: times(args.slice(0, 6).map(Number), st.ctm) }; break;
      case 'BT': tm = IDENTITY; tlm = IDENTITY; break;
      case 'Tf': st = { ...st, font: args[0] && args[0].n, size: num(1) }; break;
      case 'Tc': st = { ...st, tc: num(0) }; break;
      case 'Tw': st = { ...st, tw: num(0) }; break;
      case 'Tz': st = { ...st, th: num(0) / 100 }; break;
      case 'TL': st = { ...st, tl: num(0) }; break;
      case 'Ts': st = { ...st, rise: num(0) }; break;
      case 'Tr': st = { ...st, tr: num(0) }; break;
      case 'Td': tlm = times([1, 0, 0, 1, num(0), num(1)], tlm); tm = tlm; break;
      case 'TD': st = { ...st, tl: -num(1) }; tlm = times([1, 0, 0, 1, num(0), num(1)], tlm); tm = tlm; break;
      case 'Tm': if (args.length >= 6) { tlm = args.slice(0, 6).map(Number); tm = tlm; } break;
      case 'T*': tlm = times([1, 0, 0, 1, 0, -st.tl], tlm); tm = tlm; break;
      case 'g': case 'G': if (op === 'g') st = { ...st, fill: `${fmt(num(0))} g`, cs: '' }; break;
      case 'rg': st = { ...st, fill: `${argText(args)} rg`, cs: '' }; break;
      case 'k': st = { ...st, fill: `${argText(args)} k`, cs: '' }; break;
      case 'cs': st = { ...st, cs: `/${args[0] && args[0].n} cs`, fill: `/${args[0] && args[0].n} cs` }; break;
      case 'sc': case 'scn': st = { ...st, fill: `${st.cs ? `${st.cs} ` : ''}${argText(args)} ${op}` }; break;
      case 'Do': found.forms++; break;
      case 'BI': found.images++; break;
      case 'Tj': case 'TJ': case "'": case '"': {
        if (op === "'" || op === '"') {
          if (op === '"') st = { ...st, tw: num(0), tc: num(1) };
          tlm = times([1, 0, 0, 1, 0, -st.tl], tlm); tm = tlm;
        }
        const font = fonts.get(st.font);
        const list = op === 'TJ' ? (Array.isArray(args[0]) ? args[0] : []) : [args[args.length - 1]];
        const m = times(tm, st.ctm);
        const upright = Math.abs(m[1]) < 1e-4 * Math.abs(m[0]) + 1e-9 && Math.abs(m[2]) < 1e-4 * Math.abs(m[3]) + 1e-9 && m[0] > 0 && m[3] > 0 && st.size > 0;
        const show = { opIndex: index, op, font, fontName: st.font, size: st.size, tc: st.tc, tw: st.tw, th: st.th, rise: st.rise, tr: st.tr, fill: st.fill, m, upright, items: [], glyphs: [], total: 0 };
        let tx = 0;
        if (!font || font.kind === 'unsupported') { found.odd++; show.skip = true; }
        for (const item of list) {
          if (typeof item === 'number') { show.items.push({ adj: item }); tx += (-item / 1000) * st.size * st.th; continue; }
          if (!item || item.s === undefined) continue;
          if (show.skip) continue;
          for (let at = 0; at + font.codeLen <= item.s.length; at += font.codeLen) {
            const code = font.codeLen === 2 ? (item.s.charCodeAt(at) << 8) | item.s.charCodeAt(at + 1) : item.s.charCodeAt(at);
            const w = widthOf(font, code);
            const adv = ((w / 1000) * st.size + st.tc + (font.codeLen === 1 && code === 32 ? st.tw : 0)) * st.th;
            const glyph = { show, code, len: font.codeLen, ch: decodeCode(font, code), w, tx0: tx, adv, x0: m[4] + m[0] * tx, x1: m[4] + m[0] * (tx + adv), y: m[5] + m[3] * st.rise };
            font.used.add(code);
            show.glyphs.push(glyph);
            show.items.push({ g: glyph });
            tx += adv;
          }
        }
        show.total = tx;
        if (!show.skip) {
          if (st.tr === 3) found.invisible += show.glyphs.length;
          else if (st.tr !== 0 || !upright) found.odd += show.glyphs.length;
        }
        shows.push(show);
        tm = times([1, 0, 0, 1, tx, 0], tm);
        break;
      }
      default: break;
    }
  });
  return { shows, found };
}

/* ---------- Lines, paragraphs and blocks ---------- */
const isIndic = (text) => /[ऀ-৿]/.test(text);
const fontFamily = (font) => (font ? font.name.toLowerCase().replace(/[-,_ ]|bold|italic|oblique|regular|roman|mt$|ps$|semibold|light|medium/g, '') : '');
const median = (list) => { const sorted = [...list].sort((a, b) => a - b); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0; };

function glyphSize(glyph) { return glyph.show.size * glyph.show.m[3]; }

// Everything on a page that can be edited, as blocks. mode "paragraph" joins lines, "line" keeps each line apart.
function buildBlocks(page, { shows, found }, { mode = 'paragraph', pageIndex = 0 } = {}) {
  const glyphs = [];
  const loose = []; // glyphs in text we cannot edit (kept in place)
  for (const show of shows) {
    if (show.skip) continue;
    const editable = show.tr === 0 && show.upright;
    for (const glyph of show.glyphs) {
      glyph.size = glyphSize(glyph);
      (editable ? glyphs : loose).push(glyph);
    }
  }
  // Lines: glyphs on one baseline, split where the gap is a column gap.
  const sorted = glyphs.filter((glyph) => glyph.size > 0).sort((a, b) => b.y - a.y || a.x0 - b.x0);
  const rows = [];
  for (const glyph of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - glyph.y) <= 0.3 * Math.min(row.size, glyph.size)) { row.glyphs.push(glyph); row.size = Math.max(row.size, glyph.size); } else rows.push({ y: glyph.y, size: glyph.size, glyphs: [glyph] });
  }
  const lines = [];
  for (const row of rows) {
    row.glyphs.sort((a, b) => a.x0 - b.x0);
    let current = null;
    let last = null;
    for (const glyph of row.glyphs) {
      const gap = last ? glyph.x0 - last.x1 : 0;
      if (!current || gap > 1.5 * Math.max(glyph.size, last.size)) { current = { glyphs: [], all: [] }; lines.push(current); }
      current.all.push(glyph);
      // A second copy of a letter in nearly the same place (fake bold) is removed with the text but not counted twice.
      if (last && glyph.ch === last.ch && glyph.x0 < last.x0 + 0.3 * Math.max(last.x1 - last.x0, 0.1)) { glyph.shadow = true; continue; }
      current.glyphs.push(glyph);
      last = glyph;
    }
  }
  const liveLines = [];
  for (const line of lines) {
    const visible = line.glyphs.filter((glyph) => glyph.ch === undefined || glyph.ch.trim() !== '' || glyph.ch === '');
    const body = line.glyphs.slice(line.glyphs.findIndex((glyph) => glyph.ch === undefined || glyph.ch.trim()), line.glyphs.length - [...line.glyphs].reverse().findIndex((glyph) => glyph.ch === undefined || glyph.ch.trim()));
    if (!visible.length || !body.length || (body.length && body.every((glyph) => glyph.ch !== undefined && !glyph.ch.trim()))) continue;
    line.body = body;
    line.left = body[0].x0;
    line.right = body[body.length - 1].x1 - 0; // the trailing spacing is part of the last glyph's cell
    line.y = median(body.map((glyph) => glyph.y));
    line.size = median(body.map((glyph) => glyph.size));
    line.dominant = body.find((glyph) => glyph.ch && glyph.ch.trim()) || body[0];
    line.width = line.right - line.left;
    liveLines.push(line);
  }
  liveLines.sort((a, b) => b.y - a.y || a.left - b.left);

  // Paragraphs.
  const paragraphs = [];
  for (const line of liveLines) {
    let joined = null;
    if (mode === 'paragraph') {
      for (const para of paragraphs) {
        const prev = para.lines[para.lines.length - 1];
        const pitch = prev.y - line.y;
        const s = Math.max(prev.size, line.size);
        if (pitch < 0.8 * s || pitch > 1.9 * s) continue;
        if (para.lines.length > 1 && Math.abs(pitch - para.pitch) > 0.3 * para.pitch) continue;
        if (Math.abs(prev.size - line.size) > 0.15 * s) continue;
        if (fontFamily(prev.dominant.show.font) !== fontFamily(line.dominant.show.font)) continue;
        if (prev.dominant.show.fill !== line.dominant.show.fill) continue;
        const em = s;
        const leftOk = Math.abs(line.left - prev.left) <= 0.4 * em || (para.lines.length === 1 && Math.abs(line.left - prev.left) <= 3 * em && line.left < prev.left + 0.01) || (para.lines.length === 1 && line.left > prev.left && line.left - prev.left <= 3 * em && prev.left >= line.left - 3 * em);
        const centerOk = Math.abs((line.left + line.right) / 2 - (prev.left + prev.right) / 2) <= 0.5 * em && Math.abs(line.left - prev.left) > 0.4 * em;
        const rightOk = Math.abs(line.right - prev.right) <= 0.5 * em && Math.abs(line.left - prev.left) > 0.4 * em;
        if (!(leftOk || centerOk || rightOk)) continue;
        // A left-aligned line that ends well short of the others ended its paragraph.
        const measure = Math.max(line.width, ...para.lines.map((item) => item.width));
        if (leftOk && !centerOk && !rightOk && prev.width < 0.78 * measure) continue;
        joined = para;
        break;
      }
    }
    if (joined) { joined.pitch = joined.lines[joined.lines.length - 1].y - line.y; joined.lines.push(line); } else paragraphs.push({ lines: [line], pitch: 0 });
  }

  const box = page.box;
  const centerX = box.x + box.width / 2;
  const blocks = paragraphs.map((para, order) => {
    const { lines: list } = para;
    const em = median(list.map((line) => line.size)) || 10;
    const lefts = list.map((line) => line.left);
    const rights = list.map((line) => line.right);
    const rest = list.slice(1);
    const left = Math.min(...lefts);
    const right = Math.max(...rights);
    let align = 'left';
    if (list.length === 1) {
      const line = list[0];
      if (Math.abs((line.left + line.right) / 2 - centerX) < 0.012 * box.width && line.left > 0.1 * box.width) align = 'center';
    } else {
      const spread = (values) => Math.max(...values) - Math.min(...values);
      const leftsEqual = spread(rest.map((line) => line.left)) <= 0.4 * em;
      const centersEqual = spread(list.map((line) => (line.left + line.right) / 2)) <= 0.5 * em;
      const rightsEqual = spread(rights) <= 0.5 * em;
      const inner = list.slice(0, -1);
      if (centersEqual && !leftsEqual) align = 'center';
      else if (rightsEqual && !leftsEqual) align = 'right';
      else if (leftsEqual && list.length >= 3 && spread(inner.map((line) => line.right)) <= 0.5 * em && inner.every((line) => line.width >= 0.85 * (right - left))) align = 'justify';
    }
    const ordered = list.map((line) => line.body);
    // Characters, each with the style of the letter it came from.
    const chars = [];
    const styleOf = (glyph) => ({ font: glyph.show.font, size: glyphSize(glyph), hs: (glyph.show.th * glyph.show.m[0]) / glyph.show.m[3], tc: glyph.show.tc * glyph.show.m[3], fill: glyph.show.fill, res: glyph.show.fontName, rise: glyph.show.rise * glyph.show.m[3] });
    const spaceAfter = (prev) => { if (prev) chars.push({ ch: ' ', glyph: null, style: prev.style }); };
    list.forEach((line, lineIndex) => {
      if (lineIndex > 0 && chars.length) {
        const prev = chars[chars.length - 1];
        const next = line.body.find((glyph) => glyph.ch);
        if (!(prev.ch === '-' && chars.length > 1 && /\p{L}/u.test(chars[chars.length - 2].ch) && next && /\p{Ll}/u.test(next.ch[0]))) spaceAfter(prev);
        else chars.pop();
      }
      let previous = null;
      for (const glyph of line.body) {
        if (glyph.shadow) continue;
        if (previous && glyph.x0 - previous.x1 > 0.15 * glyph.size && previous.ch && glyph.ch && previous.ch.trim() && glyph.ch.trim()) spaceAfter({ style: styleOf(previous) });
        const style = styleOf(glyph);
        const text = glyph.ch === undefined ? '�' : glyph.ch;
        [...text].forEach((ch, k) => chars.push({ ch, glyph: k === 0 ? glyph : null, head: k === 0 ? [...text].length : 0, cont: k > 0, style, unreadable: glyph.ch === undefined }));
        previous = glyph;
      }
    });
    const text = chars.map((item) => item.ch).join('');
    const refs = [];
    for (const line of list) for (const glyph of line.all) refs.push(glyph);
    const topLine = list[0];
    const bottomLine = list[list.length - 1];
    const x0 = left;
    const x1 = right;
    const yTop = topLine.y + 0.85 * topLine.size;
    const yBottom = bottomLine.y - 0.22 * bottomLine.size;
    let reason = null;
    if (isIndic(text)) reason = 'indic';
    else if (chars.some((item) => item.unreadable) || refs.some((glyph) => glyph.show.font.kind === 'unsupported')) reason = 'font';
    else if (!text.trim()) reason = 'font';
    const dominant = list[0].dominant;
    return { order, page: pageIndex, lines: list, para, chars, text, refs, left, right, firstLeft: list[0].left, restLeft: rest.length ? median(rest.map((line) => line.left)) : list[0].left, align, y: topLine.y, pitch: list.length > 1 ? median(list.slice(1).map((line, at) => list[at].y - line.y)) : 0, size: em, rect: { x0, x1, yTop, yBottom }, reason, editable: !reason, fontName: dominant.show.font.name, color: dominant.show.fill };
  });
  // How far a single line may grow to the right before it reaches its neighbour or the page margin.
  for (const block of blocks) {
    let limit = box.x + box.width - Math.min(block.left - box.x, box.width * 0.2) - 4;
    for (const other of blocks) {
      if (other === block) continue;
      const overlaps = other.rect.yBottom < block.rect.yTop && other.rect.yTop > block.rect.yBottom;
      if (overlaps && other.left >= block.right - 1) limit = Math.min(limit, other.left - 0.5 * block.size);
    }
    block.limitRight = Math.max(block.right, limit);
    block.id = `p${pageIndex}b${block.order}`;
  }
  return blocks;
}

module.exports = { TextError, parseContent, interpret, buildBlocks, readFont, standardKit, closestStandard, decodeCode, widthOf, codeFor, fmt, latin1, toBytes, hex, look, get, nameOf, numberOf, streamText, isIndic, median, times };
