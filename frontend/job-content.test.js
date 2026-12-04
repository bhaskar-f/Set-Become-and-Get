const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class TestNode {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.attributes = {};
    this.style = {};
    this.className = '';
    this.dataset = {};
    this.listeners = {};
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  append(...nodes) {
    for (const node of nodes) {
      if (node?.tagName === '#DOCUMENT-FRAGMENT') this.children.push(...node.children);
      else this.children.push(node);
    }
  }
  prepend(...nodes) { this.children.unshift(...nodes); }
  addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }
  dispatch(type) { (this.listeners[type] || []).forEach((handler) => handler({ target: this })); }
  set textContent(value) { this.children = []; this._text = String(value); }
  get textContent() { return (this._text || '') + this.children.map((child) => child.textContent).join(''); }
}

function contentApi() {
  const labels = {
    'jobDetails.tableOfContentsAria': 'Table of contents',
    'jobDetails.tableOfContents': 'On this page',
  };
  const i18n = { locale: 'bn', t: (key) => labels[key] || key };
  const window = { SetBGetI18n: i18n };
  const document = {
    createElement: (tag) => new TestNode(tag),
    createDocumentFragment: () => new TestNode('#document-fragment'),
  };
  const context = { window, document, URL };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'job-content.js'), 'utf8'), context, { filename: 'job-content.js' });
  return { api: window.JInfoJobContent, i18n };
}

function descendants(node, tagName) {
  return [ ...(node.tagName === tagName ? [node] : []), ...node.children.flatMap((child) => descendants(child, tagName)) ];
}

const format = require('./job-format.js');

test('renders the pasted article with a table of contents and unique heading ids', () => {
  const { api } = contentApi();
  const nodes = format.markdownToDocument('## Important Dates\n| Event | Date |\n|---|---|\n| Start | 1 Dec |\n\n## FAQ\n### FAQ\nText with [link](https://ssc.gov.in).');
  const root = api.renderDocument(nodes);
  const toc = root.children[0];
  assert.equal(toc.tagName, 'NAV');
  assert.deepEqual(descendants(toc, 'A').map((a) => a.textContent), ['Important Dates', 'FAQ', 'FAQ']);
  const ids = [...descendants(root, 'H2'), ...descendants(root, 'H3')].map((h) => h.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(descendants(root, 'TABLE').length, 1);
  assert.equal(descendants(root, 'A').find((a) => a.textContent === 'link').href, 'https://ssc.gov.in/');
});

test('drops unsafe links and unknown tags', () => {
  const { api } = contentApi();
  const root = api.renderDocument([
    { type: 'p', content: [{ type: 'a', attrs: { href: 'javascript:alert(1)' }, content: [{ type: 'span', text: 'bad' }] }, { type: 'span', text: 'kept' }] },
    { type: 'script', text: 'alert(1)' },
  ]);
  assert.equal(descendants(root, 'A').length, 0);
  assert.equal(descendants(root, 'SCRIPT').length, 0);
  assert.equal(root.textContent, 'kept');
});
