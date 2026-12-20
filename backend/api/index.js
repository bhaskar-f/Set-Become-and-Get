// The single Vercel function. vercel.json sends every /api/... request here and Express
// routes it by its original address.
const { createVercelHandler } = require('../src/config/vercel-handler');
const { createStartup } = require('../src/config/vercel-startup');

function load() {
  const app = require('../src/app');
  const { env, validateEnv } = require('../src/config/env');
  const { connectDatabase } = require('../src/config/database');
  const { ensureJobSearchIndex } = require('../src/config/atlasSearch');
  return createVercelHandler({
    application: app,
    // The index checks no longer hold up the first visitor (see vercel-startup.js).
    initialize: createStartup({ validateEnv, connectDatabase, mongoUri: env.mongoUri, afterConnect: [ensureJobSearchIndex] }),
  });
}

let handler;
try {
  handler = load();
} catch (error) {
  // Without this a loading failure shows only "FUNCTION_INVOCATION_FAILED".
  console.error({ event: 'vercel_function_load_failure', message: error.message, code: error.code || error.name });
  handler = (req, res) => {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, error: { code: 'LOAD_FAILED', message: `The API could not start (${error.code || error.name}).` } }));
  };
}

module.exports = handler;
