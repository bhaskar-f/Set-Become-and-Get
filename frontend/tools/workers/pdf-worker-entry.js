// Bundled by build.js into /tools/workers/pdf.worker.js. Runs PDF jobs off the main thread.
const { ops } = require('./pdf-ops.js');
const { setFontLoader } = require('./pdf-textedit.js');
// Noto fonts for letters a PDF's font cannot write; fetched from this site only when needed.
setFontLoader(async (name) => {
  const response = await fetch(`/tools/fonts/${name}`);
  if (!response.ok) throw Object.assign(new Error('load'), { code: 'load' });
  return new Uint8Array(await response.arrayBuffer());
});

self.onmessage = async (event) => {
  const { id, op, bytes, args } = event.data;
  try {
    if (!ops[op]) throw Object.assign(new Error(`Unknown job ${op}`), { code: 'unknown' });
    const result = await ops[op](bytes, args || {});
    self.postMessage({ id, result }, result && result.bytes ? [result.bytes.buffer] : []);
  } catch (error) {
    self.postMessage({ id, error: { code: error.code || 'failed', message: String(error.message || error) } });
  }
};
