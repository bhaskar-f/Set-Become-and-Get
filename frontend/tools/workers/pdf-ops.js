/* PDF operations for the file tools. Bundled by build.js into /tools/workers/pdf.worker.js and run in a
   background thread, so a large PDF never freezes the page. Plain functions on bytes, so tests can run
   them in Node. Nothing here touches the network. */
const { PDFDocument, PDFName, PDFBool, degrees, pushGraphicsState, popGraphicsState, concatTransformationMatrix, setLineWidth, setFillingRgbColor, setStrokingRgbColor, rectangle, moveTo, lineTo, appendBezierCurve, closePath, fill, stroke, fillAndStroke, setGraphicsState, PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup, PDFOptionList } = require('pdf-lib');
const { zipSync } = require('fflate');
const textEdit = require('./pdf-textedit.js');
const crypt = require('./pdf-crypt.js');
const resume = require('./pdf-resume.js');
const ocr = require('./pdf-ocr.js');
const extras = require('./pdf-extras.js');
const repairing = require('./pdf-repair.js');
const scanEdit = require('./pdf-scanedit.js');
const textdoc = require('./pdf-textdoc.js');
// Errors of the lock tools keep their own codes (password, objstm, unsupported ...).
const lockJob = async (work) => { try { return await work(); } catch (error) { if (error instanceof crypt.CryptError) throw new ToolError(error.code, error.message); throw error; } };

class ToolError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

async function load(bytes) {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    if (/encrypt/i.test(`${error.name} ${error.message}`)) throw new ToolError('locked');
    throw new ToolError('unreadable', error.message);
  }
}
const save = (doc) => doc.save({ useObjectStreams: true });

// What a page looks like on screen: the crop box, turned by the page's rotation.
function pageView(page) {
  const box = page.getCropBox();
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  const turned = rotation === 90 || rotation === 270;
  return { box, rotation, width: turned ? box.height : box.width, height: turned ? box.width : box.height };
}

/* A rectangle given on the page as the reader sees it (0–1 from the top left: u, v, w, h) becomes the
   place to draw an upright picture in the page's own coordinates, whatever the page's rotation. */
function placeOnPage(page, rect) {
  const { box, rotation, width: DW, height: DH } = pageView(page);
  const dx = rect.u * DW, dy = rect.v * DH, dw = rect.w * DW, dh = rect.h * DH;
  const { x: x0, y: y0, width: W, height: H } = box;
  switch (rotation) {
    case 90: return { x: x0 + dy + dh, y: y0 + dx, width: dw, height: dh, rotate: degrees(90) };
    case 180: return { x: x0 + W - dx, y: y0 + dy + dh, width: dw, height: dh, rotate: degrees(180) };
    case 270: return { x: x0 + W - dy - dh, y: y0 + H - dx, width: dw, height: dh, rotate: degrees(270) };
    default: return { x: x0 + dx, y: y0 + H - dy - dh, width: dw, height: dh, rotate: degrees(0) };
  }
}

/* The matrix that turns a point on the page as the reader sees it (points, from the top left, y down)
   into the page's own coordinates, for every /Rotate value. */
function displayMatrix(page) {
  const { box, rotation, width: DW, height: DH } = pageView(page);
  const { x: x0, y: y0, width: W, height: H } = box;
  void DW; void DH;
  if (rotation === 90) return [0, 1, 1, 0, x0, y0];
  if (rotation === 180) return [-1, 0, 0, 1, x0 + W, y0];
  if (rotation === 270) return [0, -1, -1, 0, x0 + W, y0 + H];
  return [1, 0, 0, -1, x0, y0 + H];
}
const colorOf = (hexText) => { const n = parseInt(String(hexText).replace('#', '').padEnd(6, '0').slice(0, 6), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

const isPng = (bytes) => bytes[0] === 0x89 && bytes[1] === 0x50;

function describeField(field) {
  const name = field.getName();
  if (field instanceof PDFTextField) return { name, type: 'text', value: field.getText() || '', multiline: field.isMultiline(), maxLength: field.getMaxLength() ?? null };
  if (field instanceof PDFCheckBox) return { name, type: 'checkbox', value: field.isChecked() };
  if (field instanceof PDFDropdown) return { name, type: 'dropdown', value: field.getSelected()[0] || '', options: field.getOptions() };
  if (field instanceof PDFOptionList) return { name, type: 'dropdown', value: field.getSelected()[0] || '', options: field.getOptions() };
  if (field instanceof PDFRadioGroup) return { name, type: 'radio', value: field.getSelected() || '', options: field.getOptions() };
  return { name, type: 'other' };
}

const ops = {
  async info(bytes) {
    const doc = await load(bytes);
    let fields = [];
    try { fields = doc.getForm().getFields().map(describeField).filter((field) => field.type !== 'other'); } catch { /* no form */ }
    return {
      pages: doc.getPages().map((page) => { const view = pageView(page); return { width: view.width, height: view.height, rotation: view.rotation }; }),
      fields,
      signed: new TextDecoder('latin1').decode(bytes).includes('/ByteRange'),
    };
  },

  // groups: lists of 0-based page numbers. One group gives one PDF; several give a zip of PDFs.
  async split(bytes, { groups, baseName = 'document' }) {
    const source = await load(bytes);
    const count = source.getPageCount();
    if (!groups.length || groups.some((group) => !group.length || group.some((index) => !Number.isInteger(index) || index < 0 || index >= count))) throw new ToolError('pages');
    const outputs = [];
    for (const group of groups) {
      const doc = await PDFDocument.create();
      (await doc.copyPages(source, group)).forEach((page) => doc.addPage(page));
      outputs.push(await save(doc));
    }
    if (outputs.length === 1) return { kind: 'pdf', bytes: outputs[0], pages: groups[0].length };
    const label = (group) => (group.length === 1 ? `${group[0] + 1}` : `${group[0] + 1}-${group[group.length - 1] + 1}`);
    const files = {};
    groups.forEach((group, index) => { files[`${baseName}-page-${label(group)}.pdf`] = [outputs[index], { level: 0 }]; });
    return { kind: 'zip', bytes: zipSync(files), files: outputs.length };
  },

  // order: [{ index, rotate }] in the new order; rotate is added to the page's own rotation.
  async organize(bytes, { order }) {
    const source = await load(bytes);
    const count = source.getPageCount();
    if (!order.length || order.some(({ index, rotate }) => !Number.isInteger(index) || index < 0 || index >= count || rotate % 90 !== 0)) throw new ToolError('pages');
    const doc = await PDFDocument.create();
    const pages = await doc.copyPages(source, order.map(({ index }) => index));
    pages.forEach((page, position) => {
      const turn = order[position].rotate || 0;
      if (turn) page.setRotation(degrees((((page.getRotation().angle + turn) % 360) + 360) % 360));
      doc.addPage(page);
    });
    return { kind: 'pdf', bytes: await save(doc), pages: pages.length };
  },

  // stamps: [{ page (0-based), image (PNG or JPG bytes), rect: { u, v, w, h }, opacity }]
  async stamp(bytes, { stamps }) {
    const doc = await load(bytes);
    const pages = doc.getPages();
    const embedded = new Map();
    for (const stamp of stamps) {
      const page = pages[stamp.page];
      if (!page) throw new ToolError('pages');
      let image = embedded.get(stamp.image);
      if (!image) {
        image = isPng(stamp.image) ? await doc.embedPng(stamp.image) : await doc.embedJpg(stamp.image);
        embedded.set(stamp.image, image);
      }
      page.drawImage(image, { ...placeOnPage(page, stamp.rect), opacity: stamp.opacity ?? 1 });
    }
    return { kind: 'pdf', bytes: await save(doc), pages: pages.length };
  },

  // values: { fieldName: string | boolean }. Text the standard PDF fonts cannot show (Hindi, Bengali) is
  // kept and left for the PDF reader to draw; flattening such a form is not possible here.
  async fill(bytes, { values, flatten }) {
    const doc = await load(bytes);
    const form = doc.getForm();
    for (const field of form.getFields()) {
      const name = field.getName();
      if (!(name in values)) continue;
      const value = values[name];
      if (field instanceof PDFTextField) field.setText(String(value ?? ''));
      else if (field instanceof PDFCheckBox) (value ? field.check() : field.uncheck());
      else if ((field instanceof PDFDropdown || field instanceof PDFOptionList) && value) field.select(String(value));
      else if (field instanceof PDFRadioGroup && value) field.select(String(value));
    }
    try {
      if (flatten) form.flatten();
      return { kind: 'pdf', bytes: await doc.save({ useObjectStreams: true }), flattened: Boolean(flatten) };
    } catch (error) {
      if (!/WinAnsi|cannot encode/i.test(error.message)) throw error;
      if (flatten) throw new ToolError('flattenScript');
      form.acroForm.dict.set(PDFName.of('NeedAppearances'), PDFBool.True);
      return { kind: 'pdf', bytes: await doc.save({ useObjectStreams: true, updateFieldAppearances: false }), flattened: false, readerDraws: true };
    }
  },

  /* Hidden parts: each listed page is replaced by a picture of itself with the boxes painted over (made by
     the page), so the hidden text is gone from the file, not just covered. Other pages are copied as they are. */
  async replacePages(bytes, { pages: replaced }) {
    const source = await load(bytes);
    const count = source.getPageCount();
    const byIndex = new Map(replaced.map((item) => [item.index, item]));
    if ([...byIndex.keys()].some((index) => !Number.isInteger(index) || index < 0 || index >= count)) throw new ToolError('pages');
    const doc = await PDFDocument.create();
    // Copy only the pages that stay. A copied page is written into the file even if it is never added,
    // so copying a hidden page would leave its text in the result.
    const keptIndices = source.getPageIndices().filter((index) => !byIndex.has(index));
    const copies = await doc.copyPages(source, keptIndices);
    const kept = new Map(keptIndices.map((index, position) => [index, copies[position]]));
    for (let index = 0; index < count; index++) {
      const item = byIndex.get(index);
      if (!item) { doc.addPage(kept.get(index)); continue; }
      const { width, height } = pageView(source.getPage(index));
      const image = isPng(item.image) ? await doc.embedPng(item.image) : await doc.embedJpg(item.image);
      doc.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
    }
    return { kind: 'pdf', bytes: await save(doc), pages: count };
  },

  // Pictures (PNG or JPG) as pages of a new PDF; width and height are the page size in points.
  async imagesToPdf(_, { pages }) {
    if (!pages.length) throw new ToolError('pages');
    const doc = await PDFDocument.create();
    for (const { image, width, height } of pages) {
      const embedded = isPng(image) ? await doc.embedPng(image) : await doc.embedJpg(image);
      doc.addPage([width, height]).drawImage(embedded, { x: 0, y: 0, width, height });
    }
    return { kind: 'pdf', bytes: await save(doc), pages: pages.length };
  },

  /* Real text editing. textBlocks finds the text blocks of every page (or says why the file cannot be edited);
     editText takes the old letters out of the page and writes the new text in the same font, size and colour.
     edits: [{ page (0-based), id, text }]. */
  async textBlocks(bytes, { mode } = {}) {
    return textEdit.analyze(await load(bytes), { mode });
  },
  async editText(bytes, { edits, mode }) {
    const doc = await load(bytes);
    let notes;
    try {
      notes = await textEdit.editText(doc, edits, { mode });
    } catch (error) {
      if (error && error.code && !(error instanceof ToolError)) throw Object.assign(new ToolError(error.code, error.message), { chars: error.chars });
      throw error;
    }
    return { kind: 'pdf', bytes: await save(doc), notes };
  },

  /* Shapes on the page. shapes: [{ page (0-based), type: rect | ellipse | line | highlight, rect: { u, v, w, h }
     (fractions of the page as the reader sees it), color, filled, width (points), opacity }]. */
  async drawShapes(bytes, { shapes }) {
    const doc = await load(bytes);
    const pages = doc.getPages();
    let count = 0;
    for (const shape of shapes) {
      const page = pages[shape.page];
      if (!page || !['rect', 'ellipse', 'line', 'highlight'].includes(shape.type)) throw new ToolError('pages');
      const { width: DW, height: DH } = pageView(page);
      const x = shape.rect.u * DW, y = shape.rect.v * DH, w = shape.rect.w * DW, h = shape.rect.h * DH;
      const [r, g, b] = colorOf(shape.color || '#d9480f');
      const highlight = shape.type === 'highlight';
      const state = { Type: 'ExtGState', CA: shape.opacity ?? 1, ca: highlight ? 1 : (shape.opacity ?? 1) };
      if (highlight) state.BM = 'Multiply';
      const key = page.node.newExtGState('Shape', doc.context.register(doc.context.obj(state)));
      const operators = [pushGraphicsState(), concatTransformationMatrix(...displayMatrix(page)), setGraphicsState(key), setLineWidth(shape.width ?? 2)];
      if (shape.filled || highlight) operators.push(setFillingRgbColor(r, g, b));
      operators.push(setStrokingRgbColor(r, g, b));
      if (shape.type === 'ellipse') {
        const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry, k = 0.5523;
        operators.push(moveTo(cx + rx, cy), appendBezierCurve(cx + rx, cy + k * ry, cx + k * rx, cy + ry, cx, cy + ry), appendBezierCurve(cx - k * rx, cy + ry, cx - rx, cy + k * ry, cx - rx, cy), appendBezierCurve(cx - rx, cy - k * ry, cx - k * rx, cy - ry, cx, cy - ry), appendBezierCurve(cx + k * rx, cy - ry, cx + rx, cy - k * ry, cx + rx, cy), closePath());
      } else if (shape.type === 'line') {
        operators.push(moveTo(x, y + h / 2), lineTo(x + w, y + h / 2));
      } else operators.push(rectangle(x, y, w, h));
      operators.push(shape.type === 'line' ? stroke() : highlight ? fill() : shape.filled ? fillAndStroke() : stroke(), popGraphicsState());
      page.pushOperators(...operators);
      count++;
    }
    return { kind: 'pdf', bytes: await save(doc), shapes: count };
  },

  /* New pages. after: the 0-based page to put them after (-1 = at the start). blank: { count, width, height } in points,
     or other: the bytes of another PDF whose pages are all inserted. */
  async insertPages(bytes, { after, blank, other }) {
    const doc = await load(bytes);
    const count = doc.getPageCount();
    if (!Number.isInteger(after) || after < -1 || after >= count) throw new ToolError('pages');
    let at = after + 1;
    let inserted = 0;
    if (blank) {
      if (!(blank.count >= 1 && blank.count <= 50 && blank.width >= 20 && blank.height >= 20)) throw new ToolError('pages');
      for (let n = 0; n < blank.count; n++) { doc.insertPage(at++, [blank.width, blank.height]); inserted++; }
    } else if (other) {
      const source = await load(other);
      for (const page of await doc.copyPages(source, source.getPageIndices())) { doc.insertPage(at++, page); inserted++; }
    } else throw new ToolError('pages');
    return { kind: 'pdf', bytes: await save(doc), inserted, pages: count + inserted };
  },

  // A bio-data or resume as a real-text A4 PDF (see pdf-resume.js for the input).
  async makeResume(_, input) { try { return { kind: 'pdf', ...(await resume.makeResume(input)) }; } catch (error) { if (error instanceof resume.ResumeError) throw new ToolError(error.code, error.message); throw error; } },

  // A searchable PDF: the words an OCR run found, written as invisible text on the page (see pdf-ocr.js).
  async ocrPdf(bytes, input) { try { return { kind: 'pdf', ...(await ocr.ocrPdf(bytes, input)) }; } catch (error) { if (error instanceof ocr.OcrError) throw new ToolError(error.code, error.message); throw error; } },

  // Crop: rect is the part to keep as the reader sees the page (u, v, w, h from the top left), on the listed pages (0-based) or all of them.
  async cropPdf(bytes, { rect, pages }) {
    const doc = await load(bytes);
    const targets = pages === 'all' || !pages ? doc.getPageIndices() : pages;
    try { extras.cropPages(doc, rect, targets, { pageView, displayMatrix }); } catch (error) { if (error instanceof extras.ExtraError) throw new ToolError(error.code, error.message); throw error; }
    return { kind: 'pdf', bytes: await save(doc), pages: targets.length };
  },

  // Document information: read it, or change title, author, subject and keywords, or remove all of it.
  async pdfInfo(bytes) {
    return extras.getInfo(await load(bytes));
  },
  async setPdfInfo(bytes, { fields, clear }) {
    const doc = await load(bytes);
    extras.setInfo(doc, fields, clear);
    return { kind: 'pdf', bytes: await save(doc), info: extras.getInfo(doc) };
  },

  // The pictures stored in a PDF, as their own files (a ZIP when there are several).
  async extractImages(bytes, { minSize } = {}) {
    const doc = await load(bytes);
    const { found, skipped } = extras.extractPictures(doc, { minSize });
    if (!found.length) throw new ToolError('none');
    const names = found.map((picture, index) => `picture-${String(index + 1).padStart(2, '0')}.${picture.ext}`);
    return found.length === 1
      ? { kind: 'image', bytes: found[0].bytes, name: names[0], count: 1, skipped, width: found[0].width, height: found[0].height }
      : { kind: 'zip', bytes: extras.picturesZip(found), name: 'pictures.zip', count: found.length, skipped };
  },

  // Repair: reads a damaged file for its objects and writes it again with a new table (see pdf-repair.js).
  async repairPdf(bytes) {
    try { return { kind: 'pdf', ...(await repairing.repair(bytes)) }; } catch (error) { if (error instanceof repairing.RepairError) throw new ToolError(error.code, error.message); throw error; }
  },

  // A Word file with this text (plain paragraphs, page breaks between pages).
  async makeDocx(_, { paragraphs }) {
    try { return { kind: 'docx', bytes: extras.makeDocx(paragraphs), paragraphs: paragraphs.length }; } catch (error) { if (error instanceof extras.ExtraError) throw new ToolError(error.code, error.message); throw error; }
  },

  // Words on a scanned page: the old ones are painted over with the paper colour and the new ones written as text (see pdf-scanedit.js).
  async editScan(bytes, { edits }) {
    const doc = await load(bytes);
    try { await scanEdit.editScan(doc, edits); } catch (error) { if (error instanceof scanEdit.ScanEditError) throw new ToolError(error.code, error.message); throw error; }
    return { kind: 'pdf', bytes: await save(doc), edited: edits.length };
  },

  // A PDF from typed text (see pdf-textdoc.js).
  async textToPdf(_, input) { try { return { kind: 'pdf', ...(await textdoc.makeTextPdf(input)) }; } catch (error) { if (error instanceof textdoc.TextDocError) throw new ToolError(error.code, error.message); throw error; } },

  // Is the PDF locked, and does it open without a password?
  async lockInfo(bytes) { return lockJob(() => crypt.inspect(bytes)); },
  async unlockPdf(bytes, { password }) { return lockJob(async () => ({ kind: 'pdf', bytes: await crypt.unlock(bytes, password || '') })); },
  async protectPdf(bytes, args) { return lockJob(async () => ({ kind: 'pdf', bytes: await crypt.protect(bytes, args) })); },

  async zip(_, { files }) {
    const entries = {};
    for (const { name, bytes } of files) entries[name] = [bytes, { level: 0 }];
    return { kind: 'zip', bytes: zipSync(entries), files: files.length };
  },
};

module.exports = { ops, placeOnPage, pageView, displayMatrix, ToolError };
