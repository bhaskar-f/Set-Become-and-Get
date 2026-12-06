// Bundled by build.js into /tools/workers/office.worker.js. Runs Word and Excel jobs off the main thread.
const { ops } = require('./office-ops.js');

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
