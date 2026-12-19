/* A .docx read as pages-to-be: paragraphs with styled runs, lists, tables, pictures and the page size.
   The page (tools/core/office.js) lays this out and draws it. Plain functions on bytes, so tests run them in
   Node. No XML library: a small tolerant parser is enough for the parts of Word files used here. */
const { unzipSync, strFromU8 } = require('fflate');

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, name) => {
  if (name[0] === '#') return String.fromCodePoint(name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1)));
  return ENTITIES[name] ?? match;
});

/* ---------- XML to a tree: { n: name, a: attributes, c: children, t: text } ---------- */
function parseXml(xml) {
  const root = { n: '#root', a: {}, c: [], t: '' };
  const stack = [root];
  const pattern = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (let match; (match = pattern.exec(xml));) {
    const [, cdata, closing, name, attrs, selfClosing, text] = match;
    const top = stack[stack.length - 1];
    if (cdata !== undefined) top.t += cdata;
    else if (text !== undefined) top.t += decode(text);
    else if (name) {
      if (closing) { if (stack.length > 1) stack.pop(); continue; }
      const node = { n: name, a: {}, c: [], t: '' };
      for (const [, key, quoted] of attrs.matchAll(/([\w:.-]+)\s*=\s*("[^"]*"|'[^']*')/g)) node.a[key] = decode(quoted.slice(1, -1));
      top.c.push(node);
      if (!selfClosing) stack.push(node);
    }
  }
  return root;
}
const child = (node, name) => node && node.c.find((item) => item.n === name);
const children = (node, name) => (node ? node.c.filter((item) => item.n === name) : []);
const val = (node, key = 'w:val') => (node ? node.a[key] : undefined);
const dig = (node, name, out = []) => { for (const item of node.c) { if (item.n === name) out.push(item); dig(item, name, out); } return out; };
// <w:b/> is on, <w:b w:val="0"/> is off.
const toggle = (node) => { if (!node) return undefined; const v = node.a['w:val']; return !(v === '0' || v === 'false' || v === 'off'); };
const twips = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v) / 20);

/* ---------- Styles ---------- */
function runProps(rPr) {
  const out = {};
  if (!rPr) return out;
  const b = toggle(child(rPr, 'w:b')); if (b !== undefined) out.b = b;
  const i = toggle(child(rPr, 'w:i')); if (i !== undefined) out.i = i;
  const strike = toggle(child(rPr, 'w:strike')); if (strike !== undefined) out.strike = strike;
  const u = child(rPr, 'w:u'); if (u) out.u = val(u) !== 'none';
  const sz = Number(val(child(rPr, 'w:sz'))); if (sz) out.size = sz / 2;
  const color = val(child(rPr, 'w:color')); if (color) out.color = color === 'auto' ? '000000' : color;
  const fonts = child(rPr, 'w:rFonts'); if (fonts && (fonts.a['w:ascii'] || fonts.a['w:hAnsi'])) out.font = fonts.a['w:ascii'] || fonts.a['w:hAnsi'];
  const align = val(child(rPr, 'w:vertAlign')); if (align === 'superscript' || align === 'subscript') out.script = align;
  const caps = toggle(child(rPr, 'w:caps')); if (caps !== undefined) out.caps = caps;
  return out;
}
function paraProps(pPr) {
  const out = {};
  if (!pPr) return out;
  const jc = val(child(pPr, 'w:jc')); if (jc) out.align = { start: 'left', end: 'right', both: 'both', distribute: 'both' }[jc] || jc;
  const ind = child(pPr, 'w:ind');
  if (ind) {
    const left = twips(ind.a['w:left'] ?? ind.a['w:start']); if (left !== undefined) out.left = left;
    const right = twips(ind.a['w:right'] ?? ind.a['w:end']); if (right !== undefined) out.right = right;
    const first = twips(ind.a['w:firstLine']); if (first !== undefined) out.first = first;
    const hanging = twips(ind.a['w:hanging']); if (hanging !== undefined) out.first = -hanging;
  }
  const spacing = child(pPr, 'w:spacing');
  if (spacing) {
    const before = twips(spacing.a['w:before']); if (before !== undefined) out.before = before;
    const after = twips(spacing.a['w:after']); if (after !== undefined) out.after = after;
    const line = Number(spacing.a['w:line']);
    if (line) { out.line = spacing.a['w:lineRule'] === 'exact' || spacing.a['w:lineRule'] === 'atLeast' ? { pt: line / 20, exact: spacing.a['w:lineRule'] === 'exact' } : { multiple: line / 240 }; }
  }
  const numPr = child(pPr, 'w:numPr');
  if (numPr) out.num = { id: val(child(numPr, 'w:numId')), level: Number(val(child(numPr, 'w:ilvl')) || 0) };
  if (child(pPr, 'w:pageBreakBefore')) out.pageBreakBefore = toggle(child(pPr, 'w:pageBreakBefore'));
  return out;
}
function readStyles(xml) {
  const defaults = { run: {}, para: {} };
  const styles = {};
  if (!xml) return { defaults, styles };
  const tree = parseXml(xml);
  const doc = child(tree.c[0], 'w:docDefaults');
  if (doc) { defaults.run = runProps(child(child(doc, 'w:rPrDefault'), 'w:rPr')); defaults.para = paraProps(child(child(doc, 'w:pPrDefault'), 'w:pPr')); }
  for (const style of children(tree.c[0], 'w:style')) {
    styles[style.a['w:styleId']] = {
      based: val(child(style, 'w:basedOn')), type: style.a['w:type'], name: val(child(style, 'w:name')) || '',
      run: runProps(child(style, 'w:rPr')), para: paraProps(child(style, 'w:pPr')),
      default: style.a['w:default'] === '1',
    };
  }
  return { defaults, styles };
}
// A style with the styles it is based on folded in.
function resolveStyle(styles, id, seen = new Set()) {
  const style = styles[id];
  if (!style || seen.has(id)) return { run: {}, para: {} };
  seen.add(id);
  const base = style.based ? resolveStyle(styles, style.based, seen) : { run: {}, para: {} };
  return { run: { ...base.run, ...style.run }, para: { ...base.para, ...style.para } };
}

/* ---------- Numbering ---------- */
function readNumbering(xml) {
  const levels = {}; // abstract id → level → { fmt, text, left, first, start }
  const nums = {};   // num id → abstract id
  if (!xml) return { levels, nums };
  const root = parseXml(xml).c[0];
  for (const abstract of children(root, 'w:abstractNum')) {
    const set = {};
    for (const lvl of children(abstract, 'w:lvl')) {
      const p = paraProps(child(lvl, 'w:pPr'));
      set[Number(lvl.a['w:ilvl'])] = { fmt: val(child(lvl, 'w:numFmt')) || 'decimal', text: val(child(lvl, 'w:lvlText')) ?? '', left: p.left, first: p.first, start: Number(val(child(lvl, 'w:start')) || 1) };
    }
    levels[abstract.a['w:abstractNumId']] = set;
  }
  for (const num of children(root, 'w:num')) nums[num.a['w:numId']] = val(child(num, 'w:abstractNumId'));
  return { levels, nums };
}

/* ---------- Document ---------- */
const MEDIA = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' };
const EMU_PER_POINT = 12700;

function docxModel(bytes, limits = {}) {
  let files;
  try { files = unzipSync(bytes); } catch (error) { throw Object.assign(new Error(error.message), { code: 'unreadable' }); }
  if (!files['word/document.xml']) throw Object.assign(new Error('notWord'), { code: 'notWord' });
  const text = (name) => (files[name] ? strFromU8(files[name]) : null);
  const { defaults, styles } = readStyles(text('word/styles.xml'));
  const numbering = readNumbering(text('word/numbering.xml'));
  const relations = {};
  const relationsXml = text('word/_rels/document.xml.rels');
  if (relationsXml) for (const node of dig(parseXml(relationsXml), 'Relationship')) relations[node.a.Id] = node.a.Target;
  const images = {};
  const pictureFor = (id) => {
    if (!id || !relations[id]) return null;
    if (images[id]) return id;
    const target = relations[id].replace(/^\//, '');
    const path = target.startsWith('word/') ? target : `word/${target}`;
    const type = MEDIA[(path.split('.').pop() || '').toLowerCase()];
    if (!type || !files[path]) return null;
    images[id] = { type, bytes: files[path] };
    return id;
  };
  const defaultPara = Object.values(styles).find((style) => style.type === 'paragraph' && style.default);
  const defaultParaStyle = defaultPara ? Object.keys(styles).find((id) => styles[id] === defaultPara) : null;

  const root = parseXml(text('word/document.xml')).c[0];
  const body = child(root, 'w:body');
  if (!body) throw Object.assign(new Error('notWord'), { code: 'notWord' });

  const page = { width: 595.28, height: 841.89, left: 72, right: 72, top: 72, bottom: 72 };
  const sect = child(body, 'w:sectPr');
  if (sect) {
    const size = child(sect, 'w:pgSz'), margin = child(sect, 'w:pgMar');
    if (size) { page.width = twips(size.a['w:w']) || page.width; page.height = twips(size.a['w:h']) || page.height; }
    if (margin) for (const side of ['left', 'right', 'top', 'bottom']) page[side] = twips(margin.a[`w:${side}`]) ?? page[side];
    if (page.left + page.right > page.width - 72) page.left = page.right = 36;
  }

  let paragraphCount = 0;
  const limit = limits.paragraphs || 20000;

  function runsOf(node, inherited, out) {
    for (const item of node.c) {
      if (item.n === 'w:r') {
        const rStyle = val(child(child(item, 'w:rPr'), 'w:rStyle'));
        const props = { ...inherited, ...(rStyle ? resolveStyle(styles, rStyle).run : {}), ...runProps(child(item, 'w:rPr')) };
        for (const part of item.c) {
          if (part.n === 'w:t') out.push({ ...props, text: part.t });
          else if (part.n === 'w:tab') out.push({ ...props, tab: true });
          else if (part.n === 'w:noBreakHyphen') out.push({ ...props, text: '-' });
          else if (part.n === 'w:br') out.push({ ...props, brk: part.a['w:type'] === 'page' ? 'page' : 'line' });
          else if (part.n === 'w:cr') out.push({ ...props, brk: 'line' });
          else if (part.n === 'w:drawing' || part.n === 'w:pict') {
            const picture = pictureOf(part);
            if (picture) out.push({ ...props, picture });
          } else if (part.n === 'mc:AlternateContent') {
            const choice = child(part, 'mc:Choice') || child(part, 'mc:Fallback');
            const drawing = choice && (child(choice, 'w:drawing') || child(choice, 'w:pict'));
            const picture = drawing && pictureOf(drawing);
            if (picture) out.push({ ...props, picture });
          }
        }
      } else if (item.n === 'w:hyperlink' || item.n === 'w:ins' || item.n === 'w:smartTag' || item.n === 'w:fldSimple' || item.n === 'w:sdt' || item.n === 'w:sdtContent') {
        runsOf(item, inherited, out);
      }
      // w:del, w:instrText and the rest are left out.
    }
  }
  function pictureOf(node) {
    const blip = dig(node, 'a:blip')[0];
    const extent = dig(node, 'wp:extent')[0];
    if (blip) {
      const id = pictureFor(blip.a['r:embed'] || blip.a['r:link']);
      if (!id) return null;
      return { id, width: extent ? Number(extent.a.cx) / EMU_PER_POINT : 0, height: extent ? Number(extent.a.cy) / EMU_PER_POINT : 0 };
    }
    const legacy = dig(node, 'v:imagedata')[0];
    if (legacy) {
      const id = pictureFor(legacy.a['r:id']);
      const shape = dig(node, 'v:shape')[0];
      const style = (shape && shape.a.style) || '';
      const number = (key) => { const m = style.match(new RegExp(`${key}:([\\d.]+)(pt|in|px)?`)); return m ? Number(m[1]) * ({ in: 72, px: 0.75 }[m[2]] || 1) : 0; };
      return id ? { id, width: number('width'), height: number('height') } : null;
    }
    return null;
  }

  function paragraph(node) {
    if (++paragraphCount > limit) throw Object.assign(new Error('too long'), { code: 'tooLong' });
    const pPr = child(node, 'w:pPr');
    const styleId = val(child(pPr, 'w:pStyle')) || defaultParaStyle;
    const style = styleId ? resolveStyle(styles, styleId) : { run: {}, para: {} };
    const para = { ...defaults.para, ...style.para, ...paraProps(pPr) };
    const base = { ...defaults.run, ...style.run };
    const runs = [];
    runsOf(node, base, runs);
    const block = { type: 'p', align: para.align || 'left', left: para.left || 0, right: para.right || 0, first: para.first || 0, before: para.before || 0, after: para.after ?? 0, line: para.line || { multiple: 1 }, pageBreakBefore: Boolean(para.pageBreakBefore), runs, size: base.size || 11 };
    if (para.num && para.num.id && para.num.id !== '0') {
      const abstract = numbering.levels[numbering.nums[para.num.id]];
      const level = abstract && abstract[para.num.level];
      if (level) {
        block.list = { id: para.num.id, level: para.num.level, fmt: level.fmt, text: level.text, start: level.start, levels: Object.fromEntries(Object.entries(abstract).map(([key, item]) => [key, { fmt: item.fmt, start: item.start }])) };
        if (para.left === undefined || !pPr || !child(pPr, 'w:ind')) { block.left = level.left ?? 36 * (para.num.level + 1); block.first = level.first ?? -18; }
      }
    }
    return block;
  }
  function table(node) {
    const grid = children(child(node, 'w:tblGrid'), 'w:gridCol').map((col) => twips(col.a['w:w']) || 0);
    const properties = child(node, 'w:tblPr');
    const borders = child(properties, 'w:tblBorders');
    const styleName = (styles[val(child(properties, 'w:tblStyle'))] || {}).name || val(child(properties, 'w:tblStyle')) || '';
    const lined = (borders && borders.c.some((side) => !['nil', 'none'].includes(val(side)))) || /grid/i.test(styleName);
    const rows = children(node, 'w:tr').map((row) => ({
      cells: children(row, 'w:tc').map((cell) => {
        const properties = child(cell, 'w:tcPr');
        const span = Number(val(child(properties, 'w:gridSpan')) || 1);
        const merge = child(properties, 'w:vMerge');
        return { span, width: twips(val(child(properties, 'w:tcW'), 'w:w')), continued: Boolean(merge && val(merge) !== 'restart'), blocks: blocksOf(cell) };
      }),
    }));
    return { type: 'table', grid, rows, lined };
  }
  function blocksOf(parent) {
    const out = [];
    for (const item of parent.c) {
      if (item.n === 'w:p') out.push(paragraph(item));
      else if (item.n === 'w:tbl') out.push(table(item));
      else if (item.n === 'w:sdt') { const content = child(item, 'w:sdtContent'); if (content) out.push(...blocksOf(content)); }
    }
    if (!out.length && parent.n === 'w:tc') out.push({ type: 'p', align: 'left', left: 0, right: 0, first: 0, before: 0, after: 0, line: { multiple: 1 }, pageBreakBefore: false, runs: [], size: 11 });
    return out;
  }
  const blocks = blocksOf(body);
  return { page, blocks, images };
}

module.exports = { docxModel, parseXml };
