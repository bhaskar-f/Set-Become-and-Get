/* Bio-data and resume maker: a real-text PDF in English, Hindi and Bengali. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PDFDocument } = require('pdf-lib');
const { ops } = require('./tools/workers/pdf-ops.js');
const { setFontLoader } = require('./tools/workers/pdf-noto.js');

setFontLoader(async (name) => {
  const pkg = name.includes('devanagari') ? 'noto-sans-devanagari' : name.includes('bengali') ? 'noto-sans-bengali' : 'noto-sans';
  return new Uint8Array(fs.readFileSync(path.join(__dirname, 'node_modules/@fontsource', pkg, 'files', name)));
});
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
let pdfjs;
async function extract(bytes) {
  pdfjs = pdfjs || (await import('pdfjs-dist/legacy/build/pdf.mjs'));
  const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) pages.push((await (await doc.getPage(n)).getTextContent()).items.map((item) => item.str).join(' ').replace(/\s+/g, ' '));
  await doc.loadingTask.destroy();
  return pages;
}
const data = (extra = {}) => ({
  template: 'biodata', name: 'Asha Kumari', subtitle: 'Candidate for Junior Clerk', photo: PNG, signature: PNG,
  sections: [
    { title: 'Personal details', kind: 'pairs', pairs: [['Name', 'Asha Kumari'], ['Father\'s name', 'Ramesh Kumar'], ['Date of birth', '12/03/2001'], ['Address', 'Village Rampur, Post Sadar, District Patna, Bihar 800001'], ['Mobile', '9876543210'], ['Empty', '']] },
    { title: 'Education', kind: 'table', columns: ['Exam', 'Board', 'Year', 'Marks'], weights: [2, 3, 1, 1], rows: [['10th', 'BSEB Patna', '2017', '82%'], ['12th', 'BSEB Patna', '2019', '78%']] },
    { title: 'Skills', kind: 'list', items: ['Typing 40 wpm', 'MS Office'] },
    { title: 'Objective', kind: 'text', text: 'To work with honesty and dedication.' },
  ],
  declaration: 'I declare that the details given above are true to the best of my knowledge.', place: 'Patna', date: '19/12/2026', labels: { place: 'Place', date: 'Date', signature: 'Signature' },
  ...extra,
});

test('a bio-data is made as real, searchable text with a photo and a signature', async () => {
  const result = await ops.makeResume(null, data());
  assert.equal(result.pages, 1);
  const [text] = await extract(result.bytes);
  for (const word of ['Asha Kumari', 'PERSONAL DETAILS', 'Ramesh Kumar', '9876543210', 'BSEB Patna', 'Typing 40 wpm', 'Place: Patna', 'Signature']) assert.ok(text.includes(word), `${word} in: ${text}`);
  assert.ok(!text.includes('Empty'));
  assert.equal(Buffer.from(result.bytes).toString('latin1').match(/\/Subtype\s*\/Image/g).length >= 1, true);
});

test('Hindi and Bengali text are written with Noto Sans, and long content goes on a second page', async () => {
  const rows = Array.from({ length: 70 }, (_, n) => [`परीक्षा ${n}`, 'বোর্ড', `${2000 + n}`, '70%']);
  const result = await ops.makeResume(null, data({ name: 'आशा कुमारी', subtitle: 'আশা কুমারী', photo: null, signature: null, sections: [{ title: 'शिक्षा', kind: 'table', columns: ['परीक्षा', 'বোর্ড', 'वर्ष', 'अंक'], rows }] }));
  assert.ok(result.pages >= 2, `pages ${result.pages}`);
  const pages = await extract(result.bytes);
  assert.ok(pages[0].includes('आशा कुमारी') && pages[0].includes('আশা'), pages[0]);
  assert.ok(pages[0].includes('परीक्षा 0') && pages.join(' ').includes('परीक्षा 69'));
  assert.equal((await PDFDocument.load(result.bytes)).getPageCount(), result.pages);
});
